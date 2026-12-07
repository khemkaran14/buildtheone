export interface UtmParams {
  url: string;
  source: string;
  medium: string;
  campaign: string;
  content?: string;
  term?: string;
}

export const UTM_PLATFORM_PRESETS: Record<string, { source: string; medium: string }> = {
  LinkedIn: { source: 'linkedin', medium: 'organic_social' },
  Instagram: { source: 'instagram', medium: 'organic_social' },
  Facebook: { source: 'facebook', medium: 'organic_social' },
  X: { source: 'x', medium: 'organic_social' },
  WhatsApp: { source: 'whatsapp', medium: 'messaging' },
  Telegram: { source: 'telegram', medium: 'messaging' },
  Pinterest: { source: 'pinterest', medium: 'organic_social' },
  'YouTube Shorts': { source: 'youtube', medium: 'organic_video' },
};

/** Lowercase, underscore-separated value safe for UTM parameters. */
export const utmSlug = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s-]+/g, '_').replace(/_+/g, '_').slice(0, 80);

export function validateHttpUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return 'URL must start with http:// or https://';
    return null;
  } catch {
    return 'Invalid URL';
  }
}

export function buildUtmUrl(p: UtmParams): string {
  const err = validateHttpUrl(p.url);
  if (err) throw new Error(err);
  if (!p.source || !p.medium || !p.campaign) throw new Error('utm_source, utm_medium and utm_campaign are required');
  const u = new URL(p.url);
  u.searchParams.set('utm_source', p.source);
  u.searchParams.set('utm_medium', p.medium);
  u.searchParams.set('utm_campaign', p.campaign);
  if (p.content) u.searchParams.set('utm_content', p.content);
  if (p.term) u.searchParams.set('utm_term', p.term);
  return u.toString();
}
