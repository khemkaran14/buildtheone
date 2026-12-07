import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { useMe } from '@/lib/queries';
import { Button, Card, Input, Select, PageHeader, Badge, Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui';
import { toast, errMsg } from '@/lib/toast';
import { timeAgo } from '@/lib/utils';

interface Overview { users: number; workspaces: number; projects: number; byPlan: Record<string, number>; render: { running: number; waiting: number; concurrency: number } }
interface AUser { id: string; email: string; name: string; role: string; emailVerified: boolean; disabled: boolean; google: boolean; createdAt: string; lastLoginAt?: string }
interface AWs { id: string; name: string; owner: string | null; plan: string; effectivePlan: string; billing: { provider: string; status: string; currentPeriodEnd?: string } | null; usage: { exports: number; generations: number }; createdAt: string }

/** Platform administration: real counts only, user enable/disable, manual plan grants. */
export function AdminPage() {
  const me = useMe();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const ov = useQuery({ queryKey: ['admin', 'overview'], queryFn: () => api.get<Overview>('/api/admin/overview'), enabled: me.data?.role === 'admin' });
  const users = useQuery({ queryKey: ['admin', 'users', search], queryFn: () => api.get<{ users: AUser[]; total: number }>(`/api/admin/users?q=${encodeURIComponent(search)}`), enabled: me.data?.role === 'admin' });
  const wss = useQuery({ queryKey: ['admin', 'workspaces'], queryFn: () => api.get<{ workspaces: AWs[]; total: number }>('/api/admin/workspaces'), enabled: me.data?.role === 'admin' });
  const act = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); toast.success(ok); qc.invalidateQueries({ queryKey: ['admin'] }); } catch (e) { toast.error('Action failed', errMsg(e)); } };
  if (me.data && me.data.role !== 'admin') return <Navigate to="/" replace />;
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 lg:p-8">
      <PageHeader title="Administration" description="Platform-wide accounts and plans." />
      {ov.data && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[['Users', ov.data.users], ['Workspaces', ov.data.workspaces], ['Projects', ov.data.projects], ['Paid workspaces', (ov.data.byPlan.pro ?? 0) + (ov.data.byPlan.team ?? 0)], ['Renders running / queued', `${ov.data.render.running} / ${ov.data.render.waiting}`]].map(([l, v]) => (
            <Card key={l as string} className="p-4"><div className="text-xs text-muted">{l}</div><div className="text-2xl font-bold">{v}</div></Card>
          ))}
        </div>
      )}
      <Tabs defaultValue="users">
        <TabsList><TabsTrigger value="users">Users</TabsTrigger><TabsTrigger value="workspaces">Workspaces</TabsTrigger></TabsList>
        <TabsContent value="users" className="mt-4">
          <Card className="p-4">
            <Input placeholder="Search by email" value={search} onChange={(e) => setSearch(e.target.value)} className="mb-3 max-w-xs" aria-label="Search users" />
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted"><tr><th className="py-2">User</th><th>Status</th><th>Joined</th><th>Last sign-in</th><th /></tr></thead>
              <tbody className="divide-y divide-line">
                {users.data?.users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2"><div className="font-medium">{u.name}</div><div className="text-xs text-muted">{u.email}</div></td>
                    <td className="space-x-1">{u.role === 'admin' && <Badge tone="primary">admin</Badge>}{u.disabled && <Badge tone="danger">disabled</Badge>}{!u.emailVerified && <Badge tone="warn">unverified</Badge>}{u.google && <Badge>Google</Badge>}</td>
                    <td className="text-xs text-muted">{timeAgo(u.createdAt)}</td>
                    <td className="text-xs text-muted">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : '—'}</td>
                    <td className="text-right">{u.id !== me.data?.id && <Button size="sm" variant="outline" onClick={() => act(() => api.put(`/api/admin/users/${u.id}`, { disabled: !u.disabled }), u.disabled ? 'User enabled' : 'User disabled and signed out')}>{u.disabled ? 'Enable' : 'Disable'}</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {users.data && <p className="mt-2 text-xs text-muted">{users.data.total} users</p>}
          </Card>
        </TabsContent>
        <TabsContent value="workspaces" className="mt-4">
          <Card className="p-4">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted"><tr><th className="py-2">Workspace</th><th>Plan</th><th>Billing</th><th>This month</th><th>Grant plan</th></tr></thead>
              <tbody className="divide-y divide-line">
                {wss.data?.workspaces.map((w) => (
                  <tr key={w.id}>
                    <td className="py-2"><div className="font-medium">{w.name}</div><div className="text-xs text-muted">{w.owner}</div></td>
                    <td><Badge tone={w.effectivePlan === 'free' ? undefined : 'success'}>{w.effectivePlan}</Badge></td>
                    <td className="text-xs text-muted">{w.billing ? `${w.billing.provider} · ${w.billing.status}` : 'manual'}</td>
                    <td className="text-xs text-muted">{w.usage.exports} exports · {w.usage.generations} AI</td>
                    <td><Select aria-label={`Plan for ${w.name}`} className="w-28" value={w.plan} disabled={!!w.billing && ['active', 'trialing', 'past_due'].includes(w.billing.status)} onChange={(e) => act(() => api.put(`/api/admin/workspaces/${w.id}/plan`, { plan: e.target.value }), 'Plan updated')}>{['free', 'pro', 'team'].map((p) => <option key={p}>{p}</option>)}</Select></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
