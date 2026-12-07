import { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Type, Square, Circle, Diamond, MoveRight, Code2, ImagePlus, Eye, EyeOff, Lock, Unlock, Search, Heading, RefreshCw, AlertTriangle } from 'lucide-react';
import {
  uid, ICON_IDS, iconInnerSvg, TEMPLATE_DEFS, THEMES, SIZE_PRESETS, generateScene, templateApplies, parseContent, getTheme,
  type Brand, type SceneElement, type Content,
  generateCarousel, type Scene,
} from '@studio/shared';
import { useEditor } from './store';
import { useSession } from '@/lib/queries';
import { Section } from './controls';
import { Button, Input, Textarea, Dialog, Badge } from '@/components/ui';
import { ScenePreview } from '@/components/ScenePreview';
import { api } from '@/lib/api';
import { toast, errMsg } from '@/lib/toast';
import { cn } from '@/lib/utils';

export interface DesignMeta { templateId: string; themeId: string; sizePresetId?: string }

export function ElementsPanel({ brand }: { brand: Brand }) {
  const scene = useEditor((s) => s.scene)!;
  const { update, select } = useEditor.getState();
  const [q, setQ] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const u = Math.min(scene.width, scene.height) / 1080;
  const cx = scene.width / 2, cy = scene.height / 2;
  const add = (el: SceneElement) => { update((d) => { d.elements.push(el); }); select([el.id]); };
  const box = (w: number, h: number) => ({ x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w: Math.round(w), h: Math.round(h) });
  const dark = scene.background.color.match(/^#([0-9a-f]{6})$/i) ? parseInt(scene.background.color.slice(1), 16) < 0x808080 : false;
  const ink = dark ? '#F8FAFC' : brand.colors.dark;

  const icons = useMemo(() => ICON_IDS.filter((i) => i.includes(q.toLowerCase().trim())), [q]);
  const assets = useQuery({ queryKey: ['assets'], queryFn: () => api.get<{ assets: Array<{ id: string; url: string; name: string; mime: string }> }>('/api/assets') });

  async function upload(file: File) {
    const fd = new FormData(); fd.append('file', file);
    try {
      const r = await api.upload<{ asset: { url: string } }>('/api/assets', fd);
      assets.refetch();
      addImage(r.asset.url);
    } catch (e) { toast.error('Upload failed', errMsg(e)); }
  }
  function addImage(url: string) {
    const img = new Image();
    img.onload = () => { const s = Math.min(1, (400 * u) / Math.max(img.width, img.height)); add({ id: uid('image'), type: 'image', name: 'Image', href: url, fit: 'contain', ...box(img.width * s || 300 * u, img.height * s || 300 * u) }); };
    img.onerror = () => add({ id: uid('image'), type: 'image', name: 'Image', href: url, fit: 'contain', ...box(300 * u, 300 * u) });
    img.src = url;
  }

  const btn = 'flex flex-col items-center gap-1.5 rounded-lg border border-line p-2.5 text-[11px] hover:border-primary/50 hover:bg-panel2';
  return (
    <div>
      <Section title="Text">
        <div className="grid grid-cols-3 gap-2">
          <button className={btn} onClick={() => add({ id: uid('text'), type: 'text', name: 'Heading', text: 'Heading', fontSize: Math.round(56 * u), fontWeight: 800, fontFamily: 'sans', color: ink, align: 'left', lineHeight: 1.15, ...box(700 * u, 70 * u) })}><Heading className="h-4 w-4" />Heading</button>
          <button className={btn} onClick={() => add({ id: uid('text'), type: 'text', name: 'Text', text: 'Body text', fontSize: Math.round(28 * u), fontWeight: 400, fontFamily: 'sans', color: ink, align: 'left', lineHeight: 1.4, ...box(600 * u, 44 * u) })}><Type className="h-4 w-4" />Body</button>
          <button className={btn} onClick={() => add({ id: uid('text'), type: 'text', name: 'Label', text: 'LABEL', fontSize: Math.round(20 * u), fontWeight: 700, fontFamily: 'sans', color: brand.colors.primary, align: 'left', lineHeight: 1.2, letterSpacing: 1.5, ...box(300 * u, 30 * u) })}><Type className="h-3 w-3" />Label</button>
        </div>
      </Section>
      <Section title="Shapes & arrows">
        <div className="grid grid-cols-4 gap-2">
          <button className={btn} aria-label="Rectangle" onClick={() => add({ id: uid('shape'), type: 'shape', name: 'Rectangle', shape: 'rect', fill: dark ? '#1E293B' : '#FFFFFF', stroke: dark ? '#334155' : '#E2E8F0', strokeWidth: 2, radius: 20 * u, ...box(360 * u, 220 * u) })}><Square className="h-4 w-4" />Rect</button>
          <button className={btn} aria-label="Ellipse" onClick={() => add({ id: uid('shape'), type: 'shape', name: 'Ellipse', shape: 'ellipse', fill: brand.colors.primary, ...box(200 * u, 200 * u) })}><Circle className="h-4 w-4" />Ellipse</button>
          <button className={btn} aria-label="Diamond" onClick={() => add({ id: uid('shape'), type: 'shape', name: 'Decision', shape: 'diamond', fill: brand.colors.accent, ...box(200 * u, 200 * u) })}><Diamond className="h-4 w-4" />Diamond</button>
          <button className={btn} aria-label="Arrow" onClick={() => add({ id: uid('connector'), type: 'connector', name: 'Arrow', from: { x: Math.round(cx - 150 * u), y: Math.round(cy) }, to: { x: Math.round(cx + 150 * u), y: Math.round(cy) }, color: dark ? '#94A3B8' : '#475569', width: 3 * u, arrowEnd: true, routing: 'straight' })}><MoveRight className="h-4 w-4" />Arrow</button>
        </div>
      </Section>
      <Section title="Code">
        <button className={cn(btn, 'w-full flex-row justify-center')} onClick={() => {
          const t = getTheme('midnight-dev');
          const bg: SceneElement = { id: uid('shape'), type: 'shape', name: 'Code background', shape: 'rect', fill: t.codeBg, radius: 16 * u, ...box(760 * u, 300 * u) };
          const code: SceneElement = { id: uid('code'), type: 'code', name: 'Code', code: "const answer = await cache.get(key);\nif (!answer) {\n  // cache miss: read from the database\n}", language: 'typescript', fontSize: Math.round(24 * u), lineHeight: 1.5, palette: t.code, x: (bg as { x: number }).x + 28 * u, y: (bg as { y: number }).y + 28 * u, w: 704 * u, h: 244 * u };
          update((d) => { d.elements.push(bg, code); }); select([code.id]);
        }}><Code2 className="h-4 w-4" />Code block</button>
      </Section>
      <Section title="Images">
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
        <Button size="sm" variant="outline" className="w-full" onClick={() => fileRef.current?.click()}><ImagePlus className="h-4 w-4" />Upload image</Button>
        <p className="text-[10px] text-muted">PNG, JPEG, WebP or SVG up to 5 MB. SVGs are sanitized.</p>
        {!!assets.data?.assets.length && (
          <div className="grid grid-cols-4 gap-2">
            {assets.data.assets.slice(0, 16).map((a) => <button key={a.id} title={a.name} onClick={() => addImage(a.url)} className="checker aspect-square overflow-hidden rounded-md border border-line"><img src={a.url} alt={a.name} className="h-full w-full object-contain" loading="lazy" /></button>)}
          </div>
        )}
      </Section>
      <Section title={`Icons (${icons.length})`}>
        <div className="relative"><Search className="pointer-events-none absolute left-2 top-2 h-4 w-4 text-muted" /><Input className="h-8 pl-8 text-xs" placeholder="Search icons" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="grid grid-cols-6 gap-1">
          {icons.map((i) => (
            <button key={i} title={i} aria-label={`Icon ${i}`} onClick={() => add({ id: uid('icon'), type: 'icon', name: i, icon: i, color: brand.colors.primary, strokeWidth: 2, ...box(96 * u, 96 * u) })} className="grid aspect-square place-items-center rounded-md hover:bg-panel2">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: iconInnerSvg(i) }} />
            </button>
          ))}
        </div>
        <p className="text-[10px] text-muted">Icons from Lucide (ISC license).</p>
      </Section>
    </div>
  );
}

export function LayersPanel() {
  const scene = useEditor((s) => s.scene)!;
  const selected = useEditor((s) => s.selected);
  const { update, select } = useEditor.getState();
  const toggle = (id: string, k: 'hidden' | 'locked') => update((d) => { const e = d.elements.find((x) => x.id === id); if (e) e[k] = !e[k] || undefined; });
  const label = (e: SceneElement) => e.name ?? (e.type === 'text' ? e.text.slice(0, 30) : e.type === 'icon' ? e.icon : e.type);
  return (
    <ul className="py-1" aria-label="Layers">
      {[...scene.elements].reverse().map((e) => (
        <li key={e.id} className={cn('group flex items-center gap-2 px-3 py-1 text-xs', selected.includes(e.id) ? 'bg-primary/10 text-primary' : 'hover:bg-panel2', e.hidden && 'opacity-50')}>
          <button className="min-w-0 flex-1 truncate text-left" onClick={(ev) => select(ev.shiftKey ? [...selected, e.id] : [e.id])}>
            <span className="mr-1.5 inline-block w-10 text-[10px] uppercase text-muted">{e.type === 'connector' ? 'arrow' : e.type}</span>{label(e)}
          </button>
          <button aria-label={e.hidden ? 'Show' : 'Hide'} onClick={() => toggle(e.id, 'hidden')} className={cn('text-muted hover:text-fg', !e.hidden && 'opacity-0 group-hover:opacity-100')}>{e.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</button>
          <button aria-label={e.locked ? 'Unlock' : 'Lock'} onClick={() => toggle(e.id, 'locked')} className={cn('text-muted hover:text-fg', !e.locked && 'opacity-0 group-hover:opacity-100')}>{e.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}</button>
        </li>
      ))}
    </ul>
  );
}

/** Template, theme and size changes re-run the layout from structured content. */
export function DesignPanel({ brand, meta, setMeta }: { brand: Brand; meta: DesignMeta; setMeta: (m: DesignMeta) => void }) {
  const scene = useEditor((s) => s.scene)!;
  const content = useEditor((s) => s.content)!;
  const past = useEditor((s) => s.past);
  const [pending, setPending] = useState<DesignMeta | null>(null);
  const preset = SIZE_PRESETS.find((p) => p.id === meta.sizePresetId);
  const isCarousel = meta.templateId === 'carousel';
  const maxSlides = useSession().data?.workspace?.limits.carouselSlides ?? 20;
  const relayout = (m: DesignMeta) => {
    const p = SIZE_PRESETS.find((x) => x.id === m.sizePresetId);
    if (isCarousel) {
      const g = generateCarousel(content, { themeId: m.themeId, brand, width: p?.width ?? scene.width, height: p?.height ?? scene.height, maxSlides });
      useEditor.getState().replaceSlides(g.slides);
      setMeta({ ...m, templateId: 'carousel' });
      if (g.overflow.length) toast.info('Some slides overflow', `Check slide ${g.overflow.map((i) => i + 1).join(', ')}.`);
      return;
    }
    const g = generateScene(content, { templateId: m.templateId === 'custom' ? undefined : m.templateId, themeId: m.themeId, brand, width: p?.width ?? scene.width, height: p?.height ?? scene.height });
    useEditor.getState().replaceScene(g.scene);
    setMeta({ ...m, templateId: g.templateId, themeId: g.themeId });
    if (g.overflow) toast.info('Content is too long for this layout', 'Some text overflows. Shorten content or pick a taller size.');
  };
  // Ask before discarding manual edits; untouched designs re-layout immediately.
  const request = (m: DesignMeta) => (past.length > 0 || isCarousel ? setPending(m) : relayout(m));
  const thumbs = useMemo(() => (isCarousel ? {} : Object.fromEntries(TEMPLATE_DEFS.filter((t) => templateApplies(t, content)).map((t) => [t.id, generateScene(content, { templateId: t.id, themeId: meta.themeId, brand, width: scene.width, height: scene.height }).scene]))), [content, meta.themeId, brand, scene.width, scene.height, isCarousel]);
  return (
    <div>
      <Section title="Template" actions={<Button size="sm" variant="ghost" onClick={() => request(meta)}><RefreshCw className="h-3.5 w-3.5" />Re-layout</Button>}>
        {isCarousel && <p className="text-xs text-muted">Carousel slides use the matching template for each section. Re-layout rebuilds every slide from the content.</p>}
        <div className="grid grid-cols-2 gap-2">
          {TEMPLATE_DEFS.filter((t) => (thumbs as Record<string, unknown>)[t.id]).map((t) => (
            <button key={t.id} onClick={() => request({ ...meta, templateId: t.id })} className={cn('rounded-lg border p-1 text-left', meta.templateId === t.id ? 'border-primary ring-2 ring-primary/30' : 'border-line hover:border-primary/40')}>
              <ScenePreview scene={(thumbs as Record<string, Scene>)[t.id]} className="rounded" />
              <div className="mt-1 truncate px-0.5 text-[11px]">{t.name}</div>
            </button>
          ))}
        </div>
      </Section>
      <Section title="Theme">
        <div className="grid grid-cols-3 gap-2">
          {THEMES.map((t) => {
            const th = getTheme(t.id, brand);
            return (
              <button key={t.id} onClick={() => request({ ...meta, themeId: t.id })} className={cn('overflow-hidden rounded-lg border text-left', meta.themeId === t.id ? 'border-primary ring-2 ring-primary/30' : 'border-line')} title={t.name}>
                <div className="flex h-10 items-end gap-1 p-1.5" style={{ background: th.backgroundGradient ? `linear-gradient(135deg, ${th.backgroundGradient.from}, ${th.backgroundGradient.to})` : th.background }}>
                  {th.accents.map((a, i) => <span key={i} className="h-3 w-3 rounded-full" style={{ background: a }} />)}
                </div>
                <div className="truncate px-1.5 py-1 text-[10px]">{t.name}</div>
              </button>
            );
          })}
        </div>
      </Section>
      <Section title="Size">
        <select className="h-8 w-full rounded-md border border-line bg-panel px-2 text-xs" value={meta.sizePresetId ?? ''} onChange={(e) => request({ ...meta, sizePresetId: e.target.value })} aria-label="Canvas size">
          {!preset && <option value="">Custom — {scene.width}×{scene.height}</option>}
          {SIZE_PRESETS.map((s) => <option key={s.id} value={s.id}>{s.label} — {s.width}×{s.height}</option>)}
        </select>
      </Section>
      <Dialog open={!!pending} onOpenChange={(o) => !o && setPending(null)} title={isCarousel ? 'Re-layout all slides?' : 'Re-layout this design?'} description={isCarousel ? 'Every slide is rebuilt from the structured content. Manual edits on all slides are replaced; use Versions to go back.' : 'The design is rebuilt from the structured content. Manual canvas edits are replaced; you can undo with Ctrl+Z.'}
        footer={<><Button variant="outline" onClick={() => setPending(null)}>Cancel</Button><Button onClick={() => { relayout(pending!); setPending(null); }}>Re-layout</Button></>} />
    </div>
  );
}

/** Edits the structured content JSON and optionally re-lays out the design from it. */
export function ContentPanel({ brand, meta, setMeta }: { brand: Brand; meta: DesignMeta; setMeta: (m: DesignMeta) => void }) {
  const content = useEditor((s) => s.content)!;
  const scene = useEditor((s) => s.scene)!;
  const [text, setText] = useState(() => JSON.stringify(content, null, 2));
  const [issues, setIssues] = useState<Array<{ path: string; message: string }>>([]);
  const apply = (relayout: boolean) => {
    const r = parseContent(text);
    if (!r.ok) { setIssues(r.issues); return; }
    setIssues([]);
    useEditor.getState().setContent(r.content as Content);
    if (relayout) {
      const g = generateScene(r.content, { templateId: meta.templateId === 'custom' ? undefined : meta.templateId, themeId: meta.themeId, brand, width: scene.width, height: scene.height });
      useEditor.getState().replaceScene(g.scene);
      setMeta({ ...meta, templateId: g.templateId, themeId: g.themeId });
    }
    toast.success(relayout ? 'Content applied and design rebuilt' : 'Content saved');
  };
  return (
    <div className="flex h-full flex-col gap-2 p-3">
      <p className="text-[11px] text-muted">Structured content (schema v{content.schemaVersion}). Canvas text edits do not change this JSON; it drives re-layouts, captions and alt text.</p>
      <Textarea className="min-h-[360px] flex-1 font-mono text-[11px]" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} aria-label="Content JSON" />
      {issues.length > 0 && <div className="max-h-40 overflow-auto rounded-md border border-danger/40 bg-danger/5 p-2 text-[11px]" role="alert"><p className="mb-1 flex items-center gap-1 font-semibold text-danger"><AlertTriangle className="h-3.5 w-3.5" />Invalid content</p>{issues.map((i, k) => <p key={k} className="font-mono"><b>{i.path}</b>: {i.message}</p>)}</div>}
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={() => apply(false)}>Save content</Button>
        <Button size="sm" onClick={() => apply(true)}>Apply & re-layout</Button>
      </div>
      {content.sources?.length ? <div className="text-[11px]"><p className="font-semibold">Sources</p>{content.sources.map((s, i) => <p key={i} className="truncate"><Badge>{i + 1}</Badge> {s.title} — {s.url}</p>)}</div> : null}
    </div>
  );
}
