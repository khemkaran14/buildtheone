import { buildContentPrompt, parseContent, type Content, type PromptRequest, DEFAULT_BRAND } from '@studio/shared';
import type { Db, AISettingsDoc, UserDoc } from '../db/index.js';
import { decryptSecret, sha256 } from '../lib/crypto.js';
import { HttpError } from '../lib/http.js';
import { ADAPTERS, PROVIDERS, ProviderError, type GenerateOutput } from './providers.js';

export const SYSTEM_PROMPT = [
  'You are a meticulous senior software engineer and technical educator.',
  'You produce accurate, concise educational content as a single JSON object that follows the requested structure exactly.',
  'Never include Markdown fences or commentary outside the JSON. Never fabricate statistics, quotes or citations.',
  'Flag anything uncertain in "validationWarnings".',
].join(' ');

export function defaultAISettings(ownerId: string): Omit<AISettingsDoc, '_id' | 'createdAt' | 'updatedAt'> {
  return {
    ownerId,
    providers: Object.fromEntries(PROVIDERS.map((p) => [p.id, { enabled: p.id === 'mock', model: p.defaultModel, inputPricePerMTok: p.id === 'anthropic' ? 4 : undefined, outputPricePerMTok: p.id === 'anthropic' ? 20 : undefined }])),
    defaultProvider: 'mock', fallbackOrder: [], maxOutputTokens: 16000, effort: 'medium', dailyBudgetUsd: 5, cacheResponses: true,
  };
}

export async function getAISettings(db: Db, ownerId: string): Promise<AISettingsDoc> {
  return (await db.aiSettings.findOne({ ownerId })) ?? (await db.aiSettings.insert(defaultAISettings(ownerId)));
}

const today = () => new Date().toISOString().slice(0, 10);

export async function spentToday(db: Db, ownerId: string): Promise<number> {
  const rows = await db.aiUsage.find({ ownerId, day: today() });
  return rows.reduce((a, r) => a + (r.costUsd || 0), 0);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface GenerateResult { content: Content; warnings: string[]; provider: string; model: string; cached: boolean; costUsd: number; prompt: string }

/** Runs a prompt through the configured provider chain with caching, budget checks, retries and fallback. */
export async function generateText(db: Db, user: UserDoc, prompt: string, purpose: string, request?: PromptRequest, providerOverride?: string): Promise<{ text: string; provider: string; model: string; cached: boolean; costUsd: number }> {
  const s = await getAISettings(db, user._id);
  const chain = [...new Set([providerOverride ?? s.defaultProvider, ...(providerOverride ? [] : s.fallbackOrder)])].filter((p) => s.providers[p]?.enabled && ADAPTERS[p]);
  if (!chain.length) throw new HttpError(400, 'No enabled AI provider. Enable one in AI Settings, or use manual mode.');
  const spent = await spentToday(db, user._id);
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
        await db.aiUsage.insert({ ownerId: user._id, provider, model, purpose, inputTokens: 0, outputTokens: 0, costUsd: 0, cached: true, ok: true, day: today(), topic: request?.topic });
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
          await db.aiUsage.insert({ ownerId: user._id, provider, model, purpose, inputTokens: 0, outputTokens: 0, costUsd: 0, cached: false, ok: false, error: pe.message.slice(0, 300), day: today(), topic: request?.topic });
          break;
        }
        await sleep(2 ** attempt * 1000 + Math.random() * 300);
      }
    }
    if (!out) continue;
    const costUsd = ((out.inputTokens * (cfg.inputPricePerMTok ?? 0)) + (out.outputTokens * (cfg.outputPricePerMTok ?? 0))) / 1e6;
    await db.aiUsage.insert({ ownerId: user._id, provider, model: out.model, purpose, inputTokens: out.inputTokens, outputTokens: out.outputTokens, costUsd, cached: false, ok: true, day: today(), topic: request?.topic });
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

export async function generateContent(db: Db, user: UserDoc, request: PromptRequest, providerOverride?: string): Promise<GenerateResult> {
  const brand = (user.activeBrandId && (await db.brands.findById(user.activeBrandId))) || DEFAULT_BRAND;
  const prompt = buildContentPrompt({ ...request, brand });
  const r = await generateText(db, user, prompt, 'content', request, providerOverride);
  const parsed = parseContent(r.text);
  if (!parsed.ok) {
    throw new HttpError(422, 'The AI response did not match the content schema. Try again or use manual mode.', parsed.issues.slice(0, 20));
  }
  return { content: parsed.content, warnings: parsed.warnings, provider: r.provider, model: r.model, cached: r.cached, costUsd: r.costUsd, prompt };
}
