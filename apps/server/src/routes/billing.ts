import { Router } from 'express';
import { z } from 'zod';
import { PLANS } from '@studio/shared';
import { ah, parse, HttpError } from '../lib/http.js';
import { requireAuth, requirePerm, audit } from '../lib/auth.js';
import { createCheckout, billingPortal, cancelSubscription, providersAvailable, handleStripeWebhook, handleRazorpayWebhook } from '../billing/index.js';
import { effectivePlanId } from '../lib/plan.js';
import { config } from '../config.js';

const r = Router();

r.get('/plans', (_req, res) => {
  res.json({ saas: config.saas, plans: PLANS.map((p) => ({ ...p, prices: config.planPrices[p.id] ?? {} })), providers: providersAvailable() });
});

r.post('/checkout', requireAuth, requirePerm('billing'), ah(async (req, res) => {
  if (!config.saas) throw new HttpError(400, 'Billing is disabled on this self-hosted installation.');
  const b = parse(z.object({ plan: z.enum(['pro', 'team']), provider: z.enum(['stripe', 'razorpay']) }), req.body);
  const out = await createCheckout(req.ws!, req.user!, b.plan, b.provider);
  await audit(req, 'billing.checkout_started', { meta: { plan: b.plan, provider: b.provider } });
  res.json(out);
}));

r.post('/portal', requireAuth, requirePerm('billing'), ah(async (req, res) => { res.json(await billingPortal(req.ws!)); }));

r.post('/cancel', requireAuth, requirePerm('billing'), ah(async (req, res) => {
  const ws = req.ws!;
  if (!ws.billing?.subscriptionId) throw new HttpError(400, 'No active subscription.');
  await cancelSubscription(ws, true);
  await audit(req, 'billing.cancel_requested');
  // The provider confirms via webhook; access continues until the end of the paid period.
  res.json({ ok: true, plan: effectivePlanId(ws), until: ws.billing.currentPeriodEnd ?? null });
}));

// Webhooks: raw body (mounted with express.raw in app.ts); authenticated by provider signatures.
r.post('/webhook/stripe', ah(async (req, res) => {
  await handleStripeWebhook(req.db, req.body as Buffer, req.get('stripe-signature'));
  res.json({ received: true });
}));
r.post('/webhook/razorpay', ah(async (req, res) => {
  await handleRazorpayWebhook(req.db, req.body as Buffer, req.get('x-razorpay-signature'), req.get('x-razorpay-event-id'));
  res.json({ received: true });
}));

export default r;
