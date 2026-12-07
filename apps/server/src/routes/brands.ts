import { Router } from 'express';
import { z } from 'zod';
import { DEFAULT_BRAND } from '@studio/shared';
import { ah, parse, notFound, HttpError } from '../lib/http.js';
import { requirePerm, audit } from '../lib/auth.js';
import { limitsFor, assertCount } from '../lib/plan.js';
import type { BrandDoc } from '../db/index.js';

const r = Router();
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a #RRGGBB color');
const asset = z.string().regex(/^\/api\/assets\/[A-Za-z0-9._-]+$/).optional().nullable();
const handle = z.string().trim().max(80).optional();
const BrandInput = z.object({
  name: z.string().trim().min(1).max(80),
  tagline: z.string().trim().max(160).default(''),
  website: z.string().trim().url().max(300).refine((u) => /^https?:\/\//.test(u), 'Must be http(s)').or(z.literal('')),
  colors: z.object({ dark: hex, primary: hex, accent: hex, success: hex, secondary: hex, light: hex, white: hex }),
  logoLight: asset, logoDark: asset,
  handles: z.object({ linkedin: handle, instagram: handle, x: handle, facebook: handle, telegram: handle, whatsapp: handle }).default({}),
  defaultHashtags: z.array(z.string().trim().regex(/^#[A-Za-z0-9_]+$/).max(40)).max(15).default([]),
  voice: z.string().trim().max(600).default(''),
  footerStyle: z.enum(['minimal', 'bar', 'none']).default('minimal'),
  showWatermark: z.boolean().default(false),
  ctaText: z.string().trim().max(140).default(''),
});

async function own(req: Parameters<Parameters<typeof r.get>[1]>[0], id: string): Promise<BrandDoc> {
  const b = await req.db.brands.findById(id);
  if (!b || b.workspaceId !== req.ws!._id) throw notFound('Brand');
  return b;
}
const clean = (b: z.infer<typeof BrandInput>) => ({ ...b, logoLight: b.logoLight ?? undefined, logoDark: b.logoDark ?? undefined });

r.get('/', ah(async (req, res) => {
  res.json({ brands: await req.db.brands.find({ workspaceId: req.ws!._id }, { sort: { createdAt: 1 } }), activeBrandId: req.ws!.activeBrandId });
}));
r.get('/:id', ah(async (req, res) => { res.json({ brand: await own(req, req.params.id) }); }));
r.post('/', requirePerm('manage'), ah(async (req, res) => {
  await assertCount(await req.db.brands.count({ workspaceId: req.ws!._id }), limitsFor(req.ws!).brands, 'brand kits');
  const body = parse(BrandInput, { ...DEFAULT_BRAND, ...req.body });
  const brand = await req.db.brands.insert({ ...clean(body), workspaceId: req.ws!._id } as never);
  res.status(201).json({ brand });
}));
r.put('/:id', requirePerm('manage'), ah(async (req, res) => {
  await own(req, req.params.id);
  const body = parse(BrandInput, req.body);
  res.json({ brand: await req.db.brands.update(req.params.id, clean(body) as Partial<BrandDoc>) });
}));
r.post('/:id/activate', requirePerm('manage'), ah(async (req, res) => {
  await own(req, req.params.id);
  await req.db.workspaces.update(req.ws!._id, { activeBrandId: req.params.id });
  res.json({ activeBrandId: req.params.id });
}));
r.delete('/:id', requirePerm('manage'), ah(async (req, res) => {
  await own(req, req.params.id);
  if ((await req.db.brands.count({ workspaceId: req.ws!._id })) <= 1) throw new HttpError(400, 'You need at least one brand profile');
  await req.db.brands.delete(req.params.id);
  if (req.ws!.activeBrandId === req.params.id) {
    const first = (await req.db.brands.find({ workspaceId: req.ws!._id }, { limit: 1 }))[0];
    await req.db.workspaces.update(req.ws!._id, { activeBrandId: first?._id });
  }
  res.json({ ok: true });
}));

export default r;
