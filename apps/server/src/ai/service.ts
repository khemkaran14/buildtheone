import { buildContentPrompt, parseContent, type Content, type PromptRequest, DEFAULT_BRAND } from '@studio/shared';
import type { Db, AISettingsDoc, UserDoc, WorkspaceDoc } from '../db/index.js';
import { config } from '../config.js';
import { limitsFor, usageFor } from '../lib/plan.js';
import { decryptSecret, sha256 } from '../lib/crypto.js';
import { HttpError } from '../lib/http.js';
import { ADAPTERS, PROVIDERS, ProviderError, type GenerateOutput } from './providers.js';

export const SYSTEM_PROMPT = [
  'You are a meticulous senior software engineer and technical educator.',
  'You produce accurate, concise educational content as a single JSON object that follows the requested structure exactly.',
  'Never include Markdown fences or commentary outside the JSON. Never fabricate statistics, quotes or citations.',
  'Flag anything uncertain in "validationWarnings".',
].join(' ');

export function defaultAISettings(workspaceId: string): Omit<AISettingsDoc, '_id' | 'createdAt' | 'updatedAt'> {
  return {
    workspaceId,
    providers: Object.fromEntries(PROVIDERS.map((p) => [p.id, { enabled: p.id === 'mock', model: p.defaultModel, inputPricePerMTok: p.id === 'anthropic' ? 4 : undefined, outputPricePerMTok: p.id === 'anthropic' ? 20 : undefined }])),
    defaultProvider: 'mock', fallbackOrder: [], maxOutputTokens: 16000, effort: 'medium', dailyBudgetUsd: 5, cacheResponses: true,
  };
}

export async function getAISettings(db: Db, workspaceId: string): Promise<AISettingsDoc> {
  return (await db.aiSettings.findOne({ workspaceId })) ?? (await db.aiSettings.insert(defaultAISettings(workspaceId)));
}

const today = () => new Date().toISOString().slice(0, 10);

export async function spentToday(db: Db, workspaceId: string): Promise<number> {
  const rows = await db.aiUsage.find({ workspaceId, day: today() });
  return rows.reduce((a, r) => a + (r.costUsd || 0), 0);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface GenerateResult { content: Content; warnings: string[]; provider: string; model: string; cached: boolean; costUsd: number; prompt: string }

export interface AICtx { ws: WorkspaceDoc; user: UserDoc }
type TextResult = { text: string; provider: string; model: string; cached: boolean; costUsd: number };

export const HOSTED = 'hosted';
export const hostedAvailable = () => config.saas && !!config.PLATFORM_AI_KEY;

/** Hosted credits for the current month: plan allowance, used so far. */
export async function hostedCredits(db: Db, ws: WorkspaceDoc) {
  const u = await usageFor(db, ws._id);
  return { granted: limitsFor(ws).aiCreditsPerMonth, used: u.generations, period: u.period };
}

/**
 * Generation with the platform's own API key, paid for by plan credits. One successful generation
 * uses one credit; failures and cache hits are free. The workspace's daily budget does not apply.
 */
async function generateHosted(db: Db, ctx: AICtx, prompt: string, purpose: string, request?: PromptRequest): Promise<TextResult> {
  if (!hostedAvailable()) throw new HttpError(400, 'Hosted AI is not available on this installation.');
  const credits = await hostedCredits(db, ctx.ws);
  if (credits.used >= credits.granted) {
    throw new HttpError(402, credits.granted ? `All ${credits.granted} hosted AI generations for this month are used. Upgrade, add your own API key, or use manual mode.` : 'Hosted AI is included in paid plans. Upgrade, add your own API key, or use manual mode.', [{ path: 'quota', message: 'ai-credits' }]);
  }
  const provider = config.PLATFORM_AI_PROVIDER;
  const model = config.PLATFORM_AI_MODEL || PROVIDERS.find((p) => p.id === provider)?.defaultModel || '';
  const key = sha256(`${HOSTED}|${provider}|${model}|${SYSTEM_PROMPT}|${prompt}`);
  const hit = await db.aiCache.findOne({ key, expiresAt: { $gt: new Date().toISOString() } });
  const base = { workspaceId: ctx.ws._id, userId: ctx.user._id, hosted: true, provider: HOSTED, purpose, day: today(), topic: request?.topic };
  if (hit) {
    await db.aiUsage.insert({ ...base, model, inputTokens: 0, outputTokens: 0, costUsd: 0, cached: true, ok: true });
    return { text: hit.text, provider: HOSTED, model, cached: true, costUsd: 0 };
  }
  let out: GenerateOutput | null = null;
  let lastErr = '';
  for (let attempt = 0; attempt < 3 && !out; attempt++) {
    try { out = await ADAPTERS[provider]({ system: SYSTEM_PROMPT, prompt, model, maxOutputTokens: 16000, effort: 'medium', apiKey: config.PLATFORM_AI_KEY, request }); }
    catch (e) {
      const pe = e instanceof ProviderError ? e : new ProviderError((e as Error).message, false);
      lastErr = pe.message;
      if (!pe.retryable) break;
      await sleep(2 ** attempt * 1000 + Math.random() * 300);
    }
  }
  if (!out) {
    await db.aiUsage.insert({ ...base, model, inputTokens: 0, outputTokens: 0, costUsd: 0, cached: false, ok: false, error: lastErr.slice(0, 300) });
    throw new HttpError(502, 'Hosted AI is temporarily unavailable. No credit was used. Try again or use manual mode.');
  }
  const u = await usageFor(db, ctx.ws._id);
  await db.usage.update(u._id, { generations: u.generations + 1 });
  // Platform cost is tracked for the operator, not shown as a charge to the user.
  await db.aiUsage.insert({ ...base, model: out.model, inputTokens: out.inputTokens, outputTokens: out.outputTokens, costUsd: 0, cached: false, ok: true });
  const expiresAt = new Date(Date.now() + 7 * 86400_000).toISOString();
  const existing = await db.aiCache.findOne({ key });
  if (existing) await db.aiCache.update(existing._id, { text: out.text, expiresAt }); else await db.aiCache.insert({ key, text: out.text, provider: HOSTED, model, expiresAt });
  return { text: out.text, provider: HOSTED, model: out.model, cached: false, costUsd: 0 };
}

/** Runs a prompt through the configured provider chain with caching, budget checks, retries and fallback. */
export async function generateText(db: Db, ctx: AICtx, prompt: string, purpose: string, request?: PromptRequest, providerOverride?: string): Promise<TextResult> {
  const s = await getAISettings(db, ctx.ws._id);
  if ((providerOverride ?? s.defaultProvider) === HOSTED) return generateHosted(db, ctx, prompt, purpose, request);
  const chain = [...new Set([providerOverride ?? s.defaultProvider, ...(providerOverride ? [] : s.fallbackOrder)])].filter((p) => s.providers[p]?.enabled && ADAPTERS[p]);
  if (!chain.length) throw new HttpError(400, 'No enabled AI provider. Enable one in AI Settings, or use manual mode.');
  const user = ctx.user;
  const spent = await spentToday(db, ctx.ws._id);
  if (s.dailyBudgetUsd > 0 && spent >= s.dailyBudgetUsd && chain.some((p) => p !== 'mock')) {
    throw new HttpError(429, `Daily AI budget of $${s.dailyBudgetUsd.toFixed(2)} reached ($${spent.toFixed(2)} spent). Raise it in AI Settings or use manual mode.`);
  }
  const errors: string[] = [];
  for (const provider of chain) {
    const cfg = s.providers[provider];
    const model = cfg.model || PROVIDERS.find((p) => p.id === provider)?.defaultModel || '';
    const key = sha256(`${provider}|${model}|${SYSTEM_PROMPT}|${prompt}`);
    if (s.cacheResponses && provider !== 'mock') {
      const hit = await db.aiCache.findOne({ key, expiresAt: { $gt: new Date().toISOString() } });
      if (hit) {
        await db.aiUsage.insert({ workspaceId: ctx.ws._id, userId: user._id, provider, model, purpose, inputTokens: 0, outputTokens: 0, costUsd: 0, cached: true, ok: true, day: today(), topic: request?.topic });
        return { text: hit.text, provider, model, cached: true, costUsd: 0 };
      }
    }
    let apiKey: string | undefined;
    try { apiKey = cfg.apiKeyEnc ? decryptSecret(cfg.apiKeyEnc) : undefined; } catch { errors.push(`${provider}: stored key cannot be decrypted (ENCRYPTION_KEY changed?)`); continue; }
    let out: GenerateOutput | null = null;
    for (let attempt = 0; attempt < 3 && !out; attempt++) {
      try {
        out = await ADAPTERS[provider]({ system: SYSTEM_PROMPT, prompt, model, maxOutputTokens: s.maxOutputTokens, temperature: s.temperature, effort: s.effort, apiKey, baseUrl: cfg.baseUrl, request });
      } catch (e) {
        const pe = e instanceof ProviderError ? e : new ProviderError((e as Error).message, false);
        if (!pe.retryable || attempt === 2) {
          errors.push(`${provider}: ${pe.message}`);
          await db.aiUsage.insert({ workspaceId: ctx.ws._id, userId: user._id, provider, model, purpose, inputTokens: 0, outputTokens: 0, costUsd: 0, cached: false, ok: false, error: pe.message.slice(0, 300), day: today(), topic: request?.topic });
          break;
        }
        await sleep(2 ** attempt * 1000 + Math.random() * 300);
      }
    }
    if (!out) continue;
    const costUsd = ((out.inputTokens * (cfg.inputPricePerMTok ?? 0)) + (out.outputTokens * (cfg.outputPricePerMTok ?? 0))) / 1e6;
    await db.aiUsage.insert({ workspaceId: ctx.ws._id, userId: user._id, provider, model: out.model, purpose, inputTokens: out.inputTokens, outputTokens: out.outputTokens, costUsd, cached: false, ok: true, day: today(), topic: request?.topic });
    if (s.cacheResponses && provider !== 'mock') {
      const existing = await db.aiCache.findOne({ key });
      const expiresAt = new Date(Date.now() + 7 * 86400_000).toISOString();
      if (existing) await db.aiCache.update(existing._id, { text: out.text, expiresAt });
      else await db.aiCache.insert({ key, text: out.text, provider, model, expiresAt });
    }
    return { text: out.text, provider, model: out.model, cached: false, costUsd };
  }
  throw new HttpError(502, `AI generation failed. ${errors.join(' | ')}. You can retry, switch provider, or use manual mode.`);
}

export async function generateContent(db: Db, ctx: AICtx, request: PromptRequest, providerOverride?: string): Promise<GenerateResult> {
  const brand = (ctx.ws.activeBrandId && (await db.brands.findById(ctx.ws.activeBrandId))) || DEFAULT_BRAND;
  const prompt = buildContentPrompt({ ...request, brand });
  const r = await generateText(db, ctx, prompt, 'content', request, providerOverride);
  const parsed = parseContent(r.text);
  if (!parsed.ok) {
    throw new HttpError(422, 'The AI response did not match the content schema. Try again or use manual mode.', parsed.issues.slice(0, 20));
  }
  return { content: parsed.content, warnings: parsed.warnings, provider: r.provider, model: r.model, cached: r.cached, costUsd: r.costUsd, prompt };
}
