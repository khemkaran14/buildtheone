import { DEFAULT_BRAND, NEUTRAL_BRAND, SEED_PROJECTS, ContentSchema, generateScene, SIZE_PRESETS } from '@studio/shared';
import type { Db, UserDoc, BrandDoc, WorkspaceDoc } from '../db/index.js';
import { defaultAISettings } from '../ai/service.js';
import { sha256 } from './crypto.js';
import { config } from '../config.js';

export const topicHash = (topic: string) => sha256(topic.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());

/** Creates a workspace owned by `user` with a starter brand, AI settings and (optionally) sample projects. */
export async function createWorkspace(db: Db, user: UserDoc, name: string, withSamples: boolean): Promise<WorkspaceDoc> {
  const ws = await db.workspaces.insert({ name, ownerUserId: user._id, plan: 'free', onboarded: !config.saas });
  await db.memberships.insert({ workspaceId: ws._id, userId: user._id, role: 'owner' });
  // Self-hosted installs start with the AIInterviewStack brand; SaaS workspaces with a neutral one set up during onboarding.
  const base = config.saas ? NEUTRAL_BRAND : DEFAULT_BRAND;
  const brand = await db.brands.insert({ ...base, workspaceId: ws._id } as Omit<BrandDoc, '_id' | 'createdAt' | 'updatedAt'>);
  await db.aiSettings.insert(defaultAISettings(ws._id));
  if (withSamples) await seedSamples(db, ws._id, brand);
  await db.users.update(user._id, { currentWorkspaceId: ws._id });
  return (await db.workspaces.update(ws._id, { activeBrandId: brand._id }))!;
}

export async function seedSamples(db: Db, workspaceId: string, brand: BrandDoc): Promise<number> {
  let n = 0;
  for (const s of SEED_PROJECTS) {
    const content = ContentSchema.parse(s.content);
    const size = SIZE_PRESETS.find((p) => p.id === (s.platform === 'Instagram' ? 'ig-portrait' : 'li-portrait'))!;
    const g = generateScene(content, { templateId: s.templateId, themeId: s.themeId, brand, width: size.width, height: size.height });
    await db.projects.insert({
      workspaceId, title: content.title, status: 'draft', topic: content.topic, category: content.category, contentType: content.contentType,
      platform: s.platform, sizePresetId: size.id, templateId: g.templateId, themeId: g.themeId, brandId: brand._id, content, scene: g.scene,
      tags: ['sample'], favorite: false, sample: true, archived: false, generationSource: 'seed', contentHash: topicHash(content.topic),
    });
    n++;
  }
  return n;
}

export async function activeBrand(db: Db, ws: WorkspaceDoc | undefined) {
  if (!ws?.activeBrandId) return null;
  const b = await db.brands.findById(ws.activeBrandId);
  return b && b.workspaceId === ws._id ? b : null;
}

/**
 * One-time upgrade of single-user data (resources keyed by `ownerId`) to workspaces.
 * Idempotent: users that already have a workspace are skipped.
 */
export async function migrateToWorkspaces(db: Db): Promise<number> {
  let migrated = 0;
  for (const u of await db.users.find({})) {
    const legacy = u as UserDoc & { activeBrandId?: string; role: string };
    const patch: Partial<UserDoc> = {};
    if (legacy.role !== 'admin' && legacy.role !== 'user') patch.role = 'user';
    if (legacy.emailVerified === undefined) patch.emailVerified = true; // accounts created before verification existed
    if (Object.keys(patch).length) await db.users.update(u._id, patch);
    if (await db.memberships.findOne({ userId: u._id })) continue;
    const ws = await db.workspaces.insert({ name: `${u.name}'s workspace`, ownerUserId: u._id, plan: 'free', onboarded: true, activeBrandId: legacy.activeBrandId });
    await db.memberships.insert({ workspaceId: ws._id, userId: u._id, role: 'owner' });
    for (const col of [db.brands, db.projects, db.versions, db.aiSettings, db.aiUsage, db.assets] as const) {
      const docs = await (col as typeof db.brands).find({ ownerId: u._id } as never);
      for (const d of docs) await (col as typeof db.brands).update(d._id, { workspaceId: ws._id } as never);
    }
    await db.users.update(u._id, { currentWorkspaceId: ws._id });
    migrated++;
  }
  return migrated;
}

/** Permanently deletes a workspace and everything in it, including stored files. */
export async function deleteWorkspaceData(db: Db, workspaceId: string): Promise<void> {
  const { storage } = await import('./storage.js');
  for (const a of await db.assets.find({ workspaceId })) await storage.remove(a.storedName).catch(() => {});
  const projects = await db.projects.find({ workspaceId });
  for (const p of projects) await db.versions.deleteMany({ projectId: p._id });
  for (const col of [db.projects, db.versions, db.brands, db.aiSettings, db.aiUsage, db.assets, db.memberships, db.invites, db.usage] as const) {
    await (col as typeof db.projects).deleteMany({ workspaceId });
  }
  await db.workspaces.delete(workspaceId);
}

/** Everything a workspace contains, for data portability (account export). */
export async function exportWorkspace(db: Db, ws: WorkspaceDoc) {
  const strip = <T extends object>(d: T) => { const { apiKeyEnc: _k, ...rest } = d as T & { apiKeyEnc?: string }; return rest; };
  const ai = await db.aiSettings.findOne({ workspaceId: ws._id });
  return {
    workspace: { id: ws._id, name: ws.name, plan: ws.plan, createdAt: ws.createdAt },
    brands: await db.brands.find({ workspaceId: ws._id }),
    projects: await db.projects.find({ workspaceId: ws._id }),
    assets: (await db.assets.find({ workspaceId: ws._id })).map((a) => ({ url: `/api/assets/${a.storedName}`, name: a.originalName, mime: a.mime, size: a.size })),
    aiSettings: ai ? { ...ai, providers: Object.fromEntries(Object.entries(ai.providers).map(([k, v]) => [k, strip(v)])) } : null,
  };
}
