import type { Gradient } from './scene.js';
import type { Brand } from './brand.js';

export interface Theme {
  id: string;
  name: string;
  mode: 'light' | 'dark';
  background: string;
  backgroundGradient?: Gradient;
  pattern: 'none' | 'grid' | 'dots';
  patternColor?: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  borderWidth: number;
  dashedBorders?: boolean;
  heading: string;
  text: string;
  muted: string;
  /** Four accent colors used to color-code columns, nodes and steps. */
  accents: [string, string, string, string];
  positive: string;
  negative: string;
  connector: string;
  codeBg: string;
  code: { text: string; keyword: string; string: string; comment: string; number: string; fn: string };
  radius: number;
  shadow: boolean;
  titleWeight: 700 | 800;
  titleUppercase?: boolean;
  /** When true, accents are taken from the active brand palette. */
  useBrandColors?: boolean;
  /** Accent text on accent backgrounds. */
  onAccent: string;
}

const lightCode = { text: '#E2E8F0', keyword: '#C084FC', string: '#86EFAC', comment: '#64748B', number: '#FDBA74', fn: '#7DD3FC' };
const darkCode = lightCode;

export const THEMES: Theme[] = [
  { id: 'clean-white', name: 'Clean white engineering', mode: 'light', background: '#FFFFFF', pattern: 'none', surface: '#F8FAFC', surfaceAlt: '#F1F5F9', border: '#E2E8F0', borderWidth: 2, heading: '#0F172A', text: '#334155', muted: '#64748B', accents: ['#2563EB', '#F97316', '#16A34A', '#7C3AED'], positive: '#16A34A', negative: '#DC2626', connector: '#475569', codeBg: '#0F172A', code: lightCode, radius: 20, shadow: false, titleWeight: 800, useBrandColors: true, onAccent: '#FFFFFF' },
  { id: 'premium-dark', name: 'Premium dark technology', mode: 'dark', background: '#0B1120', backgroundGradient: { from: '#0B1120', to: '#111C34', angle: 160 }, pattern: 'dots', patternColor: 'rgba(148,163,184,0.10)', surface: '#131D33', surfaceAlt: '#1B2742', border: '#26344F', borderWidth: 2, heading: '#F8FAFC', text: '#CBD5E1', muted: '#94A3B8', accents: ['#60A5FA', '#FB923C', '#4ADE80', '#A78BFA'], positive: '#4ADE80', negative: '#F87171', connector: '#94A3B8', codeBg: '#060B16', code: darkCode, radius: 20, shadow: false, titleWeight: 800, onAccent: '#0B1120' },
  { id: 'enterprise-blue', name: 'Modern blue enterprise', mode: 'light', background: '#F5F8FF', pattern: 'grid', patternColor: 'rgba(37,99,235,0.06)', surface: '#FFFFFF', surfaceAlt: '#EAF1FF', border: '#C7D7FE', borderWidth: 2, heading: '#0B1F4D', text: '#1E3A8A', muted: '#475569', accents: ['#1D4ED8', '#0EA5E9', '#4F46E5', '#0891B2'], positive: '#059669', negative: '#DC2626', connector: '#1E40AF', codeBg: '#0B1F4D', code: lightCode, radius: 14, shadow: true, titleWeight: 800, onAccent: '#FFFFFF' },
  { id: 'orange-cream', name: 'Orange and cream', mode: 'light', background: '#FFF8EE', pattern: 'none', surface: '#FFFFFF', surfaceAlt: '#FFEFD9', border: '#F6D3A8', borderWidth: 2, heading: '#3B1D08', text: '#5B3417', muted: '#8A5A33', accents: ['#EA580C', '#0F766E', '#B45309', '#7C2D12'], positive: '#15803D', negative: '#B91C1C', connector: '#9A3412', codeBg: '#2A1608', code: lightCode, radius: 22, shadow: false, titleWeight: 800, onAccent: '#FFFFFF' },
  { id: 'purple-ai', name: 'Purple AI engineering', mode: 'dark', background: '#140B26', backgroundGradient: { from: '#140B26', to: '#25103F', angle: 150 }, pattern: 'none', surface: '#1F1338', surfaceAlt: '#2B1B4D', border: '#3E2A66', borderWidth: 2, heading: '#FAF5FF', text: '#DDD6FE', muted: '#A78BFA', accents: ['#A855F7', '#EC4899', '#22D3EE', '#F59E0B'], positive: '#34D399', negative: '#FB7185', connector: '#C4B5FD', codeBg: '#0D0719', code: darkCode, radius: 22, shadow: false, titleWeight: 800, onAccent: '#FFFFFF' },
  { id: 'green-developer', name: 'Green developer', mode: 'light', background: '#F3FBF5', pattern: 'dots', patternColor: 'rgba(22,101,52,0.08)', surface: '#FFFFFF', surfaceAlt: '#E3F5E8', border: '#BBE5C8', borderWidth: 2, heading: '#052E16', text: '#14532D', muted: '#3F6B50', accents: ['#16A34A', '#0D9488', '#65A30D', '#0369A1'], positive: '#16A34A', negative: '#DC2626', connector: '#166534', codeBg: '#052E16', code: lightCode, radius: 16, shadow: false, titleWeight: 800, onAccent: '#FFFFFF' },
  { id: 'monochrome', name: 'Minimal monochrome', mode: 'light', background: '#FFFFFF', pattern: 'none', surface: '#FFFFFF', surfaceAlt: '#F4F4F5', border: '#18181B', borderWidth: 2.5, heading: '#09090B', text: '#27272A', muted: '#71717A', accents: ['#18181B', '#3F3F46', '#52525B', '#71717A'], positive: '#18181B', negative: '#18181B', connector: '#18181B', codeBg: '#18181B', code: { text: '#FAFAFA', keyword: '#FFFFFF', string: '#D4D4D8', comment: '#71717A', number: '#E4E4E7', fn: '#FFFFFF' }, radius: 6, shadow: false, titleWeight: 800, onAccent: '#FFFFFF' },
  { id: 'cyberpunk', name: 'Cyberpunk technology', mode: 'dark', background: '#05010F', backgroundGradient: { from: '#05010F', to: '#120327', angle: 170 }, pattern: 'grid', patternColor: 'rgba(236,72,153,0.08)', surface: '#0E0520', surfaceAlt: '#1A0A36', border: '#7E22CE', borderWidth: 2, heading: '#F5F3FF', text: '#E0E7FF', muted: '#A5B4FC', accents: ['#22D3EE', '#F472B6', '#FACC15', '#A3E635'], positive: '#A3E635', negative: '#F472B6', connector: '#22D3EE', codeBg: '#02000A', code: { ...darkCode, keyword: '#F472B6', fn: '#22D3EE' }, radius: 4, shadow: false, titleWeight: 800, titleUppercase: true, onAccent: '#05010F' },
  { id: 'blueprint', name: 'Blueprint architecture', mode: 'dark', background: '#0B3B78', pattern: 'grid', patternColor: 'rgba(255,255,255,0.10)', surface: '#0E4A93', surfaceAlt: '#1258A8', border: '#A5C8F5', borderWidth: 2, dashedBorders: false, heading: '#FFFFFF', text: '#E0EDFF', muted: '#A5C8F5', accents: ['#FFFFFF', '#FDE68A', '#A5F3FC', '#FBCFE8'], positive: '#BBF7D0', negative: '#FECACA', connector: '#FFFFFF', codeBg: '#072A57', code: darkCode, radius: 4, shadow: false, titleWeight: 700, titleUppercase: true, onAccent: '#0B3B78' },
  { id: 'glass', name: 'Glassmorphism', mode: 'dark', background: '#1E1B4B', backgroundGradient: { from: '#312E81', to: '#0F766E', angle: 135 }, pattern: 'none', surface: 'rgba(255,255,255,0.10)', surfaceAlt: 'rgba(255,255,255,0.16)', border: 'rgba(255,255,255,0.28)', borderWidth: 1.5, heading: '#FFFFFF', text: '#E0E7FF', muted: '#C7D2FE', accents: ['#93C5FD', '#FDBA74', '#86EFAC', '#F0ABFC'], positive: '#86EFAC', negative: '#FCA5A5', connector: '#E0E7FF', codeBg: 'rgba(2,6,23,0.65)', code: darkCode, radius: 26, shadow: false, titleWeight: 800, onAccent: '#1E1B4B' },
  { id: 'editorial', name: 'Editorial magazine', mode: 'light', background: '#FBFAF7', pattern: 'none', surface: '#FFFFFF', surfaceAlt: '#F2EFE8', border: '#1C1917', borderWidth: 1.5, heading: '#1C1917', text: '#44403C', muted: '#78716C', accents: ['#B91C1C', '#1C1917', '#A16207', '#1D4ED8'], positive: '#166534', negative: '#B91C1C', connector: '#1C1917', codeBg: '#1C1917', code: lightCode, radius: 0, shadow: false, titleWeight: 800, onAccent: '#FFFFFF' },
  { id: 'modern-saas', name: 'Modern SaaS', mode: 'light', background: '#F7F7FB', backgroundGradient: { from: '#FFFFFF', to: '#EEF0FB', angle: 180 }, pattern: 'none', surface: '#FFFFFF', surfaceAlt: '#F1F2FA', border: '#E4E6F2', borderWidth: 1.5, heading: '#111327', text: '#3A3F5C', muted: '#6B7094', accents: ['#6366F1', '#F43F5E', '#10B981', '#F59E0B'], positive: '#10B981', negative: '#F43F5E', connector: '#6B7094', codeBg: '#111327', code: lightCode, radius: 18, shadow: true, titleWeight: 800, onAccent: '#FFFFFF' },
  { id: 'sketch', name: 'Hand-drawn technical sketch', mode: 'light', background: '#FFFDF6', pattern: 'dots', patternColor: 'rgba(30,41,59,0.10)', surface: '#FFFDF6', surfaceAlt: '#FFF6D6', border: '#1E293B', borderWidth: 2.5, dashedBorders: true, heading: '#1E293B', text: '#334155', muted: '#64748B', accents: ['#2563EB', '#E11D48', '#059669', '#D97706'], positive: '#059669', negative: '#E11D48', connector: '#1E293B', codeBg: '#1E293B', code: lightCode, radius: 12, shadow: false, titleWeight: 800, onAccent: '#FFFFFF' },
  { id: 'terminal', name: 'Developer terminal', mode: 'dark', background: '#0A0F0A', pattern: 'none', surface: '#0F1A10', surfaceAlt: '#132313', border: '#1F4D24', borderWidth: 2, heading: '#B7F7C0', text: '#9BE7A6', muted: '#5FA968', accents: ['#4ADE80', '#FACC15', '#38BDF8', '#F472B6'], positive: '#4ADE80', negative: '#F87171', connector: '#4ADE80', codeBg: '#050805', code: { text: '#B7F7C0', keyword: '#FACC15', string: '#7DD3FC', comment: '#3F6B46', number: '#F472B6', fn: '#4ADE80' }, radius: 6, shadow: false, titleWeight: 700, onAccent: '#0A0F0A' },
  { id: 'premium-gradient', name: 'Premium gradient', mode: 'dark', background: '#0F172A', backgroundGradient: { from: '#1E3A8A', to: '#7C3AED', angle: 135 }, pattern: 'none', surface: 'rgba(15,23,42,0.55)', surfaceAlt: 'rgba(15,23,42,0.7)', border: 'rgba(255,255,255,0.18)', borderWidth: 1.5, heading: '#FFFFFF', text: '#E2E8F0', muted: '#CBD5E1', accents: ['#FBBF24', '#F472B6', '#34D399', '#60A5FA'], positive: '#34D399', negative: '#FB7185', connector: '#F8FAFC', codeBg: 'rgba(2,6,23,0.75)', code: darkCode, radius: 24, shadow: false, titleWeight: 800, onAccent: '#0F172A' },
];

export const DEFAULT_THEME_ID = 'clean-white';

export function getTheme(id?: string | null, brand?: Brand | null): Theme {
  const t = THEMES.find((x) => x.id === id) ?? THEMES[0];
  if (t.useBrandColors && brand) {
    const c = brand.colors;
    return { ...t, accents: [c.primary, c.accent, c.success, c.secondary], heading: c.dark };
  }
  return t;
}
