import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { config } from '../config.js';
import { log } from './log.js';

export interface Mail { to: string; subject: string; text: string; html: string }

/** Messages "sent" in tests, newest last. */
export const testOutbox: Mail[] = [];

const transport = config.SMTP_HOST
  ? nodemailer.createTransport({
    host: config.SMTP_HOST, port: config.SMTP_PORT, secure: config.SMTP_SECURE === 'true',
    auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASS } : undefined,
  })
  : null;

/**
 * Sends an email via SMTP. Without SMTP (development), the message is written to DATA_DIR/outbox
 * so links can be opened locally. Production refuses to start flows that need email without SMTP.
 */
export async function sendMail(m: Mail): Promise<void> {
  if (config.isTest) { testOutbox.push(m); return; }
  if (transport) { await transport.sendMail({ from: config.MAIL_FROM, ...m }); return; }
  const dir = path.join(config.DATA_DIR, 'outbox');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${Date.now()}-${m.to.replace(/[^a-z0-9@.]/gi, '_')}.txt`);
  fs.writeFileSync(file, `To: ${m.to}\nSubject: ${m.subject}\n\n${m.text}\n`);
  log.warn({ file }, 'SMTP not configured: email written to the outbox folder');
}

export const mailConfigured = () => !!transport || !config.isProd;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Simple branded transactional email with one call-to-action link. */
export function actionMail(to: string, subject: string, intro: string, cta: string, url: string, outro = ''): Mail {
  const text = `${intro}\n\n${cta}: ${url}\n\n${outro}\n\n— ${config.APP_NAME}`.trim();
  const html = `<div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:auto;color:#0F172A">
<h2 style="margin:0 0 16px">${esc(config.APP_NAME)}</h2><p>${esc(intro)}</p>
<p><a href="${esc(url)}" style="display:inline-block;background:#2563EB;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">${esc(cta)}</a></p>
<p style="color:#64748B;font-size:13px">${esc(outro)}</p><p style="color:#64748B;font-size:12px">If the button doesn't work, open: ${esc(url)}</p></div>`;
  return { to, subject, text, html };
}
