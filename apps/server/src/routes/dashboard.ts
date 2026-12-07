import { Router } from 'express';
import { CONTENT_STATUSES } from '@studio/shared';
import { ah } from '../lib/http.js';

const r = Router();

r.get('/', ah(async (req, res) => {
  const workspaceId = req.ws!._id;
  const all = await req.db.projects.find({ workspaceId, deletedAt: { $exists: false } }, { sort: { updatedAt: -1 } });
  const byStatus = Object.fromEntries(CONTENT_STATUSES.map((s) => [s, 0])) as Record<string, number>;
  const byCategory: Record<string, number> = {}, byPlatform: Record<string, number> = {}, byTemplate: Record<string, number> = {};
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const trend: Record<string, number> = {};
  for (let i = 13; i >= 0; i--) trend[new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10)] = 0;
  let thisMonth = 0;
  for (const p of all) {
    byStatus[p.status] = (byStatus[p.status] ?? 0) + 1;
    if (p.category) byCategory[p.category] = (byCategory[p.category] ?? 0) + 1;
    byPlatform[p.platform] = (byPlatform[p.platform] ?? 0) + 1;
    byTemplate[p.templateId] = (byTemplate[p.templateId] ?? 0) + 1;
    if (p.createdAt >= monthStart.toISOString() && !p.sample) thisMonth++;
    const d = p.createdAt.slice(0, 10);
    if (d in trend && !p.sample) trend[d]++;
  }
  const usage = await req.db.aiUsage.find({ workspaceId, day: { $gte: monthStart.toISOString().slice(0, 10) } });
  res.json({
    totals: { assets: all.length, samples: all.filter((p) => p.sample).length, thisMonth, drafts: byStatus.draft + byStatus.generated, approved: byStatus.approved, scheduled: byStatus.scheduled, published: byStatus.published },
    byStatus, byCategory, byPlatform,
    topTemplates: Object.entries(byTemplate).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, count]) => ({ id, count })),
    trend: Object.entries(trend).map(([day, count]) => ({ day, count })),
    recent: all.slice(0, 8).map((p) => ({ _id: p._id, title: p.title, status: p.status, platform: p.platform, category: p.category, updatedAt: p.updatedAt, sample: p.sample })),
    ai: { requestsThisMonth: usage.length, costThisMonthUsd: usage.reduce((a, u) => a + u.costUsd, 0), failures: usage.filter((u) => !u.ok).length },
    performance: null, // no analytics source connected (Phase 4); never fabricated
  });
}));

export default r;
