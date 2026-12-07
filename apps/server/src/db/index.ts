import path from 'node:path';
import type { Brand, Content, Scene, ContentStatus } from '@studio/shared';
import { config } from '../config.js';
import type { BaseDoc, Collection, Driver } from './types.js';
import { createFileDriver } from './file-driver.js';
import { createMongoDriver } from './mongo-driver.js';

export * from './types.js';

export interface UserDoc extends BaseDoc {
  email: string; name: string;
  /** Empty for accounts that only sign in with Google. */
  passwordHash?: string;
  /** Platform role: admins can open the admin panel. Workspace permissions come from memberships. */
  role: 'admin' | 'user';
  emailVerified: boolean;
  googleId?: string;
  disabled?: boolean;
  currentWorkspaceId?: string;
  /** Incremented to invalidate all existing sessions (password change/reset). */
  sessionVersion?: number;
  lastLoginAt?: string;
  settings: { themeMode: 'light' | 'dark' | 'system'; timezone: string; demoMode: boolean };
}
export type PlanId = 'free' | 'pro' | 'team';
export type MemberRole = 'owner' | 'admin' | 'editor' | 'reviewer';
export interface WorkspaceDoc extends BaseDoc {
  /** sha256 of the secret in the private ICS feed URL; rotating it invalidates old subscriptions. */
  calendarTokenHash?: string;
  name: string; ownerUserId: string; plan: PlanId; activeBrandId?: string; onboarded?: boolean;
  billing?: {
    provider: 'stripe' | 'razorpay'; customerId?: string; subscriptionId?: string;
    status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'incomplete' | 'pending';
    currentPeriodEnd?: string; planId?: PlanId;
  };
  /** Hosted AI credits granted for the current period, and when they reset. */
  credits?: { granted: number; used: number; periodStart: string };
}
export interface MembershipDoc extends BaseDoc { workspaceId: string; userId: string; role: MemberRole }
export interface InviteDoc extends BaseDoc { workspaceId: string; email: string; role: Exclude<MemberRole, 'owner'>; tokenHash: string; invitedBy: string; expiresAt: string; acceptedAt?: string }
export interface TokenDoc extends BaseDoc { userId: string; purpose: 'verify-email' | 'reset-password'; tokenHash: string; expiresAt: string; usedAt?: string }
export interface UsageCounterDoc extends BaseDoc { workspaceId: string; period: string; exports: number; generations: number; storageBytes: number }
export interface BillingEventDoc extends BaseDoc { provider: 'stripe' | 'razorpay'; eventId: string; type: string; workspaceId?: string }
export interface BrandDoc extends BaseDoc, Brand { workspaceId: string; _id: string }
export interface ProjectDoc extends BaseDoc {
  workspaceId: string; createdBy?: string; title: string; status: ContentStatus; topic: string; category?: string; contentType?: string;
  platform: string; sizePresetId?: string; templateId: string; themeId: string; brandId?: string;
  content: Content; scene: Scene; tags: string[]; favorite: boolean; sample: boolean; archived: boolean;
  deletedAt?: string; generationSource: 'manual-import' | 'ai' | 'mock' | 'seed' | 'blank';
  approvedAt?: string; approvedBy?: string; contentHash?: string;
  /** Extra carousel slides; `scene` is slide 1. */
  slides?: Scene[];
  schedule?: { at: string; platform: string; note?: string };
  publishedUrl?: string; publishedAt?: string;
}
export interface ProjectVersionDoc extends BaseDoc { workspaceId: string; slides?: Scene[]; projectId: string; label: string; scene: Scene; content: Content; templateId: string; themeId: string; auto: boolean }
export interface ProviderConfig { enabled: boolean; apiKeyEnc?: string; keyLast4?: string; model?: string; baseUrl?: string; inputPricePerMTok?: number; outputPricePerMTok?: number }
export interface AISettingsDoc extends BaseDoc {
  workspaceId: string;
  providers: Record<string, ProviderConfig>;
  defaultProvider: string; reviewProvider?: string; captionProvider?: string;
  fallbackOrder: string[]; temperature?: number; maxOutputTokens: number; effort?: 'low' | 'medium' | 'high'; dailyBudgetUsd: number;
  cacheResponses: boolean;
}
export interface AIUsageDoc extends BaseDoc { workspaceId: string; userId?: string; hosted?: boolean; provider: string; model: string; purpose: string; inputTokens: number; outputTokens: number; costUsd: number; cached: boolean; ok: boolean; error?: string; day: string; topic?: string }
export interface AICacheDoc extends BaseDoc { key: string; text: string; provider: string; model: string; expiresAt: string }
export interface AssetDoc extends BaseDoc { workspaceId: string; storedName: string; mime: string; size: number; originalName: string; kind: 'logo' | 'image' }
export interface AuditDoc extends BaseDoc { userId?: string; workspaceId?: string; action: string; target?: string; meta?: Record<string, unknown>; ip?: string }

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
  workspaces: Collection<WorkspaceDoc>;
  memberships: Collection<MembershipDoc>;
  invites: Collection<InviteDoc>;
  tokens: Collection<TokenDoc>;
  usage: Collection<UsageCounterDoc>;
  billingEvents: Collection<BillingEventDoc>;
}

export function buildDb(driver: Driver): Db {
  return {
    driver,
    users: driver.collection('users', [{ fields: { email: 1 }, unique: true }]),
    brands: driver.collection('brands', [{ fields: { workspaceId: 1, name: 1 } }]),
    projects: driver.collection('projects', [
      { fields: { workspaceId: 1, updatedAt: -1 } }, { fields: { workspaceId: 1, status: 1 } },
      { fields: { workspaceId: 1, contentHash: 1 } }, { fields: { workspaceId: 1, 'schedule.at': 1 } }, { fields: { title: 'text', topic: 'text', tags: 'text' } },
    ]),
    versions: driver.collection('projectVersions', [{ fields: { projectId: 1, createdAt: -1 } }]),
    aiSettings: driver.collection('aiProviderSettings', [{ fields: { workspaceId: 1 }, unique: true }]),
    aiUsage: driver.collection('aiUsage', [{ fields: { workspaceId: 1, day: 1 } }]),
    aiCache: driver.collection('aiCache', [{ fields: { key: 1 }, unique: true }]),
    assets: driver.collection('assets', [{ fields: { workspaceId: 1, storedName: 1 } }]),
    audit: driver.collection('auditLogs', [{ fields: { workspaceId: 1, createdAt: -1 } }, { fields: { userId: 1, createdAt: -1 } }]),
    workspaces: driver.collection('workspaces', [{ fields: { ownerUserId: 1 } }, { fields: { 'billing.subscriptionId': 1 } }, { fields: { calendarTokenHash: 1 } }]),
    memberships: driver.collection('memberships', [{ fields: { workspaceId: 1, userId: 1 }, unique: true }, { fields: { userId: 1 } }]),
    invites: driver.collection('invites', [{ fields: { tokenHash: 1 }, unique: true }, { fields: { workspaceId: 1 } }]),
    tokens: driver.collection('authTokens', [{ fields: { tokenHash: 1 }, unique: true }]),
    usage: driver.collection('usageCounters', [{ fields: { workspaceId: 1, period: 1 }, unique: true }]),
    billingEvents: driver.collection('billingEvents', [{ fields: { provider: 1, eventId: 1 }, unique: true }]),
  };
}

export async function connectDb(opts: { inMemory?: boolean } = {}): Promise<Db> {
  if (opts.inMemory) return buildDb(createFileDriver(null));
  if (config.MONGODB_URI) return buildDb(await createMongoDriver(config.MONGODB_URI));
  return buildDb(createFileDriver(path.join(config.DATA_DIR, 'db')));
}
