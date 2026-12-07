import crypto from 'node:crypto';
import type { Db, TokenDoc } from '../db/index.js';
import { sha256 } from './crypto.js';

/** Creates a single-use token; only its hash is stored. Earlier unused tokens for the same purpose are revoked. */
export async function issueToken(db: Db, userId: string, purpose: TokenDoc['purpose'], ttlMinutes: number): Promise<string> {
  await db.tokens.deleteMany({ userId, purpose, usedAt: { $exists: false } });
  const token = crypto.randomBytes(32).toString('base64url');
  await db.tokens.insert({ userId, purpose, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttlMinutes * 60_000).toISOString() });
  return token;
}

/** Returns the user id for a valid, unused, unexpired token and marks it used. */
export async function redeemToken(db: Db, token: string, purpose: TokenDoc['purpose']): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const t = await db.tokens.findOne({ tokenHash: sha256(token), purpose });
  if (!t || t.usedAt || t.expiresAt < new Date().toISOString()) return null;
  await db.tokens.update(t._id, { usedAt: new Date().toISOString() });
  return t.userId;
}
