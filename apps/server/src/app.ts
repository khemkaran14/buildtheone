import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import type { Db } from './db/index.js';
import { config } from './config.js';
import { loadUser, requireAuth, requireAdmin, csrfGuard } from './lib/auth.js';
import { errorHandler, HttpError } from './lib/http.js';
import auth from './routes/auth.js';
import brands from './routes/brands.js';
import projects from './routes/projects.js';
import assets from './routes/assets.js';
import content from './routes/content.js';
import ai from './routes/ai.js';
import exp from './routes/export.js';
import dashboard from './routes/dashboard.js';
import workspaces from './routes/workspaces.js';
import billing from './routes/billing.js';
import admin from './routes/admin.js';
import calendar from './routes/calendar.js';

export function createApp(db: Db) {
  const app = express();
  const turnstile = config.TURNSTILE_SITE_KEY ? ['https://challenges.cloudflare.com'] : [];
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // behind Nginx
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"], scriptSrc: ["'self'", ...turnstile], frameSrc: turnstile.length ? turnstile : ["'none'"], styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'], fontSrc: ["'self'", 'data:'], connectSrc: ["'self'"],
        objectSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  }));
  app.use((req, _res, next) => { req.db = db; next(); });
  // Payment webhooks are verified against the exact raw bytes, so they must bypass the JSON parser.
  app.use('/api/billing/webhook', express.raw({ type: '*/*', limit: '1mb' }));
  app.use(express.json({ limit: '12mb' }));
  app.use(cookieParser());
  app.use('/api', rateLimit({ windowMs: 60_000, limit: config.isTest ? 100000 : 1200, standardHeaders: true, legacyHeaders: false }));
  app.use('/api', csrfGuard);
  app.use('/api', loadUser);

  app.get('/api/health', (_req, res) => { res.json({ ok: true, storage: db.driver.kind, time: new Date().toISOString() }); });
  app.use('/api/auth', auth);
  app.use('/api/brands', requireAuth, brands);
  app.use('/api/projects', requireAuth, projects);
  app.use('/api/assets', requireAuth, assets);
  app.use('/api/content', requireAuth, content);
  app.use('/api/ai', requireAuth, ai);
  app.use('/api/export', requireAuth, exp);
  app.use('/api/dashboard', requireAuth, dashboard);
  app.use('/api/workspaces', workspaces);
  app.use('/api/billing', billing);
  app.use('/api/calendar', calendar);
  app.use('/api/admin', requireAdmin, admin);
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')));

  // Serve the built web app when available (single-container deployment).
  const webDist = config.WEB_DIST_DIR ?? path.resolve(process.cwd(), '../web/dist');
  if (fs.existsSync(path.join(webDist, 'index.html'))) {
    app.use(express.static(webDist, { index: false, maxAge: '1h' }));
    app.get('*', (_req, res) => res.sendFile(path.join(webDist, 'index.html')));
  }
  app.use(errorHandler);
  return app;
}
