import type { Content, Scene, ContentStatus, Brand } from '@studio/shared';
export interface User { id: string; email: string; name: string; role: 'admin' | 'user'; emailVerified: boolean; hasPassword: boolean; google: boolean; settings: { themeMode: 'light' | 'dark' | 'system'; timezone: string; demoMode: boolean } }
export interface Project {
  _id: string; title: string; status: ContentStatus; topic: string; category?: string; contentType?: string; platform: string;
  sizePresetId?: string; templateId: string; themeId: string; brandId?: string; content: Content; scene: Scene; tags: string[];
  favorite: boolean; sample: boolean; generationSource: string; approvedAt?: string; createdAt: string; updatedAt: string;
  slides?: Scene[]; schedule?: { at: string; platform: string; note?: string }; publishedUrl?: string;
}
export type ProjectSummary = Omit<Project, 'content' | 'scene' | 'slides'> & { width: number; height: number; subtitle?: string; slideCount: number };
export type BrandDoc = Brand & { _id: string; updatedAt?: string };
export type MemberRole = 'owner' | 'admin' | 'editor' | 'reviewer';
export interface PlanLimits { exportsPerMonth: number | null; aiCreditsPerMonth: number; brands: number; members: number; storageMb: number; carouselSlides: number; watermark: boolean }
export interface WorkspaceInfo {
  id: string; name: string; activeBrandId: string | null; role: MemberRole; plan: 'free' | 'pro' | 'team' | 'selfhosted'; planName: string; onboarded: boolean;
  limits: PlanLimits; billingStatus: string | null; billingProvider: 'stripe' | 'razorpay' | null; currentPeriodEnd: string | null;
  usage: { period: string; exports: number; generations: number; storageBytes: number } | null;
}
export interface Session { user: User; workspace: WorkspaceInfo | null; workspaces: Array<{ id: string; name: string; role: MemberRole; plan: string }>; saas: boolean }
export interface AuthStatus { needsSetup: boolean; registrationOpen: boolean; storage: string; saas: boolean; appName: string; google: boolean; turnstileSiteKey: string | null; requireEmailVerification: boolean; termsUrl: string | null; privacyUrl: string | null }
