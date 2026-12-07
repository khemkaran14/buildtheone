/** Subscription plans. Prices are configured in the payment provider; these are the product limits. */
export type PlanId = 'free' | 'pro' | 'team';

export interface PlanLimits {
  /** Exports (PNG/JPEG/SVG/PDF/ZIP) per calendar month; null = unlimited. */
  exportsPerMonth: number | null;
  /** Hosted AI generations included per month (platform API key). BYO keys and manual mode are not counted. */
  aiCreditsPerMonth: number;
  brands: number;
  members: number;
  storageMb: number;
  /** Maximum slides in a carousel. */
  carouselSlides: number;
  watermark: boolean;
}

export interface PlanDef { id: PlanId; name: string; tagline: string; limits: PlanLimits; features: string[] }

export const PLANS: PlanDef[] = [
  {
    id: 'free', name: 'Free', tagline: 'Try the full workflow with manual AI mode.',
    limits: { exportsPerMonth: 10, aiCreditsPerMonth: 0, brands: 1, members: 1, storageMb: 100, carouselSlides: 4, watermark: true },
    features: ['Manual mode or your own API key', 'All templates and themes', 'Content calendar', '10 exports per month', 'Carousels up to 4 slides', 'Small watermark'],
  },
  {
    id: 'pro', name: 'Pro', tagline: 'For creators publishing every week.',
    limits: { exportsPerMonth: null, aiCreditsPerMonth: 100, brands: 5, members: 1, storageMb: 2048, carouselSlides: 20, watermark: false },
    features: ['100 hosted AI generations per month', 'Unlimited exports, no watermark', 'Carousels up to 20 slides', '5 brand kits'],
  },
  {
    id: 'team', name: 'Team', tagline: 'Shared brands and a review workflow.',
    limits: { exportsPerMonth: null, aiCreditsPerMonth: 500, brands: 20, members: 10, storageMb: 10240, carouselSlides: 20, watermark: false },
    features: ['Everything in Pro', '500 hosted AI generations per month', 'Up to 10 members with roles', 'Reviewer approvals', '20 brand kits'],
  },
];

/** Limits used when billing is disabled (self-hosted installs): nothing is restricted. */
export const UNLIMITED: PlanLimits = { exportsPerMonth: null, aiCreditsPerMonth: 0, brands: 100, members: 100, storageMb: 1_000_000, carouselSlides: 30, watermark: false };

export const getPlan = (id?: string | null): PlanDef => PLANS.find((p) => p.id === id) ?? PLANS[0];

export type MemberRole = 'owner' | 'admin' | 'editor' | 'reviewer';
export const ROLE_LABELS: Record<MemberRole, string> = { owner: 'Owner', admin: 'Admin', editor: 'Editor', reviewer: 'Reviewer' };

export type Permission = 'view' | 'edit' | 'approve' | 'manage' | 'billing';
const PERMS: Record<MemberRole, Permission[]> = {
  owner: ['view', 'edit', 'approve', 'manage', 'billing'],
  admin: ['view', 'edit', 'approve', 'manage'],
  editor: ['view', 'edit', 'approve'],
  reviewer: ['view', 'approve'],
};
export const can = (role: MemberRole | undefined, p: Permission) => !!role && PERMS[role].includes(p);
