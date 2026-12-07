import { Router, type Request } from 'express';
import { z } from 'zod';
import { ContentSchema, SceneSchema, CONTENT_STATUSES, isSafeImageHref, generateScene, SIZE_PRESETS, type Scene } from '@studio/shared';
import { ah, parse, notFound, HttpError } from '../lib/http.js';
import { escapeRegex } from '../db/match.js';
import { topicHash } from '../lib/workspace.js';
import type { ProjectDoc, Filter } from '../db/index.js';

const r = Router();

const SafeScene = SceneSchema.superRefine((s, ctx) => {
  s.elements.forEach((e, i) => { if (e.type === 'image' && !isSafeImageHref(e.href)) ctx.addIssue({ code: 'custom', path: ['elements', i, 'href'], message: 'Images must be uploaded assets or raster data URIs' }); });
});

const Create = z.object({
  title: z.string().trim().max(160).optional(),
  content: ContentSchema,
  scene: SafeScene.optional(),
  platform: z.string().max(40).default('LinkedIn'),
  sizePresetId: z.string().max(40).optional(),
  width: z.number().int().min(100).max(5000).optional(),
  height: z.number().int().min(100).max(5000).optional(),
  templateId: z.string().max(60).optional(),
  themeId: z.string().max(60).optional(),
  brandId: z.string().max(60).optional(),
  tags: z.array(z.string().trim().max(40)).max(20).default([]),
  generationSource: z.enum(['manual-import', 'ai', 'mock', 'seed', 'blank']).default('manual-import'),
});

const Update = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  content: ContentSchema.optional(),
  scene: SafeScene.optional(),
  platform: z.string().max(40).optional(),
  sizePresetId: z.string().max(40).optional(),
  templateId: z.string().max(60).optional(),
  themeId: z.string().max(60).optional(),
  brandId: z.string().max(60).optional(),
  tags: z.array(z.string().trim().max(40)).max(20).optional(),
  favorite: z.boolean().optional(),
  status: z.enum(CONTENT_STATUSES).optional(),
});

export async function ownProject(req: Request, id: string): Promise<ProjectDoc> {
  const p = await req.db.projects.findById(id);
  if (!p || p.ownerId !== req.user!._id || p.deletedAt) throw notFound('Project');
  return p;
}

const summary = (p: ProjectDoc) => {
  const { scene, content, ...rest } = p;
  return { ...rest, width: scene.width, height: scene.height, hashtags: content.hashtags, subtitle: content.subtitle };
};

r.get('/', ah(async (req, res) => {
  const q = z.object({
    q: z.string().max(100).optional(), status: z.enum(CONTENT_STATUSES).optional(), category: z.string().max(60).optional(),
    platform: z.string().max(40).optional(), favorite: z.enum(['true', 'false']).optional(), archived: z.enum(['true', 'false']).optional(),
    sort: z.enum(['updated', 'created', 'title']).default('updated'), withScene: z.enum(['1', '0']).optional(), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(24),
  }).parse(req.query);
  const f: Filter = { ownerId: req.user!._id, deletedAt: { $exists: false } };
  if (q.status) f.status = q.status;
  else if (q.archived !== 'true') f.status = { $ne: 'archived' };
  if (q.category) f.category = q.category;
  if (q.platform) f.platform = q.platform;
  if (q.favorite === 'true') f.favorite = true;
  if (q.q) { const re = { $regex: escapeRegex(q.q), $options: 'i' }; f.$or = [{ title: re }, { topic: re }, { tags: re }, { category: re }]; }
  const sort: Record<string, 1 | -1> = q.sort === 'title' ? { title: 1 } : q.sort === 'created' ? { createdAt: -1 } : { updatedAt: -1 };
  const [items, total] = await Promise.all([req.db.projects.find(f, { sort, skip: (q.page - 1) * q.limit, limit: q.limit }), req.db.projects.count(f)]);
  res.json({ items: items.map((p) => (q.withScene === '1' ? { ...summary(p), scene: p.scene } : summary(p))), total, page: q.page, pages: Math.ceil(total / q.limit) });
}));

r.get('/check-duplicate', ah(async (req, res) => {
  const topic = z.string().min(1).max(200).parse(req.query.topic);
  const dupes = await req.db.projects.find({ ownerId: req.user!._id, contentHash: topicHash(topic), deletedAt: { $exists: false } }, { limit: 5 });
  res.json({ duplicates: dupes.map((d) => ({ id: d._id, title: d.title, status: d.status })) });
}));

r.get('/:id', ah(async (req, res) => { res.json({ project: await ownProject(req, req.params.id) }); }));

r.post('/', ah(async (req, res) => {
  const b = parse(Create, req.body);
  const brandId = b.brandId ?? req.user!.activeBrandId;
  const brand = brandId ? await req.db.brands.findById(brandId) : null;
  if (brandId && (!brand || brand.ownerId !== req.user!._id)) throw new HttpError(400, 'Unknown brand');
  const preset = SIZE_PRESETS.find((s) => s.id === b.sizePresetId);
  let scene: Scene, templateId: string, themeId: string;
  if (b.scene) { scene = b.scene; templateId = b.templateId ?? 'custom'; themeId = b.themeId ?? 'clean-white'; }
  else {
    const g = generateScene(b.content, { templateId: b.templateId, themeId: b.themeId, brand: brand ?? undefined, width: b.width ?? preset?.width, height: b.height ?? preset?.height });
    scene = g.scene; templateId = g.templateId; themeId = g.themeId;
  }
  const hash = topicHash(b.content.topic);
  const dupes = await req.db.projects.count({ ownerId: req.user!._id, contentHash: hash, deletedAt: { $exists: false } });
  const p = await req.db.projects.insert({
    ownerId: req.user!._id, title: b.title || b.content.title, status: 'generated', topic: b.content.topic, category: b.content.category,
    contentType: b.content.contentType, platform: b.platform, sizePresetId: b.sizePresetId, templateId, themeId, brandId: brand?._id,
    content: b.content, scene, tags: b.tags, favorite: false, sample: false, archived: false, generationSource: b.generationSource, contentHash: hash,
  });
  await req.db.versions.insert({ ownerId: p.ownerId, projectId: p._id, label: 'Initial version', scene, content: b.content, templateId, themeId, auto: true });
  res.status(201).json({ project: p, duplicateCount: dupes });
}));

r.put('/:id', ah(async (req, res) => {
  const p = await ownProject(req, req.params.id);
  const b = parse(Update, req.body);
  if (b.status === 'approved' || b.status === 'published' || b.status === 'scheduled') {
    if (b.status === 'approved') throw new HttpError(400, 'Use the approve action to approve content.');
    if (!p.approvedAt) throw new HttpError(400, 'Content must be approved by a human before it is scheduled or published.');
  }
  const patch: Partial<ProjectDoc> = { ...b } as Partial<ProjectDoc>;
  if (b.content) { patch.topic = b.content.topic; patch.category = b.content.category; patch.contentHash = topicHash(b.content.topic); }
  // Any edit to approved content sends it back for review.
  if ((b.content || b.scene) && p.approvedAt && !b.status) { patch.approvedAt = undefined; patch.approvedBy = undefined; patch.status = 'design_review'; }
  res.json({ project: await req.db.projects.update(p._id, patch) });
}));

r.post('/:id/approve', ah(async (req, res) => {
  const p = await ownProject(req, req.params.id);
  const b = z.object({ acknowledgeWarnings: z.boolean().default(false) }).parse(req.body ?? {});
  if (p.content.validationWarnings?.length && !b.acknowledgeWarnings) throw new HttpError(400, 'Review and acknowledge the validation warnings before approving.');
  const upd = await req.db.projects.update(p._id, { status: 'approved', approvedAt: new Date().toISOString(), approvedBy: req.user!._id, sample: false });
  await req.db.audit.insert({ ownerId: req.user!._id, action: 'project.approve', target: p._id, ip: req.ip });
  res.json({ project: upd });
}));

r.post('/:id/duplicate', ah(async (req, res) => {
  const p = await ownProject(req, req.params.id);
  const { _id, createdAt, updatedAt, approvedAt, approvedBy, ...rest } = p;
  const copy = await req.db.projects.insert({ ...rest, title: `${p.title} (copy)`, status: 'draft', favorite: false, sample: false });
  res.status(201).json({ project: copy });
}));

r.delete('/:id', ah(async (req, res) => {
  const p = await ownProject(req, req.params.id);
  await req.db.projects.update(p._id, { deletedAt: new Date().toISOString() });
  await req.db.audit.insert({ ownerId: req.user!._id, action: 'project.delete', target: p._id, ip: req.ip });
  res.json({ ok: true });
}));

// ---- Versions ----
r.get('/:id/versions', ah(async (req, res) => {
  const p = await ownProject(req, req.params.id);
  const v = await req.db.versions.find({ projectId: p._id }, { sort: { createdAt: -1 }, limit: 50 });
  res.json({ versions: v.map(({ scene, content, ...rest }) => ({ ...rest, elementCount: scene.elements.length })) });
}));
r.post('/:id/versions', ah(async (req, res) => {
  const p = await ownProject(req, req.params.id);
  const label = z.object({ label: z.string().trim().min(1).max(80).default('Manual save') }).parse(req.body ?? {}).label;
  const v = await req.db.versions.insert({ ownerId: p.ownerId, projectId: p._id, label, scene: p.scene, content: p.content, templateId: p.templateId, themeId: p.themeId, auto: false });
  // Keep the newest 50 versions per project.
  const all = await req.db.versions.find({ projectId: p._id }, { sort: { createdAt: -1 } });
  for (const old of all.slice(50)) await req.db.versions.delete(old._id);
  res.status(201).json({ version: { _id: v._id, label: v.label, createdAt: v.createdAt } });
}));
r.post('/:id/versions/:vid/restore', ah(async (req, res) => {
  const p = await ownProject(req, req.params.id);
  const v = await req.db.versions.findById(req.params.vid);
  if (!v || v.projectId !== p._id) throw notFound('Version');
  await req.db.versions.insert({ ownerId: p.ownerId, projectId: p._id, label: 'Before restore', scene: p.scene, content: p.content, templateId: p.templateId, themeId: p.themeId, auto: true });
  res.json({ project: await req.db.projects.update(p._id, { scene: v.scene, content: v.content, templateId: v.templateId, themeId: v.themeId }) });
}));

export default r;
