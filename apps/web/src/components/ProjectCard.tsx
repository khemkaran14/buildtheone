import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import { STATUS_LABELS } from '@studio/shared';
import type { ProjectSummary } from '@/lib/types';
import { Badge } from './ui';
import { timeAgo } from '@/lib/utils';

export const statusTone = (s: string) => (s === 'approved' || s === 'published' ? 'success' : s === 'scheduled' ? 'primary' : s.includes('review') ? 'warn' : s === 'archived' ? 'default' : 'accent') as 'success' | 'primary' | 'warn' | 'default' | 'accent';

export function ProjectThumb({ id, width, height }: { id: string; width: number; height: number }) {
  // Thumbnails are rendered from the stored scene on demand (see Library for the batched version).
  return <div className="w-full bg-panel2" style={{ aspectRatio: `${width}/${height}` }} data-project={id} />;
}

export function ProjectCard({ p, children, actions }: { p: ProjectSummary; children?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="group overflow-hidden rounded-2xl border border-line bg-panel transition hover:border-primary/40 hover:shadow-lg">
      <Link to={`/studio/${p._id}`} className="block bg-panel2/60 p-3">{children}</Link>
      <div className="space-y-2 p-3">
        <div className="flex items-start gap-2">
          <Link to={`/studio/${p._id}`} className="line-clamp-2 flex-1 text-sm font-semibold hover:text-primary">{p.title}</Link>
          {p.favorite && <Star className="h-4 w-4 shrink-0 fill-accent text-accent" />}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={statusTone(p.status)}>{STATUS_LABELS[p.status]}</Badge>
          {p.sample && <Badge tone="warn">Sample · unreviewed</Badge>}
          <Badge>{p.platform}</Badge>
          <span className="ml-auto text-[11px] text-muted">{timeAgo(p.updatedAt)}</span>
        </div>
        {actions}
      </div>
    </div>
  );
}
