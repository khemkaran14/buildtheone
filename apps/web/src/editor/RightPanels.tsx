import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Copy, Info, History, RotateCcw, Save, XCircle } from 'lucide-react';
import { validateScene, buildUtmUrl, type Content } from '@studio/shared';
import { useEditor } from './store';
import { Section } from './controls';
import { Button, Textarea, Input, Badge, Dialog, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { toast, errMsg } from '@/lib/toast';
import { timeAgo } from '@/lib/utils';
import type { Project } from '@/lib/types';

export function useDesignIssues() {
  const scene = useEditor((s) => s.scene);
  return useMemo(() => (scene ? validateScene(scene) : []), [scene]);
}

export function CheckPanel() {
  const issues = useDesignIssues();
  const content = useEditor((s) => s.content)!;
  const select = useEditor((s) => s.select);
  const icon = { error: <XCircle className="h-4 w-4 shrink-0 text-danger" />, warning: <AlertTriangle className="h-4 w-4 shrink-0 text-warn" />, info: <Info className="h-4 w-4 shrink-0 text-muted" /> };
  return (
    <div>
      <Section title="Design check">
        {issues.length === 0 ? <p className="flex items-center gap-2 text-xs text-success"><CheckCircle2 className="h-4 w-4" />No layout, readability or contrast issues found.</p> : (
          <ul className="space-y-2">
            {issues.map((i, k) => (
              <li key={k}>
                <button className="flex w-full gap-2 rounded-md p-1.5 text-left text-xs hover:bg-panel2" onClick={() => i.elementId && select([i.elementId])}>
                  {icon[i.level]}<span><span className="block">{i.message}</span>{i.suggestion && <span className="block text-muted">{i.suggestion}</span>}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Technical review">
        {content.validationWarnings?.length ? (
          <ul className="list-disc space-y-1 pl-4 text-xs">{content.validationWarnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
        ) : <p className="text-xs text-muted">The generator flagged nothing for fact-checking. A human still reviews technical accuracy before approval.</p>}
        <p className="text-[11px] text-muted">Checklist: facts are current · no invented numbers or quotes · code compiles · terminology is consistent · sources exist.</p>
      </Section>
      {content.sources?.length ? (
        <Section title="Sources">{content.sources.map((s, i) => <a key={i} href={s.url} target="_blank" rel="noreferrer noopener" className="block truncate text-xs text-primary hover:underline">{s.title}</a>)}</Section>
      ) : null}
    </div>
  );
}

const CAPTION_FIELDS: Array<{ k: keyof NonNullable<Content['captions']>; label: string; max: number }> = [
  { k: 'linkedin', label: 'LinkedIn', max: 3000 }, { k: 'instagram', label: 'Instagram', max: 2200 }, { k: 'x', label: 'X', max: 280 },
  { k: 'facebook', label: 'Facebook', max: 3000 }, { k: 'whatsapp', label: 'WhatsApp', max: 1000 }, { k: 'telegram', label: 'Telegram', max: 2000 },
];

export function CaptionsPanel({ website }: { website: string }) {
  const content = useEditor((s) => s.content)!;
  const setContent = useEditor((s) => s.setContent);
  const [utm, setUtm] = useState({ source: 'linkedin', medium: 'social', campaign: '' });
  const copy = (t: string) => navigator.clipboard.writeText(t).then(() => toast.success('Copied'), () => toast.error('Clipboard unavailable'));
  const setCap = (k: string, v: string) => setContent({ ...content, captions: { ...content.captions, [k]: v || undefined } });
  let link: string | null = null;
  try { link = utm.campaign ? buildUtmUrl({ url: website, source: utm.source, medium: utm.medium, campaign: utm.campaign, content: content.topic }) : null; } catch { link = null; }
  return (
    <div>
      {CAPTION_FIELDS.map(({ k, label, max }) => {
        const v = content.captions?.[k] ?? '';
        return (
          <Section key={k} title={label} actions={<span className="flex items-center gap-1"><span className={v.length > max ? 'text-[10px] text-danger' : 'text-[10px] text-muted'}>{v.length}/{max}</span><Button size="iconSm" variant="ghost" aria-label={`Copy ${label} caption`} disabled={!v} onClick={() => copy(v)}><Copy className="h-3.5 w-3.5" /></Button></span>}>
            <Textarea className="min-h-[64px] text-xs" value={v} maxLength={max} onChange={(e) => setCap(k, e.target.value)} placeholder={`No ${label} caption yet`} aria-label={`${label} caption`} />
          </Section>
        );
      })}
      <Section title="Hashtags" actions={<Button size="iconSm" variant="ghost" aria-label="Copy hashtags" onClick={() => copy(content.hashtags.join(' '))}><Copy className="h-3.5 w-3.5" /></Button>}>
        <Input className="h-8 text-xs" value={content.hashtags.join(' ')} onChange={(e) => setContent({ ...content, hashtags: e.target.value.split(/\s+/).filter(Boolean).map((h) => (h.startsWith('#') ? h : `#${h}`)).filter((h) => /^#[A-Za-z0-9_]+$/.test(h)).slice(0, 15) })} aria-label="Hashtags" />
      </Section>
      <Section title="Alt text">
        <Textarea className="min-h-[64px] text-xs" maxLength={600} value={content.altText ?? ''} onChange={(e) => setContent({ ...content, altText: e.target.value || undefined })} aria-label="Alt text" />
      </Section>
      <Section title="Tracked link (UTM)">
        <div className="grid grid-cols-2 gap-2">
          <Input className="h-8 text-xs" value={utm.source} onChange={(e) => setUtm({ ...utm, source: e.target.value })} aria-label="utm_source" placeholder="source" />
          <Input className="h-8 text-xs" value={utm.medium} onChange={(e) => setUtm({ ...utm, medium: e.target.value })} aria-label="utm_medium" placeholder="medium" />
        </div>
        <Input className="h-8 text-xs" value={utm.campaign} onChange={(e) => setUtm({ ...utm, campaign: e.target.value })} aria-label="utm_campaign" placeholder="campaign (required)" />
        {link && <div className="flex items-center gap-1"><code className="min-w-0 flex-1 truncate rounded bg-panel2 px-2 py-1 text-[10px]">{link}</code><Button size="iconSm" variant="ghost" aria-label="Copy link" onClick={() => copy(link)}><Copy className="h-3.5 w-3.5" /></Button></div>}
      </Section>
    </div>
  );
}

interface VersionRow { _id: string; label: string; createdAt: string; auto: boolean; elementCount: number }

export function VersionsPanel({ projectId, flush, onRestored }: { projectId: string; flush: () => Promise<void>; onRestored: (p: Project) => void }) {
  const qc = useQueryClient();
  const v = useQuery({ queryKey: ['versions', projectId], queryFn: () => api.get<{ versions: VersionRow[] }>(`/api/projects/${projectId}/versions`) });
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [restore, setRestore] = useState<VersionRow | null>(null);
  async function save() {
    setBusy(true);
    try { await flush(); await api.post(`/api/projects/${projectId}/versions`, { label: label.trim() || 'Manual save' }); setLabel(''); qc.invalidateQueries({ queryKey: ['versions', projectId] }); toast.success('Version saved'); }
    catch (e) { toast.error('Could not save version', errMsg(e)); } finally { setBusy(false); }
  }
  async function doRestore(row: VersionRow) {
    try {
      await flush();
      const r = await api.post<{ project: Project }>(`/api/projects/${projectId}/versions/${row._id}/restore`);
      onRestored(r.project);
      qc.invalidateQueries({ queryKey: ['versions', projectId] });
      toast.success(`Restored "${row.label}"`, 'The previous state was saved as a version.');
    } catch (e) { toast.error('Restore failed', errMsg(e)); }
  }
  return (
    <div>
      <Section title="Save a version">
        <div className="flex gap-2"><Input className="h-8 text-xs" placeholder="Label, e.g. Before font changes" maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} /><Button size="sm" onClick={save} loading={busy}><Save className="h-3.5 w-3.5" />Save</Button></div>
      </Section>
      <Section title="History">
        {v.isLoading ? <Spinner /> : (
          <ul className="space-y-1">
            {v.data?.versions.map((row) => (
              <li key={row._id} className="flex items-center gap-2 rounded-md p-1.5 text-xs hover:bg-panel2">
                <History className="h-3.5 w-3.5 shrink-0 text-muted" />
                <span className="min-w-0 flex-1"><span className="block truncate">{row.label}</span><span className="text-[10px] text-muted">{timeAgo(row.createdAt)} · {row.elementCount} elements {row.auto && <Badge className="ml-1">auto</Badge>}</span></span>
                <Button size="sm" variant="ghost" onClick={() => setRestore(row)}><RotateCcw className="h-3.5 w-3.5" />Restore</Button>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Dialog open={!!restore} onOpenChange={(o) => !o && setRestore(null)} title="Restore this version?" description={`The design and content return to "${restore?.label}". The current state is saved as a version first.`}
        footer={<><Button variant="outline" onClick={() => setRestore(null)}>Cancel</Button><Button onClick={() => { doRestore(restore!); setRestore(null); }}>Restore</Button></>} />
    </div>
  );
}
