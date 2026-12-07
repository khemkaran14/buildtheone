import type { Content } from '../content-schema.js';
import type { Scene } from '../scene.js';
import { getTheme } from '../themes.js';
import { Builder, tint } from './kit.js';
import { layoutWith, getTemplate, type GenerateOptions } from './index.js';
import type { TemplateDef } from './library.js';

export interface CarouselResult { slides: Scene[]; templates: string[]; overflow: number[]; truncated: boolean }

const base = (c: Content): Content => ({
  schemaVersion: c.schemaVersion, topic: c.topic, category: c.category, contentType: c.contentType,
  title: c.title, keyTakeaways: [], hashtags: [],
});
const chunk = <T,>(a: T[], n: number): T[][] => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const part = (label: string, i: number, total: number) => (total > 1 ? `${label} (${i + 1}/${total})` : label);

/** Body slides: each section of the content gets its own slide(s), laid out by the matching template. */
function bodySlides(c: Content): Array<{ templateId: string; content: Content }> {
  const out: Array<{ templateId: string; content: Content }> = [];
  const add = (templateId: string, label: string, patch: Partial<Content>) => out.push({ templateId, content: { ...base(c), title: label, ...patch } });
  if (c.diagram) add('architecture-flow', 'How it fits together', { diagram: c.diagram });
  if (c.comparison) {
    add(c.comparison.columns.length === 2 ? 'comparison-2col' : 'comparison-3col', 'Side by side', { comparison: c.comparison });
    if (c.comparison.rows?.length) add('feature-matrix', 'Feature by feature', { comparison: c.comparison });
  }
  const sec = chunk(c.sections ?? [], 3);
  sec.forEach((s, i) => add('concept-breakdown', part('Key concepts', i, sec.length), { sections: s }));
  const steps = chunk(c.steps ?? [], 3);
  steps.forEach((s, i) => add('step-process', part('Step by step', i, steps.length), { steps: s }));
  const cs = chunk(c.cheatSheet ?? [], 2);
  cs.forEach((s, i) => add('cheat-sheet', part('Cheat sheet', i, cs.length), { cheatSheet: s }));
  (c.codeSnippets ?? []).forEach((s, i, a) => add('code-explainer', part('In code', i, a.length), { codeSnippets: [s] }));
  (c.interviewQuestions ?? []).forEach((q, i, a) => add('interview-qa', part('Interview question', i, a.length), { interviewQuestions: [q] }));
  const mf = chunk(c.mythsFacts ?? [], 2);
  mf.forEach((s, i) => add('myth-fact', part('Myth vs fact', i, mf.length), { mythsFacts: s }));
  if (c.dos?.length || c.donts?.length) {
    const n = Math.max(Math.ceil((c.dos?.length ?? 0) / 4), Math.ceil((c.donts?.length ?? 0) / 4), 1);
    for (let i = 0; i < n; i++) add('dos-donts', part('Do this, avoid that', i, n), { dos: c.dos?.slice(i * 4, i * 4 + 4), donts: c.donts?.slice(i * 4, i * 4 + 4) });
  }
  return out;
}

const COVER: TemplateDef = {
  id: 'carousel-cover', name: 'Carousel cover', group: 'social', description: '', contentTypes: [], requires: [], styles: [], maxScale: 1.2,
  build: (b, limit) => {
    const { content, width, pad, theme } = b.ctx;
    const tw = width - pad * 2;
    const titleFs = b.fs(content.title.length > 48 ? 78 : 92);
    const subFs = b.fs(32);
    const th = b.measure(content.title, tw, titleFs, theme.titleWeight as 800, 1.08, theme.titleUppercase);
    const sh = content.subtitle ? b.measure(content.subtitle, tw, subFs, 400, 1.35) : 0;
    const block = th + (sh ? b.u(28) + sh : 0);
    let y = Math.max(pad + b.u(110), (limit - block) / 2);
    if (content.category) b.pill(content.category, pad, y - b.u(80), theme.accents[0], b.fs(19));
    b.rect(pad, y - b.u(24), b.u(96), b.u(8), { fill: theme.accents[0], radius: b.u(4), name: 'Accent bar' });
    b.text(content.title, pad, y, tw, { fontSize: titleFs, fontWeight: theme.titleWeight, color: theme.heading, lineHeight: 1.08, uppercase: theme.titleUppercase, role: 'title', name: 'Title', letterSpacing: theme.titleUppercase ? 1 : -1 });
    y += th;
    if (content.subtitle) { y += b.u(28); b.text(content.subtitle, pad, y, tw, { fontSize: subFs, color: theme.muted, lineHeight: 1.35, role: 'subtitle', name: 'Subtitle' }); y += sh; }
    const sw = b.pill('Swipe  →', width - pad, limit - b.fs(22) * 2, theme.accents[0], b.fs(22), { filled: true });
    // pill() places from the left edge: shift it so it ends at the right padding.
    const pillEls = b.elements.slice(-2);
    for (const e of pillEls) if ('x' in e) e.x -= sw.w;
    return y;
  },
};

const CLOSING: TemplateDef = {
  id: 'carousel-closing', name: 'Carousel closing', group: 'social', description: '', contentTypes: [], requires: [], styles: [], maxScale: 1.2,
  build: (b, limit) => {
    const { content, width, pad, theme, brand } = b.ctx;
    const tw = width - pad * 2;
    let y = pad + b.u(20);
    b.text(content.keyTakeaways.length ? 'Key takeaways' : 'Thanks for reading', pad, y, tw, { fontSize: b.fs(60), fontWeight: theme.titleWeight, color: theme.heading, lineHeight: 1.1, uppercase: theme.titleUppercase, role: 'title', name: 'Title' });
    y += b.measure('Key takeaways', tw, b.fs(60), 800, 1.1) + b.u(40);
    if (content.keyTakeaways.length) {
      y = b.bullets(content.keyTakeaways.slice(0, 5), pad, y, tw, { fontSize: b.fs(30), marker: 'check', markerColor: theme.accents[1], gap: b.fs(22) }) + b.u(48);
    }
    const cta = content.cta || brand.ctaText;
    if (cta) {
      const fs = b.fs(30);
      const h = b.measure(cta, tw - b.u(80), fs, 700, 1.3) + b.u(64);
      b.card(pad, y, tw, h, { fill: tint(theme.accents[0], theme.mode === 'dark' ? 0.18 : 0.1), stroke: tint(theme.accents[0], 0.5), name: 'CTA' });
      b.text(cta, pad + b.u(40), y + b.u(32), tw - b.u(80), { fontSize: fs, fontWeight: 700, color: theme.heading, lineHeight: 1.3, role: 'cta', name: 'CTA' });
      y += h + b.u(32);
    }
    b.text('Save this post for later', pad, Math.max(y, limit - b.fs(24) * 1.4), tw, { fontSize: b.fs(24), color: theme.muted, name: 'Save hint' });
    return Math.max(y, limit - b.fs(24) * 1.4) + b.fs(24) * 1.3;
  },
};

/** Adds an "n / N" page indicator to the top-right corner of a slide. */
function pageNumber(scene: Scene, n: number, total: number, color: string): Scene {
  const s = scene.width / 1080;
  const w = 160 * s;
  return { ...scene, elements: [...scene.elements, { id: `pg_${n}`, type: 'text', text: `${n} / ${total}`, x: scene.width - 56 * s - w, y: 40 * s, w, h: 32 * s, fontSize: 22 * s, fontWeight: 600, color, align: 'right', fontFamily: 'sans', lineHeight: 1.2, role: 'page-number', name: 'Page number' }] };
}

/**
 * Turns one piece of content into a carousel: a cover, one or more slides per content section
 * (laid out by the same templates as single infographics), and a closing slide with takeaways and CTA.
 */
export function generateCarousel(content: Content, opts: GenerateOptions & { maxSlides?: number } = {}): CarouselResult {
  const max = Math.max(2, Math.min(opts.maxSlides ?? 20, 30));
  let body = bodySlides(content);
  const truncated = body.length > max - 2;
  body = body.slice(0, max - 2);
  const themeId = opts.themeId ?? content.suggestedTheme ?? 'clean-white';
  const o = { ...opts, themeId };
  const results = [
    { r: layoutWith(COVER, content, o), id: COVER.id },
    ...body.map((s) => ({ r: layoutWith(getTemplate(s.templateId)!, s.content, o), id: s.templateId })),
    { r: layoutWith(CLOSING, content, o), id: CLOSING.id },
  ];
  const muted = getTheme(themeId, opts.brand).muted;
  return {
    slides: results.map((x, i) => pageNumber(x.r.scene, i + 1, results.length, muted)),
    templates: results.map((x) => x.id),
    overflow: results.map((x, i) => (x.r.overflow ? i : -1)).filter((i) => i >= 0),
    truncated,
  };
}

/** Body slide count a carousel would have, for UI hints. */
export const carouselSlideCount = (c: Content) => bodySlides(c).length + 2;
