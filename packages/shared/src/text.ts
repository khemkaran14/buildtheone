import metrics from './font-metrics.json' with { type: 'json' };

type Weight = 400 | 500 | 600 | 700 | 800;
const charIndex = new Map<string, number>();
for (let i = 0; i < metrics.chars.length; i++) charIndex.set(metrics.chars[i], i);
const weights = metrics.weights as unknown as Record<string, number[]>;

/** Width of a string in px using the bundled Inter / JetBrains Mono advance widths. */
export function measureText(text: string, fontSize: number, weight: Weight = 400, family: 'sans' | 'mono' = 'sans', letterSpacing = 0): number {
  if (family === 'mono') return text.length * (metrics.mono * fontSize + letterSpacing);
  const table = weights[String(weight)] ?? weights['400'];
  let em = 0;
  for (const ch of text) {
    const i = charIndex.get(ch);
    em += i === undefined ? 0.62 : table[i];
  }
  return em * fontSize + text.length * letterSpacing;
}

/** Greedy word wrap. Explicit newlines are preserved; words longer than the line are broken. */
export function wrapText(text: string, maxWidth: number, fontSize: number, weight: Weight = 400, family: 'sans' | 'mono' = 'sans', letterSpacing = 0): string[] {
  const out: string[] = [];
  const m = (s: string) => measureText(s, fontSize, weight, family, letterSpacing);
  for (const para of text.split('\n')) {
    if (family === 'mono') {
      // Code keeps its whitespace; hard-wrap only.
      const perLine = Math.max(1, Math.floor(maxWidth / (metrics.mono * fontSize + letterSpacing)));
      if (para.length === 0) out.push('');
      for (let i = 0; i < para.length; i += perLine) out.push(para.slice(i, i + perLine));
      continue;
    }
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) { out.push(''); continue; }
    let line = '';
    for (let word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (m(candidate) <= maxWidth) { line = candidate; continue; }
      if (line) out.push(line);
      while (m(word) > maxWidth && word.length > 1) {
        let cut = word.length - 1;
        while (cut > 1 && m(word.slice(0, cut)) > maxWidth) cut--;
        out.push(word.slice(0, cut));
        word = word.slice(cut);
      }
      line = word;
    }
    if (line) out.push(line);
  }
  return out;
}

export interface TextBlockSpec { text: string; w: number; fontSize: number; fontWeight?: Weight; fontFamily?: 'sans' | 'mono'; lineHeight?: number; letterSpacing?: number; uppercase?: boolean }

export function textHeight(spec: TextBlockSpec): number {
  const t = spec.uppercase ? spec.text.toUpperCase() : spec.text;
  const lines = wrapText(t, spec.w, spec.fontSize, spec.fontWeight ?? 400, spec.fontFamily ?? 'sans', spec.letterSpacing ?? 0);
  return lines.length * spec.fontSize * (spec.lineHeight ?? 1.3);
}

/** Largest font size (<= max, >= min) at which text fits into w x h. */
export function fitFontSize(spec: Omit<TextBlockSpec, 'fontSize'> & { h: number; max: number; min: number }): number {
  for (let s = spec.max; s > spec.min; s -= 1) {
    if (textHeight({ ...spec, fontSize: s }) <= spec.h) return s;
  }
  return spec.min;
}
