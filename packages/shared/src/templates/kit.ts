import type { Content } from '../content-schema.js';
import type { Scene, SceneElement, TextElement, ShapeElement, ConnectorElement, Anchor } from '../scene.js';
import type { Theme } from '../themes.js';
import type { Brand } from '../brand.js';
import { displayUrl } from '../brand.js';
import { textHeight, measureText } from '../text.js';
import { contrastRatio } from '../validate-design.js';

export interface BuildContext {
  content: Content;
  theme: Theme;
  brand: Brand;
  width: number;
  height: number;
  /** Base unit: 1 at 1080px width. */
  s: number;
  /** Font scale chosen by the fitting loop (1 = preferred size). */
  k: number;
  /** Optional blocks (e.g. key takeaways) may be dropped when space is short. */
  extras: boolean;
  pad: number;
  /** Set when an optional block was skipped for lack of space. */
  dropped?: boolean;
}

export type Weight = 400 | 500 | 600 | 700 | 800;

/** Converts #RRGGBB (or #RGB) to rgba() with the given alpha; passes other colors through. */
export function mix(color: string, other: string, amount: number): string {
  const p = (c: string) => { let h = c.replace('#', ''); if (h.length === 3) h = h.split('').map((x) => x + x).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color) || !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(other)) return color;
  const a = p(color), b = p(other);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function tint(color: string, alpha: number): string {
  let hex = color.replace('#', '');
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(hex)) return color;
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
  const n = parseInt(hex, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

export class Builder {
  elements: SceneElement[] = [];
  private n = 0;
  constructor(public ctx: BuildContext, private prefix: string) {}

  id(kind: string) { return `${this.prefix}_${kind}_${++this.n}`; }

  get t() { return this.ctx.theme; }
  /** font size helper: base px at 1080 width, scaled by k */
  fs(px: number) {
    // Never go below 16px (at 1080 base) so text stays readable on mobile.
    return Math.round(Math.max(px * this.ctx.k, Math.min(px, 16)) * this.ctx.s * 10) / 10;
  }
  u(px: number) { return px * this.ctx.s; }

  rect(x: number, y: number, w: number, h: number, o: Partial<ShapeElement> = {}): ShapeElement {
    const el: ShapeElement = { id: this.id('box'), type: 'shape', shape: 'rect', x, y, w, h, fill: this.t.surface, ...o };
    this.elements.push(el);
    return el;
  }

  card(x: number, y: number, w: number, h: number, o: Partial<ShapeElement> = {}): ShapeElement {
    return this.rect(x, y, w, h, {
      fill: this.t.surface, stroke: this.t.border, strokeWidth: this.t.borderWidth, dashed: this.t.dashedBorders,
      radius: this.u(this.t.radius), shadow: this.t.shadow, name: 'Card', ...o,
    });
  }

  /** Darkens (light themes) or lightens (dark themes) an accent until it is readable as text. */
  readable(color: string, large = false): string {
    const bg = this.t.mode === 'dark' ? (this.t.background.startsWith('#') ? this.t.background : '#0F172A') : '#FFFFFF';
    const target = large ? 3.2 : 4.6;
    let c = color;
    for (let i = 0; i < 12; i++) {
      const r = contrastRatio(c, bg);
      if (r === null || r >= target) return c;
      c = mix(c, this.t.mode === 'dark' ? '#FFFFFF' : '#000000', 0.12);
    }
    return c;
  }

  text(text: string, x: number, y: number, w: number, o: Partial<TextElement> & { fontSize: number; onFill?: boolean }): TextElement {
    if (o.color && !o.onFill && this.t.accents.concat([this.t.positive, this.t.negative]).includes(o.color)) {
      o = { ...o, color: this.readable(o.color, o.fontSize >= 24 * this.ctx.s || ((o.fontWeight ?? 400) >= 700 && o.fontSize >= 19 * this.ctx.s)) };
    }
    const { onFill: _onFill, ...rest } = o;
    o = rest;
    const spec = { text, w, fontSize: o.fontSize, fontWeight: (o.fontWeight ?? 400) as Weight, fontFamily: o.fontFamily ?? 'sans', lineHeight: o.lineHeight ?? 1.3, letterSpacing: o.letterSpacing, uppercase: o.uppercase };
    const h = o.h ?? Math.ceil(textHeight(spec));
    const el: TextElement = {
      id: this.id('text'), type: 'text', text, x, y, w, h, color: this.t.text, align: 'left', fontWeight: 400,
      fontFamily: 'sans', lineHeight: 1.3, ...o,
    };
    this.elements.push(el);
    return el;
  }

  measure(text: string, w: number, fontSize: number, fontWeight: Weight = 400, lineHeight = 1.3, uppercase = false) {
    return Math.ceil(textHeight({ text, w, fontSize, fontWeight, lineHeight, uppercase }));
  }

  icon(icon: string, x: number, y: number, size: number, color: string, strokeWidth = 2) {
    const el: SceneElement = { id: this.id('icon'), type: 'icon', icon, x, y, w: size, h: size, color, strokeWidth };
    this.elements.push(el);
    return el;
  }

  /** Icon inside a tinted rounded square. */
  iconChip(icon: string, x: number, y: number, size: number, color: string) {
    this.rect(x, y, size, size, { fill: tint(color, this.t.mode === 'dark' ? 0.2 : 0.12), radius: size * 0.28, name: 'Icon chip' });
    const inner = size * 0.56;
    this.icon(icon, x + (size - inner) / 2, y + (size - inner) / 2, inner, color, 2);
  }

  pill(label: string, x: number, y: number, color: string, fontSize: number, o: { filled?: boolean; align?: 'left' | 'center' } = {}) {
    const w = this.textWidth(label.toUpperCase(), fontSize, 700, fontSize * 0.08) + fontSize * 1.6;
    const h = fontSize * 2;
    const left = o.align === 'center' ? x - w / 2 : x;
    this.rect(left, y, w, h, { fill: o.filled ? color : tint(color, this.t.mode === 'dark' ? 0.22 : 0.12), radius: h / 2, name: 'Pill' });
    this.text(label, left, y, w, { fontSize, fontWeight: 700, color: o.filled ? this.t.onAccent : color, onFill: o.filled, align: 'center', vAlign: 'middle', h, uppercase: true, letterSpacing: fontSize * 0.08, lineHeight: 1 });
    return { w, h };
  }

  textWidth(text: string, fontSize: number, weight: Weight, letterSpacing = 0) {
    return Math.ceil(measureText(text, fontSize, weight, 'sans', letterSpacing));
  }

  connector(from: Anchor, to: Anchor, o: Partial<ConnectorElement> = {}): ConnectorElement {
    const el: ConnectorElement = { id: this.id('conn'), type: 'connector', from, to, color: this.t.connector, width: this.u(3), arrowEnd: true, routing: 'straight', labelBg: this.t.mode === 'dark' ? this.t.background : '#FFFFFF', labelSize: this.fs(17), ...o };
    this.elements.push(el);
    return el;
  }

  numberBadge(n: number, x: number, y: number, size: number, color: string) {
    this.rect(x, y, size, size, { shape: 'ellipse', fill: color, name: 'Number' });
    this.text(String(n), x, y, size, { h: size, fontSize: Math.max(size * 0.46, 16 * this.ctx.s), fontWeight: 800, color: this.t.onAccent, onFill: true, align: 'center', vAlign: 'middle', lineHeight: 1 });
  }

  bullets(items: string[], x: number, y: number, w: number, o: { fontSize: number; color?: string; marker?: 'dot' | 'check' | 'x' | 'number'; markerColor?: string; gap?: number }) {
    let cy = y;
    const ms = o.fontSize * 1.1;
    for (let i = 0; i < items.length; i++) {
      const tx = x + ms + o.fontSize * 0.6;
      const th = this.measure(items[i], w - (tx - x), o.fontSize, 400, 1.35);
      const my = cy + (o.fontSize * 1.35 - ms) / 2;
      const mc = o.markerColor ?? this.t.accents[0];
      if (o.marker === 'check') this.icon('check', x, my, ms, mc, 2.6);
      else if (o.marker === 'x') this.icon('x', x, my, ms, mc, 2.6);
      else if (o.marker === 'number') this.text(`${i + 1}.`, x, cy, ms + 6, { fontSize: o.fontSize, fontWeight: 700, color: mc, lineHeight: 1.35 });
      else this.rect(x + ms * 0.3, cy + o.fontSize * 0.675 - ms * 0.18, ms * 0.36, ms * 0.36, { shape: 'ellipse', fill: mc, name: 'Bullet' });
      this.text(items[i], tx, cy, w - (tx - x), { fontSize: o.fontSize, color: o.color ?? this.t.text, lineHeight: 1.35 });
      cy += th + (o.gap ?? o.fontSize * 0.55);
    }
    return cy - (items.length ? (o.gap ?? o.fontSize * 0.55) : 0);
  }

  bulletsHeight(items: string[], w: number, fontSize: number, gap?: number) {
    const ms = fontSize * 1.1;
    const tw = w - ms - fontSize * 0.6;
    const g = gap ?? fontSize * 0.55;
    return items.reduce((acc, it) => acc + this.measure(it, tw, fontSize, 400, 1.35) + g, 0) - (items.length ? g : 0);
  }
}


/** Category pill + title + subtitle. Returns y below the header. */
export function header(b: Builder, o: { align?: 'left' | 'center'; pill?: string } = {}): number {
  const { content, width, pad, theme } = b.ctx;
  const align = o.align ?? 'left';
  let y = pad;
  const pillText = o.pill ?? content.category ?? content.contentType;
  if (pillText) {
    const p = b.pill(pillText, align === 'center' ? width / 2 : pad, y, theme.accents[0], Math.max(b.fs(17), b.u(16)), { align });
    y += p.h + b.u(22);
  }
  const titleSize = Math.round(b.u(content.title.length > 48 ? 54 : 62) * Math.min(b.ctx.k, 1.1));
  const tw = width - pad * 2;
  const t = b.text(content.title, pad, y, tw, { fontSize: titleSize, fontWeight: theme.titleWeight, color: theme.heading, align, lineHeight: 1.12, uppercase: theme.titleUppercase, role: 'title', name: 'Title', letterSpacing: theme.titleUppercase ? 1 : -0.5 });
  y += t.h + b.u(14);
  if (content.subtitle) {
    const st = b.text(content.subtitle, pad, y, tw, { fontSize: Math.round(b.u(27) * Math.min(b.ctx.k, 1.1)), color: theme.muted, align, lineHeight: 1.35, role: 'subtitle', name: 'Subtitle' });
    y += st.h;
  }
  return y + b.u(40);
}

/** Brand footer. Returns the y where the footer starts (content must end above it). */
export function footer(b: Builder): number {
  const { brand, width, height, pad, theme } = b.ctx;
  if (brand.footerStyle === 'none') return height - pad;
  const fh = b.u(64);
  const top = height - pad * 0.7 - fh;
  const logo = theme.mode === 'dark' ? (brand.logoDark ?? brand.logoLight) : (brand.logoLight ?? brand.logoDark);
  const onBar = brand.footerStyle === 'bar';
  const fg = onBar ? '#FFFFFF' : theme.heading;
  const muted = onBar ? 'rgba(255,255,255,0.75)' : theme.muted;
  if (onBar) b.rect(0, top - b.u(8), width, height - top + b.u(8), { fill: brand.colors.dark, name: 'Footer bar' });
  else b.rect(pad, top, width - pad * 2, b.u(2), { fill: theme.border, name: 'Footer rule' });
  const cy = top + b.u(14);
  if (logo) {
    b.elements.push({ id: b.id('logo'), type: 'image', href: logo, x: pad, y: cy, w: b.u(220), h: b.u(44), fit: 'contain', role: 'logo', name: 'Logo' });
  } else {
    b.text(brand.name, pad, cy, b.u(520), { h: b.u(44), fontSize: b.u(24), fontWeight: 800, color: fg, vAlign: 'middle', role: 'brand', name: 'Brand name', lineHeight: 1 });
  }
  if (brand.website) b.text(displayUrl(brand.website), width / 2, cy, width / 2 - pad, { h: b.u(44), fontSize: b.u(21), fontWeight: 600, color: muted, align: 'right', vAlign: 'middle', role: 'website', name: 'Website', lineHeight: 1 });
  return top - b.u(28);
}

export function background(theme: Theme): Scene['background'] {
  return { color: theme.background, gradient: theme.backgroundGradient, pattern: theme.pattern, patternColor: theme.patternColor };
}

/** Key takeaways box; returns new y. */
export function takeaways(b: Builder, y: number, limit: number, title = 'Key takeaways'): number {
  const { content, width, pad, theme } = b.ctx;
  const items = content.keyTakeaways.slice(0, 3);
  if (!items.length || !b.ctx.extras) return y;
  const inner = width - pad * 2 - b.u(64);
  const fs = b.fs(23);
  const bh = b.bulletsHeight(items, inner, fs);
  const h = b.u(32) + b.fs(20) * 1.3 + b.u(14) + bh + b.u(30);
  if (y + h > limit) { b.ctx.dropped = true; return y; }
  b.card(pad, y, width - pad * 2, h, { fill: tint(theme.accents[1], theme.mode === 'dark' ? 0.14 : 0.08), stroke: tint(theme.accents[1], 0.45), name: 'Takeaways' });
  b.icon('lightbulb', pad + b.u(32), y + b.u(30), b.fs(24), theme.accents[1]);
  b.text(title, pad + b.u(32) + b.fs(32), y + b.u(30), inner, { fontSize: b.fs(20), fontWeight: 800, color: theme.accents[1], uppercase: true, letterSpacing: 1.5 });
  b.bullets(items, pad + b.u(32), y + b.u(32) + b.fs(20) * 1.3 + b.u(14), inner, { fontSize: fs, color: theme.text, marker: 'check', markerColor: theme.accents[1] });
  return y + h + b.u(24);
}
