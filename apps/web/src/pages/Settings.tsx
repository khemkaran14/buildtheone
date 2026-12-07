import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useMe, useAuthStatus, useSession } from '@/lib/queries';
import { useThemeMode } from '@/lib/theme';
import { api } from '@/lib/api';
import { Button, Card, Field, Input, Select, PageHeader, Badge, Dialog } from '@/components/ui';
import { download } from '@/lib/utils';
import { toast, errMsg } from '@/lib/toast';

const ZONES = ['Asia/Kolkata', 'UTC', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles', 'Asia/Singapore', 'Asia/Dubai', 'Australia/Sydney'];

export function SettingsPage() {
  const me = useMe();
  const status = useAuthStatus();
  const qc = useQueryClient();
  const { mode, setMode } = useThemeMode();
  const [name, setName] = useState(me.data?.name ?? '');
  const [tz, setTz] = useState(me.data?.settings.timezone ?? 'Asia/Kolkata');
  const session = useSession();
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [del, setDel] = useState<null | { confirmEmail: string; password: string }>(null);
  const hasPw = me.data?.hasPassword !== false;
  async function exportData() {
    try { const r = await fetch('/api/auth/export', { credentials: 'same-origin' }); if (!r.ok) throw new Error(`Export failed (${r.status})`); download(await r.blob(), 'my-content-studio-data.json'); }
    catch (e) { toast.error('Export failed', errMsg(e)); }
  }
  async function deleteAccount() {
    if (!del) return;
    try { await api.del('/api/auth/me', { confirmEmail: del.confirmEmail, password: del.password || undefined }); qc.clear(); window.location.href = '/login'; }
    catch (e) { toast.error('Could not delete account', errMsg(e)); }
  }
  async function saveProfile() {
    try { await api.put('/api/auth/me', { name, timezone: tz }); qc.invalidateQueries({ queryKey: ['me'] }); toast.success('Settings saved'); }
    catch (e) { toast.error('Save failed', errMsg(e)); }
  }
  async function changePw() {
    try { await api.post('/api/auth/password', hasPw ? pw : { newPassword: pw.newPassword }); qc.invalidateQueries({ queryKey: ['me'] }); setPw({ currentPassword: '', newPassword: '' }); toast.success('Password changed'); }
    catch (e) { toast.error('Could not change password', errMsg(e)); }
  }
  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6 lg:p-8">
      <PageHeader title="Application Settings" />
      <Card className="space-y-4 p-6">
        <h2 className="font-semibold">Profile & preferences</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Display name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Email"><Input value={me.data?.email ?? ''} disabled /></Field>
          <Field label="Time zone" hint="Default for new schedules"><Select value={tz} onChange={(e) => setTz(e.target.value)}>{[...new Set([tz, ...ZONES])].map((z) => <option key={z}>{z}</option>)}</Select></Field>
          <Field label="Appearance"><Select value={mode} onChange={(e) => setMode(e.target.value as 'light' | 'dark' | 'system')}><option value="dark">Dark</option><option value="light">Light</option><option value="system">System</option></Select></Field>
        </div>
        <Button onClick={saveProfile}>Save</Button>
      </Card>
      <Card className="space-y-4 p-6">
        <h2 className="font-semibold">{hasPw ? 'Change password' : 'Set a password'}</h2>
        {!hasPw && <p className="text-sm text-muted">You sign in with Google. Add a password to also sign in with your email.</p>}
        <div className="grid gap-4 md:grid-cols-2">
          {hasPw && <Field label="Current password"><Input type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>}
          <Field label="New password" hint="At least 10 characters"><Input type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field>
        </div>
        <Button variant="outline" onClick={changePw} disabled={(hasPw && !pw.currentPassword) || pw.newPassword.length < 10}>{hasPw ? 'Update password' : 'Set password'}</Button>
        <p className="text-xs text-muted">Changing the password signs out your other devices.</p>
      </Card>
      <Card className="space-y-2 p-6 text-sm">
        <h2 className="font-semibold">System</h2>
        <p>Storage driver: <Badge tone={status.data?.storage === 'mongo' ? 'success' : 'warn'}>{status.data?.storage === 'mongo' ? 'MongoDB' : 'Embedded file store (development)'}</Badge></p>
        <p className="text-muted">{me.data?.role === 'admin' ? 'You are the platform administrator. ' : ''}See docs/DEPLOYMENT.md for production configuration, backups and MongoDB Atlas.</p>
      </Card>
      <Card className="space-y-3 p-6">
        <h2 className="font-semibold">Your data</h2>
        <p className="text-sm text-muted">Download everything in the workspaces you own (projects, versions, brand kits, settings) as JSON. API keys are never included.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={exportData}>Download my data</Button>
          <Button variant="danger" onClick={() => setDel({ confirmEmail: '', password: '' })}>Delete account</Button>
        </div>
      </Card>
      <Dialog open={!!del} onOpenChange={(o) => !o && setDel(null)} title="Delete your account"
        description={`This permanently deletes your account and the ${session.data?.workspaces.filter((w) => w.role === 'owner').length ?? 0} workspace(s) you own, with all their content and uploads, and cancels their subscriptions. You will be removed from workspaces others own.`}
        footer={<><Button variant="outline" onClick={() => setDel(null)}>Cancel</Button><Button variant="danger" disabled={del?.confirmEmail.toLowerCase() !== me.data?.email || (hasPw && !del?.password)} onClick={deleteAccount}>Delete permanently</Button></>}>
        {del && <div className="space-y-3">
          <Field label={`Type ${me.data?.email} to confirm`}><Input value={del.confirmEmail} onChange={(e) => setDel({ ...del, confirmEmail: e.target.value })} /></Field>
          {hasPw && <Field label="Password"><Input type="password" autoComplete="current-password" value={del.password} onChange={(e) => setDel({ ...del, password: e.target.value })} /></Field>}
        </div>}
      </Dialog>
    </div>
  );
}
