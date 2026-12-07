import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { MailCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStatus, useMe, useLogout } from '@/lib/queries';
import { Button, Input, Field, Spinner } from '@/components/ui';
import { Turnstile } from '@/components/Turnstile';
import { errMsg, toast } from '@/lib/toast';
import { AuthShell, ErrorNote } from './AuthShell';

export function ForgotPasswordPage() {
  const status = useAuthStatus();
  const [email, setEmail] = useState('');
  const [captcha, setCaptcha] = useState('');
  const onToken = useCallback((t: string) => setCaptcha(t), []);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const key = status.data?.turnstileSiteKey;
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api.post('/api/auth/forgot-password', { email, captchaToken: captcha || undefined }); setSent(true); }
    catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }
  return (
    <AuthShell subtitle="Reset your password">
      {sent ? (
        <p className="text-sm">If an account exists for <b>{email}</b>, we've sent a link to reset the password. It expires in 1 hour.</p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
          {key && <Turnstile siteKey={key} onToken={onToken} />}
          <ErrorNote msg={err} />
          <Button type="submit" className="w-full" loading={busy} disabled={!!key && !captcha}>Send reset link</Button>
        </form>
      )}
      <Link to="/login" className="mt-4 block text-center text-xs text-muted hover:text-fg">Back to sign in</Link>
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const qc = useQueryClient();
  const nav = useNavigate();
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api.post('/api/auth/reset-password', { token, password: pw }); await qc.invalidateQueries(); toast.success('Password updated', 'Other sessions have been signed out.'); nav('/', { replace: true }); }
    catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }
  return (
    <AuthShell subtitle="Choose a new password">
      {!token ? <ErrorNote msg="This link is missing its token. Request a new reset email." /> : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="New password" hint="At least 10 characters"><Input type="password" required minLength={10} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
          <ErrorNote msg={err} />
          <Button type="submit" className="w-full" loading={busy}>Set password</Button>
        </form>
      )}
      <Link to="/forgot-password" className="mt-4 block text-center text-xs text-muted hover:text-fg">Request a new link</Link>
    </AuthShell>
  );
}

/** Handles the link from the verification email (?token=...). */
export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const qc = useQueryClient();
  const me = useMe();
  const [state, setState] = useState<'working' | 'ok' | 'error'>('working');
  const [err, setErr] = useState('');
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return; once.current = true;
    if (!token) { setState('error'); setErr('This link is missing its token.'); return; }
    api.post('/api/auth/verify-email', { token })
      .then(() => { setState('ok'); return qc.invalidateQueries({ queryKey: ['me'] }); })
      .catch((e) => { setState('error'); setErr(errMsg(e)); });
  }, [token, qc]);
  return (
    <AuthShell subtitle="Email verification">
      {state === 'working' && <div className="grid place-items-center py-6"><Spinner /></div>}
      {state === 'ok' && <div className="space-y-4 text-sm"><p>Your email address is verified.</p><Link to="/"><Button className="w-full">Continue</Button></Link></div>}
      {state === 'error' && <div className="space-y-4"><ErrorNote msg={err} /><Link to="/" className="block text-center text-xs text-muted hover:text-fg">Go to the app to request a new link</Link></div>}
    </AuthShell>
  );
}

/** Shown in place of the app until the signed-in user verifies their address. */
export function VerifyEmailNotice({ email }: { email: string }) {
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const logout = useLogout();
  async function resend() {
    setBusy(true);
    try { await api.post('/api/auth/resend-verification'); toast.success('Verification email sent', `Check ${email}.`); }
    catch (e) { toast.error('Could not send', errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <AuthShell subtitle="One more step">
      <div className="space-y-4 text-sm">
        <div className="flex gap-3"><MailCheck className="h-5 w-5 shrink-0 text-primary" /><p>We sent a verification link to <b>{email}</b>. Open it to start using your workspace.</p></div>
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={resend} loading={busy}>Resend email</Button>
          <Button variant="outline" className="flex-1" onClick={() => qc.invalidateQueries({ queryKey: ['me'] })}>I've verified</Button>
        </div>
        <button className="w-full text-center text-xs text-muted hover:text-fg" onClick={() => logout.mutate()}>Sign out</button>
      </div>
    </AuthShell>
  );
}

export function InviteAcceptPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const me = useMe();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function accept() {
    setBusy(true); setErr('');
    try { await api.post('/api/workspaces/invites/accept', { token }); await qc.invalidateQueries(); toast.success('You joined the workspace'); nav('/', { replace: true }); }
    catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  }
  const back = `/invite?token=${encodeURIComponent(token)}`;
  return (
    <AuthShell subtitle="Workspace invitation">
      {me.isLoading ? <div className="grid place-items-center py-6"><Spinner /></div> : !me.data ? (
        <div className="space-y-3 text-sm">
          <p>Sign in or create an account with the email address the invitation was sent to.</p>
          <Button className="w-full" onClick={() => nav('/login', { state: { from: back } })}>Sign in</Button>
          <Button variant="outline" className="w-full" onClick={() => nav('/login?mode=register', { state: { from: back } })}>Create an account</Button>
        </div>
      ) : (
        <div className="space-y-4 text-sm">
          <p>Signed in as <b>{me.data.email}</b>.</p>
          <ErrorNote msg={err} />
          <Button className="w-full" onClick={accept} loading={busy} disabled={!token}>Accept invitation</Button>
        </div>
      )}
    </AuthShell>
  );
}
