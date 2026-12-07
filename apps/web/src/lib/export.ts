import { renderSceneToSvg, type Scene } from '@studio/shared';
import inter400 from '@fontsource/inter/files/inter-latin-400-normal.woff2?url';
import inter500 from '@fontsource/inter/files/inter-latin-500-normal.woff2?url';
import inter600 from '@fontsource/inter/files/inter-latin-600-normal.woff2?url';
import inter700 from '@fontsource/inter/files/inter-latin-700-normal.woff2?url';
import inter800 from '@fontsource/inter/files/inter-latin-800-normal.woff2?url';
import mono400 from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2?url';
import { api } from './api';

const toDataUri = (blob: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(blob); });

let fontCssP: Promise<string> | null = null;
/** Embeds Inter + JetBrains Mono so exported SVG/PNG render identically everywhere. */
export function fontCss(): Promise<string> {
  fontCssP ??= (async () => {
    const files: Array<[string, number | null, string]> = [[inter400, 400, 'Inter'], [inter500, 500, 'Inter'], [inter600, 600, 'Inter'], [inter700, 700, 'Inter'], [inter800, 800, 'Inter'], [mono400, 400, "'JetBrains Mono'"]];
    const rules = await Promise.all(files.map(async ([url, w, fam]) => {
      const data = await toDataUri(await (await fetch(url)).blob());
      return `@font-face{font-family:${fam};font-style:normal;font-weight:${w};src:url(${data}) format('woff2')}`;
    }));
    return rules.join('');
  })().catch((e) => { fontCssP = null; throw e; });
  return fontCssP;
}

async function imageMap(scene: Scene): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  for (const e of scene.elements) {
    if (e.type !== 'image' || m.has(e.href)) continue;
    if (e.href.startsWith('data:')) { m.set(e.href, e.href); continue; }
    const r = await fetch(e.href, { credentials: 'same-origin' });
    if (r.ok) m.set(e.href, await toDataUri(await r.blob()));
  }
  return m;
}

export async function standaloneSvg(scene: Scene, transparent = false): Promise<string> {
  const [css, imgs] = await Promise.all([fontCss(), imageMap(scene)]);
  return renderSceneToSvg(scene, { fontCss: css, transparent, resolveImage: (h) => imgs.get(h) });
}

export async function rasterize(scene: Scene, format: 'png' | 'jpeg', scale: number, transparent: boolean): Promise<Blob> {
  const svg = await standaloneSvg(scene, transparent && format === 'png');
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.decoding = 'sync';
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('SVG could not be loaded')); img.src = url; });
    // Give the embedded fonts a moment to be applied inside the SVG image.
    await new Promise((r) => setTimeout(r, 60));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(scene.width * scale);
    canvas.height = Math.round(scene.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not available');
    if (format === 'jpeg') { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, `image/${format}`, 0.92));
    if (!blob) throw new Error('Canvas export failed (memory limit?)');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type ExportFormat = 'png' | 'jpeg' | 'svg' | 'pdf' | 'json';
export interface ExportResult { blob: Blob; via: 'browser' | 'server'; ext: string }

/**
 * Exports one scene. Raster exports try the browser first and fall back to the server renderer.
 * `preferServer` forces the server path (required on plans with a watermark and an export quota).
 */
export async function exportScene(scene: Scene, format: Exclude<ExportFormat, 'json'>, scale: number, transparent: boolean, preferServer = false): Promise<ExportResult> {
  if (format === 'svg' && preferServer) return { blob: await api.blob('/api/export/render', { scenes: [scene], format: 'svg', transparent }), via: 'server', ext: 'svg' };
  if (format === 'svg') return { blob: new Blob([await standaloneSvg(scene, transparent)], { type: 'image/svg+xml' }), via: 'browser', ext: 'svg' };
  if (format === 'pdf') return { blob: await api.blob('/api/export/render', { scenes: [scene], format: 'pdf' }), via: 'server', ext: 'pdf' };
  if (!preferServer) {
    try { return { blob: await rasterize(scene, format, scale, transparent), via: 'browser', ext: format === 'jpeg' ? 'jpg' : 'png' }; }
    catch (e) { console.warn('Browser export failed, using server renderer', e); }
  }
  return { blob: await api.blob('/api/export/render', { scenes: [scene], format, scale, transparent }), via: 'server', ext: format === 'jpeg' ? 'jpg' : 'png' };
}

/** All carousel slides as PNGs in one ZIP, rendered on the server (one export). */
export async function exportPngZip(scenes: Scene[], scale: number, filename: string): Promise<Blob> {
  return api.blob('/api/export/render', { scenes, format: 'png-zip', scale, filename });
}

export async function exportPdf(scenes: Scene[]): Promise<Blob> {
  return api.blob('/api/export/render', { scenes, format: 'pdf' });
}
