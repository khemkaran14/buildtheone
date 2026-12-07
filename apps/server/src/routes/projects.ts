import { Router, type Request } from 'express';
import { z } from 'zod';
import { ContentSchema, SceneSchema, CONTENT_STATUSES, isSafeImageHref, generateScene, generateCarousel, SIZE_PRESETS, type Scene } from '@studio/shared';
import { limitsFor } from '../lib/plan.js';
import { ah, parse, notFound, HttpError } from '../lib/http.js';
import { requirePerm, audit } from '../lib/auth.js';
import { escapeRegex } from '../db/match.js';
import { topicHash } from '../lib/workspace.js';
import type { ProjectDoc, Filter } from '../db/index.js';

const r = Router();

const SafeScene = SceneSchema.superRefine((s, ctx) => {
  s.elements.forEach((e, i) => { if (e.type === 'image' && !isSafeImageHref(e.href)) ctx.addIssue({ code: 'custom', path: ['elements', i, 'href'], message: 'Images must be uploaded assets or raster data URIs' }); });
});

const Slides = z.array(SafeScene).max(29);
/** Slide 1 is `scene`; `slides` holds slides 2..N. */
function assertSlides(req: Request, extra: number) {
  const max = limitsFor(req.ws!).carouselSlides;
  if (extra + 1 > max) throw new HttpError(402, `Your plan allows carousels of up to ${max} slides.`, [{ path: 'quota', message: 'carouselSlides' }]);
}

const Create = z.object({
  title: z.string().trim().max(160).optional(),
  content: ContentSchema,
  scene: SafeScene.optional(),
  slides: Slides.optional(),
  /** Lay the content out as a multi-slide carousel instead of a single image. */
  carousel: z.boolean().optional(),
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
  slides: Slides.optional(),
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
  if (!p || p.workspaceId !== req.ws!._id || p.deletedAt) throw notFound('Project');
  return p;
}

const summary = (p: ProjectDoc) => {
  const { scene, content, slides, ...rest } = p;
  return { ...rest, width: scene.width, height: scene.height, hashtags: content.hashtags, subtitle: content.subtitle, slideCount: 1 + (slides?.length ?? 0) };
};

r.get('/', ah(async (req, res) => {
  const q = z.object({
    q: z.string().max(100).optional(), status: z.enum(CONTENT_STATUSES).optional(), category: z.string().max(60).optional(),
    platform: z.string().max(40).optional(), templateId: z.string().max(60).optional(), notTemplateId: z.string().max(60).optional(), favorite: z.enum(['true', 'false']).optional(), archived: z.enum(['true', 'false']).optional(),
    sort: z.enum(['updated', 'created', 'title']).default('updated'), withScene: z.enum(['1', '0']).optional(), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(24),
  }).parse(req.query);
  const f: Filter = { workspaceId: req.ws!._id, deletedAt: { $exists: false } };
  if (q.status) f.status = q.status;
  else if (q.archived !== 'true') f.status = { $ne: 'archived' };
  if (q.category) f.category = q.category;
  if (q.platform) f.platform = q.platform;
  if (q.templateId) f.templateId = q.templateId;
  else if (q.notTemplateId) f.templateId = { $ne: q.notTemplateId };
  if (q.favorite === 'true') f.favorite = true;
  if (q.q) { const re = { $regex: escapeRegex(q.q), $options: 'i' }; f.$or = [{ title: re }, { topic: re }, { tags: re }, { category: re }]; }
  const sort: Record<string, 1 | -1> = q.sort === 'title' ? { title: 1 } : q.sort === 'created' ? { createdAt: -1 } : { updatedAt: -1 };
  const [items, total] = await Promise.all([req.db.projects.find(f, { sort, skip: (q.page - 1) * q.limit, limit: q.limit }), req.db.projects.count(f)]);
  res.json({ items: items.map((p) => (q.withScene === '1' ? { ...summary(p), scene: p.scene } : summary(p))), total, page: q.page, pages: Math.ceil(total / q.limit) });
}));

r.get('/check-duplicate', ah(async (req, res) => {
  const topic = z.string().min(1).max(200).parse(req.query.topic);
  const dupes = await req.db.projects.find({ workspaceId: req.ws!._id, contentHash: topicHash(topic), deletedAt: { $exists: false } }, { limit: 5 });
  res.json({ duplicates: dupes.map((d) => ({ id: d._id, title: d.title, status: d.status })) });
}));

r.get('/:id', ah(async (req, res) => { res.json({ project: await ownProject(req, req.params.id) }); }));

r.post('/', requirePerm('edit'), ah(async (req, res) => {
  const b = parse(Create, req.body);
  const brandId = b.brandId ?? req.ws!.activeBrandId;
  const brand = brandId ? await req.db.brands.findById(brandId) : null;
  if (brandId && (!brand || brand.workspaceId !== req.ws!._id)) throw new HttpError(400, 'Unknown brand');
  const preset = SIZE_PRESETS.find((s) => s.id === b.sizePresetId);
  let scene: Scene, templateId: string, themeId: string;
  let slides: Scene[] | undefined = b.slides?.length ? b.slides : undefined;
  if (b.scene) { scene = b.scene; templateId = b.templateId ?? 'custom'; themeId = b.themeId ?? 'clean-white'; }
  else if (b.carousel) {
    const g = generateCarousel(b.content, { themeId: b.themeId, brand: brand ?? undefined, width: b.width ?? preset?.width, height: b.height ?? preset?.height, maxSlides: limitsFor(req.ws!).carouselSlides });
    [scene, ...slides] = g.slides; templateId = 'carousel'; themeId = b.themeId ?? b.content.suggestedTheme ?? 'clean-white';
    if (!slides.length) slides = undefined;
  } else {
    const g = generateScene(b.content, { templateId: b.templateId, themeId: b.themeId, brand: brand ?? undefined, width: b.width ?? preset?.width, height: b.height ?? preset?.height });
    scene = g.scene; templateId = g.templateId; themeId = g.themeId;
  }
  assertSlides(req, slides?.length ?? 0);
  const hash = topicHash(b.content.topic);
  const dupes = await req.db.projects.count({ workspaceId: req.ws!._id, contentHash: hash, deletedAt: { $exists: false } });
  const p = await req.db.projects.insert({
    workspaceId: req.ws!._id, createdBy: req.user!._id, title: b.title || b.content.title, status: 'generated', topic: b.content.topic, category: b.content.category,
    contentType: b.content.contentType, platform: b.platform, sizePresetId: b.sizePresetId, templateId, themeId, brandId: brand?._id,
    content: b.content, scene, ...(slides ? { slides } : {}), tags: b.tags, favorite: false, sample: b.generationSource === 'seed', archived: false, generationSource: b.generationSource, contentHash: hash,
  });
  await req.db.versions.insert({ workspaceId: p.workspaceId, projectId: p._id, label: 'Initial version', scene, ...(slides ? { slides } : {}), content: b.content, templateId, themeId, auto: true });
  res.status(201).json({ project: p, duplicateCount: dupes });
}));

r.put('/:id', requirePerm('edit'), ah(async (req, res) => {
  const p = await ownProject(req, req.params.id);
  const b = parse(Update, req.body);
  if (b.status === 'approved' || b.status === 'published' || b.status === 'scheduled') {
    if (b.status === 'approved') throw new HttpError(400, 'Use the approve action to approve content.');
    if (!p.approvedAt) throw new HttpError(400, 'Content must be approved by a human before it is scheduled or published.');
  }
  const patch: Partial<ProjectDoc> = { ...b } as Partial<ProjectDoc>;
  if (b.slides) { assertSlides(req, b.slides.length); patch.slides = b.slides.length ? b.slides : undefined; }
  if (b.content) { patch.topic = b.content.topic; patch.category = b.content.category; patch.contentHash = topicHash(b.content.topic); }
  // Any edit to approved content sends it back for review.
  if ((b.content || b.scene || b.slides) && p.approvedAt && !b.status) { patch.approvedAt = undefined; patch.approvedBy = undefined; patch.status = 'design_review'; }
  res.json({ project: await req.db.projects.update(p._id, patch) });
}));

r.post('/:id/approve', requirePerm('approve'), ah(async (req, res) => {
  const p = await ownProject(req, req.params.id);
  const b = z.object({ acknowledgeWarnings: z.boolean().default(false) }).parse(req.body ?? {});
  if (p.content.validationWarnings?.length && !b.acknowledgeWarnings) throw new HttpError(400, 'Review and acknowledge the validation warnings before approving.');
  const upd = await req.db.projects.update(p._id, { status: 'approved', approvedAt: new Date().toISOString(), approvedBy: req.user!._id, sample: false });
  await audit(req, 'project.approve', { target: p._id });
  res.json({ project: upd });
}));

r.post('/:id/duplicate', requirePerm('edit'), ah(async (req, res) => {
  const p = await ownProject(req, req.params.id);
  const { _id, createdAt, updatedAt, approvedAt, approvedBy, ...rest } = p;
  const copy = await req.db.projects.insert({ ...rest, title: `${p.title} (copy)`, status: 'draft', favorite: false, sample: false });
  res.status(201).json({ project: copy });
}));

r.delete('/:id', requirePerm('edit'), ah(async (req, res) => {
  const p = await ownProject(req, req.params.id);
  await req.db.projects.update(p._id, { deletedAt: new Date().toISOString() });
  await audit(req, 'project.delete', { target: p._id });
  res.json({ ok: true });
}));

// ---- Versions ----
r.get('/:id/versions', ah(async (req, res) => {
  const p = await ownProject(req, req.params.id);
  const v = await req.db.versions.find({ projectId: p._id }, { sort: { createdAt: -1 }, limit: 50 });
  res.json({ versions: v.map(({ scene, content, slides, ...rest }) => ({ ...rest, elementCount: scene.elements.length, slideCount: 1 + (slides?.length ?? 0) })) });
}));
r.post('/:id/versions', requirePerm('edit'), ah(async (req, res) => {
  const p = await ownProject(req, req.params.id);
  const label = z.object({ label: z.string().trim().min(1).max(80).default('Manual save') }).parse(req.body ?? {}).label;
  const v = await req.db.versions.insert({ workspaceId: p.workspaceId, projectId: p._id, label, scene: p.scene, ...(p.slides ? { slides: p.slides } : {}), content: p.content, templateId: p.templateId, themeId: p.themeId, auto: false });
  // Keep the newest 50 versions per project.
  const all = await req.db.versions.find({ projectId: p._id }, { sort: { createdAt: -1 } });
  for (const old of all.slice(50)) await req.db.versions.delete(old._id);
  res.status(201).json({ version: { _id: v._id, label: v.label, createdAt: v.createdAt } });
}));
r.post('/:id/versions/:vid/restore', requirePerm('edit'), ah(async (req, res) => {
  const p = await ownProject(req, req.params.id);
  const v = await req.db.versions.findById(req.params.vid);
  if (!v || v.projectId !== p._id) throw notFound('Version');
  await req.db.versions.insert({ workspaceId: p.workspaceId, projectId: p._id, label: 'Before restore', scene: p.scene, ...(p.slides ? { slides: p.slides } : {}), content: p.content, templateId: p.templateId, themeId: p.themeId, auto: true });
  res.json({ project: await req.db.projects.update(p._id, { scene: v.scene, slides: v.slides, content: v.content, templateId: v.templateId, themeId: v.themeId }) });
}));

export default r;
