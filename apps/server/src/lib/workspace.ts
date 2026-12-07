import { DEFAULT_BRAND, SEED_PROJECTS, ContentSchema, generateScene, SIZE_PRESETS } from '@studio/shared';
import type { Db, UserDoc, BrandDoc } from '../db/index.js';
import { defaultAISettings } from '../ai/service.js';
import { sha256 } from './crypto.js';

export const topicHash = (topic: string) => sha256(topic.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());

/** Creates the default brand, AI settings and (optionally) sample projects for a new user. */
export async function initWorkspace(db: Db, user: UserDoc, withSamples: boolean): Promise<void> {
  const brand = await db.brands.insert({ ...DEFAULT_BRAND, ownerId: user._id } as Omit<BrandDoc, '_id' | 'createdAt' | 'updatedAt'>);
  await db.users.update(user._id, { activeBrandId: brand._id });
  if (!(await db.aiSettings.findOne({ ownerId: user._id }))) await db.aiSettings.insert(defaultAISettings(user._id));
  if (withSamples) await seedSamples(db, user._id, brand);
}

export async function seedSamples(db: Db, ownerId: string, brand: BrandDoc): Promise<number> {
  let n = 0;
  for (const s of SEED_PROJECTS) {
    const content = ContentSchema.parse(s.content);
    const size = SIZE_PRESETS.find((p) => p.id === (s.platform === 'Instagram' ? 'ig-portrait' : 'li-portrait'))!;
    const g = generateScene(content, { templateId: s.templateId, themeId: s.themeId, brand, width: size.width, height: size.height });
    await db.projects.insert({
      ownerId, title: content.title, status: 'draft', topic: content.topic, category: content.category, contentType: content.contentType,
      platform: s.platform, sizePresetId: size.id, templateId: g.templateId, themeId: g.themeId, brandId: brand._id, content, scene: g.scene,
      tags: ['sample'], favorite: false, sample: true, archived: false, generationSource: 'seed', contentHash: topicHash(content.topic),
    });
    n++;
  }
  return n;
}
