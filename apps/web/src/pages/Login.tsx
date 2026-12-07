import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStatus, useMe } from '@/lib/queries';
import { Button, Input, Field, Card, Switch } from '@/components/ui';
import { errMsg } from '@/lib/toast';

export function LoginPage() {
  const status = useAuthStatus();
  const me = useMe();
  const qc = useQueryClient();
  const nav = useNavigate();
  const loc = useLocation();
  const [mode, setMode] = useState<'login' | 'register' | null>(null);
  const [form, setForm] = useState({ email: '', password: '', name: '', seedSamples: true });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (me.data) return <Navigate to="/" replace />;
  const effective = mode ?? (status.data?.needsSetup ? 'register' : 'login');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      if (effective === 'register') await api.post('/api/auth/register', form);
      else await api.post('/api/auth/login', { email: form.email, password: form.password });
      await qc.invalidateQueries();
      nav((loc.state as { from?: string })?.from ?? '/', { replace: true });
    } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }

  return (
    <div className="grid h-full place-items-center bg-[radial-gradient(ellipse_at_top,hsl(var(--primary)/0.18),transparent_60%)] p-6">
      <Card className="w-full max-w-sm p-7 shadow-2xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-primary to-[#7C3AED] text-white"><Sparkles className="h-5 w-5" /></div>
          <div>
            <h1 className="text-lg font-bold leading-tight">AIInterviewStack Content Studio</h1>
            <p className="text-xs text-muted">{effective === 'register' ? (status.data?.needsSetup ? 'Create the administrator account' : 'Create an account') : 'Sign in to continue'}</p>
          </div>
        </div>
        <form onSubmit={submit} className="space-y-4">
          {effective === 'register' && <Field label="Name"><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" /></Field>}
          <Field label="Email"><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" /></Field>
          <Field label="Password" hint={effective === 'register' ? 'At least 10 characters' : undefined}><Input type="password" required minLength={effective === 'register' ? 10 : 1} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete={effective === 'register' ? 'new-password' : 'current-password'} /></Field>
          {effective === 'register' && (
            <label className="flex items-center justify-between gap-3 rounded-lg bg-panel2 px-3 py-2 text-sm">
              <span>Add sample projects<span className="block text-xs text-muted">12 example infographics, labelled as samples</span></span>
              <Switch checked={form.seedSamples} onCheckedChange={(v) => setForm({ ...form, seedSamples: v })} aria-label="Add sample projects" />
            </label>
          )}
          {err && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{err}</p>}
          <Button type="submit" className="w-full" loading={busy}>{effective === 'register' ? 'Create account' : 'Sign in'}</Button>
        </form>
        {status.data?.registrationOpen && !status.data.needsSetup && (
          <button className="mt-4 w-full text-center text-xs text-muted hover:text-fg" onClick={() => setMode(effective === 'login' ? 'register' : 'login')}>
            {effective === 'login' ? 'Need an account? Register' : 'Have an account? Sign in'}
          </button>
        )}
      </Card>
    </div>
  );
}
