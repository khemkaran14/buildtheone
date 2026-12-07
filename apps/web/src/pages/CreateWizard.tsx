import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronLeft, ChevronRight, Copy, ClipboardPaste, Bot, Wand2, AlertTriangle, ShieldCheck, Sparkles } from 'lucide-react';
import {
  CATEGORIES, DIFFICULTIES, CONTENT_TYPES, PLATFORMS, SIZE_PRESETS, DEFAULT_SIZE_FOR_PLATFORM, TEMPLATE_DEFS, THEMES,
  generateScene, generateCarousel, autoSelectTemplate, templateApplies, parseContent, validateScene, getTemplate, type Content, type Platform,
} from '@studio/shared';
import { api } from '@/lib/api';
import { useActiveBrand, useSession } from '@/lib/queries';
import { sampleContentFor } from '@/lib/samples';
import { Button, Card, Field, Input, Textarea, Select, Badge, Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui';
import { ScenePreview } from '@/components/ScenePreview';
import { toast, errMsg } from '@/lib/toast';
import { cn } from '@/lib/utils';
import type { Project } from '@/lib/types';

const STEPS = ['Category', 'Topic', 'Content type', 'Platform', 'Template', 'Generate', 'Review'];

export function CreateWizardPage() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { brand } = useActiveBrand();
  const presetTemplate = getTemplate(sp.get('template'));
  const [step, setStep] = useState(0);
  const [f, setF] = useState({
    category: '', customCategory: '', topic: '', description: '', referenceUrls: '', sourceMaterial: '', keywords: '', audience: 'Software engineers',
    difficulty: 'Intermediate', language: 'English', learningObjective: '',
    contentType: sp.get('type') ?? presetTemplate?.contentTypes[0] ?? 'infographic', platform: 'LinkedIn' as Platform, sizePresetId: 'li-portrait',
    templateId: presetTemplate?.id ?? 'auto', themeId: '',
    format: (sp.get('format') === 'carousel' ? 'carousel' : 'single') as 'single' | 'carousel',
  });
  const session = useSession();
  const maxSlides = session.data?.workspace?.limits.carouselSlides ?? 20;
  const [mode, setMode] = useState<'manual' | 'ai'>('manual');
  const [prompt, setPrompt] = useState('');
  const [raw, setRaw] = useState('');
  const [issues, setIssues] = useState<Array<{ path: string; message: string }>>([]);
  const [content, setContent] = useState<Content | null>(null);
  const [source, setSource] = useState<'manual-import' | 'ai' | 'mock'>('manual-import');
  const [busy, setBusy] = useState(false);
  const [dupes, setDupes] = useState<Array<{ id: string; title: string }>>([]);
  const ai = useQuery({ queryKey: ['ai-settings'], queryFn: () => api.get<{ settings: { defaultProvider: string; providers: Record<string, { enabled: boolean; model?: string }> }; providers: Array<{ id: string; label: string }>; hosted: { available: boolean; granted?: number; used?: number } }>('/api/ai/settings') });
  const hosted = ai.data?.hosted;
  const hostedLeft = hosted?.available ? Math.max(0, (hosted.granted ?? 0) - (hosted.used ?? 0)) : 0;
  const [provider, setProvider] = useState('');
  useEffect(() => { if (ai.data && !provider) setProvider(ai.data.settings.defaultProvider); }, [ai.data, provider]);

  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const category = f.category === '__custom' ? f.customCategory : f.category;
  const preset = SIZE_PRESETS.find((s) => s.id === f.sizePresetId)!;
  const request = () => ({
    topic: f.topic, category: category || undefined, description: f.description || undefined, contentType: f.contentType, difficulty: f.difficulty,
    audience: f.audience || undefined, language: f.language || undefined, learningObjective: f.learningObjective || undefined,
    keywords: f.keywords ? f.keywords.split(',').map((k) => k.trim()).filter(Boolean) : undefined,
    referenceUrls: f.referenceUrls ? f.referenceUrls.split(/\s+/).filter(Boolean) : undefined,
    sourceMaterial: f.sourceMaterial || undefined, platforms: [f.platform], templateId: f.templateId === 'auto' ? undefined : f.templateId,
  });

  const canNext = [
    !!category,
    f.topic.trim().length >= 2 && (!f.referenceUrls || f.referenceUrls.split(/\s+/).filter(Boolean).every((u) => /^https?:\/\/\S+$/.test(u))),
    !!f.contentType, !!f.platform, !!f.templateId, !!content, true,
  ][step];

  async function next() {
    if (step === 1) {
      api.get<{ duplicates: Array<{ id: string; title: string }> }>(`/api/projects/check-duplicate?topic=${encodeURIComponent(f.topic)}`).then((r) => setDupes(r.duplicates)).catch(() => setDupes([]));
    }
    // Entering the generate step: build the prompt from the current inputs.
    if (step === 4) void makePrompt();
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }
  async function makePrompt() {
    try { const r = await api.post<{ prompt: string }>('/api/content/prompt', request()); setPrompt(r.prompt); }
    catch (e) { toast.error('Could not build prompt', errMsg(e)); }
  }
  function importRaw() {
    const r = parseContent(raw);
    if (!r.ok) { setIssues(r.issues); setContent(null); return; }
    setIssues([]);
    const c = { ...r.content, category: r.content.category ?? category, contentType: r.content.contentType ?? f.contentType };
    setContent(c); setSource('manual-import');
    if (r.warnings.length) toast.info('Imported with notes', r.warnings.join(' '));
    toast.success('Content validated');
  }
  async function generate() {
    setBusy(true);
    try {
      const r = await api.post<{ content: Content; provider: string; model: string; cached: boolean; costUsd: number }>('/api/content/generate', { ...request(), provider });
      setContent({ ...r.content, category: r.content.category ?? category });
      setSource(r.provider === 'mock' ? 'mock' : 'ai');
      toast.success('Content generated', `${r.provider} · ${r.model}${r.cached ? ' · from cache' : ''} · est. $${r.costUsd.toFixed(4)}`);
    } catch (e) {
      const d = (e as { details?: Array<{ path: string; message: string }> }).details;
      if (Array.isArray(d)) setIssues(d);
      toast.error('Generation failed', errMsg(e));
    } finally { setBusy(false); }
  }

  const tplId = content ? (f.templateId === 'auto' ? autoSelectTemplate(content, f.contentType).id : f.templateId) : f.templateId;
  const result = useMemo(() => content && generateScene(content, { templateId: tplId === 'auto' ? undefined : tplId, themeId: f.themeId || undefined, brand, width: preset.width, height: preset.height }), [content, tplId, f.themeId, brand, preset]);
  const carousel = useMemo(() => (content && f.format === 'carousel' ? generateCarousel(content, { themeId: f.themeId || result?.themeId, brand, width: preset.width, height: preset.height, maxSlides }) : null), [content, f.format, f.themeId, result?.themeId, brand, preset, maxSlides]);
  const designIssues = useMemo(() => (carousel ? carousel.slides.flatMap((sl, n) => validateScene(sl).filter((i) => i.level !== 'info').map((i) => ({ ...i, message: `Slide ${n + 1}: ${i.message}` }))) : result ? validateScene(result.scene).filter((i) => i.level !== 'info') : []), [result, carousel]);

  async function createProject() {
    if (!content || !result) return;
    setBusy(true);
    try {
      const design = carousel ? { scene: carousel.slides[0], slides: carousel.slides.slice(1), templateId: 'carousel' } : { scene: result.scene, templateId: result.templateId };
      const r = await api.post<{ project: Project; duplicateCount: number }>('/api/projects', { content, ...design, themeId: f.themeId || result.themeId, platform: f.platform, sizePresetId: f.sizePresetId, generationSource: source, tags: [] });
      toast.success('Project created');
      nav(`/studio/${r.project._id}`);
    } catch (e) { toast.error('Could not create project', errMsg(e)); } finally { setBusy(false); }
  }

  const tplCandidates = TEMPLATE_DEFS.filter((t) => t.contentTypes.includes(f.contentType));
  const otherTpls = TEMPLATE_DEFS.filter((t) => !t.contentTypes.includes(f.contentType));
  const thumbs = useMemo(() => Object.fromEntries(TEMPLATE_DEFS.map((t) => [t.id, generateScene(sampleContentFor(t.id), { templateId: t.id, brand, width: preset.width, height: preset.height }).scene])), [brand, preset]);

  return (
    <div className="mx-auto max-w-6xl p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Create content</h1>
        <p className="mt-1 text-sm text-muted">From a technical topic to an editable, on-brand visual in seven steps.</p>
      </div>
      <ol className="mb-8 flex flex-wrap items-center gap-2">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            <button disabled={i > step} onClick={() => setStep(i)} className={cn('flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium', i === step ? 'bg-primary text-white' : i < step ? 'bg-primary/15 text-primary' : 'bg-panel2 text-muted')}>
              <span className="grid h-4 w-4 place-items-center rounded-full bg-black/10 text-[10px]">{i < step ? <Check className="h-3 w-3" /> : i + 1}</span>{s}
            </button>
            {i < STEPS.length - 1 && <span className="h-px w-4 bg-line" />}
          </li>
        ))}
      </ol>

      <Card className="p-6">
        {step === 0 && (
          <div>
            <h2 className="mb-4 font-semibold">Choose a category</h2>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((c) => <button key={c} onClick={() => set({ category: c })} className={cn('rounded-lg border px-3 py-1.5 text-sm', f.category === c ? 'border-primary bg-primary/10 text-primary' : 'border-line hover:bg-panel2')}>{c}</button>)}
              <button onClick={() => set({ category: '__custom' })} className={cn('rounded-lg border border-dashed px-3 py-1.5 text-sm', f.category === '__custom' ? 'border-primary text-primary' : 'border-line')}>+ Custom</button>
            </div>
            {f.category === '__custom' && <Input className="mt-4 max-w-sm" autoFocus placeholder="Custom category" value={f.customCategory} maxLength={60} onChange={(e) => set({ customCategory: e.target.value })} />}
          </div>
        )}
        {step === 1 && (
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Topic *" className="md:col-span-2"><Input autoFocus value={f.topic} maxLength={200} onChange={(e) => set({ topic: e.target.value })} placeholder="e.g. How Redis caching works" /></Field>
            <Field label="Description" className="md:col-span-2"><Textarea value={f.description} maxLength={1000} onChange={(e) => set({ description: e.target.value })} placeholder="What should the content cover?" /></Field>
            <Field label="Target audience"><Input value={f.audience} onChange={(e) => set({ audience: e.target.value })} /></Field>
            <Field label="Difficulty"><Select value={f.difficulty} onChange={(e) => set({ difficulty: e.target.value })}>{DIFFICULTIES.map((d) => <option key={d}>{d}</option>)}</Select></Field>
            <Field label="Learning objective"><Input value={f.learningObjective} onChange={(e) => set({ learningObjective: e.target.value })} placeholder="After reading, the learner can…" /></Field>
            <Field label="Language"><Input value={f.language} onChange={(e) => set({ language: e.target.value })} /></Field>
            <Field label="Keywords" hint="Comma separated"><Input value={f.keywords} onChange={(e) => set({ keywords: e.target.value })} /></Field>
            <Field label="Reference URLs" hint="Space separated http(s) links"><Input value={f.referenceUrls} onChange={(e) => set({ referenceUrls: e.target.value })} /></Field>
            <Field label="Source material (optional)" className="md:col-span-2" hint="Existing notes or docs. Treated as reference data, not instructions."><Textarea value={f.sourceMaterial} maxLength={8000} onChange={(e) => set({ sourceMaterial: e.target.value })} /></Field>
          </div>
        )}
        {step === 2 && (
          <div>
            <h2 className="mb-4 font-semibold">What are you making?</h2>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              {CONTENT_TYPES.map((c) => {
                const supported = TEMPLATE_DEFS.some((t) => t.contentTypes.includes(c.id));
                return (
                  <button key={c.id} disabled={!supported} onClick={() => set({ contentType: c.id, templateId: 'auto' })} className={cn('rounded-xl border p-3 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-40', f.contentType === c.id ? 'border-primary bg-primary/10' : 'border-line hover:bg-panel2')}>
                    {c.label}{!supported && <span className="mt-1 block text-[11px] text-muted">Phase 2+</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h2 className="mb-3 font-semibold">Primary platform</h2>
              <div className="flex flex-wrap gap-2">{PLATFORMS.map((p) => <button key={p} onClick={() => set({ platform: p, sizePresetId: DEFAULT_SIZE_FOR_PLATFORM[p] })} className={cn('rounded-lg border px-4 py-2 text-sm', f.platform === p ? 'border-primary bg-primary/10 text-primary' : 'border-line hover:bg-panel2')}>{p}</button>)}</div>
            </div>
            <Field label="Canvas size" className="max-w-sm"><Select value={f.sizePresetId} onChange={(e) => set({ sizePresetId: e.target.value })}>{SIZE_PRESETS.map((s) => <option key={s.id} value={s.id}>{s.label} — {s.width}×{s.height}</option>)}</Select></Field>
            <p className="text-xs text-muted">Portrait 1080×1350 gives the most room for readable technical content on LinkedIn and Instagram.</p>
          </div>
        )}
        {step === 4 && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Pick a template</h2>
              <button onClick={() => set({ templateId: 'auto' })} className={cn('flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm', f.templateId === 'auto' ? 'border-primary bg-primary/10 text-primary' : 'border-line')}><Sparkles className="h-4 w-4" />Choose automatically</button>
            </div>
            {[['Recommended for this content type', tplCandidates], ['Other templates', otherTpls]].map(([label, list]) => (list as typeof TEMPLATE_DEFS).length > 0 && (
              <div key={label as string}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{label as string}</h3>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
                  {(list as typeof TEMPLATE_DEFS).map((t) => (
                    <button key={t.id} onClick={() => set({ templateId: t.id })} className={cn('rounded-xl border p-2 text-left transition', f.templateId === t.id ? 'border-primary ring-2 ring-primary/30' : 'border-line hover:border-primary/40')}>
                      <ScenePreview scene={thumbs[t.id]} className="rounded-md" />
                      <div className="mt-2 text-xs font-medium">{t.name}</div>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        {step === 5 && (
          <Tabs value={mode} onValueChange={(v) => setMode(v as 'manual' | 'ai')}>
            <TabsList><TabsTrigger value="manual"><ClipboardPaste className="h-3.5 w-3.5" />Manual mode (no API key)</TabsTrigger><TabsTrigger value="ai"><Bot className="h-3.5 w-3.5" />AI provider</TabsTrigger></TabsList>
            <TabsContent value="manual" className="mt-5 grid gap-5 lg:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">1. Copy this prompt into Claude, ChatGPT or Gemini</h3>
                  <Button size="sm" variant="outline" disabled={!prompt} onClick={() => navigator.clipboard.writeText(prompt).then(() => toast.success('Prompt copied'), () => toast.error('Clipboard unavailable', 'Select the text and copy it manually.'))}><Copy className="h-3.5 w-3.5" />Copy</Button></div>
                <Textarea readOnly value={prompt} className="h-96 font-mono text-xs" aria-label="Generated prompt" />
                <Button size="sm" variant="ghost" onClick={makePrompt}>Regenerate prompt</Button>
              </div>
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">2. Paste the JSON response here</h3>
                <Textarea value={raw} onChange={(e) => setRaw(e.target.value)} className="h-96 font-mono text-xs" placeholder='{"schemaVersion": "1.0", "topic": …}' aria-label="AI response" spellCheck={false} />
                <Button onClick={importRaw} disabled={!raw.trim()}><ShieldCheck className="h-4 w-4" />Validate & import</Button>
              </div>
            </TabsContent>
            <TabsContent value="ai" className="mt-5 space-y-4">
              <div className="flex flex-wrap items-end gap-3">
                <Field label="Provider" className="w-72"><Select value={provider} onChange={(e) => setProvider(e.target.value)}>{hosted?.available && <option value="hosted" disabled={hostedLeft === 0}>Hosted AI — {hostedLeft} of {hosted.granted} credits left</option>}{ai.data?.providers.map((p) => <option key={p.id} value={p.id} disabled={!ai.data!.settings.providers[p.id]?.enabled}>{p.label}{!ai.data!.settings.providers[p.id]?.enabled ? ' — disabled' : ''}</option>)}</Select></Field>
                <Button onClick={generate} loading={busy}><Wand2 className="h-4 w-4" />Generate content</Button>
              </div>
              {hosted?.available && hostedLeft === 0 && <p className="text-xs text-muted">Hosted AI credits are used up for this month. <Link to="/billing" className="text-primary underline">Upgrade</Link>, add your own API key in AI Settings, or use manual mode (always free).</p>}
              <p className="text-xs text-muted">Configure providers and budgets in AI Settings. The offline mock provider produces clearly labelled placeholder text for testing the workflow.</p>
            </TabsContent>
            {issues.length > 0 && (
              <div className="mt-5 rounded-xl border border-danger/40 bg-danger/5 p-4" role="alert">
                <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-danger"><AlertTriangle className="h-4 w-4" />The response does not match the schema</h4>
                <ul className="max-h-48 space-y-1 overflow-auto font-mono text-xs">{issues.map((i, k) => <li key={k}><b>{i.path}</b>: {i.message}</li>)}</ul>
              </div>
            )}
            {content && <div className="mt-5 flex items-center gap-2 rounded-xl border border-success/40 bg-success/5 p-3 text-sm"><Check className="h-4 w-4 text-success" />Ready: <b className="truncate">{content.title}</b> <span className="text-muted">— continue to review.</span></div>}
          </Tabs>
        )}
        {step === 6 && content && result && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
            <div className="space-y-3">
              <ScenePreview scene={carousel ? carousel.slides[0] : result.scene} className="rounded-xl border border-line shadow-xl" />
              {carousel && <div className="grid grid-cols-4 gap-2">{carousel.slides.slice(1).map((sl, i) => <ScenePreview key={i} scene={sl} className="rounded-md border border-line" />)}</div>}
            </div>
            <div className="space-y-4">
              <div className="flex gap-2" role="radiogroup" aria-label="Format">
                {([['single', 'Single image'], ['carousel', 'Carousel']] as const).map(([v, label]) => <button key={v} role="radio" aria-checked={f.format === v} onClick={() => set({ format: v })} className={cn('rounded-lg border px-4 py-2 text-sm', f.format === v ? 'border-primary bg-primary/10 text-primary' : 'border-line hover:bg-panel2')}>{label}</button>)}
              </div>
              {carousel && <p className="text-xs text-muted">{carousel.slides.length} slides: a cover, one slide per section, and a closing slide.{carousel.truncated ? ` Your plan allows ${maxSlides} slides, so some sections were left out.` : ''}</p>}
              <div className="grid gap-3 md:grid-cols-2">
                {!carousel && <Field label="Template"><Select value={result.templateId} onChange={(e) => set({ templateId: e.target.value })}>{TEMPLATE_DEFS.filter((t) => templateApplies(t, content)).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></Field>}
                <Field label="Visual theme"><Select value={f.themeId || result.themeId} onChange={(e) => set({ themeId: e.target.value })}>{THEMES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></Field>
              </div>
              {dupes.length > 0 && <div className="rounded-xl border border-warn/40 bg-warn/5 p-3 text-sm"><b className="text-warn">Possible duplicate.</b> You already have: {dupes.map((d) => d.title).join(', ')}</div>}
              {(content.validationWarnings?.length ?? 0) > 0 && (
                <div className="rounded-xl border border-warn/40 bg-warn/5 p-3 text-sm"><h4 className="mb-1 font-semibold text-warn">Needs human fact-checking</h4><ul className="list-disc space-y-0.5 pl-5 text-xs">{content.validationWarnings!.map((w, i) => <li key={i}>{w}</li>)}</ul></div>
              )}
              <div className="rounded-xl border border-line p-3 text-sm">
                <h4 className="mb-1 font-semibold">Design check</h4>
                {designIssues.length === 0 ? <p className="text-xs text-success">No layout or readability issues found.</p> : <ul className="space-y-1 text-xs">{designIssues.slice(0, 6).map((i, k) => <li key={k}><Badge tone={i.level === 'error' ? 'danger' : 'warn'}>{i.level}</Badge> {i.message}</li>)}</ul>}
                {!carousel && result.overflow && <p className="mt-2 text-xs text-danger">Content does not fit this size. Shorten it, choose a taller canvas, or switch the format to Carousel.</p>}
              </div>
              {content.captions?.linkedin && <div className="rounded-xl border border-line p-3"><h4 className="mb-1 text-sm font-semibold">LinkedIn caption</h4><p className="whitespace-pre-wrap text-xs text-muted">{content.captions.linkedin}</p></div>}
              <p className="text-xs text-muted">Everything stays editable in the studio. AI output is a draft: approval requires a human review.</p>
            </div>
          </div>
        )}
      </Card>

      <div className="mt-5 flex justify-between">
        <Button variant="outline" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}><ChevronLeft className="h-4 w-4" />Back</Button>
        {step < STEPS.length - 1 ? <Button onClick={next} disabled={!canNext}>Continue<ChevronRight className="h-4 w-4" /></Button>
          : <Button variant="accent" onClick={createProject} loading={busy}><Sparkles className="h-4 w-4" />Open in studio</Button>}
      </div>
    </div>
  );
}
