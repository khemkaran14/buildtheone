import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, PlugZap, Info, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '@/lib/api';
import { useCan } from '@/lib/queries';
import { Button, Card, Field, Input, Select, Switch, PageHeader, Badge } from '@/components/ui';
import { toast, errMsg } from '@/lib/toast';

interface ProviderInfo { id: string; label: string; needsKey: boolean; suggestedModels: string[]; defaultModel: string; configurableBaseUrl?: boolean }
interface PCfg { enabled: boolean; hasKey: boolean; keyLast4?: string; model?: string; baseUrl?: string; inputPricePerMTok?: number; outputPricePerMTok?: number }
interface Settings { providers: Record<string, PCfg>; defaultProvider: string; fallbackOrder: string[]; temperature?: number; maxOutputTokens: number; effort?: string; dailyBudgetUsd: number; cacheResponses: boolean }
interface Usage { totals: { requests: number; costUsd: number; inputTokens: number; outputTokens: number; cachedHits: number; failures: number }; today: { spentUsd: number; budgetUsd: number }; recent: Array<{ _id: string; provider: string; model: string; purpose: string; costUsd: number; ok: boolean; cached: boolean; error?: string; createdAt: string; inputTokens: number; outputTokens: number }>; note: string }

function ProviderCard({ info, cfg, onSaved }: { info: ProviderInfo; cfg: PCfg; onSaved: () => void }) {
  const [d, setD] = useState({ enabled: cfg.enabled, apiKey: '', model: cfg.model ?? '', baseUrl: cfg.baseUrl ?? '', inputPricePerMTok: cfg.inputPricePerMTok ?? 0, outputPricePerMTok: cfg.outputPricePerMTok ?? 0 });
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  async function save(extra: Record<string, unknown> = {}) {
    setBusy(true);
    try {
      const p: Record<string, unknown> = { enabled: d.enabled, model: d.model, inputPricePerMTok: Number(d.inputPricePerMTok), outputPricePerMTok: Number(d.outputPricePerMTok), ...extra };
      if (d.apiKey) p.apiKey = d.apiKey;
      if (info.configurableBaseUrl) p.baseUrl = d.baseUrl;
      await api.put('/api/ai/settings', { providers: { [info.id]: p } });
      setD({ ...d, apiKey: '' });
      toast.success(`${info.label} saved`); onSaved();
    } catch (e) { toast.error('Save failed', errMsg(e)); } finally { setBusy(false); }
  }
  async function test() {
    setTesting(true);
    try { const r = await api.post<{ model: string }>('/api/ai/test', { provider: info.id }); toast.success('Connection works', `Model: ${r.model}`); }
    catch (e) { toast.error('Connection test failed', errMsg(e)); } finally { setTesting(false); onSaved(); }
  }
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex-1"><h3 className="font-semibold">{info.label}</h3>{info.needsKey && <p className="text-xs text-muted">{cfg.hasKey ? <>API key stored encrypted (…{cfg.keyLast4})</> : 'No API key stored'}</p>}</div>
        <Switch checked={d.enabled} onCheckedChange={(v) => setD({ ...d, enabled: v })} aria-label={`Enable ${info.label}`} />
      </div>
      {info.id !== 'mock' && (
        <div className="grid gap-3 md:grid-cols-2">
          {info.needsKey && <Field label="API key" hint="Sent to the server once, never shown again"><Input type="password" autoComplete="off" value={d.apiKey} placeholder={cfg.hasKey ? '•••••••• (unchanged)' : 'Paste key'} onChange={(e) => setD({ ...d, apiKey: e.target.value })} /></Field>}
          <Field label="Model" hint={info.suggestedModels.length ? 'Any model id; suggestions listed' : 'Enter the model id you want to use'}>
            <Input list={`models-${info.id}`} value={d.model} onChange={(e) => setD({ ...d, model: e.target.value })} placeholder="model id" />
            <datalist id={`models-${info.id}`}>{info.suggestedModels.map((m) => <option key={m} value={m} />)}</datalist>
          </Field>
          {info.configurableBaseUrl && <Field label="Base URL" hint="Host must be listed in OLLAMA_ALLOWED_HOSTS"><Input value={d.baseUrl} onChange={(e) => setD({ ...d, baseUrl: e.target.value })} placeholder="http://localhost:11434" /></Field>}
          <Field label="Input price (USD / 1M tokens)" hint="For cost estimates only"><Input type="number" min={0} step="0.01" value={d.inputPricePerMTok} onChange={(e) => setD({ ...d, inputPricePerMTok: Number(e.target.value) })} /></Field>
          <Field label="Output price (USD / 1M tokens)"><Input type="number" min={0} step="0.01" value={d.outputPricePerMTok} onChange={(e) => setD({ ...d, outputPricePerMTok: Number(e.target.value) })} /></Field>
        </div>
      )}
      {info.id === 'mock' && <p className="text-sm text-muted">Generates clearly labelled placeholder content offline. Useful for trying the workflow without API credits.</p>}
      <div className="mt-4 flex gap-2">
        <Button size="sm" onClick={() => save()} loading={busy}>Save</Button>
        <Button size="sm" variant="outline" onClick={test} loading={testing} disabled={!cfg.enabled}><PlugZap className="h-3.5 w-3.5" />Test</Button>
        {cfg.hasKey && <Button size="sm" variant="ghost" className="text-danger" onClick={() => save({ clearKey: true })}><KeyRound className="h-3.5 w-3.5" />Remove key</Button>}
      </div>
    </Card>
  );
}

export function AISettingsPage() {
  const qc = useQueryClient();
  const s = useQuery({ queryKey: ['ai-settings'], queryFn: () => api.get<{ settings: Settings; providers: ProviderInfo[]; hosted: { available: boolean; granted?: number; used?: number; period?: string } }>('/api/ai/settings') });
  const canManage = useCan('manage');
  const u = useQuery({ queryKey: ['ai-usage'], queryFn: () => api.get<Usage>('/api/ai/usage?days=30') });
  const [g, setG] = useState<Partial<Settings>>({});
  useEffect(() => { if (s.data) setG({ defaultProvider: s.data.settings.defaultProvider, fallbackOrder: s.data.settings.fallbackOrder, maxOutputTokens: s.data.settings.maxOutputTokens, effort: s.data.settings.effort, dailyBudgetUsd: s.data.settings.dailyBudgetUsd, cacheResponses: s.data.settings.cacheResponses, temperature: s.data.settings.temperature }); }, [s.data]);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['ai-settings'] }); qc.invalidateQueries({ queryKey: ['ai-usage'] }); };
  async function saveGeneral() {
    try { await api.put('/api/ai/settings', { ...g, temperature: g.temperature === undefined || Number.isNaN(g.temperature) ? null : g.temperature }); toast.success('AI defaults saved'); refresh(); }
    catch (e) { toast.error('Save failed', errMsg(e)); }
  }
  if (!s.data) return <div className="p-8"><div className="skeleton h-96" /></div>;
  const enabled = s.data.providers.filter((p) => s.data!.settings.providers[p.id]?.enabled);
  return (
    <div className="mx-auto max-w-6xl p-6 lg:p-8">
      <PageHeader title="AI Settings" description="Provider-independent generation. Keys are encrypted at rest on the server and never sent to the browser." />
      <Card className="mb-6 flex gap-3 border-primary/30 bg-primary/5 p-4 text-sm">
        <Info className="h-5 w-5 shrink-0 text-primary" />
        <p>API access is billed separately from Claude Pro, ChatGPT Plus or Gemini subscriptions. Without API credits, use <b>manual mode</b> in Create Content: copy the generated prompt into any chat assistant and paste the JSON response back.</p>
      </Card>
      {s.data.hosted.available && (
        <Card className="mb-6 flex flex-wrap items-center gap-4 p-5">
          <Sparkles className="h-5 w-5 text-primary" />
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold">Hosted AI</h3>
            <p className="text-sm text-muted">Included with your plan: no API key needed. {s.data.hosted.granted ? `${Math.max(0, s.data.hosted.granted - (s.data.hosted.used ?? 0))} of ${s.data.hosted.granted} generations left in ${s.data.hosted.period}.` : 'Your plan includes no hosted generations.'} Your own keys and manual mode are never counted.</p>
          </div>
          {!s.data.hosted.granted && <Link to="/billing"><Button variant="outline">See plans</Button></Link>}
        </Card>
      )}
      {!canManage && <p className="mb-4 text-sm text-muted">Only workspace owners and admins can change AI settings.</p>}
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">{s.data.providers.map((p) => <ProviderCard key={p.id + (s.data!.settings.providers[p.id]?.hasKey ? 'k' : '')} info={p} cfg={s.data!.settings.providers[p.id] ?? { enabled: false, hasKey: false }} onSaved={refresh} />)}</div>
        <div className="space-y-4">
          <Card className="space-y-4 p-5">
            <h3 className="font-semibold">Generation defaults</h3>
            <Field label="Default provider"><Select value={g.defaultProvider} onChange={(e) => setG({ ...g, defaultProvider: e.target.value })}>{s.data.hosted.available && <option value="hosted">Hosted AI (plan credits)</option>}{s.data.providers.map((p) => <option key={p.id} value={p.id}>{p.label}{!s.data!.settings.providers[p.id]?.enabled ? ' (disabled)' : ''}</option>)}</Select></Field>
            <Field label="Fallback provider" hint="Used when the default fails (not with hosted AI)"><Select value={g.fallbackOrder?.[0] ?? ''} onChange={(e) => setG({ ...g, fallbackOrder: e.target.value ? [e.target.value] : [] })}><option value="">None</option>{enabled.filter((p) => p.id !== g.defaultProvider).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</Select></Field>
            <Field label="Max output tokens"><Input type="number" min={512} max={64000} value={g.maxOutputTokens ?? 16000} onChange={(e) => setG({ ...g, maxOutputTokens: Number(e.target.value) })} /></Field>
            <Field label="Effort (Claude)" hint="Lower is faster and cheaper"><Select value={g.effort ?? 'medium'} onChange={(e) => setG({ ...g, effort: e.target.value })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></Select></Field>
            <Field label="Temperature (OpenAI, Gemini, Ollama)" hint="Leave empty for the provider default. Not sent to Claude."><Input type="number" min={0} max={2} step="0.1" value={g.temperature ?? ''} onChange={(e) => setG({ ...g, temperature: e.target.value === '' ? undefined : Number(e.target.value) })} /></Field>
            <Field label="Maximum daily API budget (USD)" hint="0 disables the limit"><Input type="number" min={0} step="0.5" value={g.dailyBudgetUsd ?? 5} onChange={(e) => setG({ ...g, dailyBudgetUsd: Number(e.target.value) })} /></Field>
            <label className="flex items-center justify-between text-sm">Cache identical requests (7 days)<Switch checked={!!g.cacheResponses} onCheckedChange={(v) => setG({ ...g, cacheResponses: v })} /></label>
            <Button className="w-full" onClick={saveGeneral}>Save defaults</Button>
          </Card>
          <Card className="space-y-3 p-5">
            <h3 className="font-semibold">Usage (30 days)</h3>
            {u.data ? (
              <>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-lg bg-panel2 p-3"><div className="text-lg font-bold">{u.data.totals.requests}</div><div className="text-xs text-muted">requests</div></div>
                  <div className="rounded-lg bg-panel2 p-3"><div className="text-lg font-bold">${u.data.totals.costUsd.toFixed(3)}</div><div className="text-xs text-muted">estimated cost</div></div>
                  <div className="rounded-lg bg-panel2 p-3"><div className="text-lg font-bold">{u.data.totals.cachedHits}</div><div className="text-xs text-muted">cache hits</div></div>
                  <div className="rounded-lg bg-panel2 p-3"><div className="text-lg font-bold">{u.data.totals.failures}</div><div className="text-xs text-muted">failures</div></div>
                </div>
                <p className="text-xs text-muted">Today: ${u.data.today.spentUsd.toFixed(3)} of ${u.data.today.budgetUsd.toFixed(2)} budget. {u.data.note}</p>
                <div className="max-h-64 space-y-1 overflow-auto">
                  {u.data.recent.map((r) => (
                    <div key={r._id} className="flex items-center gap-2 text-xs" title={r.error}>
                      <Badge tone={r.ok ? (r.cached ? 'primary' : 'success') : 'danger'}>{r.ok ? (r.cached ? 'cache' : 'ok') : 'fail'}</Badge>
                      <span className="truncate">{r.provider} · {r.model}</span>
                      <span className="ml-auto text-muted">${r.costUsd.toFixed(4)}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : <div className="skeleton h-24" />}
          </Card>
        </div>
      </div>
    </div>
  );
}
