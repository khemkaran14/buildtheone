import path from 'node:path';
import type { Brand, Content, Scene, ContentStatus } from '@studio/shared';
import { config } from '../config.js';
import type { BaseDoc, Collection, Driver } from './types.js';
import { createFileDriver } from './file-driver.js';
import { createMongoDriver } from './mongo-driver.js';

export * from './types.js';

export interface UserDoc extends BaseDoc {
  email: string; name: string; passwordHash: string; role: 'admin' | 'editor';
  activeBrandId?: string;
  settings: { themeMode: 'light' | 'dark' | 'system'; timezone: string; demoMode: boolean };
}
export interface BrandDoc extends BaseDoc, Brand { ownerId: string; _id: string }
export interface ProjectDoc extends BaseDoc {
  ownerId: string; title: string; status: ContentStatus; topic: string; category?: string; contentType?: string;
  platform: string; sizePresetId?: string; templateId: string; themeId: string; brandId?: string;
  content: Content; scene: Scene; tags: string[]; favorite: boolean; sample: boolean; archived: boolean;
  deletedAt?: string; generationSource: 'manual-import' | 'ai' | 'mock' | 'seed' | 'blank';
  approvedAt?: string; approvedBy?: string; contentHash?: string;
}
export interface ProjectVersionDoc extends BaseDoc { ownerId: string; projectId: string; label: string; scene: Scene; content: Content; templateId: string; themeId: string; auto: boolean }
export interface ProviderConfig { enabled: boolean; apiKeyEnc?: string; keyLast4?: string; model?: string; baseUrl?: string; inputPricePerMTok?: number; outputPricePerMTok?: number }
export interface AISettingsDoc extends BaseDoc {
  ownerId: string;
  providers: Record<string, ProviderConfig>;
  defaultProvider: string; reviewProvider?: string; captionProvider?: string;
  fallbackOrder: string[]; temperature?: number; maxOutputTokens: number; effort?: 'low' | 'medium' | 'high'; dailyBudgetUsd: number;
  cacheResponses: boolean;
}
export interface AIUsageDoc extends BaseDoc { ownerId: string; provider: string; model: string; purpose: string; inputTokens: number; outputTokens: number; costUsd: number; cached: boolean; ok: boolean; error?: string; day: string; topic?: string }
export interface AICacheDoc extends BaseDoc { key: string; text: string; provider: string; model: string; expiresAt: string }
export interface AssetDoc extends BaseDoc { ownerId: string; storedName: string; mime: string; size: number; originalName: string; kind: 'logo' | 'image' }
export interface AuditDoc extends BaseDoc { ownerId?: string; action: string; target?: string; meta?: Record<string, unknown>; ip?: string }

export interface Db {
  driver: Driver;
  users: Collection<UserDoc>;
  brands: Collection<BrandDoc>;
  projects: Collection<ProjectDoc>;
  versions: Collection<ProjectVersionDoc>;
  aiSettings: Collection<AISettingsDoc>;
  aiUsage: Collection<AIUsageDoc>;
  aiCache: Collection<AICacheDoc>;
  assets: Collection<AssetDoc>;
  audit: Collection<AuditDoc>;
}

export function buildDb(driver: Driver): Db {
  return {
    driver,
    users: driver.collection('users', [{ fields: { email: 1 }, unique: true }]),
    brands: driver.collection('brands', [{ fields: { ownerId: 1, name: 1 } }]),
    projects: driver.collection('projects', [
      { fields: { ownerId: 1, updatedAt: -1 } }, { fields: { ownerId: 1, status: 1 } },
      { fields: { ownerId: 1, contentHash: 1 } }, { fields: { title: 'text', topic: 'text', tags: 'text' } },
    ]),
    versions: driver.collection('projectVersions', [{ fields: { projectId: 1, createdAt: -1 } }]),
    aiSettings: driver.collection('aiProviderSettings', [{ fields: { ownerId: 1 }, unique: true }]),
    aiUsage: driver.collection('aiUsage', [{ fields: { ownerId: 1, day: 1 } }]),
    aiCache: driver.collection('aiCache', [{ fields: { key: 1 }, unique: true }]),
    assets: driver.collection('assets', [{ fields: { ownerId: 1, storedName: 1 } }]),
    audit: driver.collection('auditLogs', [{ fields: { ownerId: 1, createdAt: -1 } }]),
  };
}

export async function connectDb(opts: { inMemory?: boolean } = {}): Promise<Db> {
  if (opts.inMemory) return buildDb(createFileDriver(null));
  if (config.MONGODB_URI) return buildDb(await createMongoDriver(config.MONGODB_URI));
  return buildDb(createFileDriver(path.join(config.DATA_DIR, 'db')));
}
