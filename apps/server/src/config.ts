import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

const Env = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(4000),
  HOST: z.string().default('0.0.0.0'),
  /** When set, MongoDB (Atlas or self-hosted) is used. Otherwise an embedded JSON file store is used. */
  MONGODB_URI: z.string().optional(),
  DATA_DIR: z.string().default(path.resolve(process.cwd(), 'data')),
  STORAGE_DIR: z.string().optional(),
  JWT_SECRET: z.string().optional(),
  /** 32-byte key (hex or base64) used to encrypt stored AI provider API keys. */
  ENCRYPTION_KEY: z.string().optional(),
  CORS_ORIGIN: z.string().optional(),
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  ALLOW_REGISTRATION: z.enum(['true', 'false']).default('false'),
  CHROMIUM_PATH: z.string().optional(),
  WEB_DIST_DIR: z.string().optional(),
  SEED_SAMPLE_CONTENT: z.enum(['true', 'false']).default('true'),

  // ---- SaaS mode ----
  /** true: public sign-up, plans, quotas and billing. false (default): self-hosted, unlimited. */
  SAAS_MODE: z.enum(['true', 'false']).default('false'),
  APP_NAME: z.string().default('Content Studio'),
  /** Public URL, used in emails and OAuth redirects, e.g. https://studio.example.com */
  APP_URL: z.string().default('http://localhost:5173'),
  REQUIRE_EMAIL_VERIFICATION: z.enum(['true', 'false']).optional(),
  // Email (SMTP). Without SMTP_HOST, emails are written to DATA_DIR/outbox (development only).
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_SECURE: z.enum(['true', 'false']).default('false'),
  MAIL_FROM: z.string().default('Content Studio <no-reply@localhost>'),
  // Google sign-in (OAuth 2.0 / OpenID Connect)
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  // Cloudflare Turnstile CAPTCHA on sign-up
  TURNSTILE_SITE_KEY: z.string().optional(),
  TERMS_URL: z.string().url().optional(),
  PRIVACY_URL: z.string().url().optional(),
  TURNSTILE_SECRET_KEY: z.string().optional(),
  // Billing: Stripe (international) and/or Razorpay (India)
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  STRIPE_PRICE_PRO: z.string().optional(),
  STRIPE_PRICE_TEAM: z.string().optional(),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  RAZORPAY_PLAN_PRO: z.string().optional(),
  RAZORPAY_PLAN_TEAM: z.string().optional(),
  /** Display prices, e.g. "pro:12 USD:999 INR,team:39 USD:2999 INR". Actual charges come from the provider's price/plan ids. */
  PLAN_PRICES: z.string().default('pro:12 USD:999 INR,team:39 USD:2999 INR'),
  // Hosted AI (platform keys used for plan credits)
  PLATFORM_AI_PROVIDER: z.enum(['anthropic', 'openai', 'gemini', 'mock']).default('anthropic'),
  PLATFORM_AI_KEY: z.string().optional(),
  PLATFORM_AI_MODEL: z.string().optional(),
  // Infrastructure
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().default('auto'),
  S3_ENDPOINT: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
  RENDER_CONCURRENCY: z.coerce.number().int().min(1).max(16).default(2),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

const env = Env.parse(process.env);
const isProd = env.NODE_ENV === 'production';

function devSecret(name: string, bytes: number): string {
  // Development convenience only: persist a random secret so sessions survive restarts.
  const file = path.join(env.DATA_DIR, `.${name}`);
  try { return fs.readFileSync(file, 'utf8').trim(); } catch { /* create */ }
  fs.mkdirSync(env.DATA_DIR, { recursive: true });
  const v = crypto.randomBytes(bytes).toString('hex');
  fs.writeFileSync(file, v, { mode: 0o600 });
  return v;
}

if (isProd && (!env.JWT_SECRET || env.JWT_SECRET.length < 32)) throw new Error('JWT_SECRET (>= 32 chars) is required in production');
if (isProd && env.PLATFORM_AI_PROVIDER === 'mock' && env.PLATFORM_AI_KEY) throw new Error('PLATFORM_AI_PROVIDER=mock is for tests only');
if (isProd && env.SAAS_MODE === 'true' && env.REQUIRE_EMAIL_VERIFICATION !== 'false' && !env.SMTP_HOST) throw new Error('SAAS_MODE needs SMTP_HOST (verification and password-reset emails), or REQUIRE_EMAIL_VERIFICATION=false');
if (isProd && env.SAAS_MODE === 'true' && !/^https:\/\//.test(env.APP_URL)) throw new Error('SAAS_MODE needs APP_URL set to the public https:// address');
if (isProd && !env.ENCRYPTION_KEY) throw new Error('ENCRYPTION_KEY is required in production');

function parseKey(k: string): Buffer {
  const b = /^[0-9a-f]{64}$/i.test(k) ? Buffer.from(k, 'hex') : Buffer.from(k, 'base64');
  if (b.length !== 32) throw new Error('ENCRYPTION_KEY must be 32 bytes (64 hex chars or base64)');
  return b;
}

export const config = {
  ...env,
  isProd,
  isTest: env.NODE_ENV === 'test',
  storageDir: env.STORAGE_DIR ?? path.join(env.DATA_DIR, 'storage'),
  jwtSecret: env.JWT_SECRET ?? (env.NODE_ENV === 'test' ? 'test-secret-test-secret-test-secret' : devSecret('jwt_secret', 32)),
  encryptionKey: parseKey(env.ENCRYPTION_KEY ?? (env.NODE_ENV === 'test' ? '0'.repeat(64) : devSecret('encryption_key', 32))),
  cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : isProd,
  saas: env.SAAS_MODE === 'true',
  // Public SaaS instances accept sign-ups; self-hosted ones only after the first admin allows it.
  allowRegistration: env.ALLOW_REGISTRATION === 'true' || env.SAAS_MODE === 'true',
  requireEmailVerification: env.REQUIRE_EMAIL_VERIFICATION ? env.REQUIRE_EMAIL_VERIFICATION === 'true' : env.SAAS_MODE === 'true',
  appUrl: env.APP_URL.replace(/\/$/, ''),
  planPrices: parsePrices(env.PLAN_PRICES),
};

function parsePrices(spec: string): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const part of spec.split(',')) {
    const [plan, ...rest] = part.trim().split(':');
    if (!plan) continue;
    out[plan] = {};
    for (const r of rest) { const [amt, cur] = r.trim().split(/\s+/); if (amt && cur && Number.isFinite(Number(amt))) out[plan][cur.toUpperCase()] = Number(amt); }
  }
  return out;
}
