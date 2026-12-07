import { getPlan, UNLIMITED, type PlanLimits } from '@studio/shared';
import type { Db, WorkspaceDoc, UsageCounterDoc } from '../db/index.js';
import { config } from '../config.js';
import { HttpError } from './http.js';

export const currentPeriod = () => new Date().toISOString().slice(0, 7); // YYYY-MM (UTC)

/** The plan a workspace actually gets: paid plans only while the subscription is in good standing. */
export function effectivePlanId(ws: WorkspaceDoc): 'free' | 'pro' | 'team' {
  if (ws.plan === 'free') return 'free';
  const st = ws.billing?.status;
  if (!ws.billing) return ws.plan; // granted manually by an administrator
  if (st === 'active' || st === 'trialing') return ws.plan;
  // past_due keeps access until the period ends, then falls back to free.
  if (st === 'past_due' && ws.billing.currentPeriodEnd && ws.billing.currentPeriodEnd > new Date().toISOString()) return ws.plan;
  return 'free';
}

export function limitsFor(ws: WorkspaceDoc): PlanLimits {
  if (!config.saas) return UNLIMITED;
  return getPlan(effectivePlanId(ws)).limits;
}

export async function usageFor(db: Db, workspaceId: string): Promise<UsageCounterDoc> {
  const period = currentPeriod();
  return (await db.usage.findOne({ workspaceId, period })) ?? (await db.usage.insert({ workspaceId, period, exports: 0, generations: 0, storageBytes: 0 }));
}

/** Throws 402 when a monthly quota is used up; otherwise records one unit of usage. */
export async function consume(db: Db, ws: WorkspaceDoc, what: 'exports', n = 1): Promise<void> {
  const lim = limitsFor(ws).exportsPerMonth;
  const u = await usageFor(db, ws._id);
  if (lim !== null && u.exports + n > lim) {
    throw new HttpError(402, `Your plan includes ${lim} exports per month and they are used up. Upgrade for unlimited exports.`, [{ path: 'quota', message: what }]);
  }
  await db.usage.update(u._id, { exports: u.exports + n });
}

export async function storageUsed(db: Db, workspaceId: string): Promise<number> {
  return (await db.assets.find({ workspaceId })).reduce((a, x) => a + x.size, 0);
}

export async function assertCount(current: number, limit: number, what: string) {
  if (current >= limit) throw new HttpError(402, `Your plan allows ${limit} ${what}. Upgrade to add more.`, [{ path: 'quota', message: what }]);
}
