import type { Scene, SceneElement, TextElement, BoxElement } from './scene.js';
import { isBox, isSafeImageHref } from './scene.js';
import { textContentHeight, codeLines } from './render.js';
import { ICON_IDS } from './icons.js';

export interface DesignIssue {
  level: 'error' | 'warning' | 'info';
  code: string;
  message: string;
  suggestion?: string;
  elementId?: string;
}

function parseHex(c: string): [number, number, number] | null {
  let h = c.trim().replace('#', '');
  if (!/^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(h)) {
    const m = c.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\)$/);
    if (m && (m[4] === undefined || Number(m[4]) >= 0.9)) return [Number(m[1]), Number(m[2]), Number(m[3])];
    return null;
  }
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const lum = ([r, g, b]: [number, number, number]) => {
  const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
export function contrastRatio(a: string, b: string): number | null {
  const pa = parseHex(a), pb = parseHex(b);
  if (!pa || !pb) return null;
  const la = lum(pa), lb = lum(pb);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const inside = (p: { x: number; y: number }, e: BoxElement) => p.x >= e.x && p.x <= e.x + e.w && p.y >= e.y && p.y <= e.y + e.h;
const overlapArea = (a: BoxElement, b: BoxElement) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

function backgroundAt(scene: Scene, idx: number, el: TextElement): string | null {
  const c = { x: el.x + Math.min(el.w, 40) / 2, y: el.y + Math.min(el.h, el.fontSize) / 2 };
  for (let i = idx - 1; i >= 0; i--) {
    const s = scene.elements[i];
    if (s.type !== 'shape' || s.hidden || !inside(c, s)) continue;
    if (s.gradient) return s.gradient.from;
    if (s.fill && parseHex(s.fill)) return s.fill;
    if (s.fill && s.fill !== 'none' && s.fill !== 'transparent') return null; // translucent: unknown
  }
  return scene.background.gradient ? scene.background.gradient.from : scene.background.color;
}

/** Checks a scene for layout and readability problems before export. */
export function validateScene(scene: Scene): DesignIssue[] {
  const issues: DesignIssue[] = [];
  const ids = new Set<string>();
  const unit = Math.min(scene.width, scene.height) / 1080;
  const minFont = 16 * unit;
  const texts: Array<{ el: TextElement; idx: number }> = [];
  scene.elements.forEach((el: SceneElement, idx) => {
    if (ids.has(el.id)) issues.push({ level: 'error', code: 'duplicate-id', message: `Duplicate element id "${el.id}".`, elementId: el.id });
    ids.add(el.id);
    if (el.hidden) return;
    if (isBox(el)) {
      const tol = 2;
      if (el.x < -tol || el.y < -tol || el.x + el.w > scene.width + tol || el.y + el.h > scene.height + tol) {
        issues.push({ level: 'warning', code: 'out-of-bounds', message: `"${el.name ?? el.type}" extends beyond the canvas and will be clipped.`, suggestion: 'Move or resize it inside the canvas.', elementId: el.id });
      }
    }
    if (el.type === 'text') {
      texts.push({ el, idx });
      if (!el.text.trim()) issues.push({ level: 'info', code: 'empty-text', message: 'Empty text element.', suggestion: 'Delete it or add text.', elementId: el.id });
      const ch = textContentHeight(el);
      if (ch > el.h + Math.max(2, el.fontSize * 0.2)) {
        issues.push({ level: 'error', code: 'text-overflow', message: `Text "${el.text.slice(0, 40)}" overflows its box.`, suggestion: 'Shorten the text, reduce the font size or enlarge the box.', elementId: el.id });
      }
      if (el.fontSize < minFont - 0.5) {
        issues.push({ level: 'warning', code: 'small-font', message: `Font size ${Math.round(el.fontSize)}px may be hard to read on mobile ("${el.text.slice(0, 30)}").`, suggestion: `Use at least ${Math.ceil(minFont)}px or split content across carousel slides.`, elementId: el.id });
      }
      const bg = backgroundAt(scene, idx, el);
      const ratio = bg ? contrastRatio(el.color, bg) : null;
      const large = el.fontSize >= 24 * unit || (el.fontWeight >= 700 && el.fontSize >= 19 * unit);
      if (ratio !== null && ratio < (large ? 3 : 4.5)) {
        issues.push({ level: 'warning', code: 'low-contrast', message: `Low contrast (${ratio.toFixed(1)}:1) for "${el.text.slice(0, 30)}".`, suggestion: `Aim for at least ${large ? '3' : '4.5'}:1.`, elementId: el.id });
      }
    }
    if (el.type === 'code') {
      const h = codeLines(el).length * el.fontSize * (el.lineHeight ?? 1.5);
      if (h > el.h + 4) issues.push({ level: 'error', code: 'text-overflow', message: 'Code block overflows its box.', suggestion: 'Shorten the snippet or use a carousel.', elementId: el.id });
    }
    if (el.type === 'icon' && !ICON_IDS.includes(el.icon)) issues.push({ level: 'warning', code: 'missing-icon', message: `Unknown icon "${el.icon}".`, suggestion: 'Pick an icon from the icon library.', elementId: el.id });
    if (el.type === 'image' && !isSafeImageHref(el.href)) issues.push({ level: 'error', code: 'unsafe-image', message: 'Image source is not an uploaded asset or raster data URI.', elementId: el.id });
  });
  scene.elements.forEach((el) => {
    if (el.type !== 'connector' || el.hidden) return;
    for (const a of [el.from, el.to]) {
      if ('ref' in a && !ids.has(a.ref)) issues.push({ level: 'error', code: 'broken-connector', message: 'Connector points to a deleted element.', suggestion: 'Delete or reconnect the arrow.', elementId: el.id });
    }
  });
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i].el, b = texts[j].el;
      const ov = overlapArea(a, b);
      if (ov > 0.15 * Math.min(a.w * a.h, b.w * b.h)) {
        issues.push({ level: 'warning', code: 'overlap', message: `Text "${a.text.slice(0, 24)}" overlaps "${b.text.slice(0, 24)}".`, suggestion: 'Move one of the elements.', elementId: b.id });
      }
    }
  }
  return issues;
}
