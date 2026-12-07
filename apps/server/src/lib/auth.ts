import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { can, type Permission } from '@studio/shared';
import { config } from '../config.js';
import type { Db, UserDoc, WorkspaceDoc, MembershipDoc } from '../db/index.js';
import { HttpError } from './http.js';

export const COOKIE = 'studio_session';
const MAX_AGE = 7 * 24 * 3600 * 1000;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express { interface Request { user?: UserDoc; ws?: WorkspaceDoc; member?: MembershipDoc; db: Db } }
}

export function setSession(res: Response, user: UserDoc) {
  const token = jwt.sign({ sub: user._id, sv: user.sessionVersion ?? 0 }, config.jwtSecret, { expiresIn: '7d', algorithm: 'HS256' });
  res.cookie(COOKIE, token, { httpOnly: true, secure: config.cookieSecure, sameSite: 'strict', maxAge: MAX_AGE, path: '/' });
}
export function clearSession(res: Response) { res.clearCookie(COOKIE, { path: '/' }); }

/** Resolves the session user, their current workspace and their membership in it. */
export async function loadUser(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE];
  if (token) {
    try {
      const p = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }) as { sub: string; sv?: number };
      const u = await req.db.users.findById(p.sub);
      // Sessions are revoked by bumping sessionVersion (password change/reset) or disabling the account.
      if (u && !u.disabled && (p.sv ?? 0) === (u.sessionVersion ?? 0)) {
        req.user = u;
        await loadWorkspace(req);
      }
    } catch { /* invalid or expired token: anonymous */ }
  }
  next();
}

async function loadWorkspace(req: Request) {
  const u = req.user!;
  let m = u.currentWorkspaceId ? await req.db.memberships.findOne({ workspaceId: u.currentWorkspaceId, userId: u._id }) : null;
  // Fall back to any workspace the user belongs to (e.g. after being removed from the current one).
  if (!m) m = (await req.db.memberships.find({ userId: u._id }, { sort: { createdAt: 1 }, limit: 1 }))[0] ?? null;
  if (!m) return;
  const ws = await req.db.workspaces.findById(m.workspaceId);
  if (!ws) return;
  req.ws = ws; req.member = m;
  if (u.currentWorkspaceId !== ws._id) await req.db.users.update(u._id, { currentWorkspaceId: ws._id });
}

/** Signed in, enabled, email verified (when required) and inside a workspace. */
export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new HttpError(401, 'Not signed in'));
  if (config.requireEmailVerification && !req.user.emailVerified) return next(new HttpError(403, 'Verify your email address to continue.', [{ path: 'email', message: 'email_unverified' }]));
  if (!req.ws || !req.member) return next(new HttpError(403, 'You are not a member of any workspace.'));
  next();
}

export const requirePerm = (p: Permission) => (req: Request, _res: Response, next: NextFunction) => {
  if (!can(req.member?.role, p)) return next(new HttpError(403, `Your role (${req.member?.role ?? 'none'}) cannot do this.`));
  next();
};

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new HttpError(401, 'Not signed in'));
  if (req.user.role !== 'admin') return next(new HttpError(403, 'Administrators only'));
  next();
}

/**
 * CSRF defence: session cookies are SameSite=strict, and every state-changing request must carry a
 * custom header, which browsers cannot send cross-site without a CORS preflight we never approve.
 * Payment webhooks are exempt: they authenticate with provider signatures instead of cookies.
 */
export function csrfGuard(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.path.startsWith('/billing/webhook/')) return next();
  if (req.get('x-studio-csrf') !== '1') return next(new HttpError(403, 'Missing CSRF header'));
  next();
}

export const publicUser = (u: UserDoc) => ({
  id: u._id, email: u.email, name: u.name, role: u.role, emailVerified: u.emailVerified, hasPassword: !!u.passwordHash, google: !!u.googleId, settings: u.settings,
});

export function audit(req: Request, action: string, extra: { target?: string; meta?: Record<string, unknown> } = {}) {
  return req.db.audit.insert({ userId: req.user?._id, workspaceId: req.ws?._id, action, ip: req.ip, ...extra });
}
