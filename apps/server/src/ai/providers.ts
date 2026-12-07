import Anthropic from '@anthropic-ai/sdk';
import { mockContent, type PromptRequest } from '@studio/shared';

export interface GenerateInput {
  system: string;
  prompt: string;
  model: string;
  maxOutputTokens: number;
  temperature?: number;
  effort?: 'low' | 'medium' | 'high';
  apiKey?: string;
  baseUrl?: string;
  /** Original request; used by the offline mock provider. */
  request?: PromptRequest;
  signal?: AbortSignal;
}
export interface GenerateOutput { text: string; inputTokens: number; outputTokens: number; model: string }

export class ProviderError extends Error {
  constructor(message: string, public retryable: boolean, public status?: number) { super(message); }
}

export interface ProviderInfo {
  id: string;
  label: string;
  needsKey: boolean;
  /** Suggestions only; the model is always user-configurable. */
  suggestedModels: string[];
  defaultModel: string;
  configurableBaseUrl?: boolean;
}

export const PROVIDERS: ProviderInfo[] = [
  { id: 'mock', label: 'Offline mock (no API key, placeholder text)', needsKey: false, suggestedModels: ['mock'], defaultModel: 'mock' },
  { id: 'anthropic', label: 'Anthropic Claude', needsKey: true, suggestedModels: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'], defaultModel: 'claude-opus-5-5' },
  { id: 'openai', label: 'OpenAI', needsKey: true, suggestedModels: [], defaultModel: '' },
  { id: 'gemini', label: 'Google Gemini', needsKey: true, suggestedModels: [], defaultModel: '' },
  { id: 'ollama', label: 'Ollama (local)', needsKey: false, suggestedModels: [], defaultModel: '', configurableBaseUrl: true },
];

const retryableStatus = (s: number) => s === 408 || s === 409 || s === 429 || s >= 500;

async function postJson(url: string, headers: Record<string, string>, body: unknown, signal?: AbortSignal): Promise<any> {
  let res: Response;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: signal ?? AbortSignal.timeout(180_000) });
  } catch (e) {
    throw new ProviderError(`Network error: ${(e as Error).message}`, true);
  }
  const text = await res.text();
  if (!res.ok) {
    let msg = text.slice(0, 300);
    try { msg = JSON.parse(text)?.error?.message ?? msg; } catch { /* keep raw */ }
    throw new ProviderError(`HTTP ${res.status}: ${msg}`, retryableStatus(res.status), res.status);
  }
  try { return JSON.parse(text); } catch { throw new ProviderError('Provider returned invalid JSON', true); }
}

// Models that accept the server-side refusal fallback parameter.
const FALLBACK_MODELS = new Set(['claude-fable-5-2', 'claude-fable-5-1', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5']);

async function anthropic(i: GenerateInput): Promise<GenerateOutput> {
  if (!i.apiKey) throw new ProviderError('Anthropic API key not configured', false);
  const client = new Anthropic({ apiKey: i.apiKey, maxRetries: 0, timeout: 300_000 });
  const params: Record<string, unknown> = {
    model: i.model,
    max_tokens: i.maxOutputTokens,
    // The system prompt is identical across requests, so it is cached.
    system: [{ type: 'text', text: i.system, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: i.prompt }],
  };
  if (i.effort) params.output_config = { effort: i.effort };
  if (FALLBACK_MODELS.has(i.model)) { params.betas = ['server-side-fallback-2026-07-01']; params.fallbacks = 'default'; }
  try {
    const msg = (await client.beta.messages.create(params as never, { signal: i.signal })) as Anthropic.Beta.BetaMessage;
    if (msg.stop_reason === 'refusal') throw new ProviderError('The model declined this request.', false);
    if (msg.stop_reason === 'max_tokens') throw new ProviderError('Response was cut off (max output tokens reached). Increase the limit in AI Settings.', false);
    const text = msg.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text').map((b) => b.text).join('');
    const u = msg.usage;
    return { text, inputTokens: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), outputTokens: u.output_tokens ?? 0, model: msg.model };
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new ProviderError('Invalid Anthropic API key', false, 401);
    if (e instanceof Anthropic.RateLimitError) throw new ProviderError('Anthropic rate limit reached', true, 429);
    if (e instanceof Anthropic.BadRequestError) throw new ProviderError(`Anthropic rejected the request: ${e.message}`, false, 400);
    if (e instanceof Anthropic.APIError) throw new ProviderError(`Anthropic API error ${e.status}: ${e.message}`, retryableStatus(e.status ?? 500), e.status);
    throw new ProviderError(`Anthropic request failed: ${(e as Error).message}`, true);
  }
}

async function openai(i: GenerateInput): Promise<GenerateOutput> {
  if (!i.apiKey) throw new ProviderError('OpenAI API key not configured', false);
  if (!i.model) throw new ProviderError('Set an OpenAI model in AI Settings', false);
  const body: Record<string, unknown> = {
    model: i.model,
    messages: [{ role: 'system', content: i.system }, { role: 'user', content: i.prompt }],
    response_format: { type: 'json_object' },
    max_completion_tokens: i.maxOutputTokens,
  };
  if (i.temperature !== undefined) body.temperature = i.temperature;
  const r = await postJson('https://api.openai.com/v1/chat/completions', { authorization: `Bearer ${i.apiKey}` }, body, i.signal);
  return { text: r.choices?.[0]?.message?.content ?? '', inputTokens: r.usage?.prompt_tokens ?? 0, outputTokens: r.usage?.completion_tokens ?? 0, model: r.model ?? i.model };
}

async function gemini(i: GenerateInput): Promise<GenerateOutput> {
  if (!i.apiKey) throw new ProviderError('Gemini API key not configured', false);
  if (!/^[\w.-]+$/.test(i.model)) throw new ProviderError('Set a valid Gemini model in AI Settings', false);
  const body = {
    systemInstruction: { parts: [{ text: i.system }] },
    contents: [{ role: 'user', parts: [{ text: i.prompt }] }],
    generationConfig: { responseMimeType: 'application/json', maxOutputTokens: i.maxOutputTokens, ...(i.temperature !== undefined ? { temperature: i.temperature } : {}) },
  };
  const r = await postJson(`https://generativelanguage.googleapis.com/v1beta/models/${i.model}:generateContent`, { 'x-goog-api-key': i.apiKey }, body, i.signal);
  const text = (r.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
  return { text, inputTokens: r.usageMetadata?.promptTokenCount ?? 0, outputTokens: r.usageMetadata?.candidatesTokenCount ?? 0, model: i.model };
}

const OLLAMA_ALLOWED = (process.env.OLLAMA_ALLOWED_HOSTS ?? 'localhost,127.0.0.1,ollama,host.docker.internal').split(',').map((s) => s.trim());

async function ollama(i: GenerateInput): Promise<GenerateOutput> {
  const base = i.baseUrl || 'http://localhost:11434';
  let u: URL;
  try { u = new URL(base); } catch { throw new ProviderError('Invalid Ollama base URL', false); }
  // SSRF guard: only explicitly allowed hosts may be called.
  if (!/^https?:$/.test(u.protocol) || !OLLAMA_ALLOWED.includes(u.hostname)) throw new ProviderError(`Ollama host "${u.hostname}" is not in OLLAMA_ALLOWED_HOSTS`, false);
  if (!i.model) throw new ProviderError('Set an Ollama model in AI Settings', false);
  const r = await postJson(new URL('/api/chat', u).toString(), {}, { model: i.model, stream: false, format: 'json', messages: [{ role: 'system', content: i.system }, { role: 'user', content: i.prompt }], options: { ...(i.temperature !== undefined ? { temperature: i.temperature } : {}), num_predict: i.maxOutputTokens } }, i.signal);
  return { text: r.message?.content ?? '', inputTokens: r.prompt_eval_count ?? 0, outputTokens: r.eval_count ?? 0, model: i.model };
}

async function mock(i: GenerateInput): Promise<GenerateOutput> {
  if (i.request?.topic?.toLowerCase().includes('__fail__')) throw new ProviderError('Mock provider simulated failure', false, 500);
  const content = mockContent(i.request ?? { topic: 'Untitled' });
  const text = JSON.stringify(content);
  return { text, inputTokens: Math.ceil(i.prompt.length / 4), outputTokens: Math.ceil(text.length / 4), model: 'mock' };
}

export const ADAPTERS: Record<string, (i: GenerateInput) => Promise<GenerateOutput>> = { anthropic, openai, gemini, ollama, mock };
