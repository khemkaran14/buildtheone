import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CalendarDays, ChevronLeft, ChevronRight, ExternalLink, Link2, Rss } from 'lucide-react';
import { PLATFORMS as SHARED_PLATFORMS } from '@studio/shared';
import { api } from '@/lib/api';
import { useCan } from '@/lib/queries';
import { Button, Card, Dialog, Field, Input, Select, PageHeader, Badge, EmptyState } from '@/components/ui';
import { toast, errMsg } from '@/lib/toast';
import { cn } from '@/lib/utils';

interface Item { id: string; title: string; status: string; platform: string; approved: boolean; schedule: { at: string; platform: string; note?: string } | null; publishedUrl: string | null; publishedAt: string | null; needsReapproval: boolean }
const PLATFORMS: string[] = [...SHARED_PLATFORMS, 'Threads', 'Blog', 'Other'];
const pad = (n: number) => String(n).padStart(2, '0');
const localInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/**
 * Plans when approved content goes out. Posting itself happens on each platform; this page records the plan,
 * offers a calendar feed, and marks a post as published only when someone pastes its live link.
 */
export function CalendarPage() {
  const canPlan = useCan('approve');
  const canManage = useCan('manage');
  const qc = useQueryClient();
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const gridStart = useMemo(() => { const d = new Date(month); d.setDate(1 - ((d.getDay() + 6) % 7)); return d; }, [month]);
  const days = useMemo(() => Array.from({ length: 42 }, (_, i) => new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i)), [gridStart]);
  const range = { from: days[0].toISOString(), to: new Date(days[41].getTime() + 86400_000).toISOString() };
  const q = useQuery({ queryKey: ['calendar', range.from], queryFn: () => api.get<{ items: Item[]; ready: Item[]; feed: boolean }>(`/api/calendar?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`) });
  const byDay = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const it of q.data?.items ?? []) { const k = dayKey(new Date(it.schedule!.at)); m.set(k, [...(m.get(k) ?? []), it]); }
    return m;
  }, [q.data]);

  const [sched, setSched] = useState<null | { item: Item; at: string; platform: string; note: string }>(null);
  const [pub, setPub] = useState<null | { item: Item; url: string }>(null);
  const [feedUrl, setFeedUrl] = useState('');
  const refresh = () => { qc.invalidateQueries({ queryKey: ['calendar'] }); qc.invalidateQueries({ queryKey: ['projects'] }); };

  const openSchedule = (item: Item, day?: Date) => {
    const at = item.schedule ? new Date(item.schedule.at) : (() => { const d = day ? new Date(day) : new Date(Date.now() + 86400_000); d.setHours(10, 0, 0, 0); return d; })();
    setSched({ item, at: localInput(at), platform: item.schedule?.platform ?? (PLATFORMS.includes(item.platform) ? item.platform : 'LinkedIn'), note: item.schedule?.note ?? '' });
  };
  async function saveSchedule() {
    if (!sched) return;
    try { await api.put(`/api/calendar/${sched.item.id}/schedule`, { at: new Date(sched.at).toISOString(), platform: sched.platform, note: sched.note || undefined }); setSched(null); refresh(); toast.success('Scheduled'); }
    catch (e) { toast.error('Could not schedule', errMsg(e)); }
  }
  async function unschedule(it: Item) {
    try { await api.del(`/api/calendar/${it.id}/schedule`); setSched(null); refresh(); toast.success('Removed from the calendar'); }
    catch (e) { toast.error('Could not unschedule', errMsg(e)); }
  }
  async function markPublished() {
    if (!pub) return;
    try { await api.post(`/api/calendar/${pub.item.id}/published`, { url: pub.url }); setPub(null); refresh(); toast.success('Marked as published'); }
    catch (e) { toast.error('Could not save', errMsg(e)); }
  }
  async function rotateFeed() {
    if (q.data?.feed && !confirm('Create a new feed link? Calendars subscribed to the old link will stop updating.')) return;
    try { const r = await api.post<{ url: string }>('/api/calendar/feed'); setFeedUrl(r.url); refresh(); }
    catch (e) { toast.error('Could not create feed', errMsg(e)); }
  }

  const today = dayKey(new Date());
  return (
    <div className="space-y-6 p-6 lg:p-8">
      <PageHeader title="Content calendar" description="Plan when approved content goes out. Posting happens on each platform; mark a post published by pasting its live link."
        actions={canManage && <Button variant="outline" onClick={rotateFeed}><Rss className="h-4 w-4" />{q.data?.feed ? 'New feed link' : 'Calendar feed'}</Button>} />
      {feedUrl && (
        <Card className="space-y-2 p-4 text-sm">
          <p>Subscribe to this private link in Google Calendar, Outlook or Apple Calendar (“add calendar from URL”). Anyone with the link can see the schedule; it is shown only once.</p>
          <div className="flex gap-2"><Input readOnly value={feedUrl} onFocus={(e) => e.target.select()} aria-label="Calendar feed URL" /><Button variant="outline" onClick={() => navigator.clipboard.writeText(feedUrl).then(() => toast.success('Copied'))}>Copy</Button></div>
        </Card>
      )}
      <div className="grid gap-6 xl:grid-cols-[1fr_300px]">
        <Card className="p-4">
          <div className="mb-3 flex items-center gap-2">
            <Button variant="ghost" size="iconSm" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft className="h-4 w-4" /></Button>
            <h2 className="w-44 text-center font-semibold">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
            <Button variant="ghost" size="iconSm" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight className="h-4 w-4" /></Button>
            <Button variant="ghost" size="sm" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Today</Button>
          </div>
          <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-line bg-line text-xs">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="bg-panel2 px-2 py-1.5 font-medium text-muted">{d}</div>)}
            {days.map((d) => {
              const items = byDay.get(dayKey(d)) ?? [];
              return (
                <div key={d.toISOString()} className={cn('min-h-[96px] bg-panel p-1.5', d.getMonth() !== month.getMonth() && 'opacity-50')}>
                  <div className={cn('mb-1 w-6 rounded text-center', dayKey(d) === today && 'bg-primary text-white')}>{d.getDate()}</div>
                  <div className="space-y-1">
                    {items.map((it) => (
                      <button key={it.id} onClick={() => (canPlan ? openSchedule(it) : undefined)} title={it.title}
                        className={cn('block w-full truncate rounded px-1.5 py-1 text-left', it.status === 'published' ? 'bg-success/15 text-success' : it.needsReapproval ? 'bg-warn/15 text-warn' : 'bg-primary/15 text-primary')}>
                        {new Date(it.schedule!.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })} · {it.schedule!.platform} · {it.title}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-muted">Times are shown in your browser's time zone. <span className="text-warn">Orange</span> items were edited after scheduling and need re-approval.</p>
        </Card>

        <Card className="p-4">
          <h2 className="mb-3 font-semibold">Approved, not scheduled</h2>
          {q.data && q.data.ready.length === 0 && <EmptyState icon={CalendarDays} title="Nothing waiting" body="Approved content appears here, ready to schedule." />}
          <div className="space-y-2">
            {q.data?.ready.map((it) => (
              <div key={it.id} className="rounded-lg border border-line p-3">
                <Link to={`/studio/${it.id}`} className="line-clamp-2 text-sm font-medium hover:underline">{it.title}</Link>
                <div className="mt-2 flex gap-2">
                  {canPlan && <Button size="sm" onClick={() => openSchedule(it)}>Schedule</Button>}
                  {canPlan && <Button size="sm" variant="outline" onClick={() => setPub({ item: it, url: '' })}>Already posted</Button>}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Dialog open={!!sched} onOpenChange={(o) => !o && setSched(null)} title={sched?.item.title ?? ''} description={sched?.item.needsReapproval ? 'This content changed after it was scheduled. Approve it again in the studio before posting.' : 'Schedule a post'}
        footer={sched && <>
          {sched.item.schedule && <Button variant="ghost" onClick={() => unschedule(sched.item)}>Unschedule</Button>}
          {sched.item.schedule && sched.item.status !== 'published' && <Button variant="outline" onClick={() => { setPub({ item: sched.item, url: '' }); setSched(null); }}><Link2 className="h-4 w-4" />Mark published</Button>}
          <Button onClick={saveSchedule} disabled={sched.item.needsReapproval}>Save</Button>
        </>}>
        {sched && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date and time"><Input type="datetime-local" value={sched.at} onChange={(e) => setSched({ ...sched, at: e.target.value })} /></Field>
              <Field label="Platform"><Select value={sched.platform} onChange={(e) => setSched({ ...sched, platform: e.target.value })}>{PLATFORMS.map((p) => <option key={p}>{p}</option>)}</Select></Field>
            </div>
            <Field label="Note (optional)"><Input maxLength={500} value={sched.note} onChange={(e) => setSched({ ...sched, note: e.target.value })} placeholder="e.g. post with the carousel caption" /></Field>
            {sched.item.publishedUrl && <a href={sched.item.publishedUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-sm text-primary"><ExternalLink className="h-3.5 w-3.5" />Live post</a>}
            <div className="flex items-center gap-2 text-xs text-muted"><Badge tone={sched.item.status === 'published' ? 'success' : 'primary'}>{sched.item.status}</Badge><Link className="underline" to={`/studio/${sched.item.id}`}>Open in studio</Link></div>
          </div>
        )}
      </Dialog>

      <Dialog open={!!pub} onOpenChange={(o) => !o && setPub(null)} title="Mark as published" description="Paste the link to the live post. This only records it; nothing is posted from here."
        footer={<><Button variant="outline" onClick={() => setPub(null)}>Cancel</Button><Button onClick={markPublished} disabled={!pub?.url.startsWith('https://')}>Save</Button></>}>
        <Field label="Post URL"><Input type="url" placeholder="https://www.linkedin.com/posts/…" value={pub?.url ?? ''} onChange={(e) => pub && setPub({ ...pub, url: e.target.value })} /></Field>
      </Dialog>
    </div>
  );
}
