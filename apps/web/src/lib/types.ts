import type { Content, Scene, ContentStatus, Brand } from '@studio/shared';
export interface User { id: string; email: string; name: string; role: string; activeBrandId?: string; settings: { themeMode: 'light' | 'dark' | 'system'; timezone: string; demoMode: boolean } }
export interface Project {
  _id: string; title: string; status: ContentStatus; topic: string; category?: string; contentType?: string; platform: string;
  sizePresetId?: string; templateId: string; themeId: string; brandId?: string; content: Content; scene: Scene; tags: string[];
  favorite: boolean; sample: boolean; generationSource: string; approvedAt?: string; createdAt: string; updatedAt: string;
}
export type ProjectSummary = Omit<Project, 'content' | 'scene'> & { width: number; height: number; subtitle?: string };
export type BrandDoc = Brand & { _id: string; updatedAt?: string };
