import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useActiveBrand, useSession } from '@/lib/queries';
import { Button, Field, Input } from '@/components/ui';
import { errMsg } from '@/lib/toast';
import { AuthShell, ErrorNote } from './auth/AuthShell';

const hex = /^#[0-9a-fA-F]{6}$/;

/** First-run setup for new SaaS workspaces: name the workspace and set the basics of the brand kit. */
export function OnboardingPage() {
  const session = useSession();
  const { brand } = useActiveBrand();
  const qc = useQueryClient();
  const [f, setF] = useState({ workspace: '', brand: '', website: '', primary: '#4F46E5', accent: '#F59E0B' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (brand && session.data?.workspace) setF((x) => ({ ...x, workspace: session.data!.workspace!.name, brand: brand.name === 'Your Brand' ? '' : brand.name, website: brand.website, primary: brand.colors.primary, accent: brand.colors.accent }));
  }, [brand, session.data]);
  const canManage = session.data?.workspace?.role === 'owner' || session.data?.workspace?.role === 'admin';

  async function save(e: React.FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      if (brand) {
        const { _id, updatedAt: _u, workspaceId: _w, createdAt: _c, ...body } = brand as typeof brand & { workspaceId?: string; createdAt?: string };
        await api.put(`/api/brands/${_id}`, { ...body, name: f.brand || f.workspace, website: f.website, colors: { ...brand.colors, primary: f.primary, accent: f.accent } });
      }
      await api.put('/api/workspaces/current', { name: f.workspace, onboarded: true });
      await qc.invalidateQueries();
    } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }
  async function skip() { await api.put('/api/workspaces/current', { onboarded: true }); await qc.invalidateQueries(); }

  if (!canManage) return null;
  return (
    <AuthShell subtitle="Set up your workspace" wide>
      <form onSubmit={save} className="space-y-4">
        <p className="text-sm text-muted">These appear on every visual you create. You can change them, upload logos and add social handles later in Brand Kit.</p>
        <Field label="Workspace name"><Input required maxLength={80} value={f.workspace} onChange={(e) => setF({ ...f, workspace: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Brand name"><Input maxLength={80} placeholder="e.g. Acme Engineering" value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} /></Field>
          <Field label="Website (optional)" hint="Shown in the footer"><Input type="url" placeholder="https://example.com" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {(['primary', 'accent'] as const).map((k) => (
            <Field key={k} label={k === 'primary' ? 'Primary color' : 'Accent color'} error={hex.test(f[k]) ? undefined : 'Use #RRGGBB'}>
              <div className="flex gap-2"><input type="color" aria-label={`${k} color`} value={hex.test(f[k]) ? f[k] : '#000000'} onChange={(e) => setF({ ...f, [k]: e.target.value.toUpperCase() })} className="h-9 w-12 rounded border border-line bg-transparent" /><Input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>
            </Field>
          ))}
        </div>
        <ErrorNote msg={err} />
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={skip}>Skip for now</Button>
          <Button type="submit" className="flex-1" loading={busy} disabled={!hex.test(f.primary) || !hex.test(f.accent)}>Continue</Button>
        </div>
      </form>
    </AuthShell>
  );
}
