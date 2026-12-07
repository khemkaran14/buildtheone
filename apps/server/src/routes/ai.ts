import { Router } from 'express';
import { z } from 'zod';
import { ah, parse, HttpError } from '../lib/http.js';
import { requirePerm, audit } from '../lib/auth.js';
import { encryptSecret } from '../lib/crypto.js';
import { getAISettings, spentToday, generateText, hostedAvailable, hostedCredits, HOSTED } from '../ai/service.js';
import { PROVIDERS } from '../ai/providers.js';
import type { AISettingsDoc, ProviderConfig } from '../db/index.js';

const r = Router();

const publicSettings = (s: AISettingsDoc) => ({
  ...s,
  providers: Object.fromEntries(Object.entries(s.providers).map(([k, { apiKeyEnc, ...rest }]) => [k, { ...rest, hasKey: !!apiKeyEnc }])),
});

r.get('/settings', ah(async (req, res) => {
  res.json({
    settings: publicSettings(await getAISettings(req.db, req.ws!._id)), providers: PROVIDERS,
    hosted: hostedAvailable() ? { available: true, ...(await hostedCredits(req.db, req.ws!)) } : { available: false },
  });
}));

const ProviderPatch = z.object({
  enabled: z.boolean().optional(),
  apiKey: z.string().trim().min(8).max(400).optional(),
  clearKey: z.boolean().optional(),
  model: z.string().trim().max(100).regex(/^[\w.:/-]*$/, 'Invalid model id').optional(),
  baseUrl: z.string().trim().url().max(300).optional().or(z.literal('')),
  inputPricePerMTok: z.number().min(0).max(1000).optional(),
  outputPricePerMTok: z.number().min(0).max(1000).optional(),
});
const Patch = z.object({
  providers: z.record(z.enum(PROVIDERS.map((p) => p.id) as [string, ...string[]]), ProviderPatch).optional(),
  defaultProvider: z.string().max(30).optional(),
  reviewProvider: z.string().max(30).optional(),
  captionProvider: z.string().max(30).optional(),
  fallbackOrder: z.array(z.string().max(30)).max(5).optional(),
  temperature: z.number().min(0).max(2).nullable().optional(),
  maxOutputTokens: z.number().int().min(512).max(64000).optional(),
  effort: z.enum(['low', 'medium', 'high']).optional(),
  dailyBudgetUsd: z.number().min(0).max(10000).optional(),
  cacheResponses: z.boolean().optional(),
});

r.put('/settings', requirePerm('manage'), ah(async (req, res) => {
  const b = parse(Patch, req.body);
  const s = await getAISettings(req.db, req.ws!._id);
  const providers: Record<string, ProviderConfig> = { ...s.providers };
  for (const [id, p] of Object.entries(b.providers ?? {})) {
    const cur: ProviderConfig = { ...(providers[id] ?? { enabled: false }) };
    if (p.enabled !== undefined) cur.enabled = p.enabled;
    if (p.model !== undefined) cur.model = p.model;
    if (p.baseUrl !== undefined) cur.baseUrl = p.baseUrl || undefined;
    if (p.inputPricePerMTok !== undefined) cur.inputPricePerMTok = p.inputPricePerMTok;
    if (p.outputPricePerMTok !== undefined) cur.outputPricePerMTok = p.outputPricePerMTok;
    if (p.apiKey) { cur.apiKeyEnc = encryptSecret(p.apiKey); cur.keyLast4 = p.apiKey.slice(-4); }
    if (p.clearKey) { delete cur.apiKeyEnc; delete cur.keyLast4; }
    providers[id] = cur;
  }
  const known = new Set<string>([...PROVIDERS.map((p) => p.id), ...(hostedAvailable() ? [HOSTED] : [])]);
  for (const k of [b.defaultProvider, b.reviewProvider, b.captionProvider, ...(b.fallbackOrder ?? [])]) if (k && !known.has(k)) throw new HttpError(400, `Unknown provider ${k}`);
  const { providers: _p, temperature, ...rest } = b;
  const upd = await req.db.aiSettings.update(s._id, { ...rest, providers, ...(temperature !== undefined ? { temperature: temperature ?? undefined } : {}) } as Partial<AISettingsDoc>);
  await audit(req, 'ai.settings_updated', { meta: { providers: Object.keys(b.providers ?? {}) } });
  res.json({ settings: publicSettings(upd!) });
}));

r.post('/test', requirePerm('manage'), ah(async (req, res) => {
  const { provider } = parse(z.object({ provider: z.string().max(30) }), req.body);
  const out = await generateText(req.db, { ws: req.ws!, user: req.user! }, 'Return exactly this JSON object and nothing else: {"ok": true}', 'connection-test', { topic: 'connection test' }, provider);
  res.json({ ok: true, provider: out.provider, model: out.model, sample: out.text.slice(0, 200) });
}));

r.get('/usage', ah(async (req, res) => {
  const days = z.coerce.number().int().min(1).max(365).default(30).parse(req.query.days);
  const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const rows = await req.db.aiUsage.find({ workspaceId: req.ws!._id, day: { $gte: since } }, { sort: { createdAt: -1 } });
  const byDay: Record<string, { requests: number; costUsd: number; tokens: number }> = {};
  const byProvider: Record<string, { requests: number; costUsd: number; failures: number }> = {};
  for (const u of rows) {
    const d = (byDay[u.day] ??= { requests: 0, costUsd: 0, tokens: 0 });
    d.requests++; d.costUsd += u.costUsd; d.tokens += u.inputTokens + u.outputTokens;
    const p = (byProvider[u.provider] ??= { requests: 0, costUsd: 0, failures: 0 });
    p.requests++; p.costUsd += u.costUsd; if (!u.ok) p.failures++;
  }
  const s = await getAISettings(req.db, req.ws!._id);
  res.json({
    totals: { requests: rows.length, costUsd: rows.reduce((a, r) => a + r.costUsd, 0), inputTokens: rows.reduce((a, r) => a + r.inputTokens, 0), outputTokens: rows.reduce((a, r) => a + r.outputTokens, 0), cachedHits: rows.filter((r) => r.cached).length, failures: rows.filter((r) => !r.ok).length },
    today: { spentUsd: await spentToday(req.db, req.ws!._id), budgetUsd: s.dailyBudgetUsd },
    byDay, byProvider,
    recent: rows.slice(0, 20).map(({ workspaceId: _w, userId: _u, ...r }) => r),
    note: 'Costs are estimates based on the per-token prices configured in AI Settings.',
  });
}));

export default r;
