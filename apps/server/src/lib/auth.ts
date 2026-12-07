import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { config } from '../config.js';
import type { Db, UserDoc } from '../db/index.js';
import { HttpError } from './http.js';

export const COOKIE = 'studio_session';
const MAX_AGE = 7 * 24 * 3600 * 1000;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express { interface Request { user?: UserDoc; db: Db } }
}

export function setSession(res: Response, user: UserDoc) {
  const token = jwt.sign({ sub: user._id, role: user.role }, config.jwtSecret, { expiresIn: '7d', algorithm: 'HS256' });
  res.cookie(COOKIE, token, { httpOnly: true, secure: config.cookieSecure, sameSite: 'strict', maxAge: MAX_AGE, path: '/' });
}
export function clearSession(res: Response) { res.clearCookie(COOKIE, { path: '/' }); }

export async function loadUser(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE];
  if (token) {
    try {
      const p = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }) as { sub: string };
      const u = await req.db.users.findById(p.sub);
      if (u) req.user = u;
    } catch { /* invalid or expired token: treat as anonymous */ }
  }
  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new HttpError(401, 'Not signed in'));
  next();
}

/**
 * CSRF defence: session cookies are SameSite=strict, and every state-changing request must carry a
 * custom header, which browsers cannot send cross-site without a CORS preflight we never approve.
 */
export function csrfGuard(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-studio-csrf') !== '1') return next(new HttpError(403, 'Missing CSRF header'));
  next();
}

export const publicUser = (u: UserDoc) => ({ id: u._id, email: u.email, name: u.name, role: u.role, activeBrandId: u.activeBrandId, settings: u.settings });
