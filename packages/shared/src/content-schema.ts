import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';

/**
 * Versioned schema for structured educational content.
 * Everything an AI provider (or a human via manual import) returns is validated against this
 * schema and treated as untrusted data: it is only ever rendered as escaped text.
 */
export const CONTENT_SCHEMA_VERSION = '1.0';

const str = (max: number) => z.string().trim().min(1).max(max);
const optStr = (max: number) => z.string().trim().max(max).optional();

export const SectionSchema = z.object({
  heading: str(80),
  body: optStr(400),
  bullets: z.array(str(160)).max(8).optional(),
  icon: optStr(40).describe('Icon id from the icon library, e.g. "database"'),
});

export const ComparisonColumnSchema = z.object({
  name: str(40),
  tagline: optStr(80),
  icon: optStr(40),
  points: z.array(str(140)).min(1).max(8),
});

export const ComparisonSchema = z.object({
  columns: z.array(ComparisonColumnSchema).min(2).max(4),
  rows: z
    .array(z.object({ criterion: str(40), values: z.array(str(80)).min(2).max(4) }))
    .max(10)
    .optional(),
});

export const DiagramNodeSchema = z.object({
  id: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9_-]+$/, 'Node ids may contain letters, digits, "_" and "-" only'),
  label: str(40),
  kind: optStr(40).describe('Component type, e.g. client, api-gateway, service, database, cache, queue, llm, agent'),
  description: optStr(80),
  group: optStr(40),
});

export const DiagramEdgeSchema = z.object({
  from: z.string().min(1).max(40),
  to: z.string().min(1).max(40),
  label: optStr(40),
  protocol: optStr(30),
  dashed: z.boolean().optional(),
});

export const DiagramSchema = z
  .object({
    direction: z.enum(['LR', 'TB']).optional(),
    nodes: z.array(DiagramNodeSchema).min(2).max(16),
    edges: z.array(DiagramEdgeSchema).max(30),
  })
  .superRefine((d, ctx) => {
    const ids = new Set<string>();
    d.nodes.forEach((n, i) => {
      if (ids.has(n.id)) ctx.addIssue({ code: 'custom', path: ['nodes', i, 'id'], message: `Duplicate node id "${n.id}"` });
      ids.add(n.id);
    });
    d.edges.forEach((e, i) => {
      if (!ids.has(e.from)) ctx.addIssue({ code: 'custom', path: ['edges', i, 'from'], message: `Edge references unknown node "${e.from}"` });
      if (!ids.has(e.to)) ctx.addIssue({ code: 'custom', path: ['edges', i, 'to'], message: `Edge references unknown node "${e.to}"` });
    });
  });

export const StepSchema = z.object({ title: str(60), description: optStr(220), icon: optStr(40) });

export const CodeSnippetSchema = z.object({
  language: str(30),
  code: z.string().min(1).max(1600),
  caption: optStr(140),
});

export const InterviewQuestionSchema = z.object({
  question: str(220),
  shortAnswer: str(400),
  detailedAnswer: optStr(1200),
  followUps: z.array(str(160)).max(5).optional(),
  commonMistakes: z.array(str(160)).max(5).optional(),
  experienceLevel: optStr(40),
});

export const CheatSheetGroupSchema = z.object({
  title: str(40),
  items: z.array(z.object({ term: str(60), description: str(140) })).min(1).max(10),
});

export const SourceSchema = z.object({ title: str(160), url: z.string().url().max(500) });

export const CaptionsSchema = z.object({
  linkedin: optStr(3000),
  instagram: optStr(2200),
  facebook: optStr(3000),
  x: optStr(280),
  whatsapp: optStr(1000),
  telegram: optStr(2000),
});

export const ContentSchema = z.object({
  schemaVersion: z.literal(CONTENT_SCHEMA_VERSION).default(CONTENT_SCHEMA_VERSION),
  topic: str(160),
  category: optStr(60),
  contentType: optStr(40),
  difficulty: optStr(30),
  targetAudience: optStr(120),
  title: str(90),
  subtitle: optStr(160),
  sections: z.array(SectionSchema).max(8).optional(),
  comparison: ComparisonSchema.optional(),
  diagram: DiagramSchema.optional(),
  steps: z.array(StepSchema).max(10).optional(),
  codeSnippets: z.array(CodeSnippetSchema).max(3).optional(),
  cheatSheet: z.array(CheatSheetGroupSchema).max(8).optional(),
  examples: z.array(str(200)).max(5).optional(),
  keyTakeaways: z.array(str(160)).max(6).default([]),
  interviewQuestions: z.array(InterviewQuestionSchema).max(10).optional(),
  mythsFacts: z.array(z.object({ myth: str(160), fact: str(220) })).max(6).optional(),
  dos: z.array(str(140)).max(8).optional(),
  donts: z.array(str(140)).max(8).optional(),
  captions: CaptionsSchema.optional(),
  hashtags: z.array(z.string().trim().regex(/^#?[A-Za-z0-9_]+$/, 'Hashtags may only contain letters, digits and "_"').max(40)).max(15).default([]),
  cta: optStr(140),
  keywords: z.array(str(40)).max(15).optional(),
  sources: z.array(SourceSchema).max(10).optional(),
  altText: optStr(600),
  suggestedTemplate: optStr(60),
  suggestedTheme: optStr(60),
  validationWarnings: z.array(str(300)).max(20).optional(),
});

export type Content = z.infer<typeof ContentSchema>;
export type ContentInput = z.input<typeof ContentSchema>;
export type Diagram = z.infer<typeof DiagramSchema>;
export type InterviewQuestion = z.infer<typeof InterviewQuestionSchema>;

export const contentJsonSchema = () => zodToJsonSchema(ContentSchema, { name: 'Content', $refStrategy: 'none' });

export interface ParseIssue { path: string; message: string }
export type ParseResult = { ok: true; content: Content; warnings: string[] } | { ok: false; issues: ParseIssue[] };

/** Strips Markdown fences and surrounding prose that chat assistants often add around JSON. */
export function extractJson(raw: string): string {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();
  if (!text.startsWith('{')) {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) text = text.slice(start, end + 1);
  }
  return text;
}

/** Parses and validates an AI response. Never evaluates the input; JSON.parse only. */
export function parseContent(raw: string | unknown): ParseResult {
  let data: unknown = raw;
  const warnings: string[] = [];
  if (typeof raw === 'string') {
    if (raw.length > 200_000) return { ok: false, issues: [{ path: '', message: 'Response is larger than 200 KB.' }] };
    const json = extractJson(raw);
    if (json !== raw.trim()) warnings.push('Removed text surrounding the JSON object.');
    try {
      data = JSON.parse(json);
    } catch (e) {
      return { ok: false, issues: [{ path: '', message: `Invalid JSON: ${(e as Error).message}. Make sure you copied the complete response.` }] };
    }
  }
  if (data && typeof data === 'object' && !('schemaVersion' in data)) warnings.push('schemaVersion missing; assumed 1.0.');
  const res = ContentSchema.safeParse(data);
  if (!res.success) {
    return {
      ok: false,
      issues: res.error.issues.map((i) => ({ path: i.path.join('.') || '(root)', message: i.message })),
    };
  }
  const content = res.data;
  content.hashtags = content.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`));
  return { ok: true, content, warnings };
}
