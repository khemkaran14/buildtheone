import type { Scene, SceneElement, BoxElement, ConnectorElement, Anchor, TextElement, CodeElement, Gradient } from './scene.js';
import { isSafeImageHref } from './scene.js';
import { wrapText, measureText } from './text.js';
import { iconInnerSvg } from './icons.js';

export const esc = (s: string | number) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const sid = (id: string) => id.replace(/[^A-Za-z0-9_-]/g, '_');
const r2 = (n: number) => Math.round(n * 100) / 100;

export const FONT_STACK = { sans: "Inter, 'Helvetica Neue', Arial, sans-serif", mono: "'JetBrains Mono', 'Courier New', monospace" };

function gradientDef(id: string, g: Gradient): string {
  const a = ((g.angle ?? 135) - 90) * (Math.PI / 180);
  const x1 = 0.5 - Math.cos(a) / 2, y1 = 0.5 - Math.sin(a) / 2, x2 = 0.5 + Math.cos(a) / 2, y2 = 0.5 + Math.sin(a) / 2;
  return `<linearGradient id="${id}" x1="${r2(x1)}" y1="${r2(y1)}" x2="${r2(x2)}" y2="${r2(y2)}"><stop offset="0" stop-color="${esc(g.from)}"/><stop offset="1" stop-color="${esc(g.to)}"/></linearGradient>`;
}

function wrapAttrs(el: { rotation?: number; opacity?: number; x: number; y: number; w: number; h: number }): string {
  const parts: string[] = [];
  if (el.rotation) parts.push(`transform="rotate(${r2(el.rotation)} ${r2(el.x + el.w / 2)} ${r2(el.y + el.h / 2)})"`);
  if (el.opacity !== undefined && el.opacity < 1) parts.push(`opacity="${r2(el.opacity)}"`);
  return parts.join(' ');
}

export function textLines(el: TextElement): string[] {
  const t = el.uppercase ? el.text.toUpperCase() : el.text;
  return wrapText(t, Math.max(1, el.w), el.fontSize, el.fontWeight ?? 400, el.fontFamily ?? 'sans', el.letterSpacing ?? 0);
}

export function textContentHeight(el: TextElement): number {
  return textLines(el).length * el.fontSize * (el.lineHeight ?? 1.3);
}

function renderText(el: TextElement): string {
  const lines = textLines(el);
  const lh = el.fontSize * (el.lineHeight ?? 1.3);
  const total = lines.length * lh;
  let top = el.y;
  if (el.vAlign === 'middle') top = el.y + (el.h - total) / 2;
  else if (el.vAlign === 'bottom') top = el.y + el.h - total;
  const anchor = el.align === 'center' ? 'middle' : el.align === 'right' ? 'end' : 'start';
  const x = el.align === 'center' ? el.x + el.w / 2 : el.align === 'right' ? el.x + el.w : el.x;
  const firstBaseline = top + lh / 2 + 0.363 * el.fontSize;
  const tspans = lines
    .map((line, i) => `<tspan x="${r2(x)}" y="${r2(firstBaseline + i * lh)}">${esc(line) || ' '}</tspan>`)
    .join('');
  const ls = el.letterSpacing ? ` letter-spacing="${el.letterSpacing}"` : '';
  const it = el.italic ? ' font-style="italic"' : '';
  return `<text font-family="${esc(FONT_STACK[el.fontFamily ?? 'sans'])}" font-size="${el.fontSize}" font-weight="${el.fontWeight ?? 400}" fill="${esc(el.color)}" text-anchor="${anchor}"${ls}${it} xml:space="preserve">${tspans}</text>`;
}

const KEYWORDS = new Set(
  ('const let var function return if else for while do switch case break continue new class extends import from export default async await try catch finally throw typeof instanceof in of this super null undefined true false void yield static public private protected interface type enum implements package def lambda None True False and or not is pass with as elif except raise func go chan defer struct map range fn mut impl pub use match select insert update delete where join on group by order having create table index into values set alter drop primary key foreign references limit kubectl docker git npm apiVersion kind metadata spec').split(' '),
);
const TOKEN_RE = /(\/\/.*$|#.*$|--.*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)(?=\s*\()|([A-Za-z_$][\w$-]*)|(\s+|.)/g;

export function tokenizeCodeLine(line: string, lang: string): Array<{ t: string; k: 'text' | 'keyword' | 'string' | 'comment' | 'number' | 'fn' }> {
  const out: Array<{ t: string; k: 'text' | 'keyword' | 'string' | 'comment' | 'number' | 'fn' }> = [];
  const hashComments = /^(py|python|bash|sh|shell|yaml|yml|dockerfile|ruby|r)$/i.test(lang);
  const dashComments = /^(sql|lua|haskell)$/i.test(lang);
  for (const m of line.matchAll(TOKEN_RE)) {
    const [t, comment, str, numb, fn, word] = m;
    if (comment) {
      const isHash = comment.startsWith('#'), isDash = comment.startsWith('--');
      if ((isHash && !hashComments) || (isDash && !dashComments)) { out.push({ t: comment[0], k: 'text' }); out.push(...tokenizeCodeLine(comment.slice(1), lang)); continue; }
      out.push({ t, k: 'comment' });
    } else if (str) out.push({ t, k: 'string' });
    else if (numb) out.push({ t, k: 'number' });
    else if (fn) out.push({ t, k: KEYWORDS.has(fn) ? 'keyword' : 'fn' });
    else if (word) out.push({ t, k: KEYWORDS.has(word) ? 'keyword' : 'text' });
    else out.push({ t, k: 'text' });
  }
  return out;
}

export function codeLines(el: CodeElement): string[] {
  return wrapText(el.code.replace(/\t/g, '  '), el.w, el.fontSize, 400, 'mono');
}

function renderCode(el: CodeElement): string {
  const lh = el.fontSize * (el.lineHeight ?? 1.5);
  const lines = codeLines(el);
  const rows = lines.map((line, i) => {
    const y = el.y + lh / 2 + 0.363 * el.fontSize + i * lh;
    const spans = tokenizeCodeLine(line, el.language)
      .map((tok) => `<tspan fill="${esc(el.palette[tok.k])}">${esc(tok.t)}</tspan>`)
      .join('');
    return `<text x="${r2(el.x)}" y="${r2(y)}" xml:space="preserve">${spans || ' '}</text>`;
  });
  return `<g font-family="${esc(FONT_STACK.mono)}" font-size="${el.fontSize}" style="font-variant-ligatures:none">${rows.join('')}</g>`;
}

export function elementBox(el: BoxElement) { return { x: el.x, y: el.y, w: el.w, h: el.h }; }

function anchorPoint(a: Anchor, toward: { x: number; y: number }, byId: Map<string, SceneElement>, routing: 'straight' | 'elbow'): { x: number; y: number } {
  if ('x' in a) return a;
  const el = byId.get(a.ref);
  if (!el || el.type === 'connector') return { x: 0, y: 0 };
  const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
  const dx = toward.x - cx, dy = toward.y - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const pad = 6;
  const hw = el.w / 2 + pad, hh = el.h / 2 + pad;
  if (routing === 'elbow') {
    return Math.abs(dx) / hw >= Math.abs(dy) / hh ? { x: cx + Math.sign(dx) * hw, y: cy } : { x: cx, y: cy + Math.sign(dy) * hh };
  }
  const s = Math.min(hw / Math.abs(dx || 1e-9), hh / Math.abs(dy || 1e-9));
  return { x: cx + dx * s, y: cy + dy * s };
}

function center(a: Anchor, byId: Map<string, SceneElement>) {
  if ('x' in a) return a;
  const el = byId.get(a.ref);
  if (!el || el.type === 'connector') return { x: 0, y: 0 };
  return { x: el.x + el.w / 2, y: el.y + el.h / 2 };
}

/** Polyline points of a connector, resolving element references. */
export function connectorPoints(c: ConnectorElement, elements: SceneElement[]): Array<{ x: number; y: number }> {
  const byId = new Map(elements.map((e) => [e.id, e] as const));
  const routing = c.routing ?? 'straight';
  const a = anchorPoint(c.from, center(c.to, byId), byId, routing);
  const b = anchorPoint(c.to, center(c.from, byId), byId, routing);
  if (routing !== 'elbow' || Math.abs(a.x - b.x) < 1 || Math.abs(a.y - b.y) < 1) return [a, b];
  const horizontalStart = 'ref' in c.from ? Math.abs(a.y - center(c.from, byId).y) < 1 : Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
  if (horizontalStart) {
    const mx = (a.x + b.x) / 2;
    const endHorizontal = 'ref' in c.to ? Math.abs(b.y - center(c.to, byId).y) < 1 : true;
    return endHorizontal ? [a, { x: mx, y: a.y }, { x: mx, y: b.y }, b] : [a, { x: b.x, y: a.y }, b];
  }
  const my = (a.y + b.y) / 2;
  const endVertical = 'ref' in c.to ? Math.abs(b.x - center(c.to, byId).x) < 1 : true;
  return endVertical ? [a, { x: a.x, y: my }, { x: b.x, y: my }, b] : [a, { x: a.x, y: b.y }, b];
}

function arrowHead(tip: { x: number; y: number }, from: { x: number; y: number }, size: number, color: string): string {
  const ang = Math.atan2(tip.y - from.y, tip.x - from.x);
  const p1 = { x: tip.x - size * Math.cos(ang - 0.45), y: tip.y - size * Math.sin(ang - 0.45) };
  const p2 = { x: tip.x - size * Math.cos(ang + 0.45), y: tip.y - size * Math.sin(ang + 0.45) };
  return `<polygon points="${r2(tip.x)},${r2(tip.y)} ${r2(p1.x)},${r2(p1.y)} ${r2(p2.x)},${r2(p2.y)}" fill="${esc(color)}"/>`;
}

function renderConnector(c: ConnectorElement, elements: SceneElement[]): string {
  const pts = connectorPoints(c, elements);
  const w = c.width ?? 3;
  const head = Math.max(10, w * 3.4);
  // Shorten the line so it does not poke through the arrowhead.
  const line = pts.map((p) => ({ ...p }));
  const shorten = (i: number, j: number) => {
    const d = Math.hypot(line[i].x - line[j].x, line[i].y - line[j].y) || 1;
    const k = Math.min(head * 0.8, d / 2) / d;
    line[i].x += (line[j].x - line[i].x) * k; line[i].y += (line[j].y - line[i].y) * k;
  };
  if (c.arrowEnd !== false) shorten(line.length - 1, line.length - 2);
  if (c.arrowStart) shorten(0, 1);
  const d = line.map((p, i) => `${i ? 'L' : 'M'}${r2(p.x)} ${r2(p.y)}`).join(' ');
  let s = `<path d="${d}" fill="none" stroke="${esc(c.color)}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${c.dashed ? ` stroke-dasharray="${w * 3} ${w * 2.5}"` : ''}/>`;
  if (c.arrowEnd !== false) s += arrowHead(pts[pts.length - 1], pts[pts.length - 2], head, c.color);
  if (c.arrowStart) s += arrowHead(pts[0], pts[1], head, c.color);
  if (c.label) {
    // label at the midpoint of the longest segment
    let best = 0, bi = 0;
    for (let i = 0; i < pts.length - 1; i++) { const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y); if (len > best) { best = len; bi = i; } }
    const mx = (pts[bi].x + pts[bi + 1].x) / 2, my = (pts[bi].y + pts[bi + 1].y) / 2;
    const fs = c.labelSize ?? 16;
    const tw = measureText(c.label, fs, 600);
    s += `<rect x="${r2(mx - tw / 2 - 8)}" y="${r2(my - fs * 0.75)}" width="${r2(tw + 16)}" height="${r2(fs * 1.5)}" rx="${r2(fs * 0.75)}" fill="${esc(c.labelBg ?? '#FFFFFF')}"/>`;
    s += `<text x="${r2(mx)}" y="${r2(my + 0.363 * fs)}" font-family="${esc(FONT_STACK.sans)}" font-size="${fs}" font-weight="600" fill="${esc(c.labelColor ?? c.color)}" text-anchor="middle">${esc(c.label)}</text>`;
  }
  const op = c.opacity !== undefined && c.opacity < 1 ? ` opacity="${c.opacity}"` : '';
  return `<g${op}>${s}</g>`;
}

/** Renders one element. `elements` is needed to resolve connector references. */
export function renderElement(el: SceneElement, elements: SceneElement[], opts: RenderOptions = {}): string {
  if (el.hidden) return '';
  if (el.type === 'connector') return renderConnector(el, elements);
  const wrap = wrapAttrs(el);
  const id = sid(el.id);
  let inner = '';
  let defs = '';
  switch (el.type) {
    case 'shape': {
      let fill = el.fill ?? 'none';
      if (el.gradient) { defs += gradientDef(`g_${id}`, el.gradient); fill = `url(#g_${id})`; }
      const stroke = el.stroke && el.strokeWidth ? ` stroke="${esc(el.stroke)}" stroke-width="${el.strokeWidth}"${el.dashed ? ` stroke-dasharray="${el.strokeWidth * 3} ${el.strokeWidth * 2}"` : ''}` : '';
      const filt = el.shadow ? ' filter="url(#studio_shadow)"' : '';
      const f = fill.startsWith('url(') ? fill : esc(fill);
      if (el.shape === 'ellipse') inner = `<ellipse cx="${r2(el.x + el.w / 2)}" cy="${r2(el.y + el.h / 2)}" rx="${r2(el.w / 2)}" ry="${r2(el.h / 2)}" fill="${f}"${stroke}${filt}/>`;
      else if (el.shape === 'diamond') inner = `<polygon points="${r2(el.x + el.w / 2)},${r2(el.y)} ${r2(el.x + el.w)},${r2(el.y + el.h / 2)} ${r2(el.x + el.w / 2)},${r2(el.y + el.h)} ${r2(el.x)},${r2(el.y + el.h / 2)}" fill="${f}"${stroke}${filt}/>`;
      else inner = `<rect x="${r2(el.x)}" y="${r2(el.y)}" width="${r2(el.w)}" height="${r2(el.h)}" rx="${r2(Math.min(el.radius ?? 0, el.w / 2, el.h / 2))}" fill="${f}"${stroke}${filt}/>`;
      break;
    }
    case 'text': inner = renderText(el); break;
    case 'code': inner = renderCode(el); break;
    case 'icon':
      inner = `<svg x="${r2(el.x)}" y="${r2(el.y)}" width="${r2(el.w)}" height="${r2(el.h)}" viewBox="0 0 24 24" fill="none" stroke="${esc(el.color)}" stroke-width="${el.strokeWidth ?? 2}" stroke-linecap="round" stroke-linejoin="round">${iconInnerSvg(el.icon)}</svg>`;
      break;
    case 'image': {
      const href = opts.resolveImage ? opts.resolveImage(el.href) : el.href;
      if (!isSafeImageHref(el.href) || !href) {
        inner = `<rect x="${r2(el.x)}" y="${r2(el.y)}" width="${r2(el.w)}" height="${r2(el.h)}" fill="#E2E8F0"/>`;
        break;
      }
      const par = el.fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet';
      let clip = '';
      if (el.radius || el.fit === 'cover') {
        defs += `<clipPath id="c_${id}"><rect x="${r2(el.x)}" y="${r2(el.y)}" width="${r2(el.w)}" height="${r2(el.h)}" rx="${r2(el.radius ?? 0)}"/></clipPath>`;
        clip = ` clip-path="url(#c_${id})"`;
      }
      inner = `<image href="${esc(href)}" x="${r2(el.x)}" y="${r2(el.y)}" width="${r2(el.w)}" height="${r2(el.h)}" preserveAspectRatio="${par}"${clip}/>`;
      break;
    }
  }
  return `<g data-id="${esc(el.id)}" ${wrap}>${defs ? `<defs>${defs}</defs>` : ''}${inner}</g>`;
}

export interface RenderOptions {
  /** CSS (e.g. @font-face rules with embedded fonts) placed in a <style> element. */
  fontCss?: string;
  /** Omit the background for transparent exports. */
  transparent?: boolean;
  /** Map asset hrefs to embeddable data URIs for export. */
  resolveImage?: (href: string) => string | undefined;
  /** Output size; defaults to scene size. The viewBox always matches the scene. */
  outWidth?: number;
  outHeight?: number;
}

export function sharedDefs(): string {
  return `<filter id="studio_shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#0F172A" flood-opacity="0.12"/></filter>`;
}

export function renderBackground(scene: Scene): string {
  const bg = scene.background;
  let s = '';
  let defs = '';
  if (bg.gradient) {
    defs += gradientDef('studio_bg', bg.gradient);
    s += `<rect width="${scene.width}" height="${scene.height}" fill="url(#studio_bg)"/>`;
  } else {
    s += `<rect width="${scene.width}" height="${scene.height}" fill="${esc(bg.color)}"/>`;
  }
  if (bg.pattern && bg.pattern !== 'none') {
    const pc = esc(bg.patternColor ?? 'rgba(15,23,42,0.06)');
    defs += bg.pattern === 'grid'
      ? `<pattern id="studio_pat" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="${pc}" stroke-width="1"/></pattern>`
      : `<pattern id="studio_pat" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.6" fill="${pc}"/></pattern>`;
    s += `<rect width="${scene.width}" height="${scene.height}" fill="url(#studio_pat)"/>`;
  }
  return (defs ? `<defs>${defs}</defs>` : '') + s;
}

/** Renders a complete standalone SVG document. */
export function renderSceneToSvg(scene: Scene, opts: RenderOptions = {}): string {
  const w = opts.outWidth ?? scene.width, h = opts.outHeight ?? scene.height;
  const style = opts.fontCss ? `<style>${opts.fontCss}</style>` : '';
  const body = scene.elements.map((e) => renderElement(e, scene.elements, opts)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${scene.width} ${scene.height}"><defs>${sharedDefs()}</defs>${style}${opts.transparent ? '' : renderBackground(scene)}${body}</svg>`;
}

/** Adds the free-plan watermark (bottom-right, semi-transparent) to a copy of a scene. */
export function withWatermark(scene: Scene, label: string): Scene {
  const u = Math.min(scene.width, scene.height) / 1080;
  const fs = Math.round(18 * u);
  const w = Math.ceil(measureText(label, fs, 600)) + Math.round(28 * u);
  const h = Math.round(fs * 1.9);
  const x = scene.width - w - Math.round(16 * u), y = scene.height - h - Math.round(16 * u);
  return {
    ...scene,
    elements: [
      ...scene.elements,
      { id: '__wm_bg', type: 'shape', shape: 'rect', x, y, w, h, radius: h / 2, fill: '#0F172A', opacity: 0.72, name: 'Watermark' },
      { id: '__wm_text', type: 'text', x, y, w, h, text: label, fontSize: fs, fontWeight: 600, fontFamily: 'sans', color: '#FFFFFF', align: 'center', vAlign: 'middle', lineHeight: 1, name: 'Watermark' },
    ],
  };
}
