import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { ah, parse, HttpError } from '../lib/http.js';
import { setSession, clearSession, publicUser, requireAuth } from '../lib/auth.js';
import { initWorkspace } from '../lib/workspace.js';
import { config } from '../config.js';
import { DEFAULT_TIMEZONE } from '@studio/shared';

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60_000, limit: config.isTest ? 1000 : 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts. Try again later.' } });

const Register = z.object({ email: z.string().trim().toLowerCase().email().max(200), name: z.string().trim().min(1).max(80), password: z.string().min(10, 'Use at least 10 characters').max(200), seedSamples: z.boolean().optional() });
const Login = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });

r.get('/status', ah(async (req, res) => {
  const users = await req.db.users.count();
  res.json({ needsSetup: users === 0, registrationOpen: users === 0 || config.allowRegistration, storage: req.db.driver.kind });
}));

r.post('/register', limiter, ah(async (req, res) => {
  const body = parse(Register, req.body);
  const count = await req.db.users.count();
  if (count > 0 && !config.allowRegistration) throw new HttpError(403, 'Registration is closed. Ask the administrator for an account.');
  if (await req.db.users.findOne({ email: body.email })) throw new HttpError(409, 'An account with this email already exists');
  const user = await req.db.users.insert({
    email: body.email, name: body.name, passwordHash: await bcrypt.hash(body.password, 12), role: count === 0 ? 'admin' : 'editor',
    settings: { themeMode: 'dark', timezone: DEFAULT_TIMEZONE, demoMode: false },
  });
  await initWorkspace(req.db, user, body.seedSamples ?? config.SEED_SAMPLE_CONTENT === 'true');
  const fresh = (await req.db.users.findById(user._id))!;
  await req.db.audit.insert({ ownerId: user._id, action: 'auth.register', ip: req.ip });
  setSession(res, fresh);
  res.status(201).json({ user: publicUser(fresh) });
}));

r.post('/login', limiter, ah(async (req, res) => {
  const body = parse(Login, req.body);
  const user = await req.db.users.findOne({ email: body.email });
  // Same message and similar timing for unknown users and wrong passwords.
  const ok = await bcrypt.compare(body.password, user?.passwordHash ?? '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali');
  if (!user || !ok) {
    await req.db.audit.insert({ action: 'auth.login_failed', meta: { email: body.email }, ip: req.ip });
    throw new HttpError(401, 'Invalid email or password');
  }
  await req.db.audit.insert({ ownerId: user._id, action: 'auth.login', ip: req.ip });
  setSession(res, user);
  res.json({ user: publicUser(user) });
}));

r.post('/logout', (_req, res) => { clearSession(res); res.json({ ok: true }); });

r.get('/me', requireAuth, (req, res) => { res.json({ user: publicUser(req.user!) }); });

const Settings = z.object({ name: z.string().trim().min(1).max(80).optional(), themeMode: z.enum(['light', 'dark', 'system']).optional(), timezone: z.string().max(60).optional(), demoMode: z.boolean().optional() });
r.put('/me', requireAuth, ah(async (req, res) => {
  const b = parse(Settings, req.body);
  if (b.timezone) { try { new Intl.DateTimeFormat('en', { timeZone: b.timezone }); } catch { throw new HttpError(400, 'Unknown time zone'); } }
  const u = req.user!;
  const { name, ...settings } = b;
  const upd = await req.db.users.update(u._id, { ...(name ? { name } : {}), settings: { ...u.settings, ...Object.fromEntries(Object.entries(settings).filter(([, v]) => v !== undefined)) } });
  res.json({ user: publicUser(upd!) });
}));

const Pw = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(10).max(200) });
r.post('/password', requireAuth, limiter, ah(async (req, res) => {
  const b = parse(Pw, req.body);
  if (!(await bcrypt.compare(b.currentPassword, req.user!.passwordHash))) throw new HttpError(400, 'Current password is incorrect');
  await req.db.users.update(req.user!._id, { passwordHash: await bcrypt.hash(b.newPassword, 12) });
  await req.db.audit.insert({ ownerId: req.user!._id, action: 'auth.password_changed', ip: req.ip });
  res.json({ ok: true });
}));

export default r;
