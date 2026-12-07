import { Router } from 'express';
import multer from 'multer';
import { ah, HttpError, notFound } from '../lib/http.js';
import { requirePerm } from '../lib/auth.js';
import { limitsFor, storageUsed } from '../lib/plan.js';
import { storage } from '../lib/storage.js';
import { sanitizeSvg } from '../lib/svg-sanitize.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
const r = Router();

function sniff(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  const head = buf.subarray(0, 1000).toString('utf8').trimStart();
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) return { mime: 'image/svg+xml', ext: 'svg' };
  return null;
}

r.post('/', requirePerm('edit'), upload.single('file'), ah(async (req, res) => {
  const f = req.file;
  if (!f) throw new HttpError(400, 'No file uploaded');
  const kind = req.body?.kind === 'logo' ? 'logo' : 'image';
  const type = sniff(f.buffer); // trust content, not the client-supplied MIME type
  if (!type) throw new HttpError(415, 'Only PNG, JPEG, WebP and SVG images are allowed');
  let buf = f.buffer;
  if (type.mime === 'image/svg+xml') {
    const clean = sanitizeSvg(buf.toString('utf8'));
    if (!clean) throw new HttpError(400, 'SVG could not be sanitized');
    buf = Buffer.from(clean);
  }
  const quota = limitsFor(req.ws!).storageMb * 1024 * 1024;
  if ((await storageUsed(req.db, req.ws!._id)) + buf.length > quota) throw new HttpError(402, `Storage limit reached (${limitsFor(req.ws!).storageMb} MB). Delete unused images or upgrade.`);
  const storedName = await storage.put(buf, type.ext, type.mime);
  const a = await req.db.assets.insert({ workspaceId: req.ws!._id, storedName, mime: type.mime, size: buf.length, originalName: f.originalname.slice(0, 200), kind });
  res.status(201).json({ asset: { id: a._id, url: `/api/assets/${storedName}`, mime: a.mime, size: a.size } });
}));

r.get('/', ah(async (req, res) => {
  const items = await req.db.assets.find({ workspaceId: req.ws!._id }, { sort: { createdAt: -1 }, limit: 200 });
  res.json({ assets: items.map((a) => ({ id: a._id, url: `/api/assets/${a.storedName}`, mime: a.mime, size: a.size, name: a.originalName, kind: a.kind })) });
}));

r.get('/:name', ah(async (req, res) => {
  const a = await req.db.assets.findOne({ storedName: req.params.name });
  if (!a || a.workspaceId !== req.ws!._id) throw notFound('Asset');
  const buf = await storage.get(a.storedName);
  res.setHeader('Content-Type', a.mime);
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.send(buf);
}));

export async function assetDataUri(db: import('../db/index.js').Db, workspaceId: string, href: string): Promise<string | undefined> {
  const m = href.match(/^\/api\/assets\/([A-Za-z0-9._-]+)$/);
  if (!m) return href.startsWith('data:image/') ? href : undefined;
  const a = await db.assets.findOne({ storedName: m[1] });
  if (!a || a.workspaceId !== workspaceId) return undefined;
  return `data:${a.mime};base64,${(await storage.get(a.storedName)).toString('base64')}`;
}

export default r;
