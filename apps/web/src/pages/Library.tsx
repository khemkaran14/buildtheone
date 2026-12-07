import { useState, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Library, Star, Copy, Trash2, Download, Upload, ChevronLeft, ChevronRight } from 'lucide-react';
import { CATEGORIES, CONTENT_STATUSES, PLATFORMS, STATUS_LABELS, ContentSchema, SceneSchema, type Scene } from '@studio/shared';
import { useProjects, useInvalidate } from '@/lib/queries';
import { api } from '@/lib/api';
import { Button, Input, Select, EmptyState, PageHeader, Dialog, Tip } from '@/components/ui';
import { ProjectCard } from '@/components/ProjectCard';
import { ScenePreview } from '@/components/ScenePreview';
import { toast, errMsg } from '@/lib/toast';
import { download, slugify } from '@/lib/utils';
import type { Project, ProjectSummary } from '@/lib/types';

export function LibraryPage() {
  const [sp, setSp] = useSearchParams();
  const nav = useNavigate();
  const inv = useInvalidate();
  const params = { q: sp.get('q') ?? undefined, status: sp.get('status') ?? undefined, category: sp.get('category') ?? undefined, platform: sp.get('platform') ?? undefined, favorite: sp.get('favorite') ?? undefined, sort: sp.get('sort') ?? undefined, page: sp.get('page') ?? '1', withScene: '1', limit: '24' };
  const q = useProjects(params);
  const set = (k: string, v?: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); setSp(n); };
  const [confirmDelete, setConfirmDelete] = useState<ProjectSummary | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function act(fn: () => Promise<unknown>, msg: string) {
    try { await fn(); toast.success(msg); inv('projects', 'dashboard'); } catch (e) { toast.error('Action failed', errMsg(e)); }
  }
  async function exportJson(id: string) {
    const { project } = await api.get<{ project: Project }>(`/api/projects/${id}`);
    const { _id, ...rest } = project;
    download(new Blob([JSON.stringify({ format: 'aiinterviewstack-studio-project', version: 1, project: rest }, null, 2)], { type: 'application/json' }), `${slugify(project.title)}.studio.json`);
  }
  async function importJson(file: File) {
    try {
      if (file.size > 10_000_000) throw new Error('File is larger than 10 MB');
      const data = JSON.parse(await file.text());
      const p = data?.project ?? data;
      const content = ContentSchema.parse(p.content);
      const scene: Scene | undefined = p.scene ? SceneSchema.parse(p.scene) : undefined;
      const r = await api.post<{ project: Project }>('/api/projects', { content, scene, templateId: p.templateId, themeId: p.themeId, platform: p.platform ?? 'LinkedIn', sizePresetId: p.sizePresetId, tags: p.tags ?? [], generationSource: 'manual-import' });
      toast.success('Project imported');
      nav(`/studio/${r.project._id}`);
    } catch (e) { toast.error('Import failed', errMsg(e)); }
  }

  const items = (q.data?.items ?? []) as Array<ProjectSummary & { scene?: Scene }>;
  return (
    <div className="mx-auto max-w-7xl p-6 lg:p-8">
      <PageHeader title="Content Library" description="Every project stays editable. Exports are generated from the project, never stored as the source of truth."
        actions={<><input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f); e.target.value = ''; }} /><Button variant="outline" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" />Import project JSON</Button></>} />
      <div className="mb-5 flex flex-wrap gap-2">
        <Input className="w-64" placeholder="Search…" defaultValue={params.q} onKeyDown={(e) => { if (e.key === 'Enter') set('q', (e.target as HTMLInputElement).value || undefined); }} aria-label="Search library" />
        <Select className="w-44" value={params.status ?? ''} onChange={(e) => set('status', e.target.value || undefined)} aria-label="Status"><option value="">All statuses</option>{CONTENT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}</Select>
        <Select className="w-52" value={params.category ?? ''} onChange={(e) => set('category', e.target.value || undefined)} aria-label="Category"><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select>
        <Select className="w-40" value={params.platform ?? ''} onChange={(e) => set('platform', e.target.value || undefined)} aria-label="Platform"><option value="">All platforms</option>{PLATFORMS.map((c) => <option key={c}>{c}</option>)}</Select>
        <Select className="w-40" value={params.sort ?? 'updated'} onChange={(e) => set('sort', e.target.value)} aria-label="Sort"><option value="updated">Recently edited</option><option value="created">Newest</option><option value="title">Title A–Z</option></Select>
        <Button variant={params.favorite ? 'default' : 'outline'} onClick={() => set('favorite', params.favorite ? undefined : 'true')}><Star className="h-4 w-4" />Favorites</Button>
      </div>
      {q.isLoading ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton h-80" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState icon={Library} title="Nothing here yet" body={params.q ? `No results for "${params.q}".` : 'Create content with the wizard or import a project file.'} action={<Button onClick={() => nav('/create')}>Create content</Button>} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {items.map((p) => (
              <ProjectCard key={p._id} p={p} actions={
                <div className="flex gap-1 border-t border-line pt-2">
                  <Tip label={p.favorite ? 'Unfavorite' : 'Favorite'}><Button size="iconSm" variant="ghost" aria-label="Favorite" onClick={() => act(() => api.put(`/api/projects/${p._id}`, { favorite: !p.favorite }), p.favorite ? 'Removed from favorites' : 'Added to favorites')}><Star className={p.favorite ? 'h-4 w-4 fill-accent text-accent' : 'h-4 w-4'} /></Button></Tip>
                  <Tip label="Duplicate"><Button size="iconSm" variant="ghost" aria-label="Duplicate" onClick={() => act(() => api.post(`/api/projects/${p._id}/duplicate`), 'Duplicated')}><Copy className="h-4 w-4" /></Button></Tip>
                  <Tip label="Export editable JSON"><Button size="iconSm" variant="ghost" aria-label="Export JSON" onClick={() => exportJson(p._id).catch((e) => toast.error('Export failed', errMsg(e)))}><Download className="h-4 w-4" /></Button></Tip>
                  <Tip label="Delete"><Button size="iconSm" variant="ghost" className="ml-auto text-danger" aria-label="Delete" onClick={() => setConfirmDelete(p)}><Trash2 className="h-4 w-4" /></Button></Tip>
                </div>
              }>{p.scene && <ScenePreview scene={p.scene} className="rounded-lg shadow" />}</ProjectCard>
            ))}
          </div>
          {(q.data?.pages ?? 1) > 1 && (
            <div className="mt-6 flex items-center justify-center gap-3 text-sm">
              <Button variant="outline" size="sm" disabled={q.data!.page <= 1} onClick={() => set('page', String(q.data!.page - 1))}><ChevronLeft className="h-4 w-4" /></Button>
              Page {q.data!.page} of {q.data!.pages}
              <Button variant="outline" size="sm" disabled={q.data!.page >= q.data!.pages} onClick={() => set('page', String(q.data!.page + 1))}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          )}
        </>
      )}
      <Dialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)} title="Delete project?" description={confirmDelete?.title}
        footer={<><Button variant="outline" onClick={() => setConfirmDelete(null)}>Cancel</Button><Button variant="danger" onClick={() => { const p = confirmDelete!; setConfirmDelete(null); void act(() => api.del(`/api/projects/${p._id}`), 'Project deleted'); }}>Delete</Button></>}>
        <p className="text-sm text-muted">The project is removed from your library. Version history is retained on the server for recovery by an administrator.</p>
      </Dialog>
    </div>
  );
}
