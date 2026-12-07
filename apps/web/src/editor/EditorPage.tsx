import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Undo2, Redo2, ZoomIn, ZoomOut, Maximize, Download, ShieldCheck, Cloud, CloudOff, Loader2, Shapes, Layers, Palette, FileJson, SlidersHorizontal, ListChecks, MessageSquareText, History } from 'lucide-react';
import { DEFAULT_BRAND, STATUS_LABELS, isBox, type ContentStatus } from '@studio/shared';
import { useProject, useBrands } from '@/lib/queries';
import { api } from '@/lib/api';
import { toast, errMsg } from '@/lib/toast';
import { cn } from '@/lib/utils';
import type { Project } from '@/lib/types';
import { Button, Spinner, Tip, Badge, Dialog, Select, EmptyState } from '@/components/ui';
import { useEditor } from './store';
import { Canvas } from './Canvas';
import { PropertiesPanel } from './Properties';
import { ElementsPanel, LayersPanel, DesignPanel, ContentPanel, type DesignMeta } from './LeftPanel';
import { CheckPanel, CaptionsPanel, VersionsPanel, useDesignIssues } from './RightPanels';
import { ExportDialog } from './ExportDialog';
import { SlideStrip } from './SlideStrip';
import { useSession } from '@/lib/queries';

type SaveState = 'saved' | 'saving' | 'unsaved' | 'error';
const LEFT_TABS = [['elements', 'Elements', Shapes], ['layers', 'Layers', Layers], ['design', 'Design', Palette], ['content', 'Content', FileJson]] as const;
const RIGHT_TABS = [['props', 'Properties', SlidersHorizontal], ['check', 'Check', ListChecks], ['captions', 'Captions', MessageSquareText], ['versions', 'Versions', History]] as const;
const MANUAL_STATUSES: ContentStatus[] = ['draft', 'generated', 'technical_review', 'design_review', 'archived'];

export default function EditorPage() {
  const { id } = useParams();
  const q = useProject(id);
  if (q.isLoading) return <div className="grid h-screen place-items-center"><Spinner /></div>;
  if (q.error || !q.data) return <div className="grid h-screen place-items-center"><EmptyState icon={CloudOff} title="Project not found" body={q.error ? errMsg(q.error) : undefined} action={<Link to="/library"><Button>Back to library</Button></Link>} /></div>;
  return <Editor key={q.data._id} project={q.data} />;
}

function Editor({ project: initial }: { project: Project }) {
  const qc = useQueryClient();
  const brands = useBrands();
  const brandDoc = brands.data?.brands.find((b) => b._id === initial.brandId) ?? brands.data?.brands.find((b) => b._id === brands.data?.activeBrandId);
  const brand = brandDoc ?? DEFAULT_BRAND;
  const [project, setProject] = useState(initial);
  const [meta, setMetaState] = useState<DesignMeta>({ templateId: initial.templateId, themeId: initial.themeId, sizePresetId: initial.sizePresetId });
  const scene = useEditor((s) => s.scene);
  const title = useEditor((s) => s.title);
  const rev = useEditor((s) => s.rev);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const [save, setSave] = useState<SaveState>('saved');
  const [zoom, setZoom] = useState(0.5);
  const [left, setLeft] = useState<string>('elements');
  const [right, setRight] = useState<string>('props');
  const [exportOpen, setExportOpen] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const metaRev = useRef(0);
  const savedRev = useRef(0);
  const inflight = useRef<Promise<void> | null>(null);
  const issues = useDesignIssues();
  const session = useSession();
  const maxSlides = session.data?.workspace?.limits.carouselSlides ?? 20;

  useEffect(() => { useEditor.getState().load(initial.scene, initial.content, initial.title, initial.slides); }, [initial]);
  const setMeta = (m: DesignMeta) => { metaRev.current++; setMetaState(m); useEditor.setState((s) => ({ rev: s.rev + 1 })); };

  const fit = useCallback(() => {
    const vp = viewport.current, sc = useEditor.getState().scene;
    if (!vp || !sc) return;
    setZoom(Math.max(0.1, Math.min((vp.clientWidth - 160) / sc.width, (vp.clientHeight - 160) / sc.height, 2)));
  }, []);
  useEffect(() => { const t = setTimeout(fit, 0); return () => clearTimeout(t); }, [fit, scene?.width, scene?.height]);

  // ---- Autosave ----
  const persist = useCallback(async () => {
    const st = useEditor.getState();
    if (!st.scene || !st.content) return;
    const target = st.rev;
    setSave('saving');
    try {
      const all = st.allSlides();
      const r = await api.put<{ project: Project }>(`/api/projects/${initial._id}`, { scene: all[0], slides: all.slice(1), content: st.content, title: st.title.trim() || st.content.title, ...metaRef.current });
      savedRev.current = target;
      setProject((p) => {
        if (p.status === 'approved' && r.project.status !== 'approved') toast.info('Moved back to Design Review', 'Approved content was edited, so it needs approval again.');
        return { ...p, ...r.project, scene: p.scene, slides: p.slides, content: p.content };
      });
      setSave(useEditor.getState().rev === target ? 'saved' : 'unsaved');
      qc.invalidateQueries({ queryKey: ['projects'] });
    } catch (e) { setSave('error'); toast.error('Autosave failed', errMsg(e)); }
  }, [initial._id, qc]);
  const metaRef = useRef(meta);
  metaRef.current = meta;

  useEffect(() => {
    if (rev === 0 || rev === savedRev.current) return;
    setSave('unsaved');
    const t = setTimeout(() => { inflight.current = persist().finally(() => { inflight.current = null; }); }, 1200);
    return () => clearTimeout(t);
  }, [rev, persist]);

  const flush = useCallback(async () => {
    if (inflight.current) await inflight.current;
    if (useEditor.getState().rev !== savedRev.current) await persist();
  }, [persist]);

  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (useEditor.getState().rev !== savedRev.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, []);

  // ---- Keyboard shortcuts ----
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input,textarea,select,[contenteditable],[role="dialog"]')) return;
      const st = useEditor.getState();
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) st.redo(); else st.undo(); return; }
      if (mod && k === 'y') { e.preventDefault(); st.redo(); return; }
      if (mod && k === 's') { e.preventDefault(); flush().then(() => toast.success('Saved')); return; }
      if (mod && k === 'c') { st.copy(); return; }
      if (mod && k === 'v') { e.preventDefault(); st.paste(); return; }
      if (mod && k === 'd') { e.preventDefault(); st.duplicateSelected(); return; }
      if (mod && k === 'a') { e.preventDefault(); st.select(st.scene?.elements.filter((x) => !x.locked && !x.hidden).map((x) => x.id) ?? []); return; }
      if (mod && (k === '=' || k === '+')) { e.preventDefault(); setZoom((z) => Math.min(4, z * 1.2)); return; }
      if (mod && k === '-') { e.preventDefault(); setZoom((z) => Math.max(0.1, z / 1.2)); return; }
      if (mod && k === '0') { e.preventDefault(); fit(); return; }
      if (k === 'delete' || k === 'backspace') { e.preventDefault(); st.deleteSelected(); return; }
      if (k === 'escape') { st.select([]); return; }
      if (k === 'enter' && st.selected.length === 1) { const el = st.scene?.elements.find((x) => x.id === st.selected[0]); if (el?.type === 'text') { e.preventDefault(); st.setEditingText(el.id); } return; }
      if (e.key.startsWith('Arrow') && st.selected.length) {
        e.preventDefault();
        const d = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0, dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
        st.update((s) => s.elements.forEach((el) => {
          if (!st.selected.includes(el.id) || el.locked) return;
          if (isBox(el)) { el.x += dx; el.y += dy; }
          else { if ('x' in el.from) el.from = { x: el.from.x + dx, y: el.from.y + dy }; if ('x' in el.to) el.to = { x: el.to.x + dx, y: el.to.y + dy }; }
        }), 'nudge');
        return;
      }
      if (!mod && st.selected.length && k === ']') st.reorder(e.shiftKey ? 'top' : 'up');
      if (!mod && st.selected.length && k === '[') st.reorder(e.shiftKey ? 'bottom' : 'down');
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [flush, fit]);

  async function setStatus(status: ContentStatus) {
    try { await flush(); const r = await api.put<{ project: Project }>(`/api/projects/${initial._id}`, { status }); setProject((p) => ({ ...p, status: r.project.status, approvedAt: r.project.approvedAt })); qc.invalidateQueries({ queryKey: ['projects'] }); toast.success(`Status: ${STATUS_LABELS[status]}`); }
    catch (e) { toast.error('Could not change status', errMsg(e)); }
  }

  if (!scene) return <div className="grid h-screen place-items-center"><Spinner /></div>;
  const errors = issues.filter((i) => i.level === 'error').length, warnings = issues.filter((i) => i.level === 'warning').length;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-bg text-fg">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-panel px-3">
        <Tip label="Back to library"><Link to="/library" aria-label="Back to library" className="grid h-8 w-8 place-items-center rounded-md hover:bg-panel2"><ArrowLeft className="h-4 w-4" /></Link></Tip>
        <input value={title} onChange={(e) => useEditor.getState().setTitle(e.target.value)} maxLength={160} aria-label="Project title" className="h-8 min-w-0 max-w-md flex-1 truncate rounded-md bg-transparent px-2 text-sm font-semibold hover:bg-panel2 focus:bg-panel2 focus:outline-none" />
        {project.sample && <Badge tone="warn">Sample</Badge>}
        <Select aria-label="Status" className="h-8 w-40 text-xs" value={project.status} onChange={(e) => setStatus(e.target.value as ContentStatus)}>
          {[...new Set([project.status, ...MANUAL_STATUSES])].map((s) => <option key={s} value={s} disabled={!MANUAL_STATUSES.includes(s)}>{STATUS_LABELS[s]}</option>)}
        </Select>
        <span className="flex items-center gap-1 text-xs text-muted" aria-live="polite">
          {save === 'saving' && <><Loader2 className="h-3.5 w-3.5 animate-spin" />Saving…</>}
          {save === 'saved' && <><Cloud className="h-3.5 w-3.5" />Saved</>}
          {save === 'unsaved' && <><Cloud className="h-3.5 w-3.5" />Unsaved changes</>}
          {save === 'error' && <button onClick={() => persist()} className="flex items-center gap-1 text-danger"><CloudOff className="h-3.5 w-3.5" />Save failed — retry</button>}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <Tip label="Undo (Ctrl+Z)"><Button size="icon" variant="ghost" aria-label="Undo" disabled={!canUndo} onClick={() => useEditor.getState().undo()}><Undo2 className="h-4 w-4" /></Button></Tip>
          <Tip label="Redo (Ctrl+Shift+Z)"><Button size="icon" variant="ghost" aria-label="Redo" disabled={!canRedo} onClick={() => useEditor.getState().redo()}><Redo2 className="h-4 w-4" /></Button></Tip>
          <span className="mx-1 h-6 w-px bg-line" />
          <Tip label="Zoom out"><Button size="icon" variant="ghost" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.1, z / 1.2))}><ZoomOut className="h-4 w-4" /></Button></Tip>
          <button className="w-12 text-center text-xs tabular-nums text-muted hover:text-fg" onClick={() => setZoom(1)} title="Reset to 100%">{Math.round(zoom * 100)}%</button>
          <Tip label="Zoom in"><Button size="icon" variant="ghost" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(4, z * 1.2))}><ZoomIn className="h-4 w-4" /></Button></Tip>
          <Tip label="Fit to screen (Ctrl+0)"><Button size="icon" variant="ghost" aria-label="Fit to screen" onClick={fit}><Maximize className="h-4 w-4" /></Button></Tip>
          <span className="mx-1 h-6 w-px bg-line" />
          <Button variant={project.status === 'approved' ? 'subtle' : 'success'} size="sm" onClick={() => setApproveOpen(true)} disabled={project.status === 'approved'}><ShieldCheck className="h-4 w-4" />{project.status === 'approved' ? 'Approved' : 'Approve'}</Button>
          <Button size="sm" onClick={() => setExportOpen(true)}><Download className="h-4 w-4" />Export</Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-72 shrink-0 flex-col border-r border-line bg-panel">
          <nav className="grid grid-cols-4 border-b border-line" aria-label="Editor tools">
            {LEFT_TABS.map(([k, label, I]) => <button key={k} onClick={() => setLeft(k)} className={cn('flex flex-col items-center gap-1 py-2 text-[10px]', left === k ? 'text-primary' : 'text-muted hover:text-fg')} aria-pressed={left === k}><I className="h-4 w-4" />{label}</button>)}
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {left === 'elements' && <ElementsPanel brand={brand} />}
            {left === 'layers' && <LayersPanel />}
            {left === 'design' && <DesignPanel brand={brand} meta={meta} setMeta={setMeta} />}
            {left === 'content' && <ContentPanel brand={brand} meta={meta} setMeta={setMeta} />}
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
        <main ref={viewport} className="checker relative min-h-0 min-w-0 flex-1 overflow-auto" onPointerDown={(e) => { if (e.target === e.currentTarget) useEditor.getState().select([]); }}>
          <div className="flex min-h-full min-w-full items-center justify-center"><Canvas zoom={zoom} onZoom={setZoom} viewportRef={viewport} /></div>
        </main>
        <SlideStrip maxSlides={maxSlides} />
        </div>

        <aside className="flex w-80 shrink-0 flex-col border-l border-line bg-panel">
          <nav className="grid grid-cols-4 border-b border-line" aria-label="Inspector">
            {RIGHT_TABS.map(([k, label, I]) => (
              <button key={k} onClick={() => setRight(k)} className={cn('relative flex flex-col items-center gap-1 py-2 text-[10px]', right === k ? 'text-primary' : 'text-muted hover:text-fg')} aria-pressed={right === k}>
                <I className="h-4 w-4" />{label}
                {k === 'check' && (errors + warnings) > 0 && <span className={cn('absolute right-4 top-1 rounded-full px-1 text-[9px] text-white', errors ? 'bg-danger' : 'bg-warn')}>{errors + warnings}</span>}
              </button>
            ))}
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {right === 'props' && <PropertiesPanel />}
            {right === 'check' && <CheckPanel />}
            {right === 'captions' && <CaptionsPanel website={brand.website} />}
            {right === 'versions' && <VersionsPanel projectId={initial._id} flush={flush} onRestored={(p) => { useEditor.getState().load(p.scene, p.content, p.title, p.slides); savedRev.current = 0; setProject(p); setMetaState({ templateId: p.templateId, themeId: p.themeId, sizePresetId: p.sizePresetId }); }} />}
          </div>
        </aside>
      </div>

      {exportOpen && <ExportDialog open={exportOpen} onOpenChange={setExportOpen} scene={scene} slides={useEditor.getState().allSlides()} content={useEditor.getState().content!} title={title} approved={project.status === 'approved'} watermark={!!session.data?.workspace?.limits.watermark} />}
      <ApproveDialog open={approveOpen} onOpenChange={setApproveOpen} project={project} errors={errors} warnings={warnings} flush={flush} onApproved={(p) => { setProject((x) => ({ ...x, status: p.status, approvedAt: p.approvedAt, sample: p.sample })); qc.invalidateQueries({ queryKey: ['projects'] }); qc.invalidateQueries({ queryKey: ['dashboard'] }); }} />
    </div>
  );
}

function ApproveDialog({ open, onOpenChange, project, errors, warnings, flush, onApproved }: { open: boolean; onOpenChange: (o: boolean) => void; project: Project; errors: number; warnings: number; flush: () => Promise<void>; onApproved: (p: Project) => void }) {
  const content = useEditor((s) => s.content);
  const [ack, setAck] = useState(false);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const flags = content?.validationWarnings ?? [];
  async function approve() {
    setBusy(true);
    try {
      await flush();
      const r = await api.post<{ project: Project }>(`/api/projects/${project._id}/approve`, { acknowledgeWarnings: ack });
      onApproved(r.project); toast.success('Approved', 'Ready to export and publish.'); onOpenChange(false);
    } catch (e) { toast.error('Approval failed', errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Approve content" description="Approval records that a human reviewed the technical accuracy and design. Editing afterwards sends it back to review."
      footer={<><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button variant="success" onClick={approve} loading={busy} disabled={!checked || (flags.length > 0 && !ack)}><ShieldCheck className="h-4 w-4" />Approve</Button></>}>
      <div className="space-y-3 text-sm">
        {project.sample && <p className="rounded-lg border border-warn/40 bg-warn/5 p-2 text-xs">This is <b>sample content</b>. Approving it removes the sample label, so check every statement first.</p>}
        <p className="text-xs">Design check: <b className={errors ? 'text-danger' : 'text-success'}>{errors} errors</b>, <b className={warnings ? 'text-warn' : ''}>{warnings} warnings</b>.</p>
        {flags.length > 0 && (
          <div className="rounded-lg border border-warn/40 bg-warn/5 p-3 text-xs">
            <p className="mb-1 font-semibold">Flagged for fact-checking</p>
            <ul className="mb-2 list-disc space-y-0.5 pl-4">{flags.map((f, i) => <li key={i}>{f}</li>)}</ul>
            <label className="flex items-center gap-2"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />I verified these points</label>
          </div>
        )}
        <label className="flex items-start gap-2 text-xs"><input type="checkbox" className="mt-0.5" checked={checked} onChange={(e) => setChecked(e.target.checked)} />I reviewed the content for technical accuracy, readability and brand consistency.</label>
      </div>
    </Dialog>
  );
}
