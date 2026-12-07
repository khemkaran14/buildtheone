import crypto from 'node:crypto';
import { Router, type Request } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { DEFAULT_TIMEZONE, getPlan } from '@studio/shared';
import { ah, parse, HttpError } from '../lib/http.js';
import { setSession, clearSession, publicUser, audit } from '../lib/auth.js';
import { createWorkspace, deleteWorkspaceData, exportWorkspace } from '../lib/workspace.js';
import { effectivePlanId, limitsFor, usageFor, storageUsed } from '../lib/plan.js';
import { issueToken, redeemToken } from '../lib/tokens.js';
import { sendMail, actionMail } from '../lib/mail.js';
import { verifyCaptcha } from '../lib/captcha.js';
import { cancelSubscription } from '../billing/index.js';
import { config } from '../config.js';
import type { UserDoc } from '../db/index.js';

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60_000, limit: config.isTest ? 1000 : 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts. Try again later.' } });
const mailLimiter = rateLimit({ windowMs: 60 * 60_000, limit: config.isTest ? 1000 : 5, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many emails requested. Try again in an hour.' } });

const email = z.string().trim().toLowerCase().email().max(200);
const password = z.string().min(10, 'Use at least 10 characters').max(200);
const Register = z.object({ email, name: z.string().trim().min(1).max(80), password, seedSamples: z.boolean().optional(), workspaceName: z.string().trim().max(80).optional(), captchaToken: z.string().max(4000).optional(), acceptTerms: z.boolean().optional() });
const Login = z.object({ email, password: z.string().min(1).max(200) });

const signin = async (req: Request, user: UserDoc) => { await req.db.users.update(user._id, { lastLoginAt: new Date().toISOString() }); };

async function sendVerification(req: Request, user: UserDoc) {
  const token = await issueToken(req.db, user._id, 'verify-email', 24 * 60);
  await sendMail(actionMail(user.email, `Verify your email for ${config.APP_NAME}`, `Hi ${user.name}, confirm your email address to start creating.`, 'Verify email', `${config.appUrl}/verify-email?token=${token}`, 'The link expires in 24 hours.'));
}

r.get('/status', ah(async (req, res) => {
  const users = await req.db.users.count();
  res.json({
    needsSetup: users === 0, registrationOpen: users === 0 || config.allowRegistration, storage: req.db.driver.kind,
    saas: config.saas, appName: config.APP_NAME, google: !!(config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET),
    turnstileSiteKey: config.TURNSTILE_SITE_KEY ?? null, requireEmailVerification: config.requireEmailVerification,
    termsUrl: config.TERMS_URL ?? null, privacyUrl: config.PRIVACY_URL ?? null,
  });
}));

async function newUser(req: Request, data: { email: string; name: string; passwordHash?: string; googleId?: string; emailVerified: boolean }, opts: { seedSamples?: boolean; workspaceName?: string }) {
  const count = await req.db.users.count();
  if (count > 0 && !config.allowRegistration) throw new HttpError(403, 'Registration is closed. Ask the administrator for an account.');
  if (await req.db.users.findOne({ email: data.email })) throw new HttpError(409, 'An account with this email already exists');
  const user = await req.db.users.insert({
    ...data, role: count === 0 ? 'admin' : 'user', sessionVersion: 0,
    settings: { themeMode: 'dark', timezone: DEFAULT_TIMEZONE, demoMode: false },
  });
  // In SaaS mode, samples are opt-in; self-hosted installs default to the configured behaviour.
  const samples = opts.seedSamples ?? (!config.saas && config.SEED_SAMPLE_CONTENT === 'true');
  await createWorkspace(req.db, user, opts.workspaceName || `${data.name.split(' ')[0]}'s workspace`, samples);
  return (await req.db.users.findById(user._id))!;
}

r.post('/register', limiter, ah(async (req, res) => {
  const body = parse(Register, req.body);
  if (config.saas && !body.acceptTerms) throw new HttpError(400, 'Please accept the terms of service and privacy policy.');
  await verifyCaptcha(body.captchaToken, req.ip);
  const user = await newUser(req, { email: body.email, name: body.name, passwordHash: await bcrypt.hash(body.password, 12), emailVerified: !config.requireEmailVerification }, body);
  req.user = user;
  await audit(req, 'auth.register');
  if (config.requireEmailVerification) await sendVerification(req, user);
  setSession(res, user);
  res.status(201).json({ user: publicUser(user) });
}));

r.post('/login', limiter, ah(async (req, res) => {
  const body = parse(Login, req.body);
  const user = await req.db.users.findOne({ email: body.email });
  // Same message and similar timing for unknown users and wrong passwords.
  const ok = await bcrypt.compare(body.password, user?.passwordHash ?? '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali');
  if (!user || !ok || !user.passwordHash) {
    await req.db.audit.insert({ action: 'auth.login_failed', meta: { email: body.email }, ip: req.ip });
    throw new HttpError(401, 'Invalid email or password');
  }
  if (user.disabled) throw new HttpError(403, 'This account is disabled. Contact support.');
  req.user = user;
  await signin(req, user);
  await audit(req, 'auth.login');
  setSession(res, user);
  res.json({ user: publicUser(user) });
}));

r.post('/logout', (_req, res) => { clearSession(res); res.json({ ok: true }); });

// ---- Email verification & password reset ----
r.post('/verify-email', limiter, ah(async (req, res) => {
  const { token } = parse(z.object({ token: z.string().max(200) }), req.body);
  const uid = await redeemToken(req.db, token, 'verify-email');
  if (!uid) throw new HttpError(400, 'This verification link is invalid or has expired. Request a new one.');
  await req.db.users.update(uid, { emailVerified: true });
  res.json({ ok: true });
}));

r.post('/resend-verification', mailLimiter, ah(async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Not signed in');
  if (req.user.emailVerified) return res.json({ ok: true, alreadyVerified: true });
  await sendVerification(req, req.user);
  res.json({ ok: true });
}));

r.post('/forgot-password', mailLimiter, ah(async (req, res) => {
  const b = parse(z.object({ email, captchaToken: z.string().max(4000).optional() }), req.body);
  await verifyCaptcha(b.captchaToken, req.ip);
  const user = await req.db.users.findOne({ email: b.email });
  // Always answer the same way so the endpoint cannot be used to discover accounts.
  if (user && !user.disabled) {
    const token = await issueToken(req.db, user._id, 'reset-password', 60);
    await sendMail(actionMail(user.email, `Reset your ${config.APP_NAME} password`, 'Someone (hopefully you) asked to reset your password.', 'Choose a new password', `${config.appUrl}/reset-password?token=${token}`, "The link expires in 1 hour. If you didn't ask for this, ignore this email."));
  }
  res.json({ ok: true });
}));

r.post('/reset-password', limiter, ah(async (req, res) => {
  const b = parse(z.object({ token: z.string().max(200), password }), req.body);
  const uid = await redeemToken(req.db, b.token, 'reset-password');
  if (!uid) throw new HttpError(400, 'This reset link is invalid or has expired. Request a new one.');
  const u = (await req.db.users.findById(uid))!;
  // Resetting proves control of the mailbox, so the address counts as verified. All other sessions end.
  const upd = (await req.db.users.update(uid, { passwordHash: await bcrypt.hash(b.password, 12), emailVerified: true, sessionVersion: (u.sessionVersion ?? 0) + 1 }))!;
  req.user = upd;
  await audit(req, 'auth.password_reset');
  setSession(res, upd);
  res.json({ ok: true });
}));

// ---- Google sign-in (OAuth 2.0 authorization code flow) ----
const STATE_COOKIE = 'studio_oauth';
const googleOn = () => !!(config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET);
const redirectUri = () => `${config.appUrl}/api/auth/google/callback`;

r.get('/google', (req, res) => {
  if (!googleOn()) return res.redirect('/login?error=google_disabled');
  const state = crypto.randomBytes(24).toString('base64url');
  // Lax (not Strict) so the cookie survives the top-level redirect back from Google.
  res.cookie(STATE_COOKIE, state, { httpOnly: true, secure: config.cookieSecure, sameSite: 'lax', maxAge: 10 * 60_000, path: '/api/auth/google' });
  const q = new URLSearchParams({ client_id: config.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(), response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account' });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${q}`);
});

r.get('/google/callback', ah(async (req, res) => {
  const fail = (code: string) => res.redirect(`/login?error=${code}`);
  const { code, state } = req.query as Record<string, string | undefined>;
  const expected = req.cookies?.[STATE_COOKIE];
  res.clearCookie(STATE_COOKIE, { path: '/api/auth/google' });
  if (!googleOn() || !code || !state || !expected || state.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(expected))) return fail('google_state');
  const tr = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({ code, client_id: config.GOOGLE_CLIENT_ID!, client_secret: config.GOOGLE_CLIENT_SECRET!, redirect_uri: redirectUri(), grant_type: 'authorization_code' }),
  });
  const tok = (await tr.json().catch(() => ({}))) as { id_token?: string };
  if (!tr.ok || !tok.id_token) return fail('google_token');
  // The ID token came straight from Google's token endpoint over TLS, so its claims can be read without
  // re-verifying the signature (OpenID Connect Core 3.1.3.7); audience, issuer and expiry are still checked.
  const claims = JSON.parse(Buffer.from(tok.id_token.split('.')[1] ?? '', 'base64url').toString('utf8')) as { sub?: string; email?: string; email_verified?: boolean; name?: string; aud?: string; iss?: string; exp?: number };
  if (claims.aud !== config.GOOGLE_CLIENT_ID || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss ?? '') || !claims.exp || claims.exp * 1000 < Date.now()) return fail('google_claims');
  if (!claims.sub || !claims.email || !claims.email_verified) return fail('google_unverified');
  const mail = claims.email.toLowerCase();
  let user = (await req.db.users.findOne({ googleId: claims.sub })) ?? (await req.db.users.findOne({ email: mail }));
  if (user) {
    if (user.disabled) return fail('disabled');
    // Google verified the address, so linking proves ownership of this account's email.
    if (!user.googleId || !user.emailVerified) user = (await req.db.users.update(user._id, { googleId: claims.sub, emailVerified: true }))!;
  } else {
    try { user = await newUser(req, { email: mail, name: (claims.name ?? mail.split('@')[0]).slice(0, 80), googleId: claims.sub, emailVerified: true }, {}); }
    catch (e) { return fail(e instanceof HttpError && e.status === 403 ? 'registration_closed' : 'google_failed'); }
  }
  req.user = user;
  await signin(req, user);
  await audit(req, 'auth.login_google');
  setSession(res, user);
  res.redirect('/');
}));

// ---- Current user ----
r.get('/me', ah(async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Not signed in');
  const memberships = await req.db.memberships.find({ userId: req.user._id });
  const workspaces = (await Promise.all(memberships.map(async (m) => { const w = await req.db.workspaces.findById(m.workspaceId); return w && { id: w._id, name: w.name, role: m.role, plan: effectivePlanId(w) }; }))).filter(Boolean);
  const ws = req.ws;
  const usage = ws ? await usageFor(req.db, ws._id) : null;
  res.json({
    user: publicUser(req.user),
    workspace: ws && {
      id: ws._id, name: ws.name, activeBrandId: ws.activeBrandId ?? null, role: req.member!.role, plan: config.saas ? effectivePlanId(ws) : 'selfhosted', planName: config.saas ? getPlan(effectivePlanId(ws)).name : 'Self-hosted',
      onboarded: ws.onboarded !== false, limits: limitsFor(ws), billingStatus: ws.billing?.status ?? null, billingProvider: ws.billing?.provider ?? null, currentPeriodEnd: ws.billing?.currentPeriodEnd ?? null,
      usage: usage && { period: usage.period, exports: usage.exports, generations: usage.generations, storageBytes: await storageUsed(req.db, ws._id) },
      credits: ws.credits ?? null,
    },
    workspaces, saas: config.saas,
  });
}));

const Settings = z.object({ name: z.string().trim().min(1).max(80).optional(), themeMode: z.enum(['light', 'dark', 'system']).optional(), timezone: z.string().max(60).optional(), demoMode: z.boolean().optional() });
r.put('/me', ah(async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Not signed in');
  const b = parse(Settings, req.body);
  if (b.timezone) { try { new Intl.DateTimeFormat('en', { timeZone: b.timezone }); } catch { throw new HttpError(400, 'Unknown time zone'); } }
  const u = req.user;
  const { name, ...settings } = b;
  const upd = await req.db.users.update(u._id, { ...(name ? { name } : {}), settings: { ...u.settings, ...Object.fromEntries(Object.entries(settings).filter(([, v]) => v !== undefined)) } });
  res.json({ user: publicUser(upd!) });
}));

const Pw = z.object({ currentPassword: z.string().max(200).optional(), newPassword: password });
r.post('/password', limiter, ah(async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Not signed in');
  const b = parse(Pw, req.body);
  // Google-only accounts may set a first password without a current one.
  if (req.user.passwordHash && !(await bcrypt.compare(b.currentPassword ?? '', req.user.passwordHash))) throw new HttpError(400, 'Current password is incorrect');
  const upd = (await req.db.users.update(req.user._id, { passwordHash: await bcrypt.hash(b.newPassword, 12), sessionVersion: (req.user.sessionVersion ?? 0) + 1 }))!;
  await audit(req, 'auth.password_changed');
  setSession(res, upd); // keep this session, end all others
  res.json({ ok: true });
}));

// ---- Data portability & account deletion ----
r.get('/export', ah(async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Not signed in');
  const owned = await req.db.workspaces.find({ ownerUserId: req.user._id });
  const memberships = await req.db.memberships.find({ userId: req.user._id });
  res.setHeader('Content-Disposition', 'attachment; filename="my-data.json"');
  res.json({
    format: 'content-studio-account-export', version: 1, exportedAt: new Date().toISOString(),
    user: { ...publicUser(req.user), createdAt: req.user.createdAt },
    memberships: memberships.map((m) => ({ workspaceId: m.workspaceId, role: m.role })),
    ownedWorkspaces: await Promise.all(owned.map((w) => exportWorkspace(req.db, w))),
  });
}));

r.delete('/me', limiter, ah(async (req, res) => {
  const u = req.user;
  if (!u) throw new HttpError(401, 'Not signed in');
  const b = parse(z.object({ confirmEmail: z.string().trim().toLowerCase(), password: z.string().max(200).optional() }), req.body);
  if (b.confirmEmail !== u.email) throw new HttpError(400, 'Type your email address to confirm.');
  if (u.passwordHash && !(await bcrypt.compare(b.password ?? '', u.passwordHash))) throw new HttpError(400, 'Password is incorrect');
  for (const ws of await req.db.workspaces.find({ ownerUserId: u._id })) {
    if (ws.billing?.subscriptionId && ws.billing.status !== 'canceled') await cancelSubscription(ws, false).catch(() => { throw new HttpError(502, 'Could not cancel your subscription with the payment provider. Try again or contact support.'); });
    await deleteWorkspaceData(req.db, ws._id);
  }
  await req.db.memberships.deleteMany({ userId: u._id });
  await req.db.tokens.deleteMany({ userId: u._id });
  await req.db.users.delete(u._id);
  await req.db.audit.insert({ userId: u._id, action: 'account.deleted', ip: req.ip });
  clearSession(res);
  res.json({ ok: true });
}));

export default r;
