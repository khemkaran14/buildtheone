import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { ah, parse, HttpError, notFound } from '../lib/http.js';
import { requireAuth, requirePerm, audit } from '../lib/auth.js';
import { createWorkspace, deleteWorkspaceData } from '../lib/workspace.js';
import { limitsFor, assertCount } from '../lib/plan.js';
import { sendMail, actionMail } from '../lib/mail.js';
import { sha256 } from '../lib/crypto.js';
import { cancelSubscription } from '../billing/index.js';
import { config } from '../config.js';

const r = Router();
const signedIn = ah(async (req, _res, next) => { if (!req.user) throw new HttpError(401, 'Not signed in'); next(); });

// ---- Workspaces of the current user ----
r.post('/', signedIn, ah(async (req, res) => {
  const { name } = parse(z.object({ name: z.string().trim().min(1).max(80) }), req.body);
  // Abuse guard: free workspaces are cheap to create, so cap how many one person owns.
  if ((await req.db.workspaces.count({ ownerUserId: req.user!._id })) >= 10) throw new HttpError(400, 'You can own at most 10 workspaces.');
  const ws = await createWorkspace(req.db, req.user!, name, false);
  res.status(201).json({ workspace: { id: ws._id, name: ws.name } });
}));

r.post('/switch', signedIn, ah(async (req, res) => {
  const { workspaceId } = parse(z.object({ workspaceId: z.string().max(64) }), req.body);
  if (!(await req.db.memberships.findOne({ workspaceId, userId: req.user!._id }))) throw notFound('Workspace');
  await req.db.users.update(req.user!._id, { currentWorkspaceId: workspaceId });
  res.json({ ok: true });
}));

// ---- Current workspace ----
r.put('/current', requireAuth, requirePerm('manage'), ah(async (req, res) => {
  const b = parse(z.object({ name: z.string().trim().min(1).max(80).optional(), onboarded: z.boolean().optional() }), req.body);
  const ws = await req.db.workspaces.update(req.ws!._id, b);
  res.json({ workspace: { id: ws!._id, name: ws!.name, onboarded: ws!.onboarded } });
}));

r.delete('/current', requireAuth, requirePerm('billing'), ah(async (req, res) => {
  const { confirmName } = parse(z.object({ confirmName: z.string() }), req.body);
  const ws = req.ws!;
  if (confirmName !== ws.name) throw new HttpError(400, 'Type the workspace name to confirm.');
  if ((await req.db.memberships.count({ userId: req.user!._id })) <= 1) throw new HttpError(400, 'This is your only workspace. Delete your account instead.');
  if (ws.billing?.subscriptionId && ws.billing.status !== 'canceled') await cancelSubscription(ws, false);
  await deleteWorkspaceData(req.db, ws._id);
  await audit(req, 'workspace.deleted', { target: ws._id });
  res.json({ ok: true });
}));

// ---- Members ----
r.get('/current/members', requireAuth, ah(async (req, res) => {
  const ms = await req.db.memberships.find({ workspaceId: req.ws!._id }, { sort: { createdAt: 1 } });
  const members = await Promise.all(ms.map(async (m) => { const u = await req.db.users.findById(m.userId); return { userId: m.userId, role: m.role, name: u?.name ?? 'Deleted user', email: u?.email ?? '', joinedAt: m.createdAt }; }));
  const invites = (await req.db.invites.find({ workspaceId: req.ws!._id, acceptedAt: { $exists: false } })).filter((i) => i.expiresAt > new Date().toISOString())
    .map((i) => ({ id: i._id, email: i.email, role: i.role, expiresAt: i.expiresAt }));
  res.json({ members, invites, limit: limitsFor(req.ws!).members });
}));

const Role = z.enum(['admin', 'editor', 'reviewer']);
r.post('/current/invites', requireAuth, requirePerm('manage'), ah(async (req, res) => {
  const b = parse(z.object({ email: z.string().trim().toLowerCase().email().max(200), role: Role }), req.body);
  const ws = req.ws!;
  const pending = (await req.db.invites.find({ workspaceId: ws._id, acceptedAt: { $exists: false } })).filter((i) => i.expiresAt > new Date().toISOString());
  await assertCount((await req.db.memberships.count({ workspaceId: ws._id })) + pending.length, limitsFor(ws).members, 'members (including pending invites)');
  const existing = await req.db.users.findOne({ email: b.email });
  if (existing && (await req.db.memberships.findOne({ workspaceId: ws._id, userId: existing._id }))) throw new HttpError(409, 'Already a member.');
  for (const old of pending.filter((i) => i.email === b.email)) await req.db.invites.delete(old._id);
  const token = crypto.randomBytes(32).toString('base64url');
  await req.db.invites.insert({ workspaceId: ws._id, email: b.email, role: b.role, tokenHash: sha256(token), invitedBy: req.user!._id, expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString() });
  await sendMail(actionMail(b.email, `${req.user!.name} invited you to ${ws.name}`, `${req.user!.name} invited you to join the "${ws.name}" workspace on ${config.APP_NAME} as ${b.role}.`, 'Accept invitation', `${config.appUrl}/invite?token=${token}`, 'The invitation expires in 7 days.'));
  await audit(req, 'workspace.invite', { meta: { email: b.email, role: b.role } });
  res.status(201).json({ ok: true });
}));

r.delete('/current/invites/:id', requireAuth, requirePerm('manage'), ah(async (req, res) => {
  const inv = await req.db.invites.findById(req.params.id);
  if (!inv || inv.workspaceId !== req.ws!._id) throw notFound('Invite');
  await req.db.invites.delete(inv._id);
  res.json({ ok: true });
}));

/** Accepting requires being signed in with the invited email address. */
r.post('/invites/accept', signedIn, ah(async (req, res) => {
  const { token } = parse(z.object({ token: z.string().max(200) }), req.body);
  const inv = await req.db.invites.findOne({ tokenHash: sha256(token) });
  if (!inv || inv.acceptedAt || inv.expiresAt < new Date().toISOString()) throw new HttpError(400, 'This invitation is invalid or has expired.');
  if (inv.email !== req.user!.email) throw new HttpError(403, `This invitation was sent to ${inv.email}. Sign in with that address to accept it.`);
  if (!(await req.db.memberships.findOne({ workspaceId: inv.workspaceId, userId: req.user!._id }))) {
    await req.db.memberships.insert({ workspaceId: inv.workspaceId, userId: req.user!._id, role: inv.role });
  }
  await req.db.invites.update(inv._id, { acceptedAt: new Date().toISOString() });
  // Accepting an emailed invite proves the address.
  await req.db.users.update(req.user!._id, { currentWorkspaceId: inv.workspaceId, emailVerified: true });
  res.json({ ok: true, workspaceId: inv.workspaceId });
}));

r.put('/current/members/:userId', requireAuth, requirePerm('manage'), ah(async (req, res) => {
  const { role } = parse(z.object({ role: Role }), req.body);
  const m = await req.db.memberships.findOne({ workspaceId: req.ws!._id, userId: req.params.userId });
  if (!m) throw notFound('Member');
  if (m.role === 'owner') throw new HttpError(400, "The owner's role cannot be changed.");
  if (req.member!.role === 'admin' && m.role === 'admin' && m.userId !== req.user!._id) throw new HttpError(403, 'Only the owner can change another admin.');
  await req.db.memberships.update(m._id, { role });
  await audit(req, 'workspace.role_changed', { target: m.userId, meta: { role } });
  res.json({ ok: true });
}));

r.delete('/current/members/:userId', requireAuth, ah(async (req, res) => {
  const self = req.params.userId === req.user!._id;
  if (!self && !['owner', 'admin'].includes(req.member!.role)) throw new HttpError(403, 'Only owners and admins can remove members.');
  const m = await req.db.memberships.findOne({ workspaceId: req.ws!._id, userId: req.params.userId });
  if (!m) throw notFound('Member');
  if (m.role === 'owner') throw new HttpError(400, 'The owner cannot leave or be removed. Delete the workspace instead.');
  if (!self && req.member!.role === 'admin' && m.role === 'admin') throw new HttpError(403, 'Only the owner can remove an admin.');
  await req.db.memberships.delete(m._id);
  await audit(req, self ? 'workspace.left' : 'workspace.member_removed', { target: m.userId });
  res.json({ ok: true });
}));

export default r;
