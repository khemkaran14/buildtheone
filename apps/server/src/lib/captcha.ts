import { config } from '../config.js';
import { HttpError } from './http.js';

/** Verifies a Cloudflare Turnstile token when Turnstile is configured; otherwise a no-op. */
export async function verifyCaptcha(token: string | undefined, ip?: string): Promise<void> {
  if (!config.TURNSTILE_SECRET_KEY) return;
  if (!token) throw new HttpError(400, 'Please complete the CAPTCHA.');
  const body = new URLSearchParams({ secret: config.TURNSTILE_SECRET_KEY, response: token, ...(ip ? { remoteip: ip } : {}) });
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body, signal: AbortSignal.timeout(8000) });
  const j = (await r.json().catch(() => ({}))) as { success?: boolean };
  if (!j.success) throw new HttpError(400, 'CAPTCHA verification failed. Please try again.');
}
