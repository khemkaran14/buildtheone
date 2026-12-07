import { SEED_PROJECTS, ContentSchema, generateScene, renderSceneToSvg, validateScene } from '../packages/shared/dist/index.js';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
const out = process.env.OUT_DIR ?? 'previews'; fs.mkdirSync(out, { recursive: true });
const font = (f) => fs.readFileSync(new URL('../node_modules/@fontsource/', import.meta.url).pathname + f).toString('base64');
const css = [400,500,600,700,800].map(w=>`@font-face{font-family:Inter;font-weight:${w};src:url(data:font/woff2;base64,${font(`inter/files/inter-latin-${w}-normal.woff2`)})}`).join('')+`@font-face{font-family:'JetBrains Mono';src:url(data:font/woff2;base64,${font('jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2')})}`;
const browser = await chromium.launch(); const page = await browser.newPage();
const only = process.argv[2];
for (const [i, s] of SEED_PROJECTS.entries()) {
  if (only && !s.templateId.includes(only)) continue;
  const c = ContentSchema.parse(s.content);
  const sizes = process.argv[3] ? process.argv[3].split(',').map(x=>x.split('x').map(Number)) : [[1080,1350]];
  for (const [w,h] of sizes) {
  const r = generateScene(c, { templateId: s.templateId, themeId: s.themeId, width: w, height: h });
  const issues = validateScene(r.scene).filter(x=>x.level!=='info');
  console.log(i, s.templateId, w+'x'+h, 'k=', r.fontScale, 'overflow=', r.overflow, issues.map(x=>x.code+':'+x.message.slice(0,60)).join(' | '));
  const svg = renderSceneToSvg(r.scene, { fontCss: css });
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0">${svg}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${out}/${i}-${s.templateId}-${w}x${h}.png` });
  }
}
await browser.close();
