import { JSDOM } from 'jsdom';
import createDOMPurify from 'dompurify';

const purify = createDOMPurify(new JSDOM('').window as unknown as Window & typeof globalThis);

/** Removes scripts, event handlers, foreignObject and external references from an uploaded SVG. */
export function sanitizeSvg(svg: string): string | null {
  const clean = purify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true }, FORBID_TAGS: ['foreignObject', 'script', 'style', 'use'], FORBID_ATTR: ['href', 'xlink:href'] });
  if (!/^\s*<svg[\s>]/i.test(clean)) return null;
  return clean;
}
