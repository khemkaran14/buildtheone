// End-to-end UI smoke test: register → wizard (manual import) → editor edits → export PNG.
// Usage: BASE_URL=http://localhost:4100 OUT_DIR=./shots npx tsx scripts/smoke-ui.mts
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { SEED_PROJECTS } from '@studio/shared';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL ?? 'http://localhost:4000';
const OUT = process.env.OUT_DIR ?? 'shots';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors: string[] = [];
let authed = false; // the 401 from the session probe on the login page is expected
page.on('pageerror', (e: Error) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m: { type(): string; text(): string }) => { if (m.type() === 'error' && (authed || !m.text().includes('401'))) errors.push(`console: ${m.text()}`); });
const shot = (n: string) => page.screenshot({ path: path.join(OUT, `${n}.png`) });
const step = (s: string) => console.log(`• ${s}`);

step('register');
await page.goto(`${BASE}/login`);
await page.locator('input[autocomplete="name"]').fill('Smoke Tester');
await page.locator('input[type="email"]').fill(`smoke${Date.now()}@example.com`);
await page.locator('input[type="password"]').fill('correct-horse-battery');
await page.getByRole('button', { name: 'Create account' }).click();
await page.waitForURL(`${BASE}/`);
authed = true;
await page.waitForTimeout(800);
await shot('01-dashboard');

step('wizard');
await page.goto(`${BASE}/create`);
await page.getByRole('button', { name: 'System Design', exact: true }).click();
await page.getByRole('button', { name: 'Continue' }).click();
await page.getByPlaceholder('e.g. How Redis caching works').fill('Monolith vs Microservices');
await page.getByRole('button', { name: 'Continue' }).click();
await page.getByRole('button', { name: 'Technology comparison' }).click();
await page.getByRole('button', { name: 'Continue' }).click();
await page.getByRole('button', { name: 'LinkedIn', exact: true }).click();
await page.getByRole('button', { name: 'Continue' }).click();
await shot('02-wizard-templates');
await page.getByRole('button', { name: 'Continue' }).click();
await page.getByLabel('Generated prompt').waitFor();
await page.waitForFunction(() => (document.querySelector('[aria-label="Generated prompt"]') as HTMLTextAreaElement)?.value.length > 100);
// Invalid JSON first → schema errors are shown
await page.getByLabel('AI response').fill('{"title": 5}');
await page.getByRole('button', { name: 'Validate & import' }).click();
await page.getByText('The response does not match the schema').waitFor();
await shot('03-wizard-invalid');
const seed = SEED_PROJECTS.find((s) => s.templateId === 'comparison-2col')!;
await page.getByLabel('AI response').fill('```json\n' + JSON.stringify({ schemaVersion: '1.0', ...seed.content }, null, 2) + '\n```');
await page.getByRole('button', { name: 'Validate & import' }).click();
await page.getByText('Ready:').waitFor();
await page.getByRole('button', { name: 'Continue' }).click();
await page.waitForTimeout(400);
await shot('04-wizard-review');
await page.getByRole('button', { name: 'Open in studio' }).click();
await page.waitForURL(/\/studio\/.+/);
await page.getByLabel('Design canvas').waitFor();
await page.waitForTimeout(600);
await shot('05-editor');

step('edit: select title via layers, change text');
const canvas = page.getByLabel('Design canvas');
const box = (await canvas.boundingBox())!;
await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.09);
await page.waitForTimeout(200);
await shot('06-selected');
await page.mouse.dblclick(box.x + box.width * 0.3, box.y + box.height * 0.09);
const ta = page.getByLabel('Edit text');
if (await ta.count()) { await ta.fill('Monolith vs Microservices — edited'); await page.keyboard.press('Escape'); }
step('add icon + drag it');
await page.getByLabel('Icon rocket').click();
await page.waitForTimeout(150);
const iconX = () => page.evaluate(() => { const st = (window as any).__editor.getState(); const el = st.scene.elements.find((e: any) => e.id === st.selected[0]); return el ? `${el.type}@${el.x}` : 'none'; });
const before = await iconX();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 40, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(150);
const after = await iconX();
console.log(`  icon x ${before} → ${after}`);
await page.keyboard.press('Control+z');
await page.waitForTimeout(150);
const undone = await iconX();
console.log(`  after undo x = ${undone}`);
await page.waitForTimeout(1800);
await page.getByText('Saved', { exact: true }).waitFor({ timeout: 5000 });
await shot('07-edited');

step('reload persists');
await page.reload();
await page.getByLabel('Design canvas').waitFor();
await page.waitForTimeout(500);
const persisted = await page.locator('[data-id]').count();
console.log(`  rendered elements after reload: ${persisted}`);
const html = await page.content();
console.log(`  edited title persisted: ${html.includes('edited')}`);

step('check tab, captions, versions');
const insp = page.getByRole('navigation', { name: 'Inspector' });
await insp.getByRole('button', { name: /^Check/ }).click(); await page.waitForTimeout(200); await shot('08-check');
await insp.getByRole('button', { name: 'Captions' }).click(); await page.waitForTimeout(200); await shot('09-captions');
await insp.getByRole('button', { name: 'Versions' }).click(); await page.waitForTimeout(400); await shot('10-versions');
await page.getByRole('navigation', { name: 'Editor tools' }).getByRole('button', { name: 'Design' }).click(); await page.waitForTimeout(400); await shot('11-design');

step('export PNG 2x (browser)');
await page.getByRole('button', { name: 'Export', exact: true }).click();
const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Export PNG/ }).click()]);
const file = path.join(OUT, await dl.suggestedFilename());
await dl.saveAs(file);
const buf = fs.readFileSync(file);
console.log(`  ${path.basename(file)}: ${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)} (${buf.length} bytes)`);

step('approve');
await page.getByRole('button', { name: 'Approve', exact: true }).click();
const ack = page.getByText('I verified these points');
if (await ack.count()) await ack.click();
await page.getByText('I reviewed the content').click();
await page.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
await page.getByRole('button', { name: 'Approved' }).waitFor();
await shot('12-approved');

step('library + templates + brand + ai pages');
for (const [p, n] of [['/library', '13-library'], ['/templates', '14-templates'], ['/brand', '15-brand'], ['/ai', '16-ai'], ['/', '17-dashboard']] as const) {
  await page.goto(`${BASE}${p}`); await page.waitForTimeout(900); await shot(n);
}
await browser.close();
console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'No page errors.');
process.exit(errors.length ? 1 : 0);
