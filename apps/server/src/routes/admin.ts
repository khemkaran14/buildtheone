import { Router } from 'express';
import { z } from 'zod';
import { ah, parse, HttpError } from '../lib/http.js';
import { audit } from '../lib/auth.js';
import { effectivePlanId, usageFor } from '../lib/plan.js';
import { renderQueueStats } from '../export/renderer.js';

/** Platform administration (role 'admin' on the user, not a workspace role). Mounted behind requireAdmin. */
const r = Router();

r.get('/overview', ah(async (req, res) => {
  const [users, workspaces, projects] = await Promise.all([req.db.users.count({}), req.db.workspaces.count({}), req.db.projects.count({})]);
  const all = await req.db.workspaces.find({});
  const byPlan: Record<string, number> = { free: 0, pro: 0, team: 0 };
  for (const w of all) byPlan[effectivePlanId(w)]++;
  res.json({ users, workspaces, projects, byPlan, render: renderQueueStats() });
}));

r.get('/users', ah(async (req, res) => {
  const q = z.object({ q: z.string().max(100).optional(), page: z.coerce.number().int().min(1).default(1) }).parse(req.query);
  const filter = q.q ? { email: { $regex: q.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } } : {};
  const total = await req.db.users.count(filter as never);
  const rows = await req.db.users.find(filter as never, { sort: { createdAt: -1 }, skip: (q.page - 1) * 50, limit: 50 });
  res.json({
    total, page: q.page,
    users: rows.map((u) => ({ id: u._id, email: u.email, name: u.name, role: u.role, emailVerified: u.emailVerified, disabled: !!u.disabled, google: !!u.googleId, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt })),
  });
}));

r.put('/users/:id', ah(async (req, res) => {
  const b = parse(z.object({ disabled: z.boolean().optional(), role: z.enum(['admin', 'user']).optional() }), req.body);
  const u = await req.db.users.findById(req.params.id);
  if (!u) throw new HttpError(404, 'User not found');
  if (u._id === req.user!._id) throw new HttpError(400, 'You cannot change your own administrator account here.');
  // Disabling also revokes every session of that user.
  await req.db.users.update(u._id, { ...b, ...(b.disabled ? { sessionVersion: (u.sessionVersion ?? 0) + 1 } : {}) });
  await audit(req, 'admin.user_updated', { target: u._id, meta: b });
  res.json({ ok: true });
}));

r.get('/workspaces', ah(async (req, res) => {
  const page = z.coerce.number().int().min(1).default(1).parse(req.query.page);
  const rows = await req.db.workspaces.find({}, { sort: { createdAt: -1 }, skip: (page - 1) * 50, limit: 50 });
  const out = [];
  for (const w of rows) {
    const owner = await req.db.users.findById(w.ownerUserId);
    const u = await usageFor(req.db, w._id);
    out.push({ id: w._id, name: w.name, owner: owner?.email ?? null, plan: w.plan, effectivePlan: effectivePlanId(w), billing: w.billing ? { provider: w.billing.provider, status: w.billing.status, currentPeriodEnd: w.billing.currentPeriodEnd } : null, usage: { exports: u.exports, generations: u.generations }, createdAt: w.createdAt });
  }
  res.json({ total: await req.db.workspaces.count({}), page, workspaces: out });
}));

/** Manually grant a plan (e.g. for a partner or a refund). Has no effect on a live paid subscription's billing. */
r.put('/workspaces/:id/plan', ah(async (req, res) => {
  const b = parse(z.object({ plan: z.enum(['free', 'pro', 'team']) }), req.body);
  const w = await req.db.workspaces.findById(req.params.id);
  if (!w) throw new HttpError(404, 'Workspace not found');
  if (w.billing?.subscriptionId && ['active', 'trialing', 'past_due'].includes(w.billing.status)) throw new HttpError(409, 'This workspace has a live subscription; change it through the payment provider.');
  await req.db.workspaces.update(w._id, { plan: b.plan, billing: undefined } as never);
  await audit(req, 'admin.plan_granted', { target: w._id, meta: b });
  res.json({ ok: true });
}));

r.get('/audit', ah(async (req, res) => {
  res.json({ events: await req.db.audit.find({}, { sort: { createdAt: -1 }, limit: 200 }) });
}));

export default r;
