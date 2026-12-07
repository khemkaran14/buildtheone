import { z } from 'zod';

/**
 * Structured, editable scene model. Designs are stored as scenes (never screenshots); the same
 * scene is rendered by the editor, the client exporter and the server exporter via renderSceneToSvg.
 */
const color = z.string().max(40).regex(/^(#[0-9a-fA-F]{3,8}|transparent|none|rgba?\([0-9.,\s%]+\))$/, 'Invalid color');
const num = z.number().finite();

export const GradientSchema = z.object({ from: color, to: color, angle: num.default(135) });

const base = {
  id: z.string().min(1).max(64),
  name: z.string().max(80).optional(),
  role: z.string().max(40).optional(),
  x: num, y: num, w: num.min(0), h: num.min(0),
  rotation: num.optional(),
  opacity: num.min(0).max(1).optional(),
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
};

export const ShapeElementSchema = z.object({
  ...base,
  type: z.literal('shape'),
  shape: z.enum(['rect', 'ellipse', 'diamond']),
  fill: color.optional(),
  gradient: GradientSchema.optional(),
  stroke: color.optional(),
  strokeWidth: num.min(0).max(40).optional(),
  dashed: z.boolean().optional(),
  radius: num.min(0).max(1000).optional(),
  shadow: z.boolean().optional(),
});

export const TextElementSchema = z.object({
  ...base,
  type: z.literal('text'),
  text: z.string().max(4000),
  fontSize: num.min(4).max(400),
  fontWeight: z.union([z.literal(400), z.literal(500), z.literal(600), z.literal(700), z.literal(800)]).default(400),
  fontFamily: z.enum(['sans', 'mono']).default('sans'),
  color: color,
  align: z.enum(['left', 'center', 'right']).default('left'),
  vAlign: z.enum(['top', 'middle', 'bottom']).optional(),
  lineHeight: num.min(0.8).max(3).default(1.3),
  letterSpacing: num.min(-5).max(20).optional(),
  uppercase: z.boolean().optional(),
  italic: z.boolean().optional(),
});

export const CodeElementSchema = z.object({
  ...base,
  type: z.literal('code'),
  code: z.string().max(6000),
  language: z.string().max(30),
  fontSize: num.min(6).max(60),
  lineHeight: num.min(1).max(2.5).default(1.5),
  palette: z.object({ text: color, keyword: color, string: color, comment: color, number: color, fn: color }),
});

export const IconElementSchema = z.object({
  ...base,
  type: z.literal('icon'),
  icon: z.string().max(40),
  color: color,
  strokeWidth: num.min(0.5).max(4).default(2),
});

export const ImageElementSchema = z.object({
  ...base,
  type: z.literal('image'),
  // data: URIs (raster only) or same-origin asset URLs. Validated by isSafeImageHref before rendering.
  href: z.string().max(8_000_000),
  fit: z.enum(['contain', 'cover']).default('contain'),
  radius: num.min(0).optional(),
});

export const AnchorSchema = z.union([
  z.object({ x: num, y: num }),
  z.object({ ref: z.string().min(1).max(64) }),
]);

export const ConnectorElementSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().max(80).optional(),
  role: z.string().max(40).optional(),
  type: z.literal('connector'),
  from: AnchorSchema,
  to: AnchorSchema,
  color: color,
  width: num.min(0.5).max(20).default(3),
  dashed: z.boolean().optional(),
  arrowStart: z.boolean().optional(),
  arrowEnd: z.boolean().default(true),
  routing: z.enum(['straight', 'elbow']).default('straight'),
  label: z.string().max(60).optional(),
  labelColor: color.optional(),
  labelBg: color.optional(),
  labelSize: num.min(6).max(60).optional(),
  opacity: num.min(0).max(1).optional(),
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
});

export const SceneElementSchema = z.discriminatedUnion('type', [
  ShapeElementSchema, TextElementSchema, CodeElementSchema, IconElementSchema, ImageElementSchema, ConnectorElementSchema,
]);

export const SceneSchema = z.object({
  version: z.literal(1).default(1),
  width: z.number().int().min(100).max(5000),
  height: z.number().int().min(100).max(5000),
  background: z.object({
    color: color,
    gradient: GradientSchema.optional(),
    pattern: z.enum(['none', 'grid', 'dots']).default('none'),
    patternColor: color.optional(),
  }),
  elements: z.array(SceneElementSchema).max(800),
});

export type Gradient = z.infer<typeof GradientSchema>;
export type ShapeElement = z.infer<typeof ShapeElementSchema>;
export type TextElement = z.infer<typeof TextElementSchema>;
export type CodeElement = z.infer<typeof CodeElementSchema>;
export type IconElement = z.infer<typeof IconElementSchema>;
export type ImageElement = z.infer<typeof ImageElementSchema>;
export type ConnectorElement = z.infer<typeof ConnectorElementSchema>;
export type Anchor = z.infer<typeof AnchorSchema>;
export type SceneElement = z.infer<typeof SceneElementSchema>;
export type BoxElement = Exclude<SceneElement, ConnectorElement>;
export type Scene = z.infer<typeof SceneSchema>;

export const isBox = (e: SceneElement): e is BoxElement => e.type !== 'connector';

let counter = 0;
export function uid(prefix = 'el'): string {
  counter = (counter + 1) % 1e6;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Only raster data URIs and same-origin relative URLs are allowed as image sources. */
export function isSafeImageHref(href: string): boolean {
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(href)) return true;
  if (/^\/api\/assets\/[A-Za-z0-9._-]+$/.test(href)) return true;
  return false;
}
