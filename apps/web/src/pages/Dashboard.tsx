import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileImage, PenLine, CheckCircle2, CalendarClock, Send, Sparkles, Network, GalleryHorizontal, MessageCircleQuestion, Layers, CalendarDays, Wand2, BarChart3, Bot, LayoutTemplate } from 'lucide-react';
import { STATUS_LABELS, getTemplate, type ContentStatus } from '@studio/shared';
import { api } from '@/lib/api';
import { useMe } from '@/lib/queries';
import { Card, Badge, Button, EmptyState } from '@/components/ui';
import { statusTone } from '@/components/ProjectCard';
import { timeAgo } from '@/lib/utils';

interface Dash {
  totals: { assets: number; samples: number; thisMonth: number; drafts: number; approved: number; scheduled: number; published: number };
  byStatus: Record<string, number>; byCategory: Record<string, number>; byPlatform: Record<string, number>;
  topTemplates: { id: string; count: number }[]; trend: { day: string; count: number }[];
  recent: { _id: string; title: string; status: ContentStatus; platform: string; category?: string; updatedAt: string; sample: boolean }[];
  ai: { requestsThisMonth: number; costThisMonthUsd: number; failures: number };
}

function Stat({ icon: Icon, label, value, tone }: { icon: React.ComponentType<{ className?: string }>; label: string; value: number | string; tone: string }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-3">
        <div className={`grid h-10 w-10 place-items-center rounded-xl ${tone}`}><Icon className="h-5 w-5" /></div>
        <div><div className="text-2xl font-bold leading-none">{value}</div><div className="mt-1 text-xs text-muted">{label}</div></div>
      </div>
    </Card>
  );
}

function Bars({ data }: { data: Record<string, number> }) {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const max = Math.max(1, ...entries.map((e) => e[1]));
  if (!entries.length) return <p className="text-sm text-muted">No data yet.</p>;
  return (
    <div className="space-y-2.5">
      {entries.map(([k, v]) => (
        <div key={k}>
          <div className="mb-1 flex justify-between text-xs"><span className="truncate">{k}</span><span className="text-muted">{v}</span></div>
          <div className="h-2 rounded-full bg-panel2"><div className="h-2 rounded-full bg-primary" style={{ width: `${(v / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  );
}

export function DashboardPage() {
  const me = useMe();
  const nav = useNavigate();
  const q = useQuery({ queryKey: ['dashboard'], queryFn: () => api.get<Dash>('/api/dashboard') });
  const d = q.data;
  const quick = [
    { label: 'Create Infographic', icon: Sparkles, to: '/create', tone: 'from-primary to-[#7C3AED]' },
    { label: 'Generate Architecture Diagram', icon: Network, to: '/create?type=architecture', tone: 'from-[#0EA5E9] to-primary' },
    { label: 'Interview Question', icon: MessageCircleQuestion, to: '/create?type=interview-qa', tone: 'from-success to-[#0D9488]' },
    { label: 'Browse Templates', icon: LayoutTemplate, to: '/templates', tone: 'from-accent to-[#E11D48]' },
  ];
  const later = [
    { label: 'Create Carousel', icon: GalleryHorizontal, phase: 2 },
    { label: 'Generate 10 Posts', icon: Layers, phase: 3 },
    { label: "Generate Today's Content", icon: Wand2, phase: 3 },
    { label: 'Open Content Calendar', icon: CalendarDays, phase: 4 },
  ];
  const maxTrend = Math.max(1, ...(d?.trend.map((t) => t.count) ?? [1]));
  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6 lg:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Welcome back, {me.data?.name?.split(' ')[0]}</h1>
          <p className="mt-1 text-sm text-muted">Create accurate, on-brand technical content for LinkedIn, Instagram, X and more.</p>
        </div>
        <Button variant="accent" size="lg" onClick={() => nav('/create')}><Wand2 className="h-4 w-4" />Create content</Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {quick.map((a) => (
          <Link key={a.label} to={a.to} className="group relative overflow-hidden rounded-2xl border border-line bg-panel p-4 transition hover:border-primary/50">
            <div className={`mb-3 grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br ${a.tone} text-white shadow-lg`}><a.icon className="h-5 w-5" /></div>
            <div className="text-sm font-semibold">{a.label}</div>
            <div className="text-xs text-muted group-hover:text-primary">Start →</div>
          </Link>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {later.map((a) => <Badge key={a.label} className="py-1"><a.icon className="h-3 w-3" />{a.label} · Phase {a.phase}</Badge>)}
      </div>

      {q.isLoading ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton h-[74px]" />)}</div>
      ) : d && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat icon={FileImage} label="Total content assets" value={d.totals.assets} tone="bg-primary/15 text-primary" />
            <Stat icon={PenLine} label="Drafts & generated" value={d.totals.drafts} tone="bg-accent/15 text-accent" />
            <Stat icon={CheckCircle2} label="Approved" value={d.totals.approved} tone="bg-success/15 text-success" />
            <Stat icon={CalendarClock} label="Scheduled" value={d.totals.scheduled} tone="bg-[#7C3AED]/15 text-[#A78BFA]" />
            <Stat icon={Send} label="Published" value={d.totals.published} tone="bg-panel2 text-muted" />
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="p-5 lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-semibold">Recent projects</h2>
                <Link to="/library" className="text-xs text-primary">View library</Link>
              </div>
              {d.recent.length === 0 ? <EmptyState icon={FileImage} title="No content yet" body="Create your first infographic with the wizard." action={<Link to="/create"><Button>Create content</Button></Link>} /> : (
                <div className="divide-y divide-line">
                  {d.recent.map((p) => (
                    <Link key={p._id} to={`/studio/${p._id}`} className="flex items-center gap-3 py-2.5 hover:text-primary">
                      <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{p.title}</div><div className="text-xs text-muted">{p.category ?? 'Uncategorised'} · {p.platform}</div></div>
                      {p.sample && <Badge tone="warn">Sample</Badge>}
                      <Badge tone={statusTone(p.status)}>{STATUS_LABELS[p.status]}</Badge>
                      <span className="w-16 text-right text-xs text-muted">{timeAgo(p.updatedAt)}</span>
                    </Link>
                  ))}
                </div>
              )}
            </Card>
            <Card className="p-5">
              <h2 className="mb-1 font-semibold">Production (last 14 days)</h2>
              <p className="mb-4 text-xs text-muted">{d.totals.thisMonth} assets created this month (samples excluded)</p>
              <div className="flex h-28 items-end gap-1">
                {d.trend.map((t) => <div key={t.day} title={`${t.day}: ${t.count}`} className="flex-1 rounded-t bg-primary/80" style={{ height: `${Math.max(4, (t.count / maxTrend) * 100)}%`, opacity: t.count ? 1 : 0.25 }} />)}
              </div>
              <div className="mt-5 border-t border-line pt-4">
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Bot className="h-4 w-4" />AI usage this month</h3>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div><div className="text-lg font-bold">{d.ai.requestsThisMonth}</div><div className="text-[11px] text-muted">requests</div></div>
                  <div><div className="text-lg font-bold">${d.ai.costThisMonthUsd.toFixed(2)}</div><div className="text-[11px] text-muted">est. cost</div></div>
                  <div><div className="text-lg font-bold">{d.ai.failures}</div><div className="text-[11px] text-muted">failures</div></div>
                </div>
              </div>
            </Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-4">
            <Card className="p-5"><h2 className="mb-4 font-semibold">By category</h2><Bars data={d.byCategory} /></Card>
            <Card className="p-5"><h2 className="mb-4 font-semibold">By platform</h2><Bars data={d.byPlatform} /></Card>
            <Card className="p-5"><h2 className="mb-4 font-semibold">Most-used templates</h2><Bars data={Object.fromEntries(d.topTemplates.map((t) => [getTemplate(t.id)?.name ?? t.id, t.count]))} /></Card>
            <Card className="p-5">
              <h2 className="mb-2 flex items-center gap-2 font-semibold"><BarChart3 className="h-4 w-4" />Content performance</h2>
              <p className="text-sm text-muted">No analytics source is connected, so no engagement or traffic numbers are shown. Analytics import and GA4 integration arrive in Phase 4.</p>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
