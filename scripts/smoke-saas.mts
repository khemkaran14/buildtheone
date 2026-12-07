// SaaS-mode end-to-end check: sign-up → email verification → onboarding → carousel editing and export
// (watermark + quota on the free plan) → calendar → billing/team pages.
// Start the server with SAAS_MODE=true and no SMTP, so verification mail lands in DATA_DIR/outbox.
// Usage: BASE_URL=http://localhost:4210 DATA_DIR=<server data dir> OUT_DIR=./shots npx tsx scripts/smoke-saas.mts
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { SEED_PROJECTS } from '@studio/shared';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL ?? 'http://localhost:4000';
const DATA = process.env.DATA_DIR ?? './data';
const OUT = process.env.OUT_DIR ?? 'shots-saas';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors: string[] = [];
page.on('pageerror', (e: Error) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m: { type(): string; text(): string }) => { if (m.type() === 'error' && !/401|402|403/.test(m.text())) errors.push(`console: ${m.text()}`); });
const shot = (n: string) => page.screenshot({ path: path.join(OUT, `${n}.png`) });
const step = (s: string) => console.log(`• ${s}`);
const assert = (ok: unknown, msg: string) => { if (!ok) { console.error(`✗ ${msg}`); process.exitCode = 1; } else console.log(`  ✓ ${msg}`); };
const api = (method: string, url: string, body?: unknown) => page.evaluate(async ([m, u, b]) => {
  const r = await fetch(u as string, { method: m as string, headers: { 'content-type': 'application/json', 'x-studio-csrf': '1' }, body: b ? JSON.stringify(b) : undefined });
  return { status: r.status, body: await r.json().catch(() => null) };
}, [method, url, body] as const);

const email = `saas${Date.now()}@example.com`;
step('register (terms required)');
await page.goto(`${BASE}/login?mode=register`);
await page.locator('input[autocomplete="name"]').fill('Priya Creator');
await page.locator('input[type="email"]').fill(email);
await page.locator('input[type="password"]').fill('correct-horse-battery');
await page.getByRole('checkbox').check();
await page.getByRole('button', { name: 'Create account' }).click();
await page.getByText('We sent a verification link').waitFor();
await shot('01-verify-notice');

step('verify email via outbox link');
const box = path.join(DATA, 'outbox');
const mail = fs.readdirSync(box).filter((f) => f.includes(email.replace('@', '@'))).map((f) => fs.readFileSync(path.join(box, f), 'utf8')).find((t) => t.includes('/verify-email'));
const link = mail!.match(/https?:\/\/\S+verify-email\?token=\S+/)![0];
await page.goto(link.replace(/^https?:\/\/[^/]+/, BASE));
await page.getByText('Your email address is verified').waitFor();
await page.getByRole('button', { name: 'Continue' }).click();

step('onboarding');
await page.getByText('Set up your workspace').waitFor();
await shot('02-onboarding');
await page.getByPlaceholder('e.g. Acme Engineering').fill('Priya Builds');
await page.getByPlaceholder('https://example.com').fill('https://priya.example.com');
await page.getByRole('button', { name: 'Continue' }).click();
await page.getByRole('link', { name: 'Dashboard' }).waitFor();
await page.waitForTimeout(600);
await shot('03-dashboard');
const me = (await api('GET', '/api/auth/me')).body;
assert(me.workspace.plan === 'free' && me.workspace.onboarded, 'free plan, onboarded');

step('carousel from the Carousel Studio');
const created = await api('POST', '/api/projects', { content: SEED_PROJECTS[6].content, title: 'Seed single', generationSource: 'manual-import', sizePresetId: 'li-portrait' });
assert(created.status === 201, 'single project created');
await page.goto(`${BASE}/carousels`);
await page.getByRole('button', { name: 'Make carousel' }).first().click();
await page.waitForURL(/\/studio\//);
await page.getByRole('toolbar', { name: 'Slides' }).waitFor();
await page.waitForTimeout(800);
const slideButtons = page.getByRole('toolbar', { name: 'Slides' }).getByRole('button', { name: /^Slide \d+$/ });
assert((await slideButtons.count()) === 4, 'carousel has 4 slides (free plan limit)');
await shot('04-carousel-editor');
await slideButtons.nth(2).click();
await page.waitForTimeout(300);
const cur = await page.evaluate(() => (window as unknown as { __editor: { getState(): { current: number } } }).__editor.getState().current);
assert(cur === 2, 'navigated to slide 3');
await page.getByRole('button', { name: 'Slide', exact: true }).click(); // at the plan limit
await page.getByText('Your plan allows 4 slides').waitFor();
assert(true, 'adding a 5th slide is blocked with an upgrade hint');
await page.getByRole('button', { name: 'Move slide left' }).click();
await page.waitForTimeout(1800); // autosave
const pid = page.url().split('/').pop()!;
const saved = (await api('GET', `/api/projects/${pid}`)).body.project;
assert(saved.slides.length === 3, 'slides persisted after reorder');

step('export all slides as PDF (server, watermarked)');
await page.getByRole('button', { name: 'Export' }).click();
await page.getByRole('radio', { name: 'PDF' }).click();
const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export PDF' }).click()]);
const pdfPath = path.join(OUT, dl.suggestedFilename());
await dl.saveAs(pdfPath);
const pdf = fs.readFileSync(pdfPath).toString('latin1');
assert((pdf.match(/\/Type\s*\/Page[^s]/g) ?? []).length === 4, 'PDF has 4 pages');
const svg = await page.evaluate(async (id) => {
  const p = (await (await fetch(`/api/projects/${id}`)).json()).project;
  const r = await fetch('/api/export/render', { method: 'POST', headers: { 'content-type': 'application/json', 'x-studio-csrf': '1' }, body: JSON.stringify({ scenes: [p.scene], format: 'svg' }) });
  return r.text();
}, pid);
assert(svg.includes('Made with'), 'free export is watermarked on the server');

step('approve + calendar');
await api('POST', `/api/projects/${pid}/approve`, {});
await page.goto(`${BASE}/calendar`);
await page.getByRole('button', { name: 'Schedule' }).first().click();
await page.getByRole('button', { name: 'Save' }).click();
await page.getByText('Scheduled').first().waitFor();
await page.waitForTimeout(500);
await shot('05-calendar');
const cal = (await api('GET', `/api/calendar?from=${new Date(Date.now() - 864e5).toISOString()}&to=${new Date(Date.now() + 40 * 864e5).toISOString()}`)).body;
assert(cal.items.length === 1, 'one post scheduled');

step('billing, team, AI settings, settings');
await page.goto(`${BASE}/billing`);
await page.getByText('Plan & usage').first().waitFor();
await page.waitForTimeout(500);
await shot('06-billing');
await page.goto(`${BASE}/team`);
await page.getByText('Members').first().waitFor();
await shot('07-team');
await page.goto(`${BASE}/ai`);
await page.getByText('Hosted AI', { exact: true }).waitFor();
await shot('08-ai');
await page.goto(`${BASE}/settings`);
await page.getByRole('button', { name: 'Download my data' }).waitFor();
await page.goto(`${BASE}/admin`);
if (me.user.role === 'admin') { await page.getByText('Administration').first().waitFor(); await shot('09-admin'); }
else { await page.waitForURL(`${BASE}/`); assert(true, 'non-admins are redirected away from /admin'); }

await browser.close();
if (errors.length) { console.error('Page errors:\n' + errors.join('\n')); process.exitCode = 1; } else console.log('No page errors.');
