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
  allowRegistration: env.ALLOW_REGISTRATION === 'true',
};
