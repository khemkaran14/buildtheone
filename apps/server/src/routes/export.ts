import { Router } from 'express';
import JSZip from 'jszip';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { SceneSchema, isSafeImageHref, withWatermark, renderSceneToSvg, type Scene } from '@studio/shared';
import { ah, parse, HttpError } from '../lib/http.js';
import { renderScenes, embeddedFontCss, RenderBusyError } from '../export/renderer.js';
import { limitsFor, consume } from '../lib/plan.js';
import { assetDataUri } from './assets.js';
import { config } from '../config.js';

const r = Router();
const limiter = rateLimit({ windowMs: 60_000, limit: config.isTest ? 1000 : 30, message: { error: 'Too many export requests' } });

const Body = z.object({
  scenes: z.array(SceneSchema).min(1).max(20),
  /** png-zip: one PNG per scene, zipped (carousel slides). */
  format: z.enum(['png', 'jpeg', 'pdf', 'svg', 'png-zip']),
  scale: z.number().min(1).max(4).default(2),
  transparent: z.boolean().default(false),
  filename: z.string().max(120).regex(/^[\w.-]+$/).default('export'),
});

r.post('/render', limiter, ah(async (req, res) => {
  const b = parse(Body, req.body);
  const limits = limitsFor(req.ws!);
  if (b.scenes.length > Math.max(limits.carouselSlides, 1)) throw new HttpError(402, `Your plan exports up to ${limits.carouselSlides} pages at once. Upgrade for longer carousels.`);
  if (!['pdf', 'png-zip'].includes(b.format) && b.scenes.length > 1) throw new HttpError(400, 'Raster export renders one scene per request');
  const px = b.scenes[0].width * b.scenes[0].height * b.scale * b.scale;
  if (px > 40_000_000) throw new HttpError(400, 'Requested resolution is too large; lower the scale');
  // Inline owned assets as data URIs so exports are self-contained.
  const map = new Map<string, string | undefined>();
  for (const s of b.scenes as Scene[]) for (const e of s.elements) {
    if (e.type === 'image') {
      if (!isSafeImageHref(e.href)) throw new HttpError(400, 'Scene contains an unsupported image source');
      if (!map.has(e.href)) map.set(e.href, await assetDataUri(req.db, req.ws!._id, e.href));
    }
  }
  // Free-plan watermark is applied here, on the server, so it cannot be skipped by the client.
  const scenes = (b.scenes as Scene[]).map((s) => (limits.watermark ? withWatermark(s, `Made with ${config.APP_NAME}`) : s));
  await consume(req.db, req.ws!, 'exports');
  if (b.format === 'svg') {
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Content-Disposition', `attachment; filename="${b.filename}.svg"`);
    return res.send(renderSceneToSvg(scenes[0], { fontCss: embeddedFontCss(), transparent: b.transparent, resolveImage: (h) => map.get(h) }));
  }
  let buf: Buffer;
  try {
    if (b.format === 'png-zip') {
      const zip = new JSZip();
      for (const [i, s] of scenes.entries()) zip.file(`${b.filename}-${String(i + 1).padStart(2, '0')}.png`, await renderScenes([s], { format: 'png', scale: b.scale, transparent: b.transparent, resolveImage: (h) => map.get(h) }));
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${b.filename}.zip"`);
      return res.send(await zip.generateAsync({ type: 'nodebuffer' }));
    }
    buf = await renderScenes(scenes, { format: b.format, scale: b.scale, transparent: b.transparent, resolveImage: (h) => map.get(h) });
  } catch (e) {
    if (e instanceof RenderBusyError) throw new HttpError(503, 'The export service is busy. Try again in a few seconds.');
    console.error('[export]', (e as Error).message);
    throw new HttpError(503, 'Server-side renderer is unavailable. Install Chromium or set CHROMIUM_PATH.');
  }
  const type = b.format === 'pdf' ? 'application/pdf' : `image/${b.format}`;
  res.setHeader('Content-Type', type);
  res.setHeader('Content-Disposition', `attachment; filename="${b.filename}.${b.format === 'jpeg' ? 'jpg' : b.format}"`);
  res.send(buf);
}));

export default r;
