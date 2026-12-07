import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { ah, parse, HttpError } from '../lib/http.js';
import { requireAuth, requirePerm, audit } from '../lib/auth.js';
import { sha256 } from '../lib/crypto.js';
import type { ProjectDoc } from '../db/index.js';
import { config } from '../config.js';

/**
 * Content calendar. This app does not post to social networks: it plans slots for approved content,
 * exposes them as a private ICS feed, and records publication only when a person confirms it with the live URL.
 */
const r = Router();

const item = (p: ProjectDoc) => ({
  id: p._id, title: p.title, status: p.status, platform: p.platform, approved: !!p.approvedAt,
  schedule: p.schedule ?? null, publishedUrl: p.publishedUrl ?? null, publishedAt: p.publishedAt ?? null,
  needsReapproval: !!p.schedule && !p.approvedAt,
});

r.get('/', requireAuth, ah(async (req, res) => {
  const q = z.object({ from: z.string().datetime(), to: z.string().datetime() }).parse(req.query);
  const ws = req.ws!._id;
  const scheduled = await req.db.projects.find({ workspaceId: ws, 'schedule.at': { $gte: q.from, $lt: q.to } } as never, { sort: { 'schedule.at': 1 } as never });
  const ready = await req.db.projects.find({ workspaceId: ws, status: 'approved', schedule: { $exists: false } } as never, { sort: { approvedAt: -1 }, limit: 100 });
  res.json({ items: scheduled.filter((p) => !p.deletedAt).map(item), ready: ready.filter((p) => !p.deletedAt).map(item), feed: !!req.ws!.calendarTokenHash });
}));

const owned = async (req: Parameters<Parameters<typeof ah>[0]>[0]) => {
  const p = await req.db.projects.findOne({ _id: req.params.id, workspaceId: req.ws!._id });
  if (!p || p.deletedAt) throw new HttpError(404, 'Project not found');
  return p;
};

r.put('/:id/schedule', requireAuth, requirePerm('approve'), ah(async (req, res) => {
  const b = parse(z.object({ at: z.string().datetime(), platform: z.string().min(1).max(40), note: z.string().max(500).optional() }), req.body);
  const p = await owned(req);
  if (!p.approvedAt) throw new HttpError(400, 'Only approved content can be scheduled. Review and approve it first.');
  const upd = await req.db.projects.update(p._id, { schedule: b, status: p.status === 'published' ? 'published' : 'scheduled' });
  await audit(req, 'calendar.scheduled', { target: p._id, meta: { at: b.at, platform: b.platform } });
  res.json({ item: item(upd!) });
}));

r.delete('/:id/schedule', requireAuth, requirePerm('approve'), ah(async (req, res) => {
  const p = await owned(req);
  const upd = await req.db.projects.update(p._id, { schedule: undefined, ...(p.status === 'scheduled' ? { status: p.approvedAt ? 'approved' : 'design_review' } : {}) } as Partial<ProjectDoc>);
  await audit(req, 'calendar.unscheduled', { target: p._id });
  res.json({ item: item(upd!) });
}));

/** A person confirms the post is live and gives its URL. Nothing is posted by this app. */
r.post('/:id/published', requireAuth, requirePerm('approve'), ah(async (req, res) => {
  const b = parse(z.object({ url: z.string().url().max(500).refine((u) => /^https:\/\//.test(u), 'Use the https:// link of the live post') }), req.body);
  const p = await owned(req);
  if (!p.approvedAt) throw new HttpError(400, 'Only approved content can be marked as published.');
  const upd = await req.db.projects.update(p._id, { status: 'published', publishedUrl: b.url, publishedAt: new Date().toISOString() });
  await audit(req, 'calendar.marked_published', { target: p._id, meta: { url: b.url } });
  res.json({ item: item(upd!) });
}));

/** Create or rotate the private ICS feed URL. The secret is shown once; only its hash is stored. */
r.post('/feed', requireAuth, requirePerm('manage'), ah(async (req, res) => {
  const token = crypto.randomBytes(24).toString('base64url');
  await req.db.workspaces.update(req.ws!._id, { calendarTokenHash: sha256(token) });
  await audit(req, 'calendar.feed_rotated');
  res.json({ url: `${config.appUrl}/api/calendar/feed/${token}.ics` });
}));
r.delete('/feed', requireAuth, requirePerm('manage'), ah(async (req, res) => {
  await req.db.workspaces.update(req.ws!._id, { calendarTokenHash: undefined });
  res.json({ ok: true });
}));

const icsEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const icsDate = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const fold = (line: string) => line.match(/.{1,73}/g)!.join('\r\n ');

r.get('/feed/:token.ics', ah(async (req, res) => {
  const token = z.string().min(20).max(64).regex(/^[\w-]+$/).safeParse(req.params.token);
  const ws = token.success ? await req.db.workspaces.findOne({ calendarTokenHash: sha256(token.data) }) : null;
  if (!ws) throw new HttpError(404, 'Not found');
  const since = new Date(Date.now() - 30 * 86400_000).toISOString();
  const rows = (await req.db.projects.find({ workspaceId: ws._id, 'schedule.at': { $gte: since } } as never)).filter((p) => !p.deletedAt);
  const now = icsDate(new Date().toISOString());
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//${icsEscape(config.APP_NAME)}//Content calendar//EN`, 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${icsEscape(`${ws.name} content`)}`];
  for (const p of rows) {
    const start = icsDate(new Date(p.schedule!.at).toISOString());
    const end = icsDate(new Date(new Date(p.schedule!.at).getTime() + 30 * 60_000).toISOString());
    const desc = [`Platform: ${p.schedule!.platform}`, `Status: ${p.status}`, p.schedule!.note ?? '', `${config.appUrl}/projects/${p._id}`].filter(Boolean).join('\n');
    lines.push('BEGIN:VEVENT', `UID:${p._id}@studio`, `DTSTAMP:${now}`, `DTSTART:${start}`, `DTEND:${end}`, fold(`SUMMARY:${icsEscape(`Post: ${p.title}`)}`), fold(`DESCRIPTION:${icsEscape(desc)}`), 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.send(lines.join('\r\n') + '\r\n');
}));

export default r;
