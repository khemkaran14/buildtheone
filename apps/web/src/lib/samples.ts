import { SEED_PROJECTS, ContentSchema, mockContent, getTemplate, type Content } from '@studio/shared';

const cache = new Map<string, Content>();
/** Sample content for previewing a template: a seed project if one uses it, else mock content. */
export function sampleContentFor(templateId: string): Content {
  if (cache.has(templateId)) return cache.get(templateId)!;
  const seed = SEED_PROJECTS.find((s) => s.templateId === templateId);
  const tpl = getTemplate(templateId);
  const c = ContentSchema.parse(seed ? seed.content : mockContent({ topic: tpl?.name ?? 'Example topic', templateId }));
  cache.set(templateId, c);
  return c;
}
