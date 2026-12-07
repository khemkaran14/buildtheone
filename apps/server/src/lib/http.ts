import { log } from './log.js';
import { config } from '../config.js';
import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { ZodError, type ZodTypeAny, type z } from 'zod';

export class HttpError extends Error {
  constructor(public status: number, message: string, public details?: unknown) { super(message); }
}
export const notFound = (what = 'Resource') => new HttpError(404, `${what} not found`);

export const ah = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => { fn(req, res, next).catch(next); };

export function parse<S extends ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const r = schema.safeParse(data);
  if (!r.success) throw new HttpError(400, 'Validation failed', r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  return r.data;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, details: err.details });
  if (err instanceof ZodError) return res.status(400).json({ error: 'Validation failed', details: err.issues });
  if ((err as { type?: string }).type === 'entity.too.large') return res.status(413).json({ error: 'Request too large' });
  if ((err as { type?: string }).type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
  // Never leak stack traces or secrets to clients.
  log.error({ err, path: _req.path }, 'unhandled error');
  if (config.SENTRY_DSN) void import('@sentry/node').then((S) => S.captureException(err));
  return res.status(500).json({ error: 'Internal server error' });
}
