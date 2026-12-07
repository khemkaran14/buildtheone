// Generates per-character advance widths (in em) for the fonts used by the scene renderer.
// Deterministic metrics let the editor, client export and server export wrap text identically.
import opentype from 'opentype.js';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const dir = path.join(root, 'node_modules/@fontsource/inter/files');
const chars = [];
for (let c = 32; c < 127; c++) chars.push(String.fromCharCode(c));
chars.push(...'–—‘’“”•→←↑↓↔✓✗×…·°±≤≥≠≈€£₹'.split(''));
const out = { chars: chars.join(''), weights: {} };
for (const w of [400, 500, 600, 700, 800]) {
  const buf = fs.readFileSync(path.join(dir, `inter-latin-${w}-normal.woff`));
  const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  out.weights[w] = chars.map((ch) => {
    const g = font.charToGlyph(ch);
    return Math.round(((g.advanceWidth ?? font.unitsPerEm * 0.55) / font.unitsPerEm) * 10000) / 10000;
  });
}
const mono = fs.readFileSync(path.join(root, 'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff'));
const mf = opentype.parse(mono.buffer.slice(mono.byteOffset, mono.byteOffset + mono.byteLength));
out.mono = Math.round((mf.charToGlyph('M').advanceWidth / mf.unitsPerEm) * 10000) / 10000;
fs.writeFileSync(path.join(root, 'packages/shared/src/font-metrics.json'), JSON.stringify(out));
console.log('ok mono=', out.mono, 'avg400=', out.weights[400].reduce((a, b) => a + b) / chars.length);
