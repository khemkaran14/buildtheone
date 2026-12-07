export interface BrandColors {
  dark: string;
  primary: string;
  accent: string;
  success: string;
  secondary: string;
  light: string;
  white: string;
}

export interface Brand {
  id?: string;
  name: string;
  tagline: string;
  website: string;
  colors: BrandColors;
  /** Asset URLs (/api/assets/...) of uploaded official logos. No logo is invented when absent. */
  logoLight?: string;
  logoDark?: string;
  handles: { linkedin?: string; instagram?: string; x?: string; facebook?: string; telegram?: string; whatsapp?: string };
  defaultHashtags: string[];
  voice: string;
  footerStyle: 'minimal' | 'bar' | 'none';
  showWatermark: boolean;
  ctaText: string;
  fontHeading?: string;
}

export const DEFAULT_BRAND: Brand = {
  name: 'AIInterviewStack.com',
  tagline: 'Learn. Practice. Crack Your Next Tech Interview.',
  website: 'https://aiinterviewstack.com/',
  colors: { dark: '#0F172A', primary: '#2563EB', accent: '#F97316', success: '#16A34A', secondary: '#7C3AED', light: '#F8FAFC', white: '#FFFFFF' },
  handles: {},
  defaultHashtags: ['#AIInterviewStack', '#TechInterviews'],
  voice: 'Clear, accurate, practical and encouraging. Educational first; promotional language kept minimal.',
  footerStyle: 'minimal',
  showWatermark: false,
  ctaText: 'Practice more at aiinterviewstack.com',
};

export const displayUrl = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '');
