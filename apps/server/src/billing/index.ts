import crypto from 'node:crypto';
import Stripe from 'stripe';
import Razorpay from 'razorpay';
import type { Db, WorkspaceDoc, UserDoc, PlanId } from '../db/index.js';
import { config } from '../config.js';
import { HttpError } from '../lib/http.js';
import { log } from '../lib/log.js';

export type Provider = 'stripe' | 'razorpay';
type Status = NonNullable<WorkspaceDoc['billing']>['status'];

const stripeOn = () => !!(config.STRIPE_SECRET_KEY && config.STRIPE_PRICE_PRO && config.STRIPE_PRICE_TEAM);
const razorpayOn = () => !!(config.RAZORPAY_KEY_ID && config.RAZORPAY_KEY_SECRET && config.RAZORPAY_PLAN_PRO && config.RAZORPAY_PLAN_TEAM);
export const providersAvailable = () => ({ stripe: stripeOn(), razorpay: razorpayOn() });

let stripeClient: Stripe | null = null;
const stripe = () => (stripeClient ??= new Stripe(config.STRIPE_SECRET_KEY ?? 'sk_test_unconfigured'));
let rzpClient: Razorpay | null = null;
const rzp = () => (rzpClient ??= new Razorpay({ key_id: config.RAZORPAY_KEY_ID!, key_secret: config.RAZORPAY_KEY_SECRET! }));

const stripePrice = (p: PlanId) => (p === 'team' ? config.STRIPE_PRICE_TEAM : config.STRIPE_PRICE_PRO);
const rzpPlan = (p: PlanId) => (p === 'team' ? config.RAZORPAY_PLAN_TEAM : config.RAZORPAY_PLAN_PRO);
const planFromStripePrice = (id?: string): PlanId | undefined => (id === config.STRIPE_PRICE_TEAM ? 'team' : id === config.STRIPE_PRICE_PRO ? 'pro' : undefined);
const planFromRzp = (id?: string): PlanId | undefined => (id === config.RAZORPAY_PLAN_TEAM ? 'team' : id === config.RAZORPAY_PLAN_PRO ? 'pro' : undefined);

const hasLiveSubscription = (ws: WorkspaceDoc) => !!ws.billing?.subscriptionId && ['active', 'trialing', 'past_due', 'pending'].includes(ws.billing.status);

/** Starts a subscription purchase and returns the hosted payment page to redirect to. */
export async function createCheckout(ws: WorkspaceDoc, user: UserDoc, plan: 'pro' | 'team', provider: Provider): Promise<{ url: string }> {
  if (hasLiveSubscription(ws)) throw new HttpError(409, 'This workspace already has a subscription. Use "Manage billing" to change it.');
  const meta = { workspaceId: ws._id, planId: plan };
  if (provider === 'stripe') {
    if (!stripeOn()) throw new HttpError(400, 'Card payments (Stripe) are not configured.');
    const s = await stripe().checkout.sessions.create({
      mode: 'subscription',
      line_items: [{ price: stripePrice(plan)!, quantity: 1 }],
      client_reference_id: ws._id,
      ...(ws.billing?.provider === 'stripe' && ws.billing.customerId ? { customer: ws.billing.customerId } : { customer_email: user.email }),
      subscription_data: { metadata: meta },
      metadata: meta,
      allow_promotion_codes: true,
      success_url: `${config.appUrl}/billing?status=success`,
      cancel_url: `${config.appUrl}/billing?status=cancelled`,
    });
    if (!s.url) throw new HttpError(502, 'Stripe did not return a checkout URL.');
    return { url: s.url };
  }
  if (!razorpayOn()) throw new HttpError(400, 'Razorpay is not configured.');
  // total_count is required by Razorpay: bill monthly for up to 10 years unless cancelled.
  const sub = (await rzp().subscriptions.create({ plan_id: rzpPlan(plan)!, total_count: 120, customer_notify: 1, notes: meta })) as { id: string; short_url?: string; status: string };
  if (!sub.short_url) throw new HttpError(502, 'Razorpay did not return a payment link.');
  return { url: sub.short_url };
}

/** Stripe's customer portal (change card, plan, cancel, invoices). */
export async function billingPortal(ws: WorkspaceDoc): Promise<{ url: string }> {
  if (ws.billing?.provider !== 'stripe' || !ws.billing.customerId) throw new HttpError(400, 'No Stripe customer for this workspace.');
  const s = await stripe().billingPortal.sessions.create({ customer: ws.billing.customerId, return_url: `${config.appUrl}/billing` });
  return { url: s.url };
}

export async function cancelSubscription(ws: WorkspaceDoc, atPeriodEnd = true): Promise<void> {
  const b = ws.billing;
  if (!b?.subscriptionId) return;
  if (b.provider === 'stripe') {
    if (atPeriodEnd) await stripe().subscriptions.update(b.subscriptionId, { cancel_at_period_end: true });
    else await stripe().subscriptions.cancel(b.subscriptionId);
  } else {
    await rzp().subscriptions.cancel(b.subscriptionId, atPeriodEnd);
  }
}

// ---- Webhooks ----

/** Records an event id; returns false if it was already processed (providers retry deliveries). */
async function firstDelivery(db: Db, provider: Provider, eventId: string, type: string, workspaceId?: string): Promise<boolean> {
  if (await db.billingEvents.findOne({ provider, eventId })) return false;
  try { await db.billingEvents.insert({ provider, eventId, type, workspaceId }); } catch { return false; } // unique index race
  return true;
}

async function applyBilling(db: Db, workspaceId: string | undefined, subscriptionId: string | undefined, patch: Partial<NonNullable<WorkspaceDoc['billing']>> & { provider: Provider }, plan?: PlanId) {
  let ws = workspaceId ? await db.workspaces.findById(workspaceId) : null;
  if (!ws && subscriptionId) ws = await db.workspaces.findOne({ 'billing.subscriptionId': subscriptionId });
  if (!ws) { log.warn({ workspaceId, subscriptionId }, 'billing webhook for unknown workspace'); return; }
  const billing = { ...(ws.billing ?? { status: 'pending' as Status }), ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) } as NonNullable<WorkspaceDoc['billing']>;
  const upd: Partial<WorkspaceDoc> = { billing };
  if (plan) { upd.plan = plan; billing.planId = plan; }
  // Paid access ends with the subscription; data and settings are kept on the free plan.
  if (billing.status === 'canceled') upd.plan = 'free';
  await db.workspaces.update(ws._id, upd);
  log.info({ workspaceId: ws._id, status: billing.status, plan: upd.plan ?? ws.plan }, 'billing updated');
}

const stripeStatus = (s: string): Status => (({ active: 'active', trialing: 'trialing', past_due: 'past_due', incomplete: 'incomplete' } as Record<string, Status>)[s] ?? 'canceled');

export async function handleStripeWebhook(db: Db, raw: Buffer, signature: string | undefined): Promise<void> {
  if (!config.STRIPE_WEBHOOK_SECRET) throw new HttpError(400, 'Stripe webhooks are not configured');
  let event: Stripe.Event;
  try { event = stripe().webhooks.constructEvent(raw, signature ?? '', config.STRIPE_WEBHOOK_SECRET); }
  catch { throw new HttpError(400, 'Invalid Stripe signature'); }
  const obj = event.data.object as unknown as Record<string, unknown>;
  const meta = (obj.metadata ?? {}) as Record<string, string>;
  if (!(await firstDelivery(db, 'stripe', event.id, event.type, meta.workspaceId))) return;
  switch (event.type) {
    case 'checkout.session.completed': {
      const s = event.data.object as Stripe.Checkout.Session;
      const wsId = s.client_reference_id ?? meta.workspaceId;
      const subId = typeof s.subscription === 'string' ? s.subscription : s.subscription?.id;
      const custId = typeof s.customer === 'string' ? s.customer : s.customer?.id;
      await applyBilling(db, wsId, subId, { provider: 'stripe', customerId: custId, subscriptionId: subId, status: 'active' }, (meta.planId as PlanId) || undefined);
      break;
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': {
      const sub = event.data.object as Stripe.Subscription & { current_period_end?: number };
      const item = sub.items?.data?.[0] as (Stripe.SubscriptionItem & { current_period_end?: number }) | undefined;
      const end = sub.current_period_end ?? item?.current_period_end;
      const status = event.type === 'customer.subscription.deleted' ? 'canceled' : stripeStatus(sub.status);
      await applyBilling(db, meta.workspaceId, sub.id, {
        provider: 'stripe', subscriptionId: sub.id, customerId: typeof sub.customer === 'string' ? sub.customer : sub.customer?.id, status,
        currentPeriodEnd: end ? new Date(end * 1000).toISOString() : undefined,
      }, planFromStripePrice(item?.price?.id) ?? ((meta.planId as PlanId) || undefined));
      break;
    }
    default: break; // other events are acknowledged and ignored
  }
}

const rzpStatus = (s: string): Status => (({ active: 'active', authenticated: 'pending', created: 'pending', pending: 'past_due', halted: 'past_due' } as Record<string, Status>)[s] ?? 'canceled');

export async function handleRazorpayWebhook(db: Db, raw: Buffer, signature: string | undefined, eventId: string | undefined): Promise<void> {
  if (!config.RAZORPAY_WEBHOOK_SECRET) throw new HttpError(400, 'Razorpay webhooks are not configured');
  const expected = crypto.createHmac('sha256', config.RAZORPAY_WEBHOOK_SECRET).update(raw).digest('hex');
  if (!signature || signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) throw new HttpError(400, 'Invalid Razorpay signature');
  const body = JSON.parse(raw.toString('utf8')) as { event: string; created_at?: number; payload?: { subscription?: { entity?: { id: string; plan_id?: string; status: string; current_end?: number; notes?: Record<string, string> } } } };
  const sub = body.payload?.subscription?.entity;
  if (!sub || !body.event.startsWith('subscription.')) return;
  const id = eventId ?? `${sub.id}:${body.event}:${body.created_at ?? ''}`;
  if (!(await firstDelivery(db, 'razorpay', id, body.event, sub.notes?.workspaceId))) return;
  await applyBilling(db, sub.notes?.workspaceId, sub.id, {
    provider: 'razorpay', subscriptionId: sub.id, status: rzpStatus(sub.status),
    currentPeriodEnd: sub.current_end ? new Date(sub.current_end * 1000).toISOString() : undefined,
  }, planFromRzp(sub.plan_id) ?? ((sub.notes?.planId as PlanId) || undefined));
}
