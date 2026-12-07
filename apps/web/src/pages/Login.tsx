import { useCallback, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuthStatus, useMe } from '@/lib/queries';
import { Button, Input, Field, Switch } from '@/components/ui';
import { Turnstile } from '@/components/Turnstile';
import { errMsg } from '@/lib/toast';
import { AuthShell, ErrorNote } from './auth/AuthShell';

const OAUTH_ERRORS: Record<string, string> = {
  google_disabled: 'Google sign-in is not configured.', google_state: 'Google sign-in expired. Try again.', google_token: 'Google sign-in failed. Try again.',
  google_claims: 'Google sign-in could not be verified.', google_unverified: 'Your Google email address is not verified.', disabled: 'This account is disabled.',
  registration_closed: 'Registration is closed on this installation.', google_failed: 'Google sign-in failed.',
};

const GoogleMark = () => (
  <svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>
);

export function LoginPage() {
  const status = useAuthStatus();
  const me = useMe();
  const qc = useQueryClient();
  const nav = useNavigate();
  const loc = useLocation();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<'login' | 'register' | null>(params.get('mode') === 'register' ? 'register' : null);
  const [form, setForm] = useState({ email: '', password: '', name: '', seedSamples: false, acceptTerms: false });
  const [captcha, setCaptcha] = useState('');
  const onToken = useCallback((t: string) => setCaptcha(t), []);
  const [err, setErr] = useState(OAUTH_ERRORS[params.get('error') ?? ''] ?? '');
  const [busy, setBusy] = useState(false);
  const from = (loc.state as { from?: string })?.from ?? '/';
  if (me.data) return <Navigate to={from} replace />;
  const s = status.data;
  const effective = mode ?? (s?.needsSetup ? 'register' : 'login');
  const reg = effective === 'register';

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      if (reg) await api.post('/api/auth/register', { ...form, seedSamples: s?.saas ? form.seedSamples : form.seedSamples || undefined, captchaToken: captcha || undefined });
      else await api.post('/api/auth/login', { email: form.email, password: form.password });
      await qc.invalidateQueries();
      nav(from, { replace: true });
    } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }

  return (
    <AuthShell subtitle={reg ? (s?.needsSetup ? 'Create the administrator account' : 'Create your account') : 'Sign in to continue'}>
      {s?.google && (
        <>
          <a href="/api/auth/google" className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-line bg-panel2 text-sm font-medium hover:bg-panel2/70"><GoogleMark />Continue with Google</a>
          <div className="my-4 flex items-center gap-3 text-[11px] uppercase tracking-wider text-muted"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
        </>
      )}
      <form onSubmit={submit} className="space-y-4">
        {reg && <Field label="Name"><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" /></Field>}
        <Field label="Email"><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" /></Field>
        <Field label="Password" hint={reg ? 'At least 10 characters' : undefined}><Input type="password" required minLength={reg ? 10 : 1} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete={reg ? 'new-password' : 'current-password'} /></Field>
        {!reg && <div className="-mt-2 text-right"><Link to="/forgot-password" className="text-xs text-muted hover:text-fg">Forgot password?</Link></div>}
        {reg && (
          <label className="flex items-center justify-between gap-3 rounded-lg bg-panel2 px-3 py-2 text-sm">
            <span>Add sample projects<span className="block text-xs text-muted">Example infographics, labelled as samples</span></span>
            <Switch checked={form.seedSamples} onCheckedChange={(v) => setForm({ ...form, seedSamples: v })} aria-label="Add sample projects" />
          </label>
        )}
        {reg && s?.saas && (
          <label className="flex items-start gap-2 text-xs text-muted">
            <input type="checkbox" className="mt-0.5" checked={form.acceptTerms} onChange={(e) => setForm({ ...form, acceptTerms: e.target.checked })} required />
            <span>I agree to the {s.termsUrl ? <a className="text-primary underline" href={s.termsUrl} target="_blank" rel="noreferrer">terms of service</a> : 'terms of service'} and {s.privacyUrl ? <a className="text-primary underline" href={s.privacyUrl} target="_blank" rel="noreferrer">privacy policy</a> : 'privacy policy'}.</span>
          </label>
        )}
        {reg && s?.turnstileSiteKey && <Turnstile siteKey={s.turnstileSiteKey} onToken={onToken} />}
        <ErrorNote msg={err} />
        <Button type="submit" className="w-full" loading={busy} disabled={reg && !!s?.turnstileSiteKey && !captcha}>{reg ? 'Create account' : 'Sign in'}</Button>
      </form>
      {s?.registrationOpen && !s.needsSetup && (
        <button className="mt-4 w-full text-center text-xs text-muted hover:text-fg" onClick={() => { setErr(''); setMode(reg ? 'login' : 'register'); }}>
          {reg ? 'Have an account? Sign in' : 'New here? Create an account'}
        </button>
      )}
    </AuthShell>
  );
}
