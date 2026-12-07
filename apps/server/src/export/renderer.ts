import fs from 'node:fs';
import { createRequire } from 'node:module';
import { chromium, type Browser } from 'playwright-core';
import { renderSceneToSvg, type Scene } from '@studio/shared';
import { config } from '../config.js';

const require = createRequire(import.meta.url);
let fontCss: string | null = null;

/** @font-face rules with base64-embedded Inter and JetBrains Mono (both SIL OFL licensed). */
export function embeddedFontCss(): string {
  if (fontCss) return fontCss;
  const file = (pkg: string, f: string) => fs.readFileSync(require.resolve(`${pkg}/files/${f}`)).toString('base64');
  fontCss = [400, 500, 600, 700, 800]
    .map((w) => `@font-face{font-family:Inter;font-style:normal;font-weight:${w};src:url(data:font/woff2;base64,${file('@fontsource/inter', `inter-latin-${w}-normal.woff2`)}) format('woff2')}`)
    .join('') + `@font-face{font-family:'JetBrains Mono';font-weight:400;src:url(data:font/woff2;base64,${file('@fontsource/jetbrains-mono', 'jetbrains-mono-latin-400-normal.woff2')}) format('woff2')}`;
  return fontCss;
}

function chromiumPath(): string | undefined {
  if (config.CHROMIUM_PATH) return config.CHROMIUM_PATH;
  for (const p of ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/chromium-browser']) {
    try {
      const st = fs.statSync(p);
      if (st.isFile()) return p;
      if (st.isDirectory()) {
        const cand = ['chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome'].map((x) => `${p}/${x}`).find((x) => fs.existsSync(x));
        if (cand) return cand;
      }
    } catch { /* try next */ }
  }
  return undefined;
}

let browserP: Promise<Browser> | null = null;
async function browser(): Promise<Browser> {
  if (!browserP) {
    browserP = chromium.launch({ executablePath: chromiumPath(), args: ['--no-sandbox', '--disable-dev-shm-usage'] }).catch((e) => { browserP = null; throw e; });
  }
  return browserP;
}
export async function closeRenderer() { if (browserP) (await browserP).close().catch(() => {}); browserP = null; }

export interface RenderOpts { format: 'png' | 'jpeg' | 'pdf'; scale: number; transparent: boolean; resolveImage: (href: string) => string | undefined }

export class RenderBusyError extends Error {}

// Chromium is memory hungry: run at most RENDER_CONCURRENCY renders at once and queue a bounded number.
let running = 0;
const waiting: Array<() => void> = [];
const MAX_WAITING = 50;
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= config.RENDER_CONCURRENCY) {
    if (waiting.length >= MAX_WAITING) throw new RenderBusyError('render queue full');
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  running++;
  try { return await fn(); } finally { running--; waiting.shift()?.(); }
}
export const renderQueueStats = () => ({ running, waiting: waiting.length, concurrency: config.RENDER_CONCURRENCY });

/** Server-side rendering via headless Chromium: used as a reliable fallback and for PDF output. */
export function renderScenes(scenes: Scene[], o: RenderOpts): Promise<Buffer> { return slot(() => renderNow(scenes, o)); }

async function renderNow(scenes: Scene[], o: RenderOpts): Promise<Buffer> {
  const b = await browser();
  const first = scenes[0];
  const ctx = await b.newContext({ viewport: { width: first.width, height: first.height }, deviceScaleFactor: o.format === 'pdf' ? 1 : o.scale, javaScriptEnabled: false });
  // The page only ever renders our own escaped SVG; block all network access regardless.
  await ctx.route('**/*', (route) => route.abort());
  try {
    const page = await ctx.newPage();
    const css = embeddedFontCss();
    const pages = scenes.map((s) => `<div class="pg" style="width:${s.width}px;height:${s.height}px">${renderSceneToSvg(s, { resolveImage: o.resolveImage, transparent: o.transparent })}</div>`).join('');
    await page.setContent(`<!doctype html><html><head><style>${css}html,body{margin:0;padding:0;background:${o.transparent ? 'transparent' : '#fff'}}.pg{overflow:hidden;page-break-after:always;break-after:page}.pg:last-child{page-break-after:auto}svg{display:block}</style></head><body>${pages}</body></html>`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    if (o.format === 'pdf') {
      return await page.pdf({ width: `${first.width}px`, height: `${first.height}px`, printBackground: true, pageRanges: '' , margin: { top: '0', right: '0', bottom: '0', left: '0' } });
    }
    const el = await page.$('.pg');
    return await el!.screenshot({ type: o.format, omitBackground: o.transparent && o.format === 'png', ...(o.format === 'jpeg' ? { quality: 92 } : {}) });
  } finally {
    await ctx.close();
  }
}
