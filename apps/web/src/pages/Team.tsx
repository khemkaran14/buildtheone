import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Trash2, UserPlus, Users } from 'lucide-react';
import { ROLE_LABELS } from '@studio/shared';
import { api } from '@/lib/api';
import { useSession, useCan } from '@/lib/queries';
import type { MemberRole } from '@/lib/types';
import { Button, Card, Field, Input, Select, PageHeader, Badge, Dialog } from '@/components/ui';
import { toast, errMsg } from '@/lib/toast';
import { timeAgo } from '@/lib/utils';

interface Members { members: Array<{ userId: string; role: MemberRole; name: string; email: string; joinedAt: string }>; invites: Array<{ id: string; email: string; role: MemberRole; expiresAt: string }>; limit: number }
const ROLE_HELP: Record<string, string> = { admin: 'Manage brand, AI settings and members', editor: 'Create, edit and approve content', reviewer: 'View and approve content only' };

export function TeamPage() {
  const s = useSession();
  const ws = s.data?.workspace;
  const me = s.data?.user;
  const manage = useCan('manage');
  const owner = useCan('billing');
  const qc = useQueryClient();
  const nav = useNavigate();
  const q = useQuery({ queryKey: ['members', ws?.id], queryFn: () => api.get<Members>('/api/workspaces/current/members'), enabled: !!ws });
  const [invite, setInvite] = useState({ email: '', role: 'editor' });
  const [name, setName] = useState('');
  const [del, setDel] = useState<null | string>(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ['members'] });
  const act = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); toast.success(ok); refresh(); } catch (e) { toast.error('Action failed', errMsg(e)); } };

  const seats = (q.data?.members.length ?? 0) + (q.data?.invites.length ?? 0);
  async function sendInvite(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try { await api.post('/api/workspaces/current/invites', invite); toast.success('Invitation sent', invite.email); setInvite({ email: '', role: invite.role }); refresh(); }
    catch (e2) { toast.error('Could not invite', errMsg(e2)); } finally { setBusy(false); }
  }
  async function leave() {
    if (!me || !confirm(`Leave ${ws?.name}? You will lose access to its content.`)) return;
    try { await api.del(`/api/workspaces/current/members/${me.id}`); await qc.invalidateQueries(); nav('/'); toast.success('You left the workspace'); }
    catch (e) { toast.error('Could not leave', errMsg(e)); }
  }
  async function deleteWs() {
    try { await api.del('/api/workspaces/current', { confirmName: del }); setDel(null); await qc.invalidateQueries(); nav('/'); toast.success('Workspace deleted'); }
    catch (e) { toast.error('Could not delete', errMsg(e)); }
  }
  if (!ws) return null;
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6 lg:p-8">
      <PageHeader title="Team & workspace" description={`${ws.name} · ${ws.planName} plan · your role: ${ROLE_LABELS[ws.role]}`} />

      {manage && (
        <Card className="space-y-3 p-6">
          <h2 className="font-semibold">Workspace</h2>
          <div className="flex items-end gap-2">
            <Field label="Name" className="flex-1"><Input defaultValue={ws.name} maxLength={80} onChange={(e) => setName(e.target.value)} /></Field>
            <Button variant="outline" disabled={!name.trim() || name === ws.name} onClick={() => act(() => api.put('/api/workspaces/current', { name }).then(() => qc.invalidateQueries({ queryKey: ['me'] })), 'Workspace renamed')}>Rename</Button>
          </div>
        </Card>
      )}

      <Card className="p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-semibold"><Users className="h-4 w-4" />Members</h2>
          {q.data && <span className="text-xs text-muted">{seats} of {q.data.limit} seats used</span>}
        </div>
        <div className="divide-y divide-line">
          {q.data?.members.map((m) => (
            <div key={m.userId} className="flex items-center gap-3 py-3">
              <div className="grid h-8 w-8 place-items-center rounded-full bg-panel2 text-xs font-bold">{m.name.slice(0, 1).toUpperCase()}</div>
              <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{m.name}{m.userId === me?.id && <span className="text-muted"> (you)</span>}</div><div className="truncate text-xs text-muted">{m.email}</div></div>
              {manage && m.role !== 'owner' && m.userId !== me?.id ? (
                <Select aria-label={`Role for ${m.email}`} className="w-36" value={m.role} onChange={(e) => act(() => api.put(`/api/workspaces/current/members/${m.userId}`, { role: e.target.value }), 'Role updated')}>
                  {(['admin', 'editor', 'reviewer'] as const).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                </Select>
              ) : <Badge tone={m.role === 'owner' ? 'success' : undefined}>{ROLE_LABELS[m.role]}</Badge>}
              {manage && m.role !== 'owner' && m.userId !== me?.id && (
                <Button variant="ghost" size="iconSm" aria-label={`Remove ${m.email}`} onClick={() => confirm(`Remove ${m.email} from ${ws.name}?`) && act(() => api.del(`/api/workspaces/current/members/${m.userId}`), 'Member removed')}><Trash2 className="h-4 w-4" /></Button>
              )}
            </div>
          ))}
          {q.data?.invites.map((i) => (
            <div key={i.id} className="flex items-center gap-3 py-3">
              <div className="grid h-8 w-8 place-items-center rounded-full border border-dashed border-line text-xs">?</div>
              <div className="min-w-0 flex-1"><div className="truncate text-sm">{i.email}</div><div className="text-xs text-muted">Invitation pending · expires {new Date(i.expiresAt).toLocaleDateString()}</div></div>
              <Badge>{ROLE_LABELS[i.role]}</Badge>
              {manage && <Button variant="ghost" size="sm" onClick={() => act(() => api.del(`/api/workspaces/current/invites/${i.id}`), 'Invitation revoked')}>Revoke</Button>}
            </div>
          ))}
        </div>

        {manage && (
          <form onSubmit={sendInvite} className="mt-4 flex flex-wrap items-end gap-2 border-t border-line pt-4">
            <Field label="Invite by email" className="min-w-[220px] flex-1"><Input type="email" required value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} /></Field>
            <Field label="Role" hint={ROLE_HELP[invite.role]} className="w-56"><Select value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value })}>{(['admin', 'editor', 'reviewer'] as const).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</Select></Field>
            <Button type="submit" loading={busy} disabled={!!q.data && seats >= q.data.limit}><UserPlus className="h-4 w-4" />Invite</Button>
            {q.data && seats >= q.data.limit && <p className="w-full text-xs text-muted">All seats are in use. {owner ? <Link className="text-primary underline" to="/billing">Upgrade to the Team plan</Link> : 'Ask the owner to upgrade'} to add people.</p>}
          </form>
        )}
      </Card>

      <Card className="space-y-3 p-6">
        <h2 className="font-semibold">Leave or delete</h2>
        {ws.role !== 'owner' ? (
          <Button variant="outline" onClick={leave}>Leave this workspace</Button>
        ) : (
          <>
            <p className="text-sm text-muted">Deleting the workspace removes all its projects, brand kits, uploads and settings, and cancels its subscription immediately. This cannot be undone.</p>
            <Button variant="danger" onClick={() => setDel('')} disabled={(s.data?.workspaces.length ?? 0) <= 1}>Delete workspace</Button>
            {(s.data?.workspaces.length ?? 0) <= 1 && <p className="text-xs text-muted">This is your only workspace. To remove everything, delete your account in Settings.</p>}
          </>
        )}
      </Card>

      <Dialog open={del !== null} onOpenChange={(o) => !o && setDel(null)} title="Delete workspace" description={`Type "${ws.name}" to confirm.`}
        footer={<><Button variant="outline" onClick={() => setDel(null)}>Cancel</Button><Button variant="danger" disabled={del !== ws.name} onClick={deleteWs}>Delete permanently</Button></>}>
        <Input value={del ?? ''} onChange={(e) => setDel(e.target.value)} aria-label="Workspace name" />
      </Dialog>
    </div>
  );
}
