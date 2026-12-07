import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { buildContentPrompt, parseContent, contentJsonSchema, DEFAULT_BRAND, SEED_PROJECTS } from '@studio/shared';
import { ah, parse } from '../lib/http.js';
import { requirePerm } from '../lib/auth.js';
import { generateContent } from '../ai/service.js';
import { config } from '../config.js';

const r = Router();
const aiLimiter = rateLimit({ windowMs: 60_000, limit: config.isTest ? 1000 : 20, message: { error: 'Too many generation requests. Slow down a little.' } });

export const PromptRequestSchema = z.object({
  topic: z.string().trim().min(2).max(200),
  category: z.string().trim().max(60).optional(),
  description: z.string().trim().max(1000).optional(),
  contentType: z.string().trim().max(40).optional(),
  difficulty: z.string().trim().max(30).optional(),
  audience: z.string().trim().max(160).optional(),
  language: z.string().trim().max(40).optional(),
  learningObjective: z.string().trim().max(300).optional(),
  keywords: z.array(z.string().trim().max(40)).max(15).optional(),
  referenceUrls: z.array(z.string().trim().url().max(500)).max(10).optional(),
  sourceMaterial: z.string().max(8000).optional(),
  platforms: z.array(z.string().max(40)).max(8).optional(),
  templateId: z.string().max(60).optional(),
});

r.post('/prompt', ah(async (req, res) => {
  const body = parse(PromptRequestSchema, req.body);
  const brand = (req.ws!.activeBrandId && (await req.db.brands.findById(req.ws!.activeBrandId))) || DEFAULT_BRAND;
  res.json({ prompt: buildContentPrompt({ ...body, brand }) });
}));

r.post('/validate', ah(async (req, res) => {
  const { raw } = parse(z.object({ raw: z.string().min(1).max(200_000) }), req.body);
  res.json(parseContent(raw));
}));

r.get('/schema', (_req, res) => { res.json({ schema: contentJsonSchema(), examples: SEED_PROJECTS.slice(0, 3).map((s) => s.content) }); });

r.post('/generate', requirePerm('edit'), aiLimiter, ah(async (req, res) => {
  const body = parse(PromptRequestSchema.extend({ provider: z.string().max(30).optional() }), req.body);
  const { provider, ...request } = body;
  const result = await generateContent(req.db, { ws: req.ws!, user: req.user! }, request, provider);
  res.json(result);
}));

export default r;
