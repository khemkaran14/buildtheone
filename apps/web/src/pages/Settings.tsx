import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useMe, useAuthStatus } from '@/lib/queries';
import { useThemeMode } from '@/lib/theme';
import { api } from '@/lib/api';
import { Button, Card, Field, Input, Select, PageHeader, Badge } from '@/components/ui';
import { toast, errMsg } from '@/lib/toast';

const ZONES = ['Asia/Kolkata', 'UTC', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles', 'Asia/Singapore', 'Asia/Dubai', 'Australia/Sydney'];

export function SettingsPage() {
  const me = useMe();
  const status = useAuthStatus();
  const qc = useQueryClient();
  const { mode, setMode } = useThemeMode();
  const [name, setName] = useState(me.data?.name ?? '');
  const [tz, setTz] = useState(me.data?.settings.timezone ?? 'Asia/Kolkata');
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  async function saveProfile() {
    try { await api.put('/api/auth/me', { name, timezone: tz }); qc.invalidateQueries({ queryKey: ['me'] }); toast.success('Settings saved'); }
    catch (e) { toast.error('Save failed', errMsg(e)); }
  }
  async function changePw() {
    try { await api.post('/api/auth/password', pw); setPw({ currentPassword: '', newPassword: '' }); toast.success('Password changed'); }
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
          <Field label="Time zone" hint="Used for scheduling (Phase 4)"><Select value={tz} onChange={(e) => setTz(e.target.value)}>{[...new Set([tz, ...ZONES])].map((z) => <option key={z}>{z}</option>)}</Select></Field>
          <Field label="Appearance"><Select value={mode} onChange={(e) => setMode(e.target.value as 'light' | 'dark' | 'system')}><option value="dark">Dark</option><option value="light">Light</option><option value="system">System</option></Select></Field>
        </div>
        <Button onClick={saveProfile}>Save</Button>
      </Card>
      <Card className="space-y-4 p-6">
        <h2 className="font-semibold">Change password</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Current password"><Input type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
          <Field label="New password" hint="At least 10 characters"><Input type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field>
        </div>
        <Button variant="outline" onClick={changePw} disabled={!pw.currentPassword || pw.newPassword.length < 10}>Update password</Button>
      </Card>
      <Card className="space-y-2 p-6 text-sm">
        <h2 className="font-semibold">System</h2>
        <p>Storage driver: <Badge tone={status.data?.storage === 'mongo' ? 'success' : 'warn'}>{status.data?.storage === 'mongo' ? 'MongoDB' : 'Embedded file store (development)'}</Badge></p>
        <p className="text-muted">Role: {me.data?.role}. See docs/DEPLOYMENT.md for production configuration, backups and MongoDB Atlas.</p>
      </Card>
    </div>
  );
}
