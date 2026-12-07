import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { SceneSchema, isSafeImageHref, type Scene } from '@studio/shared';
import { ah, parse, HttpError } from '../lib/http.js';
import { renderScenes } from '../export/renderer.js';
import { assetDataUri } from './assets.js';
import { config } from '../config.js';

const r = Router();
const limiter = rateLimit({ windowMs: 60_000, limit: config.isTest ? 1000 : 30, message: { error: 'Too many export requests' } });

const Body = z.object({
  scenes: z.array(SceneSchema).min(1).max(20),
  format: z.enum(['png', 'jpeg', 'pdf']),
  scale: z.number().min(1).max(4).default(2),
  transparent: z.boolean().default(false),
  filename: z.string().max(120).regex(/^[\w.-]+$/).default('export'),
});

r.post('/render', limiter, ah(async (req, res) => {
  const b = parse(Body, req.body);
  if (b.format !== 'pdf' && b.scenes.length > 1) throw new HttpError(400, 'Raster export renders one scene per request');
  const px = b.scenes[0].width * b.scenes[0].height * b.scale * b.scale;
  if (px > 40_000_000) throw new HttpError(400, 'Requested resolution is too large; lower the scale');
  // Inline owned assets as data URIs so exports are self-contained.
  const map = new Map<string, string | undefined>();
  for (const s of b.scenes as Scene[]) for (const e of s.elements) {
    if (e.type === 'image') {
      if (!isSafeImageHref(e.href)) throw new HttpError(400, 'Scene contains an unsupported image source');
      if (!map.has(e.href)) map.set(e.href, await assetDataUri(req.db, req.user!._id, e.href));
    }
  }
  let buf: Buffer;
  try {
    buf = await renderScenes(b.scenes as Scene[], { format: b.format, scale: b.scale, transparent: b.transparent, resolveImage: (h) => map.get(h) });
  } catch (e) {
    console.error('[export]', (e as Error).message);
    throw new HttpError(503, 'Server-side renderer is unavailable. Install Chromium or set CHROMIUM_PATH.');
  }
  const type = b.format === 'pdf' ? 'application/pdf' : `image/${b.format}`;
  res.setHeader('Content-Type', type);
  res.setHeader('Content-Disposition', `attachment; filename="${b.filename}.${b.format === 'jpeg' ? 'jpg' : b.format}"`);
  res.send(buf);
}));

export default r;
