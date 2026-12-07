import { useNavigate } from 'react-router-dom';
import { PenTool, Plus, FilePlus2 } from 'lucide-react';
import { useProjects } from '@/lib/queries';
import { Button, PageHeader, EmptyState } from '@/components/ui';
import { ProjectCard } from '@/components/ProjectCard';
import { ScenePreview } from '@/components/ScenePreview';
import { api } from '@/lib/api';
import { toast, errMsg } from '@/lib/toast';
import type { Project, ProjectSummary } from '@/lib/types';
import type { Scene } from '@studio/shared';

export function StudioHomePage() {
  const nav = useNavigate();
  const q = useProjects({ withScene: '1', limit: '12', sort: 'updated' });
  async function blank() {
    try {
      const r = await api.post<{ project: Project }>('/api/projects', {
        content: { schemaVersion: '1.0', topic: 'Untitled design', title: 'Untitled design', keyTakeaways: [], hashtags: [] },
        scene: { version: 1, width: 1080, height: 1350, background: { color: '#FFFFFF', pattern: 'none' }, elements: [] },
        templateId: 'custom', themeId: 'clean-white', sizePresetId: 'li-portrait', generationSource: 'blank',
      });
      nav(`/studio/${r.project._id}`);
    } catch (e) { toast.error('Could not create design', errMsg(e)); }
  }
  const items = (q.data?.items ?? []) as Array<ProjectSummary & { scene?: Scene }>;
  return (
    <div className="mx-auto max-w-7xl p-6 lg:p-8">
      <PageHeader title="Infographic Studio" description="Open a recent design or start a new one."
        actions={<><Button variant="outline" onClick={blank}><FilePlus2 className="h-4 w-4" />Blank canvas</Button><Button onClick={() => nav('/create')}><Plus className="h-4 w-4" />New from topic</Button></>} />
      {items.length === 0 && !q.isLoading ? <EmptyState icon={PenTool} title="No designs yet" action={<Button onClick={() => nav('/create')}>Create content</Button>} /> : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {items.map((p) => <ProjectCard key={p._id} p={p}>{p.scene && <ScenePreview scene={p.scene} className="rounded-lg shadow" />}</ProjectCard>)}
        </div>
      )}
    </div>
  );
}
