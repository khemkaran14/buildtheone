import { describe, it, expect } from 'vitest';
import {
  parseContent, ContentSchema, SceneSchema, renderSceneToSvg, isSafeImageHref, generateScene, validateScene, TEMPLATE_DEFS, THEMES,
  SEED_PROJECTS, templateApplies, buildUtmUrl, validateHttpUrl, buildContentPrompt, mockContent, layoutRanks, wrapText, measureText,
  contrastRatio, DEFAULT_BRAND, SIZE_PRESETS, type Scene,
} from '../src/index.js';

const seed = (id: string) => SEED_PROJECTS.find((s) => s.templateId === id)!;

describe('content schema', () => {
  it('accepts every seed project', () => {
    for (const s of SEED_PROJECTS) expect(ContentSchema.safeParse(s.content).success, s.content.title).toBe(true);
  });
  it('strips Markdown fences and surrounding prose', () => {
    const raw = 'Here you go:\n```json\n' + JSON.stringify(seed('comparison-2col').content) + '\n```\nHope it helps';
    const r = parseContent(raw);
    expect(r.ok).toBe(true);
  });
  it('reports precise issues for invalid content', () => {
    const r = parseContent('{"topic": "x", "title": 5}');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.some((i) => i.path.includes('title'))).toBe(true);
  });
  it('rejects malformed JSON without throwing', () => {
    const r = parseContent('{not json');
    expect(r.ok).toBe(false);
  });
  it('rejects diagrams whose edges reference unknown nodes', () => {
    const c = structuredClone(seed('architecture-flow').content);
    c.diagram!.edges.push({ from: 'nope', to: c.diagram!.nodes[0].id });
    expect(ContentSchema.safeParse(c).success).toBe(false);
  });
  it('normalises hashtags', () => {
    const r = parseContent({ ...seed('myth-fact').content, hashtags: ['Security', '#OAuth'] });
    expect(r.ok && r.content.hashtags).toEqual(['#Security', '#OAuth']);
  });
});

describe('renderer safety', () => {
  const scene = (text: string, extra: Partial<Scene> = {}): Scene => SceneSchema.parse({
    width: 400, height: 300, background: { color: '#FFFFFF' },
    elements: [{ id: 'a', type: 'text', x: 10, y: 10, w: 300, h: 100, text, fontSize: 20, color: '#000000' }], ...extra,
  });
  it('escapes markup in text', () => {
    const svg = renderSceneToSvg(scene('<script>alert(1)</script> & "q"'));
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
  });
  it('only allows raster data URIs and asset URLs as images', () => {
    expect(isSafeImageHref('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(isSafeImageHref('/api/assets/abc.png')).toBe(true);
    expect(isSafeImageHref('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isSafeImageHref('https://evil.example/x.png')).toBe(false);
    expect(isSafeImageHref('javascript:alert(1)')).toBe(false);
    expect(isSafeImageHref('/api/assets/../secret')).toBe(false);
  });
  it('does not emit unsafe image hrefs', () => {
    const s = SceneSchema.parse({ width: 200, height: 200, background: { color: '#FFFFFF' }, elements: [{ id: 'i', type: 'image', x: 0, y: 0, w: 10, h: 10, href: 'https://evil.example/a.png' }] });
    expect(renderSceneToSvg(s)).not.toContain('evil.example');
  });
  it('rejects invalid colors in scenes', () => {
    expect(SceneSchema.safeParse({ width: 200, height: 200, background: { color: 'url(javascript:x)' }, elements: [] }).success).toBe(false);
  });
});

describe('text metrics', () => {
  it('measures wider text as wider', () => {
    expect(measureText('WWWW', 20)).toBeGreaterThan(measureText('iiii', 20));
    expect(measureText('abc', 20, 700)).toBeGreaterThanOrEqual(measureText('abc', 20, 400));
  });
  it('wraps to the width', () => {
    const lines = wrapText('The quick brown fox jumps over the lazy dog again and again', 200, 20);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(measureText(l, 20)).toBeLessThanOrEqual(200 + 1);
  });
});

describe('templates', () => {
  it('has at least 10 templates and 15 themes', () => {
    expect(TEMPLATE_DEFS.length).toBeGreaterThanOrEqual(10);
    expect(THEMES.length).toBe(15);
  });
  it('lays out every seed at 1080×1350 without overflow or design errors', () => {
    for (const s of SEED_PROJECTS) {
      const content = ContentSchema.parse(s.content);
      const g = generateScene(content, { templateId: s.templateId, themeId: s.themeId, width: 1080, height: 1350 });
      expect(g.overflow, s.content.title).toBe(false);
      const errors = validateScene(g.scene).filter((i) => i.level === 'error');
      expect(errors, `${s.content.title}: ${errors.map((e) => e.message).join('; ')}`).toEqual([]);
      expect(SceneSchema.safeParse(g.scene).success).toBe(true);
    }
  });
  it('renders every applicable template × theme combination', () => {
    for (const t of TEMPLATE_DEFS) {
      const s = SEED_PROJECTS.find((x) => templateApplies(t, ContentSchema.parse(x.content)));
      if (!s) continue;
      for (const th of THEMES) {
        const g = generateScene(ContentSchema.parse(s.content), { templateId: t.id, themeId: th.id });
        expect(g.scene.elements.length).toBeGreaterThan(5);
        expect(renderSceneToSvg(g.scene).startsWith('<svg')).toBe(true);
      }
    }
  });
  it('uses brand colors and never invents a logo', () => {
    const brand = { ...DEFAULT_BRAND, name: 'Acme Learning', colors: { ...DEFAULT_BRAND.colors, primary: '#123456' } };
    const g = generateScene(ContentSchema.parse(seed('comparison-2col').content), { templateId: 'comparison-2col', themeId: 'clean-white', brand });
    const svg = renderSceneToSvg(g.scene);
    expect(svg).toContain('Acme Learning');
    expect(svg).not.toContain('<image');
  });
  it('supports every size preset', () => {
    for (const p of SIZE_PRESETS) {
      const g = generateScene(ContentSchema.parse(seed('concept-breakdown').content), { width: p.width, height: p.height });
      expect([g.scene.width, g.scene.height]).toEqual([p.width, p.height]);
    }
  });
  it('ranks diagram nodes topologically and tolerates cycles', () => {
    const r = layoutRanks([{ id: 'a' }, { id: 'b' }, { id: 'c' }], [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'a' }]);
    expect(r.size).toBe(3);
    const r2 = layoutRanks([{ id: 'a' }, { id: 'b' }, { id: 'c' }], [{ from: 'a', to: 'b' }, { from: 'a', to: 'c' }, { from: 'b', to: 'c' }]);
    expect(r2.get('a')).toBeLessThan(r2.get('b')!);
    expect(r2.get('b')).toBeLessThan(r2.get('c')!);
  });
});

describe('design validation', () => {
  it('detects overflowing text, small fonts, low contrast and broken connectors', () => {
    const s = SceneSchema.parse({
      width: 1080, height: 1350, background: { color: '#FFFFFF' },
      elements: [
        { id: 't1', type: 'text', x: 0, y: 0, w: 100, h: 20, text: 'This text is far too long to fit inside a tiny box', fontSize: 20, color: '#000000' },
        { id: 't2', type: 'text', x: 0, y: 200, w: 400, h: 40, text: 'tiny', fontSize: 10, color: '#000000' },
        { id: 't3', type: 'text', x: 0, y: 400, w: 400, h: 40, text: 'faint', fontSize: 20, color: '#EEEEEE' },
        { id: 'c', type: 'connector', from: { ref: 'gone' }, to: { x: 1, y: 1 }, color: '#000000' },
      ],
    });
    const codes = validateScene(s).map((i) => i.code);
    expect(codes).toEqual(expect.arrayContaining(['text-overflow', 'small-font', 'low-contrast', 'broken-connector']));
  });
  it('computes WCAG contrast ratios', () => {
    expect(contrastRatio('#000000', '#FFFFFF')!).toBeCloseTo(21, 0);
    expect(contrastRatio('#777777', '#777777')!).toBeCloseTo(1, 5);
  });
});

describe('prompts and mock content', () => {
  it('builds a prompt with topic, schema and brand voice', () => {
    const p = buildContentPrompt({ topic: 'Kafka vs RabbitMQ', contentType: 'comparison', templateId: 'comparison-2col', brand: DEFAULT_BRAND });
    expect(p).toContain('Kafka vs RabbitMQ');
    expect(p).toContain('"comparison"');
    expect(p).toContain(DEFAULT_BRAND.voice);
    expect(p).toMatch(/no fabricated statistics/i);
  });
  it('mock content is schema-valid and clearly labelled for every template', () => {
    for (const t of TEMPLATE_DEFS) {
      const c = mockContent({ topic: 'Caching', templateId: t.id });
      const r = ContentSchema.safeParse(c);
      expect(r.success, t.id).toBe(true);
      expect(JSON.stringify(c).toLowerCase()).toMatch(/placeholder|sample/);
    }
  });
});

describe('UTM builder', () => {
  it('adds UTM parameters and keeps existing ones', () => {
    const u = new URL(buildUtmUrl({ url: 'https://aiinterviewstack.com/?ref=1', source: 'linkedin', medium: 'social', campaign: 'Redis Week' }));
    expect(u.searchParams.get('ref')).toBe('1');
    expect(u.searchParams.get('utm_source')).toBe('linkedin');
    expect(u.searchParams.get('utm_campaign')).toBeTruthy();
  });
  it('rejects non-http URLs', () => {
    expect(validateHttpUrl('javascript:alert(1)')).not.toBeNull();
    expect(validateHttpUrl('https://aiinterviewstack.com/')).toBeNull();
    expect(() => buildUtmUrl({ url: 'ftp://x', source: 'a', medium: 'b', campaign: 'c' })).toThrow();
  });
});
