import type { Content } from '../content-schema.js';
import type { Scene } from '../scene.js';
import type { Brand } from '../brand.js';
import { DEFAULT_BRAND } from '../brand.js';
import { getTheme } from '../themes.js';
import { Builder, footer, background, type BuildContext } from './kit.js';
import { TEMPLATE_DEFS, type TemplateDef } from './library.js';

export { TEMPLATE_DEFS, type TemplateDef, type TemplateGroup, layoutRanks } from './library.js';
export { tint } from './kit.js';

export const TEMPLATE_GROUP_LABELS = { architecture: 'Architecture', comparison: 'Comparison', learning: 'Learning', roadmap: 'Roadmap', social: 'Social media' } as const;

export function getTemplate(id?: string | null): TemplateDef | undefined {
  return TEMPLATE_DEFS.find((t) => t.id === id);
}

/** Whether content carries the data a template needs. */
export function templateApplies(t: TemplateDef, c: Content): boolean {
  if (t.id === 'feature-matrix') return !!c.comparison?.rows?.length;
  if (t.id === 'dos-donts') return !!(c.dos?.length || c.donts?.length);
  return t.requires.every((k) => {
    const v = c[k];
    return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null;
  });
}

/** Picks the best template for content: suggestion, then content type match, then any applicable. */
export function autoSelectTemplate(c: Content, contentType?: string): TemplateDef {
  const sug = getTemplate(c.suggestedTemplate);
  if (sug && templateApplies(sug, c)) return sug;
  const type = contentType ?? c.contentType;
  const applicable = TEMPLATE_DEFS.filter((t) => templateApplies(t, c));
  return applicable.find((t) => type && t.contentTypes.includes(type)) ?? applicable[0] ?? getTemplate('concept-breakdown')!;
}

export interface GenerateOptions { templateId?: string; themeId?: string; brand?: Brand; width?: number; height?: number }

export interface GenerateResult { scene: Scene; templateId: string; themeId: string; overflow: boolean; fontScale: number }

/**
 * Lays content out with a template. Tries progressively smaller font scales until the body fits
 * above the footer; reports overflow if even the minimum scale does not fit.
 */
export function generateScene(content: Content, opts: GenerateOptions = {}): GenerateResult {
  return layoutWith(getTemplate(opts.templateId) ?? autoSelectTemplate(content), content, opts);
}

/** Runs the fitting loop for any template definition (library templates or carousel cover/closing slides). */
export function layoutWith(tpl: TemplateDef, content: Content, opts: GenerateOptions = {}): GenerateResult {
  const brand = opts.brand ?? DEFAULT_BRAND;
  const themeId = opts.themeId ?? content.suggestedTheme ?? tpl.defaultTheme ?? 'clean-white';
  const theme = getTheme(themeId, brand);
  const width = opts.width ?? 1080, height = opts.height ?? 1350;
  const s = width / 1080;
  const pad = Math.round(64 * Math.min(s, height / 1080));
  type Attempt = { elements: Scene['elements']; overflow: boolean; dropped: boolean; k: number };
  let last: Attempt | null = null;
  let fallback: Attempt | null = null;
  const maxScale = tpl.maxScale ?? 1.3;
  const scales = [1.3, 1.24, 1.18, 1.12, 1.06, 1, 0.94, 0.88, 0.82, 0.76, 0.7, 0.64].filter((k) => k <= maxScale);
  for (const k of scales) {
    const ctx: BuildContext = { content, theme, brand, width, height, s: Math.min(s, (height / 1350) * 1.25), k, extras: true, pad };
    const b = new Builder(ctx, tpl.id.replace(/[^a-z0-9]/g, ''));
    const limit = footer(b);
    const bottom = tpl.build(b, limit);
    last = { elements: b.elements, overflow: bottom > limit + 1, dropped: !!ctx.dropped, k };
    if (!last.overflow && !last.dropped) break;
    if (!last.overflow && !fallback) fallback = last;
    // Prefer dropping optional blocks over shrinking text below a comfortable size.
    if (fallback && k < 0.9) { last = fallback; break; }
  }
  if (last!.overflow && fallback) last = fallback;
  return {
    scene: { version: 1, width, height, background: background(theme), elements: last!.elements },
    templateId: tpl.id, themeId: theme.id, overflow: last!.overflow, fontScale: last!.k,
  };
}
