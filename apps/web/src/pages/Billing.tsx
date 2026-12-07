import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Check, CreditCard } from 'lucide-react';
import type { PlanDef } from '@studio/shared';
import { api } from '@/lib/api';
import { useSession, useCan } from '@/lib/queries';
import { Button, Card, PageHeader, Badge } from '@/components/ui';
import { toast, errMsg } from '@/lib/toast';
import { cn } from '@/lib/utils';

type PlansResp = { saas: boolean; plans: Array<PlanDef & { prices: Record<string, number> }>; providers: { stripe: boolean; razorpay: boolean } };
const money = (amt: number, cur: string) => new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(amt);
const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(1);

function Meter({ label, used, limit, unit = '' }: { label: string; used: number; limit: number | null; unit?: string }) {
  const pct = limit ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs"><span className="text-muted">{label}</span><span>{used}{unit} {limit === null ? '· unlimited' : `of ${limit}${unit}`}</span></div>
      <div className="h-1.5 overflow-hidden rounded-full bg-panel2"><div className={cn('h-full rounded-full', pct >= 100 ? 'bg-danger' : pct > 80 ? 'bg-warn' : 'bg-primary')} style={{ width: `${limit === null ? 0 : pct}%` }} /></div>
    </div>
  );
}

export function BillingPage() {
  const s = useSession();
  const ws = s.data?.workspace;
  const owner = useCan('billing');
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const plans = useQuery({ queryKey: ['plans'], queryFn: () => api.get<PlansResp>('/api/billing/plans') });
  const ai = useQuery({ queryKey: ['ai-settings'], queryFn: () => api.get<{ hosted: { available: boolean; granted?: number; used?: number } }>('/api/ai/settings') });
  const [busy, setBusy] = useState('');

  useEffect(() => {
    const st = params.get('status');
    if (!st) return;
    if (st === 'success') toast.success('Payment received', 'Your plan updates as soon as the payment provider confirms it (usually a few seconds).');
    if (st === 'cancelled') toast.info('Checkout cancelled', 'No charge was made.');
    setParams({}, { replace: true });
    // The webhook may land a moment after the redirect.
    const t = setTimeout(() => qc.invalidateQueries({ queryKey: ['me'] }), 4000);
    return () => clearTimeout(t);
  }, [params, setParams, qc]);

  async function checkout(plan: string, provider: 'stripe' | 'razorpay') {
    setBusy(`${plan}:${provider}`);
    try { const r = await api.post<{ url: string }>('/api/billing/checkout', { plan, provider }); window.location.href = r.url; }
    catch (e) { toast.error('Could not start checkout', errMsg(e)); setBusy(''); }
  }
  async function portal() {
    setBusy('portal');
    try { const r = await api.post<{ url: string }>('/api/billing/portal'); window.location.href = r.url; }
    catch (e) { toast.error('Could not open billing portal', errMsg(e)); setBusy(''); }
  }
  async function cancel() {
    if (!confirm('Cancel the subscription? You keep paid features until the end of the current billing period.')) return;
    setBusy('cancel');
    try { await api.post('/api/billing/cancel'); toast.success('Cancellation requested', 'The plan stays active until the period ends.'); qc.invalidateQueries({ queryKey: ['me'] }); }
    catch (e) { toast.error('Could not cancel', errMsg(e)); } finally { setBusy(''); }
  }

  if (!ws) return null;
  if (!s.data?.saas) {
    return (
      <div className="mx-auto max-w-3xl p-6 lg:p-8">
        <PageHeader title="Plan & usage" />
        <Card className="p-6 text-sm">This is a self-hosted installation: billing is disabled and nothing is limited. Set <code>SAAS_MODE=true</code> to offer paid plans (see docs/DEPLOYMENT.md).</Card>
      </div>
    );
  }
  const live = ws.billingStatus && ['active', 'trialing', 'past_due', 'pending'].includes(ws.billingStatus);
  const prov = plans.data?.providers;
  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 lg:p-8">
      <PageHeader title="Plan & usage" description={`${ws.name} is on the ${ws.planName} plan.`} />

      <Card className="grid gap-6 p-6 md:grid-cols-[1fr_1.4fr]">
        <div className="space-y-2">
          <div className="flex items-center gap-2"><h2 className="text-lg font-semibold">{ws.planName}</h2>{ws.billingStatus && <Badge tone={ws.billingStatus === 'active' ? 'success' : ws.billingStatus === 'past_due' ? 'warn' : undefined}>{ws.billingStatus.replace('_', ' ')}</Badge>}</div>
          {ws.currentPeriodEnd && <p className="text-sm text-muted">Current period ends {new Date(ws.currentPeriodEnd).toLocaleDateString()}.</p>}
          {ws.billingStatus === 'past_due' && <p className="text-sm text-warn">The last payment failed. Update the payment method to keep paid features after the period ends.</p>}
          {owner && live && (
            <div className="flex flex-wrap gap-2 pt-2">
              {ws.billingProvider === 'stripe' && <Button variant="outline" onClick={portal} loading={busy === 'portal'}><CreditCard className="h-4 w-4" />Manage billing</Button>}
              <Button variant="ghost" onClick={cancel} loading={busy === 'cancel'}>Cancel subscription</Button>
            </div>
          )}
          {!owner && <p className="text-xs text-muted">Only the workspace owner can change the plan.</p>}
        </div>
        <div className="space-y-3">
          <Meter label={`Exports this month (${ws.usage?.period})`} used={ws.usage?.exports ?? 0} limit={ws.limits.exportsPerMonth} />
          {ai.data?.hosted.available && <Meter label="Hosted AI generations this month" used={ai.data.hosted.used ?? 0} limit={ai.data.hosted.granted ?? 0} />}
          <Meter label="Storage" used={Number(mb(ws.usage?.storageBytes ?? 0))} limit={ws.limits.storageMb} unit=" MB" />
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        {plans.data?.plans.map((p) => {
          const current = ws.plan === p.id;
          const prices = Object.entries(p.prices);
          return (
            <Card key={p.id} className={cn('flex flex-col p-6', current && 'border-primary')}>
              <div className="mb-1 flex items-center gap-2"><h3 className="text-lg font-bold">{p.name}</h3>{current && <Badge tone="primary">Current</Badge>}</div>
              <p className="mb-3 text-sm text-muted">{p.tagline}</p>
              <div className="mb-4 text-2xl font-bold">{p.id === 'free' ? 'Free' : prices.length ? prices.map(([c, a]) => money(a, c)).join(' / ') : 'Contact us'}{p.id !== 'free' && prices.length > 0 && <span className="text-sm font-normal text-muted"> /month</span>}</div>
              <ul className="mb-6 flex-1 space-y-2 text-sm">{p.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />{f}</li>)}</ul>
              {p.id !== 'free' && owner && !current && !live && (
                <div className="space-y-2">
                  {prov?.stripe && <Button className="w-full" onClick={() => checkout(p.id, 'stripe')} loading={busy === `${p.id}:stripe`}>Upgrade · card{p.prices.USD ? ` (${money(p.prices.USD, 'USD')})` : ''}</Button>}
                  {prov?.razorpay && <Button variant={prov.stripe ? 'outline' : 'default'} className="w-full" onClick={() => checkout(p.id, 'razorpay')} loading={busy === `${p.id}:razorpay`}>Upgrade · UPI / cards India{p.prices.INR ? ` (${money(p.prices.INR, 'INR')})` : ''}</Button>}
                  {!prov?.stripe && !prov?.razorpay && <p className="text-xs text-muted">Payments are not configured on this server yet.</p>}
                </div>
              )}
              {p.id !== 'free' && owner && !current && live && <p className="text-xs text-muted">{ws.billingProvider === 'stripe' ? 'Use “Manage billing” to switch plans.' : 'Cancel the current subscription first, then choose the new plan when it ends.'}</p>}
            </Card>
          );
        })}
      </div>
      <p className="text-xs text-muted">Prices exclude applicable taxes. Payments are processed by Stripe or Razorpay; this app never sees card details.</p>
    </div>
  );
}
