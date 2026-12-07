import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GalleryHorizontal, Plus, Layers } from 'lucide-react';
import type { Scene } from '@studio/shared';
import { useProjects, useSession } from '@/lib/queries';
import { api } from '@/lib/api';
import { Button, PageHeader, EmptyState, Card, Badge } from '@/components/ui';
import { ProjectCard } from '@/components/ProjectCard';
import { ScenePreview } from '@/components/ScenePreview';
import { toast, errMsg } from '@/lib/toast';
import type { Project, ProjectSummary } from '@/lib/types';

/** Multi-slide carousels: create from a topic, or turn an existing single design into slides. */
export function CarouselsPage() {
  const nav = useNavigate();
  const s = useSession();
  const max = s.data?.workspace?.limits.carouselSlides ?? 20;
  const carousels = useProjects({ templateId: 'carousel', withScene: '1', limit: '24', sort: 'updated' });
  const singles = useProjects({ notTemplateId: 'carousel', limit: '8', sort: 'updated' });
  const [busy, setBusy] = useState('');
  async function convert(id: string) {
    setBusy(id);
    try {
      const { project: p } = await api.get<{ project: Project }>(`/api/projects/${id}`);
      const r = await api.post<{ project: Project }>('/api/projects', { content: p.content, carousel: true, title: `${p.title} (carousel)`, themeId: p.themeId, platform: p.platform, sizePresetId: p.sizePresetId, brandId: p.brandId, generationSource: p.generationSource });
      toast.success('Carousel created', 'The original design is unchanged.');
      nav(`/studio/${r.project._id}`);
    } catch (e) { toast.error('Could not create carousel', errMsg(e)); } finally { setBusy(''); }
  }
  const items = (carousels.data?.items ?? []) as Array<ProjectSummary & { scene?: Scene }>;
  return (
    <div className="mx-auto max-w-7xl space-y-8 p-6 lg:p-8">
      <PageHeader title="Carousel Studio" description={`Multi-slide posts: a cover, one slide per section and a closing slide. Export as a PDF document or a ZIP of PNGs.${max < 100 ? ` Up to ${max} slides on your plan.` : ''}`}
        actions={<Button onClick={() => nav('/create?format=carousel')}><Plus className="h-4 w-4" />New carousel</Button>} />
      {items.length === 0 && !carousels.isLoading ? (
        <EmptyState icon={GalleryHorizontal} title="No carousels yet" body="Create one from a topic, or turn one of your designs below into slides." />
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {items.map((p) => (
            <ProjectCard key={p._id} p={p}>
              <div className="relative">{p.scene && <ScenePreview scene={p.scene} className="rounded-lg shadow" />}<Badge className="absolute right-2 top-2 bg-black/70 text-white"><Layers className="mr-1 inline h-3 w-3" />{p.slideCount}</Badge></div>
            </ProjectCard>
          ))}
        </div>
      )}
      {(singles.data?.items.length ?? 0) > 0 && (
        <div>
          <h2 className="mb-3 font-semibold">Turn a design into a carousel</h2>
          <Card className="divide-y divide-line">
            {singles.data!.items.map((p) => (
              <div key={p._id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{p.title}</div><div className="text-xs text-muted">{p.templateId} · {p.platform}</div></div>
                <Button size="sm" variant="outline" loading={busy === p._id} onClick={() => convert(p._id)}>Make carousel</Button>
              </div>
            ))}
          </Card>
        </div>
      )}
    </div>
  );
}
