// SaaS-mode behaviour: verification, password reset, workspaces & roles, plan quotas, watermark,
// payment webhooks (signature checks + idempotency), hosted AI credits and the calendar.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import crypto from 'node:crypto';
import request from 'supertest';
import Stripe from 'stripe';

Object.assign(process.env, {
  SAAS_MODE: 'true', APP_URL: 'https://studio.test', APP_NAME: 'Studio Test',
  STRIPE_SECRET_KEY: 'sk_test_dummy', STRIPE_WEBHOOK_SECRET: 'whsec_test_secret', STRIPE_PRICE_PRO: 'price_pro', STRIPE_PRICE_TEAM: 'price_team',
  RAZORPAY_KEY_ID: 'rzp_test_dummy', RAZORPAY_KEY_SECRET: 'dummy', RAZORPAY_WEBHOOK_SECRET: 'rzp_whsec', RAZORPAY_PLAN_PRO: 'plan_pro', RAZORPAY_PLAN_TEAM: 'plan_team',
  PLATFORM_AI_PROVIDER: 'mock', PLATFORM_AI_KEY: 'test-platform-key',
});
const { SEED_PROJECTS } = await import('@studio/shared');
const { connectDb } = await import('../src/db/index.js');
const { createApp } = await import('../src/app.js');
const { closeRenderer } = await import('../src/export/renderer.js');
const { testOutbox } = await import('../src/lib/mail.js');

type Db = Awaited<ReturnType<typeof connectDb>>;
let db: Db;
let app: ReturnType<typeof createApp>;
const H = { 'x-studio-csrf': '1' };
const PW = 'correct horse battery';

const linkIn = (to: string, path: string) => {
  const m = [...testOutbox].reverse().find((x) => x.to === to && x.text.includes(path));
  return m ? new URL(m.text.match(/https:\/\/\S+/)![0]).searchParams.get('token')! : null;
};
async function signup(email: string, verify = true) {
  const agent = request.agent(app);
  const r = await agent.post('/api/auth/register').set(H).send({ email, name: 'Test User', password: PW, acceptTerms: true });
  expect(r.status).toBe(201);
  if (verify) expect((await agent.post('/api/auth/verify-email').set(H).send({ token: linkIn(email, '/verify-email') })).status).toBe(200);
  return agent;
}
const me = async (a: request.Agent) => (await a.get('/api/auth/me')).body;

beforeAll(async () => { db = await connectDb({ inMemory: true }); app = createApp(db); });
afterAll(async () => { await closeRenderer(); });

describe('accounts', () => {
  it('requires accepting the terms and verifying email before using the app', async () => {
    const r = await request(app).post('/api/auth/register').set(H).send({ email: 'noterms@example.com', name: 'X', password: PW });
    expect(r.status).toBe(400);
    const agent = await signup('verify@example.com', false);
    const blocked = await agent.get('/api/projects');
    expect(blocked.status).toBe(403);
    expect(blocked.body.details[0].message).toBe('email_unverified');
    expect((await agent.post('/api/auth/verify-email').set(H).send({ token: 'bogus' })).status).toBe(400);
    const token = linkIn('verify@example.com', '/verify-email')!;
    expect((await agent.post('/api/auth/verify-email').set(H).send({ token })).status).toBe(200);
    expect((await agent.post('/api/auth/verify-email').set(H).send({ token })).status).toBe(400); // single use
    expect((await agent.get('/api/projects')).status).toBe(200);
    const m = await me(agent);
    expect(m.workspace.plan).toBe('free');
    expect(m.workspace.onboarded).toBe(false);
    // SaaS sign-ups start with a neutral brand, not the operator's.
    const brands = await agent.get('/api/brands');
    expect(JSON.stringify(brands.body)).not.toContain('AIInterviewStack');
    expect((await agent.get('/api/projects')).body.total).toBe(0);
  });

  it('resets a password via emailed token and ends other sessions', async () => {
    const a1 = await signup('reset@example.com');
    const forgot = await request(app).post('/api/auth/forgot-password').set(H).send({ email: 'reset@example.com' });
    expect(forgot.status).toBe(200);
    expect((await request(app).post('/api/auth/forgot-password').set(H).send({ email: 'nobody@example.com' })).status).toBe(200); // no account enumeration
    const token = linkIn('reset@example.com', '/reset-password')!;
    const a2 = request.agent(app);
    expect((await a2.post('/api/auth/reset-password').set(H).send({ token, password: 'a brand new password' })).status).toBe(200);
    expect((await a1.get('/api/auth/me')).status).toBe(401); // old session revoked
    expect((await a2.get('/api/auth/me')).status).toBe(200);
    expect((await request(app).post('/api/auth/login').set(H).send({ email: 'reset@example.com', password: PW })).status).toBe(401);
  });

  it('exports and deletes an account with all owned data', async () => {
    const a = await signup('leaver@example.com');
    await a.post('/api/projects').set(H).send({ content: SEED_PROJECTS[0].content });
    const exp = await a.get('/api/auth/export');
    expect(exp.status).toBe(200);
    expect(JSON.stringify(exp.body)).not.toContain('passwordHash');
    const wsId = (await me(a)).workspace.id;
    expect((await a.delete('/api/auth/me').set(H).send({ confirmEmail: 'leaver@example.com', password: 'wrong' })).status).toBe(400);
    expect((await a.delete('/api/auth/me').set(H).send({ confirmEmail: 'leaver@example.com', password: PW })).status).toBe(200);
    expect(await db.users.findOne({ email: 'leaver@example.com' })).toBeNull();
    expect(await db.projects.count({ workspaceId: wsId })).toBe(0);
  });
});

describe('workspaces and roles', () => {
  it('invites a reviewer who can approve but not edit', async () => {
    const owner = await signup('owner2@example.com');
    const wsId = (await me(owner)).workspace.id;
    // Free plan has a single seat.
    expect((await owner.post('/api/workspaces/current/invites').set(H).send({ email: 'rev@example.com', role: 'reviewer' })).status).toBe(402);
    await db.workspaces.update(wsId, { plan: 'team' }); // manual grant
    expect((await owner.post('/api/workspaces/current/invites').set(H).send({ email: 'rev@example.com', role: 'reviewer' })).status).toBe(201);
    const token = linkIn('rev@example.com', '/invite')!;
    const wrong = await signup('other@example.com');
    expect((await wrong.post('/api/workspaces/invites/accept').set(H).send({ token })).status).toBe(403);
    const rev = await signup('rev@example.com');
    expect((await rev.post('/api/workspaces/invites/accept').set(H).send({ token })).status).toBe(200);
    const rm = await me(rev);
    expect(rm.workspace.id).toBe(wsId);
    expect(rm.workspace.role).toBe('reviewer');
    expect(rm.workspaces.length).toBe(2);

    const p = (await owner.post('/api/projects').set(H).send({ content: SEED_PROJECTS[1].content })).body.project;
    expect((await rev.get(`/api/projects/${p._id}`)).status).toBe(200);
    expect((await rev.put(`/api/projects/${p._id}`).set(H).send({ title: 'nope' })).status).toBe(403);
    expect((await rev.post('/api/projects').set(H).send({ content: SEED_PROJECTS[1].content })).status).toBe(403);
    expect((await rev.post(`/api/projects/${p._id}/approve`).set(H).send({})).status).toBe(200);
    expect((await rev.post('/api/billing/checkout').set(H).send({ plan: 'pro', provider: 'stripe' })).status).toBe(403);

    // Switching back to their own workspace hides the shared project.
    const own = rm.workspaces.find((w: { id: string }) => w.id !== wsId).id;
    expect((await rev.post('/api/workspaces/switch').set(H).send({ workspaceId: own })).status).toBe(200);
    expect((await rev.get(`/api/projects/${p._id}`)).status).toBe(404);

    // Owner removes the reviewer; access is gone.
    const members = (await owner.get('/api/workspaces/current/members')).body.members;
    const revId = members.find((m: { email: string }) => m.email === 'rev@example.com').userId;
    expect((await owner.delete(`/api/workspaces/current/members/${revId}`).set(H)).status).toBe(200);
    expect((await rev.post('/api/workspaces/switch').set(H).send({ workspaceId: wsId })).status).toBe(404);
  });
});

describe('plans and quotas', () => {
  it('limits brands and monthly exports, and watermarks free exports on the server', async () => {
    const a = await signup('free@example.com');
    const brand = (await a.get('/api/brands')).body.brands[0];
    const nb = await a.post('/api/brands').set(H).send({ ...brand, _id: undefined, workspaceId: undefined, createdAt: undefined, updatedAt: undefined, name: 'Second' });
    expect(nb.status).toBe(402);
    const scene = (await a.post('/api/projects').set(H).send({ content: SEED_PROJECTS[2].content })).body.project.scene;
    const svg = await a.post('/api/export/render').set(H).send({ scenes: [scene], format: 'svg' });
    expect(svg.status).toBe(200);
    expect(svg.text ?? svg.body.toString()).toContain('Made with Studio Test');
    const wsId = (await me(a)).workspace.id;
    const u = await db.usage.findOne({ workspaceId: wsId });
    await db.usage.update(u!._id, { exports: 10 });
    const over = await a.post('/api/export/render').set(H).send({ scenes: [scene], format: 'svg' });
    expect(over.status).toBe(402);
    expect(over.body.details[0].path).toBe('quota');
    const m = await me(a);
    expect(m.workspace.usage.exports).toBe(10);
    expect(m.workspace.limits.exportsPerMonth).toBe(10);
  });
});

describe('carousels', () => {
  it('generates multi-slide projects within the plan limit and versions every slide', async () => {
    const a = await signup('carousel@example.com');
    const c = await a.post('/api/projects').set(H).send({ content: SEED_PROJECTS[6].content, carousel: true, sizePresetId: 'ig-portrait' });
    expect(c.status).toBe(201);
    const p = c.body.project;
    expect(1 + p.slides.length).toBe(4); // free plan: 4 slides max (cover + 2 body + closing)
    expect(p.templateId).toBe('carousel');
    const list = await a.get('/api/projects');
    expect(list.body.items[0].slideCount).toBe(4);
    expect(list.body.items[0].slides).toBeUndefined();
    const five = [...p.slides, p.slides[0]];
    expect((await a.put(`/api/projects/${p._id}`).set(H).send({ slides: five })).status).toBe(402);
    const v = await a.post(`/api/projects/${p._id}/versions`).set(H).send({ label: 'snap' });
    expect(v.status).toBe(201);
    expect((await a.put(`/api/projects/${p._id}`).set(H).send({ slides: [] })).body.project.slides).toBeUndefined();
    const restored = await a.post(`/api/projects/${p._id}/versions/${v.body.version._id}/restore`).set(H);
    expect(restored.body.project.slides.length).toBe(3);
    const pdf = await a.post('/api/export/render').set(H).send({ scenes: [p.scene, ...p.slides], format: 'pdf' });
    expect(pdf.status).toBe(200);
    expect((await a.post('/api/export/render').set(H).send({ scenes: [p.scene, ...five], format: 'pdf' })).status).toBe(402);
  });
});

describe('billing webhooks', () => {
  const stripeSig = (payload: string) => Stripe.webhooks.generateTestHeaderString({ payload, secret: 'whsec_test_secret' });

  it('upgrades on a signed Stripe event, ignores replays and rejects bad signatures', async () => {
    const a = await signup('payer@example.com');
    const wsId = (await me(a)).workspace.id;
    const event = { id: 'evt_1', object: 'event', type: 'checkout.session.completed', data: { object: { object: 'checkout.session', client_reference_id: wsId, subscription: 'sub_1', customer: 'cus_1', metadata: { workspaceId: wsId, planId: 'pro' } } } };
    const payload = JSON.stringify(event);
    const bad = await request(app).post('/api/billing/webhook/stripe').set('stripe-signature', 't=1,v1=deadbeef').set('content-type', 'application/json').send(payload);
    expect(bad.status).toBe(400);
    const ok = await request(app).post('/api/billing/webhook/stripe').set('stripe-signature', stripeSig(payload)).set('content-type', 'application/json').send(payload);
    expect(ok.status).toBe(200);
    let m = await me(a);
    expect(m.workspace.plan).toBe('pro');
    expect(m.workspace.limits.watermark).toBe(false);

    const end = Math.floor(Date.now() / 1000) + 86400 * 30;
    const del = JSON.stringify({ id: 'evt_2', object: 'event', type: 'customer.subscription.deleted', data: { object: { object: 'subscription', id: 'sub_1', customer: 'cus_1', status: 'canceled', metadata: { workspaceId: wsId, planId: 'pro' }, items: { data: [{ price: { id: 'price_pro' }, current_period_end: end }] } } } });
    expect((await request(app).post('/api/billing/webhook/stripe').set('stripe-signature', stripeSig(del)).set('content-type', 'application/json').send(del)).status).toBe(200);
    m = await me(a);
    expect(m.workspace.plan).toBe('free');
    // Replaying the first event must not re-upgrade.
    expect((await request(app).post('/api/billing/webhook/stripe').set('stripe-signature', stripeSig(payload)).set('content-type', 'application/json').send(payload)).status).toBe(200);
    expect((await me(a)).workspace.plan).toBe('free');
  });

  it('verifies Razorpay HMAC signatures and maps subscription states', async () => {
    const a = await signup('rzp@example.com');
    const wsId = (await me(a)).workspace.id;
    const body = JSON.stringify({ event: 'subscription.activated', created_at: 1, payload: { subscription: { entity: { id: 'sub_R1', plan_id: 'plan_team', status: 'active', current_end: Math.floor(Date.now() / 1000) + 86400, notes: { workspaceId: wsId, planId: 'team' } } } } });
    const sig = crypto.createHmac('sha256', 'rzp_whsec').update(body).digest('hex');
    expect((await request(app).post('/api/billing/webhook/razorpay').set('x-razorpay-signature', sig.replace(/^./, sig[0] === 'a' ? 'b' : 'a')).set('content-type', 'application/json').send(body)).status).toBe(400);
    expect((await request(app).post('/api/billing/webhook/razorpay').set('x-razorpay-signature', sig).set('x-razorpay-event-id', 'e1').set('content-type', 'application/json').send(body)).status).toBe(200);
    const m = await me(a);
    expect(m.workspace.plan).toBe('team');
    expect(m.workspace.limits.members).toBe(10);
  });

  it('lists plans with configured prices and providers', async () => {
    const r = await request(app).get('/api/billing/plans');
    expect(r.body.providers).toEqual({ stripe: true, razorpay: true });
    expect(r.body.plans.find((p: { id: string }) => p.id === 'pro').prices).toEqual({ USD: 12, INR: 999 });
  });
});

describe('hosted AI credits', () => {
  it('blocks free plans and meters paid ones', async () => {
    const a = await signup('credits@example.com');
    const wsId = (await me(a)).workspace.id;
    const free = await a.post('/api/content/generate').set(H).send({ topic: 'Rate limiting', provider: 'hosted' });
    expect(free.status).toBe(402);
    await db.workspaces.update(wsId, { plan: 'pro' });
    const ok = await a.post('/api/content/generate').set(H).send({ topic: 'Rate limiting', provider: 'hosted' });
    expect(ok.status).toBe(200);
    expect(ok.body.provider).toBe('hosted');
    const s = await a.get('/api/ai/settings');
    expect(s.body.hosted).toMatchObject({ available: true, granted: 100, used: 1 });
    expect(JSON.stringify(s.body)).not.toContain('test-platform-key');
  });
});

describe('calendar', () => {
  it('schedules only approved content, records publication with a URL and serves a private ICS feed', async () => {
    const a = await signup('cal@example.com');
    const p = (await a.post('/api/projects').set(H).send({ content: SEED_PROJECTS[0].content })).body.project;
    const at = new Date(Date.now() + 86400_000).toISOString();
    expect((await a.put(`/api/calendar/${p._id}/schedule`).set(H).send({ at, platform: 'LinkedIn' })).status).toBe(400);
    await a.post(`/api/projects/${p._id}/approve`).set(H).send({});
    const s = await a.put(`/api/calendar/${p._id}/schedule`).set(H).send({ at, platform: 'LinkedIn', note: 'Morning slot' });
    expect(s.status).toBe(200);
    expect(s.body.item.status).toBe('scheduled');
    const from = new Date(Date.now() - 86400_000).toISOString(), to = new Date(Date.now() + 7 * 86400_000).toISOString();
    const cal = await a.get(`/api/calendar?from=${from}&to=${to}`);
    expect(cal.body.items.length).toBe(1);
    const feed = await a.post('/api/calendar/feed').set(H);
    const path = new URL(feed.body.url).pathname;
    const ics = await request(app).get(path);
    expect(ics.status).toBe(200);
    expect(ics.text).toContain('BEGIN:VEVENT');
    expect(ics.text).toContain('LinkedIn');
    expect((await request(app).get('/api/calendar/feed/' + 'x'.repeat(32) + '.ics')).status).toBe(404);
    expect((await a.post(`/api/calendar/${p._id}/published`).set(H).send({ url: 'javascript:alert(1)' })).status).toBe(400);
    const pub = await a.post(`/api/calendar/${p._id}/published`).set(H).send({ url: 'https://www.linkedin.com/posts/example' });
    expect(pub.body.item.status).toBe('published');
  });
});

describe('admin', () => {
  it('is restricted to platform administrators', async () => {
    const first = await db.users.findOne({ role: 'admin' });
    expect(first).not.toBeNull();
    const a = await signup('notadmin@example.com');
    expect((await a.get('/api/admin/overview')).status).toBe(403);
  });
});
