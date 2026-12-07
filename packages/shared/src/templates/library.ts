import { Builder, header, takeaways, tint } from './kit.js';
import { iconForKind } from '../icons.js';
import type { Content } from '../content-schema.js';

export type TemplateGroup = 'architecture' | 'comparison' | 'learning' | 'roadmap' | 'social';

export interface TemplateDef {
  id: string;
  name: string;
  group: TemplateGroup;
  description: string;
  /** Content types this template is suited for (see CONTENT_TYPES). */
  contentTypes: string[];
  /** Content fields the template needs; used for auto-selection and prompt generation. */
  requires: Array<keyof Content>;
  /** Visual style tags used for filtering. */
  styles: string[];
  defaultTheme?: string;
  /** Largest font scale the fitting loop may use (fonts grow to fill empty space). */
  maxScale?: number;
  /** Draws the body between header and footer limit. Returns the bottom y of the content. */
  build: (b: Builder, limit: number) => number;
}

const ACCENT_BY_KIND: Array<[RegExp, number]> = [
  [/client|user|browser|mobile|web|frontend|cdn|dns/, 0],
  [/queue|kafka|bus|event|stream|webhook|notification/, 1],
  [/db|database|sql|cache|redis|storage|vector|search|memory|index/, 2],
  [/llm|model|agent|embedding|retriev|rerank|mcp|tool|prompt|ai/, 3],
];
const accentForKind = (kind?: string) => {
  const k = (kind ?? '').toLowerCase();
  for (const [re, i] of ACCENT_BY_KIND) if (re.test(k)) return i;
  return 0;
};

// ---------- Comparison columns ----------
function columns(b: Builder, limit: number, n: number): number {
  const { content, width, pad } = b.ctx;
  const t = b.t;
  let y = header(b);
  const cols = (content.comparison?.columns ?? []).slice(0, n);
  if (!cols.length) return y;
  const count = cols.length;
  const gap = b.u(count === 2 ? 40 : 22);
  const colW = (width - pad * 2 - gap * (count - 1)) / count;
  const ip = b.u(count === 2 ? 30 : 24);
  const chip = b.fs(count === 2 ? 64 : 56);
  const nameFs = b.fs(count === 2 ? 34 : 29);
  const tagFs = b.fs(count >= 3 ? 18 : 20);
  const bulletFs = b.fs(count === 2 ? 23 : count === 3 ? 21 : 19);
  const innerW = colW - ip * 2;
  const heights = cols.map((c) => {
    let h = ip + chip + b.u(18) + b.measure(c.name, innerW, nameFs, 800, 1.15);
    if (c.tagline) h += b.u(6) + b.measure(c.tagline, innerW, tagFs, 400, 1.35);
    h += b.u(22) + b.u(2) + b.u(22) + b.bulletsHeight(c.points, innerW, bulletFs) + ip;
    return h;
  });
  const cardH = Math.max(...heights);
  cols.forEach((c, i) => {
    const x = pad + i * (colW + gap);
    const color = t.accents[i % 4];
    b.card(x, y, colW, cardH, { name: `${c.name} card` });
    b.rect(x, y, colW, b.u(8), { fill: color, radius: b.u(4), name: 'Accent bar' });
    let cy = y + ip;
    b.iconChip(c.icon ?? 'box', x + ip, cy, chip, color);
    cy += chip + b.u(18);
    const nm = b.text(c.name, x + ip, cy, innerW, { fontSize: nameFs, fontWeight: 800, color: t.heading, lineHeight: 1.15 });
    cy += nm.h;
    if (c.tagline) { const tg = b.text(c.tagline, x + ip, cy + b.u(6), innerW, { fontSize: tagFs, color: t.muted, lineHeight: 1.35 }); cy += b.u(6) + tg.h; }
    cy += b.u(22);
    b.rect(x + ip, cy, innerW, b.u(2), { fill: t.border, name: 'Divider' });
    cy += b.u(24);
    b.bullets(c.points, x + ip, cy, innerW, { fontSize: bulletFs, marker: 'check', markerColor: color });
  });
  if (count === 2) {
    const s = b.u(76);
    const cx = pad + colW + gap / 2 - s / 2;
    b.rect(cx, y + b.u(40), s, s, { shape: 'ellipse', fill: t.heading, name: 'VS badge' });
    b.text('VS', cx, y + b.u(40), s, { h: s, fontSize: b.fs(24), fontWeight: 800, color: t.background.startsWith('#') ? t.background : '#FFFFFF', align: 'center', vAlign: 'middle', lineHeight: 1 });
  }
  y += cardH + b.u(32);
  return takeaways(b, y, limit, 'Rule of thumb');
}

// ---------- Feature matrix ----------
function matrix(b: Builder, limit: number): number {
  const { content, width, pad } = b.ctx;
  const t = b.t;
  let y = header(b);
  const cols = content.comparison?.columns ?? [];
  const rows = content.comparison?.rows ?? [];
  if (!rows.length) return y;
  const n = Math.min(cols.length, Math.max(...rows.map((r) => r.values.length)));
  const tableW = width - pad * 2;
  const firstW = tableW * (n >= 4 ? 0.24 : 0.3);
  const cw = (tableW - firstW) / n;
  const cp = b.u(18);
  const fs = b.fs(n >= 4 ? 18 : 21);
  const headFs = b.fs(n >= 4 ? 20 : 24);
  const headH = Math.max(...cols.slice(0, n).map((c) => b.measure(c.name, cw - cp * 2, headFs, 800, 1.2))) + cp * 2 + b.u(36);
  const rowHs = rows.map((r) => Math.max(b.measure(r.criterion, firstW - cp * 2, fs, 700, 1.3), ...r.values.slice(0, n).map((v) => b.measure(v, cw - cp * 2, fs, 400, 1.3))) + cp * 2);
  const total = headH + rowHs.reduce((a, c) => a + c, 0);
  b.card(pad, y, tableW, total, { name: 'Table' });
  cols.slice(0, n).forEach((c, i) => {
    const x = pad + firstW + i * cw;
    const color = t.accents[i % 4];
    b.icon(c.icon ?? 'box', x + cw / 2 - b.fs(15), y + cp, b.fs(30), color);
    b.text(c.name, x + cp, y + cp + b.u(36), cw - cp * 2, { fontSize: headFs, fontWeight: 800, color, align: 'center', lineHeight: 1.2 });
  });
  let ry = y + headH;
  rows.forEach((r, ri) => {
    const rh = rowHs[ri];
    if (ri % 2 === 0) b.rect(pad + b.u(2), ry, tableW - b.u(4), rh, { fill: t.surfaceAlt, name: 'Row stripe' });
    b.text(r.criterion, pad + cp, ry + cp, firstW - cp * 2, { fontSize: fs, fontWeight: 700, color: t.heading, lineHeight: 1.3 });
    r.values.slice(0, n).forEach((v, i) => b.text(v, pad + firstW + i * cw + cp, ry + cp, cw - cp * 2, { fontSize: fs, color: t.text, align: 'center', lineHeight: 1.3 }));
    ry += rh;
  });
  y += total + b.u(32);
  return takeaways(b, y, limit, 'Decision guide');
}

// ---------- Concept breakdown ----------
function concepts(b: Builder, limit: number): number {
  const { content, width, pad } = b.ctx;
  const t = b.t;
  let y = header(b);
  const secs = (content.sections ?? []).slice(0, 6);
  if (!secs.length) return y;
  const perRow = secs.length >= 3 && width >= 900 ? 2 : 1;
  const gap = b.u(24);
  const cw = (width - pad * 2 - gap * (perRow - 1)) / perRow;
  const ip = b.u(26);
  const chip = b.fs(52);
  const hFs = b.fs(25), bodyFs = b.fs(20);
  const inner = cw - ip * 2;
  const headW = inner - chip - b.u(16);
  const hOf = (s: (typeof secs)[number]) => {
    let h = ip + Math.max(chip, b.measure(s.heading, headW, hFs, 800, 1.2)) + b.u(14);
    if (s.body) h += b.measure(s.body, inner, bodyFs, 400, 1.4) + b.u(10);
    if (s.bullets?.length) h += b.bulletsHeight(s.bullets, inner, bodyFs, bodyFs * 0.4) + b.u(6);
    return h + ip - b.u(10);
  };
  for (let i = 0; i < secs.length; i += perRow) {
    const row = secs.slice(i, i + perRow);
    const rh = Math.max(...row.map(hOf));
    row.forEach((s, j) => {
      const x = pad + j * (cw + gap);
      const color = t.accents[(i + j) % 4];
      b.card(x, y, cw, rh, { name: s.heading });
      b.iconChip(s.icon ?? 'lightbulb', x + ip, y + ip, chip, color);
      const hh = b.measure(s.heading, headW, hFs, 800, 1.2);
      b.text(s.heading, x + ip + chip + b.u(16), y + ip + Math.max(0, (chip - hh) / 2), headW, { fontSize: hFs, fontWeight: 800, color: t.heading, lineHeight: 1.2 });
      let cy = y + ip + Math.max(chip, hh) + b.u(14);
      if (s.body) { const tb = b.text(s.body, x + ip, cy, inner, { fontSize: bodyFs, color: t.text, lineHeight: 1.4 }); cy += tb.h + b.u(10); }
      if (s.bullets?.length) b.bullets(s.bullets, x + ip, cy, inner, { fontSize: bodyFs, marker: 'dot', markerColor: color, gap: bodyFs * 0.4 });
    });
    y += rh + gap;
  }
  return takeaways(b, y + b.u(8), limit);
}

// ---------- Cheat sheet ----------
function cheatSheet(b: Builder, limit: number): number {
  const { content, width, pad } = b.ctx;
  const t = b.t;
  const y0 = header(b);
  const groups = content.cheatSheet ?? [];
  if (!groups.length) return y0;
  const ncol = width >= 900 ? 2 : 1;
  const gap = b.u(22);
  const cw = (width - pad * 2 - gap * (ncol - 1)) / ncol;
  const ip = b.u(22);
  const inner = cw - ip * 2;
  const tFs = b.fs(22), termFs = b.fs(19), dFs = b.fs(18);
  const colY = Array(ncol).fill(y0);
  groups.forEach((g, gi) => {
    const color = t.accents[gi % 4];
    const itemHs = g.items.map((it) => b.measure(it.term, inner, termFs, 700, 1.3) + b.u(4) + b.measure(it.description, inner, dFs, 400, 1.35));
    const h = ip + tFs * 1.3 + b.u(14) + itemHs.reduce((a, c) => a + c + b.u(14), 0) + ip - b.u(14);
    const ci = colY.indexOf(Math.min(...colY));
    const x = pad + ci * (cw + gap);
    let cy = colY[ci];
    b.card(x, cy, cw, h, { name: g.title });
    b.rect(x, cy + ip, b.u(6), tFs * 1.3, { fill: color, radius: b.u(3), name: 'Marker' });
    b.text(g.title, x + ip, cy + ip, inner, { fontSize: tFs, fontWeight: 800, color, lineHeight: 1.3, uppercase: true, letterSpacing: 1 });
    cy += ip + tFs * 1.3 + b.u(14);
    g.items.forEach((it, ii) => {
      const tt = b.text(it.term, x + ip, cy, inner, { fontSize: termFs, fontWeight: 700, fontFamily: 'mono', color: t.heading, lineHeight: 1.3 });
      const dd = b.text(it.description, x + ip, cy + tt.h + b.u(4), inner, { fontSize: dFs, color: t.muted, lineHeight: 1.35 });
      cy += itemHs[ii] + b.u(14);
      void dd;
    });
    colY[ci] += h + gap;
  });
  return Math.max(...colY) - gap;
}

// ---------- Architecture ----------
export function layoutRanks(nodes: { id: string }[], edges: { from: string; to: string }[]): Map<string, number> {
  const out = new Map<string, string[]>();
  const indeg = new Map<string, number>();
  nodes.forEach((n) => { out.set(n.id, []); indeg.set(n.id, 0); });
  // Ignore edges that would close a cycle (DFS back edges) so ranking terminates.
  const state = new Map<string, number>();
  const dag: Array<{ from: string; to: string }> = [];
  const adj = new Map<string, string[]>();
  nodes.forEach((n) => adj.set(n.id, []));
  edges.forEach((e) => adj.get(e.from)?.push(e.to));
  const visit = (id: string) => {
    state.set(id, 1);
    for (const to of adj.get(id) ?? []) {
      if (!adj.has(to)) continue;
      if (state.get(to) === 1) continue; // back edge
      dag.push({ from: id, to });
      if (!state.get(to)) visit(to);
    }
    state.set(id, 2);
  };
  nodes.forEach((n) => { if (!state.get(n.id)) visit(n.id); });
  dag.forEach((e) => { out.get(e.from)!.push(e.to); indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1); });
  const rank = new Map<string, number>();
  const queue = nodes.filter((n) => !indeg.get(n.id)).map((n) => n.id);
  queue.forEach((id) => rank.set(id, 0));
  const remaining = new Map(indeg);
  while (queue.length) {
    const id = queue.shift()!;
    for (const to of out.get(id)!) {
      rank.set(to, Math.max(rank.get(to) ?? 0, rank.get(id)! + 1));
      remaining.set(to, remaining.get(to)! - 1);
      if (remaining.get(to) === 0) queue.push(to);
    }
  }
  nodes.forEach((n) => { if (!rank.has(n.id)) rank.set(n.id, 0); });
  return rank;
}

function architecture(b: Builder, limit: number): number {
  const { content, width, height, pad } = b.ctx;
  const t = b.t;
  let y = header(b);
  const d = content.diagram;
  if (!d) return y;
  const dir = d.direction ?? (width > height * 1.15 ? 'LR' : 'TB');
  const rank = layoutRanks(d.nodes, d.edges);
  const R = Math.max(...rank.values()) + 1;
  const byRank: string[][] = Array.from({ length: R }, () => []);
  d.nodes.forEach((n) => byRank[rank.get(n.id)!].push(n.id));
  const M = Math.max(...byRank.map((r) => r.length));
  const hasTake = b.ctx.extras && content.keyTakeaways.length > 0;
  const areaH = Math.max(b.u(300), (limit - y) * (hasTake ? 0.7 : 1));
  const areaW = width - pad * 2;
  const along = dir === 'TB' ? R : M; // rows count
  const across = dir === 'TB' ? M : R; // columns count
  const gapX = b.u(dir === 'TB' ? 28 : 70), gapY = b.u(dir === 'TB' ? 64 : 28);
  const nodeW = Math.min(b.u(360), (areaW - gapX * (across - 1)) / across);
  const nodeH = Math.min(b.u(140), (areaH - gapY * (along - 1)) / along);
  const compact = nodeW < b.u(230);
  const pos = new Map<string, { x: number; y: number }>();
  const totalH = along * nodeH + (along - 1) * gapY;
  byRank.forEach((ids, r) => {
    ids.forEach((id, i) => {
      if (dir === 'TB') {
        const rowW = ids.length * nodeW + (ids.length - 1) * gapX;
        pos.set(id, { x: pad + (areaW - rowW) / 2 + i * (nodeW + gapX), y: y + r * (nodeH + gapY) });
      } else {
        const colH = ids.length * nodeH + (ids.length - 1) * gapY;
        const rowW = R * nodeW + (R - 1) * gapX;
        pos.set(id, { x: pad + (areaW - rowW) / 2 + r * (nodeW + gapX), y: y + (totalH - colH) / 2 + i * (nodeH + gapY) });
      }
    });
  });
  // Group outlines (drawn first so they sit behind nodes)
  const groups = new Map<string, string[]>();
  d.nodes.forEach((n) => { if (n.group) groups.set(n.group, [...(groups.get(n.group) ?? []), n.id]); });
  let gi = 0;
  for (const [name, ids] of groups) {
    const ps = ids.map((id) => pos.get(id)!);
    const gp = b.u(14);
    const x1 = Math.min(...ps.map((p) => p.x)) - gp, y1 = Math.min(...ps.map((p) => p.y)) - gp - b.u(26);
    const x2 = Math.max(...ps.map((p) => p.x)) + nodeW + gp, y2 = Math.max(...ps.map((p) => p.y)) + nodeH + gp;
    const color = t.accents[(gi++ + 1) % 4];
    b.rect(x1, y1, x2 - x1, y2 - y1, { fill: tint(color, 0.05), stroke: tint(color, 0.6), strokeWidth: b.u(2), dashed: true, radius: b.u(t.radius), name: `Group ${name}` });
    b.text(name, x1 + b.u(14), y1 + b.u(6), x2 - x1 - b.u(28), { fontSize: b.fs(16), fontWeight: 700, color, uppercase: true, letterSpacing: 1 });
  }
  const ids = new Map<string, string>();
  d.nodes.forEach((n) => {
    const p = pos.get(n.id)!;
    const color = t.accents[accentForKind(n.kind)];
    const card = b.card(p.x, p.y, nodeW, nodeH, { stroke: tint(color, 0.55), strokeWidth: b.u(2.5), name: n.label, role: `node:${n.id}` });
    ids.set(n.id, card.id);
    const ip = b.u(16);
    if (compact) {
      const chip = Math.min(b.fs(44), nodeH * 0.38);
      b.iconChip(iconForKind(n.kind), p.x + (nodeW - chip) / 2, p.y + ip * 0.8, chip, color);
      b.text(n.label, p.x + b.u(8), p.y + ip * 0.8 + chip + b.u(8), nodeW - b.u(16), { fontSize: b.fs(18), fontWeight: 700, color: t.heading, align: 'center', lineHeight: 1.15 });
    } else {
      const chip = Math.min(b.fs(56), nodeH - ip * 2);
      b.iconChip(iconForKind(n.kind), p.x + ip, p.y + (nodeH - chip) / 2, chip, color);
      const tx = p.x + ip + chip + b.u(14), tw = nodeW - (tx - p.x) - ip;
      const lh = b.measure(n.label, tw, b.fs(21), 800, 1.15);
      const dh = n.description ? b.measure(n.description, tw, b.fs(16.5), 400, 1.3) : 0;
      const top = p.y + (nodeH - lh - (dh ? dh + b.u(4) : 0)) / 2;
      b.text(n.label, tx, top, tw, { fontSize: b.fs(21), fontWeight: 800, color: t.heading, lineHeight: 1.15 });
      if (n.description) b.text(n.description, tx, top + lh + b.u(4), tw, { fontSize: b.fs(16.5), color: t.muted, lineHeight: 1.3 });
    }
  });
  d.edges.forEach((e) => {
    const from = ids.get(e.from), to = ids.get(e.to);
    if (!from || !to) return;
    const label = [e.label, e.protocol].filter(Boolean).join(' · ') || undefined;
    b.connector({ ref: from }, { ref: to }, { label, dashed: e.dashed, routing: 'elbow', width: b.u(2.5) });
  });
  y += totalH + b.u(40);
  return takeaways(b, y, limit, 'How it works');
}

// ---------- Interview Q&A ----------
function interviewQA(b: Builder, limit: number): number {
  const { content, width, pad } = b.ctx;
  const t = b.t;
  let y = header(b, { pill: 'Interview Question' });
  const q = content.interviewQuestions?.[0];
  if (!q) return y;
  const W = width - pad * 2;
  const ip = b.u(30);
  // Question card
  const qs = b.fs(30), badge = b.fs(64);
  const qh = Math.max(badge, b.measure(q.question, W - ip * 2 - badge - b.u(20), qs, 700, 1.3)) + ip * 2;
  b.card(pad, y, W, qh, { fill: t.heading, stroke: t.heading, name: 'Question' });
  b.rect(pad + ip, y + ip, badge, badge, { fill: t.accents[0], radius: b.u(14), name: 'Q badge' });
  b.text('Q', pad + ip, y + ip, badge, { h: badge, fontSize: badge * 0.5, fontWeight: 800, color: t.onAccent, onFill: true, align: 'center', vAlign: 'middle', lineHeight: 1 });
  b.text(q.question, pad + ip + badge + b.u(20), y + ip, W - ip * 2 - badge - b.u(20), { h: Math.max(badge, qh - ip * 2), vAlign: 'middle', fontSize: qs, fontWeight: 700, color: t.mode === 'dark' ? t.background : '#FFFFFF', lineHeight: 1.3 });
  y += qh + b.u(22);
  // Short answer
  const as = b.fs(23), lbl = b.fs(17);
  const sah = ip + lbl * 1.3 + b.u(10) + b.measure(q.shortAnswer, W - ip * 2, as, 400, 1.45) + ip;
  b.card(pad, y, W, sah, { fill: tint(t.accents[0], t.mode === 'dark' ? 0.14 : 0.06), stroke: tint(t.accents[0], 0.4), name: 'Short answer' });
  b.text('Short answer', pad + ip, y + ip, W, { fontSize: lbl, fontWeight: 800, color: t.accents[0], uppercase: true, letterSpacing: 1.5 });
  b.text(q.shortAnswer, pad + ip, y + ip + lbl * 1.3 + b.u(10), W - ip * 2, { fontSize: as, color: t.text, lineHeight: 1.45 });
  y += sah + b.u(22);
  if (q.detailedAnswer && b.ctx.extras) {
    const ds = b.fs(20);
    const dh = ip + lbl * 1.3 + b.u(10) + b.measure(q.detailedAnswer, W - ip * 2, ds, 400, 1.45) + ip;
    if (y + dh >= limit) b.ctx.dropped = true;
    else {
      b.card(pad, y, W, dh, { name: 'Detailed answer' });
      b.text('Explain it', pad + ip, y + ip, W, { fontSize: lbl, fontWeight: 800, color: t.accents[3], uppercase: true, letterSpacing: 1.5 });
      b.text(q.detailedAnswer, pad + ip, y + ip + lbl * 1.3 + b.u(10), W - ip * 2, { fontSize: ds, color: t.text, lineHeight: 1.45 });
      y += dh + b.u(22);
    }
  }
  const lists: Array<{ title: string; items: string[]; color: string; marker: 'dot' | 'x' }> = [];
  if (q.followUps?.length) lists.push({ title: 'Follow-up questions', items: q.followUps.slice(0, 4), color: t.accents[2], marker: 'dot' });
  if (q.commonMistakes?.length) lists.push({ title: 'Common mistakes', items: q.commonMistakes.slice(0, 4), color: t.negative, marker: 'x' });
  if (lists.length) {
    const gap = b.u(22);
    const cw = (W - gap * (lists.length - 1)) / lists.length;
    const fs = b.fs(19);
    const hs = lists.map((l) => ip + lbl * 1.3 + b.u(12) + b.bulletsHeight(l.items, cw - ip * 2, fs) + ip);
    const h = Math.max(...hs);
    lists.forEach((l, i) => {
      const x = pad + i * (cw + gap);
      b.card(x, y, cw, h, { name: l.title });
      b.text(l.title, x + ip, y + ip, cw - ip * 2, { fontSize: lbl, fontWeight: 800, color: l.color, uppercase: true, letterSpacing: 1.5 });
      b.bullets(l.items, x + ip, y + ip + lbl * 1.3 + b.u(12), cw - ip * 2, { fontSize: fs, marker: l.marker, markerColor: l.color });
    });
    y += h + b.u(22);
  }
  return y - b.u(22);
}

// ---------- Step process ----------
function steps(b: Builder, limit: number): number {
  const { content, width, pad } = b.ctx;
  const t = b.t;
  let y = header(b);
  const st = (content.steps ?? []).slice(0, 8);
  if (!st.length) return y;
  const W = width - pad * 2;
  const badge = b.fs(54);
  const gx = b.u(24);
  const cardX = pad + badge + gx;
  const cw = W - badge - gx;
  const ip = b.u(22);
  const tFs = b.fs(24), dFs = b.fs(19);
  const gap = b.u(18);
  const hs = st.map((s) => ip + b.measure(s.title, cw - ip * 2, tFs, 800, 1.25) + (s.description ? b.u(6) + b.measure(s.description, cw - ip * 2, dFs, 400, 1.4) : 0) + ip);
  const single = hs.reduce((a, h) => a + Math.max(h, badge) + gap, 0);
  if (y + single > limit && st.length >= 4) {
    // Two-column grid with the step number inside each card.
    const cols = 2, cg = b.u(22);
    const gw = (W - cg) / cols;
    const nb = b.fs(44);
    const inner = gw - ip * 2;
    const gh = st.map((s) => ip + nb + b.u(12) + b.measure(s.title, inner, tFs, 800, 1.25) + (s.description ? b.u(6) + b.measure(s.description, inner, dFs, 400, 1.4) : 0) + ip);
    for (let i = 0; i < st.length; i += cols) {
      const rh = Math.max(...gh.slice(i, i + cols));
      st.slice(i, i + cols).forEach((s, j) => {
        const x = pad + j * (gw + cg);
        const color = t.accents[(i + j) % 4];
        b.card(x, y, gw, rh, { name: `Step ${i + j + 1}` });
        b.numberBadge(i + j + 1, x + ip, y + ip, nb, color);
        const tt = b.text(s.title, x + ip, y + ip + nb + b.u(12), inner, { fontSize: tFs, fontWeight: 800, color: t.heading, lineHeight: 1.25 });
        if (s.description) b.text(s.description, x + ip, y + ip + nb + b.u(12) + tt.h + b.u(6), inner, { fontSize: dFs, color: t.text, lineHeight: 1.4 });
      });
      y += rh + cg;
    }
    return takeaways(b, y + b.u(10), limit);
  }
  const startY = y;
  const centers: number[] = [];
  st.forEach((s, i) => {
    const h = Math.max(hs[i], badge);
    centers.push(y + badge / 2);
    y += h + gap;
  });
  // vertical guide behind badges
  if (st.length > 1) b.rect(pad + badge / 2 - b.u(2), centers[0], b.u(4), centers[centers.length - 1] - centers[0], { fill: tint(t.accents[0], 0.35), name: 'Timeline' });
  y = startY;
  st.forEach((s, i) => {
    const color = t.accents[i % 4];
    const h = Math.max(hs[i], badge);
    b.numberBadge(i + 1, pad, y, badge, color);
    b.card(cardX, y, cw, h, { name: `Step ${i + 1}` });
    const tt = b.text(s.title, cardX + ip, y + ip, cw - ip * 2, { fontSize: tFs, fontWeight: 800, color: t.heading, lineHeight: 1.25 });
    if (s.description) b.text(s.description, cardX + ip, y + ip + tt.h + b.u(6), cw - ip * 2, { fontSize: dFs, color: t.text, lineHeight: 1.4 });
    y += h + gap;
  });
  return takeaways(b, y + b.u(10), limit);
}

// ---------- Dos and don'ts ----------
function dosDonts(b: Builder, limit: number): number {
  const { content, width, height, pad } = b.ctx;
  const t = b.t;
  let y = header(b);
  const panels = [
    content.dos?.length ? { title: 'Do', items: content.dos, color: t.positive, marker: 'check' as const, icon: 'circle-check' } : null,
    content.donts?.length ? { title: 'Avoid', items: content.donts, color: t.negative, marker: 'x' as const, icon: 'circle-x' } : null,
  ].filter(Boolean) as Array<{ title: string; items: string[]; color: string; marker: 'check' | 'x'; icon: string }>;
  if (!panels.length) return y;
  const side = width > height * 1.1 && panels.length === 2;
  const W = width - pad * 2;
  const gap = b.u(24);
  const cw = side ? (W - gap) / 2 : W;
  const ip = b.u(28);
  const fs = b.fs(22), hfs = b.fs(28);
  const hs = panels.map((p) => ip + hfs * 1.3 + b.u(18) + b.bulletsHeight(p.items, cw - ip * 2, fs) + ip);
  panels.forEach((p, i) => {
    const x = side ? pad + i * (cw + gap) : pad;
    const h = side ? Math.max(...hs) : hs[i];
    b.card(x, y, cw, h, { fill: tint(p.color, t.mode === 'dark' ? 0.12 : 0.06), stroke: tint(p.color, 0.45), name: p.title });
    b.icon(p.icon, x + ip, y + ip, hfs * 1.2, p.color, 2.4);
    b.text(p.title, x + ip + hfs * 1.6, y + ip, cw - ip * 2, { fontSize: hfs, fontWeight: 800, color: p.color, lineHeight: 1.3 });
    b.bullets(p.items, x + ip, y + ip + hfs * 1.3 + b.u(18), cw - ip * 2, { fontSize: fs, marker: p.marker, markerColor: p.color });
    if (!side) y += h + gap;
  });
  if (side) y += Math.max(...hs) + gap;
  return takeaways(b, y + b.u(6), limit);
}

// ---------- Myth vs fact ----------
function mythFact(b: Builder, limit: number): number {
  const { content, width, pad } = b.ctx;
  const t = b.t;
  let y = header(b);
  const pairs = (content.mythsFacts ?? []).slice(0, 5);
  if (!pairs.length) return y;
  const W = width - pad * 2;
  const ip = b.u(22);
  const arrowW = b.u(56);
  const cw = (W - arrowW) / 2;
  const fs = b.fs(21), lfs = b.fs(16.5);
  const gap = b.u(20);
  pairs.forEach((p, i) => {
    const h = ip + lfs * 2 + b.u(12) + Math.max(b.measure(p.myth, cw - ip * 2, fs, 400, 1.4), b.measure(p.fact, cw - ip * 2, fs, 400, 1.4)) + ip;
    b.card(pad, y, cw, h, { fill: tint(t.negative, t.mode === 'dark' ? 0.12 : 0.05), stroke: tint(t.negative, 0.4), name: `Myth ${i + 1}` });
    b.pill('Myth', pad + ip, y + ip, t.negative, lfs);
    b.text(p.myth, pad + ip, y + ip + lfs * 2 + b.u(12), cw - ip * 2, { fontSize: fs, color: t.text, lineHeight: 1.4, italic: true });
    const fx = pad + cw + arrowW;
    b.card(fx, y, cw, h, { fill: tint(t.positive, t.mode === 'dark' ? 0.12 : 0.05), stroke: tint(t.positive, 0.4), name: `Fact ${i + 1}` });
    b.pill('Fact', fx + ip, y + ip, t.positive, lfs);
    b.text(p.fact, fx + ip, y + ip + lfs * 2 + b.u(12), cw - ip * 2, { fontSize: fs, color: t.heading, lineHeight: 1.4, fontWeight: 500 });
    b.connector({ x: pad + cw + b.u(8), y: y + h / 2 }, { x: fx - b.u(6), y: y + h / 2 }, { width: b.u(3) });
    y += h + gap;
  });
  return takeaways(b, y + b.u(6), limit);
}

// ---------- Code explainer ----------
function codeExplainer(b: Builder, limit: number): number {
  const { content, width, pad } = b.ctx;
  const t = b.t;
  let y = header(b);
  const snip = content.codeSnippets?.[0];
  if (!snip) return y;
  const W = width - pad * 2;
  const ip = b.u(30);
  const cfs = b.fs(20);
  const bar = b.u(54);
  const codeEl = { id: b.id('code'), type: 'code' as const, code: snip.code, language: snip.language, x: pad + ip, y: y + bar + b.u(8), w: W - ip * 2, h: 0, fontSize: cfs, lineHeight: 1.55, palette: t.code, name: 'Code' };
  const lines = snip.code.replace(/\t/g, '  ').split('\n');
  const charsPerLine = Math.floor(codeEl.w / (0.6 * cfs));
  const nLines = lines.reduce((a, l) => a + Math.max(1, Math.ceil(l.length / charsPerLine)), 0);
  codeEl.h = Math.ceil(nLines * cfs * 1.55);
  const h = bar + b.u(8) + codeEl.h + ip;
  b.rect(pad, y, W, h, { fill: t.codeBg, radius: b.u(Math.max(10, t.radius)), name: 'Code window' });
  ['#FF5F57', '#FEBC2E', '#28C840'].forEach((c, i) => b.rect(pad + ip + i * b.u(26), y + b.u(20), b.u(14), b.u(14), { shape: 'ellipse', fill: c, name: 'Window dot' }));
  b.text(snip.language, pad + W - ip - b.u(300), y + b.u(14), b.u(300), { fontSize: Math.max(b.fs(16), b.u(16)), fontFamily: 'mono', color: t.code.text, align: 'right', opacity: 0.8 });
  b.elements.push(codeEl);
  y += h + b.u(14);
  if (snip.caption) { const c = b.text(snip.caption, pad, y, W, { fontSize: b.fs(18), color: t.muted, italic: true, align: 'center' }); y += c.h; }
  y += b.u(26);
  const points = (content.sections ?? []).map((s) => (s.body ? `${s.heading}: ${s.body}` : s.heading)).slice(0, 4);
  if (points.length) {
    const fs = b.fs(21);
    const bh = b.bulletsHeight(points, W - ip * 2, fs);
    const ch = ip + bh + ip;
    if (y + ch > limit) b.ctx.dropped = true;
    else {
      b.card(pad, y, W, ch, { name: 'Explanation' });
      b.bullets(points, pad + ip, y + ip, W - ip * 2, { fontSize: fs, marker: 'number', markerColor: t.accents[0] });
      y += ch + b.u(24);
    }
  }
  return takeaways(b, y, limit);
}

export const TEMPLATE_DEFS: TemplateDef[] = [
  { id: 'comparison-2col', name: 'Two-column comparison', group: 'comparison', description: 'Side-by-side comparison of two technologies with a VS badge and a rule of thumb.', contentTypes: ['comparison', 'infographic', 'poster'], requires: ['comparison'], styles: ['cards', 'bold'], build: (b, l) => columns(b, l, 2) },
  { id: 'comparison-3col', name: 'Three/four-column comparison', group: 'comparison', description: 'Color-coded column cards for comparing three or four options.', contentTypes: ['comparison', 'stack-overview'], requires: ['comparison'], styles: ['cards'], build: (b, l) => columns(b, l, 4) },
  { id: 'feature-matrix', name: 'Feature comparison matrix', group: 'comparison', description: 'Criteria-by-option table for detailed trade-off analysis.', contentTypes: ['comparison', 'decision-tree'], requires: ['comparison'], styles: ['table', 'dense'], build: matrix },
  { id: 'concept-breakdown', name: 'Concept breakdown', group: 'learning', description: 'A concept explained through icon cards with explanations and key takeaways.', contentTypes: ['infographic', 'poster', 'design-patterns', 'glossary', 'case-study'], requires: ['sections'], styles: ['cards', 'grid'], build: concepts },
  { id: 'cheat-sheet', name: 'Technical cheat sheet', group: 'learning', description: 'Dense, categorized reference of commands or concepts in a masonry layout.', contentTypes: ['cheat-sheet', 'glossary'], requires: ['cheatSheet'], styles: ['dense', 'reference'], build: cheatSheet },
  { id: 'architecture-flow', name: 'Architecture diagram', group: 'architecture', description: 'Auto-laid-out component diagram with typed icons, groups and labelled connections.', contentTypes: ['architecture', 'workflow', 'stack-overview', 'case-study'], requires: ['diagram'], styles: ['diagram'], maxScale: 1, build: architecture },
  { id: 'interview-qa', name: 'Interview question and answer', group: 'learning', description: 'Question, short answer, deeper explanation, follow-ups and common mistakes.', contentTypes: ['interview-qa', 'flashcard'], requires: ['interviewQuestions'], styles: ['cards', 'bold'], build: interviewQA },
  { id: 'step-process', name: 'Step-by-step process', group: 'roadmap', description: 'Numbered vertical timeline for tutorials, workflows and roadmaps.', contentTypes: ['tutorial', 'roadmap', 'workflow', 'algorithm', 'checklist'], requires: ['steps'], styles: ['timeline'], build: steps },
  { id: 'dos-donts', name: 'Best practices vs mistakes', group: 'learning', description: 'Do / Avoid panels for best practices and common mistakes.', contentTypes: ['best-practices', 'common-mistakes', 'coding-tips', 'checklist'], requires: ['dos', 'donts'], styles: ['cards'], build: dosDonts },
  { id: 'myth-fact', name: 'Myth versus fact', group: 'social', description: 'Myth and fact pairs with clear visual contrast.', contentTypes: ['myth-fact'], requires: ['mythsFacts'], styles: ['cards', 'bold'], build: mythFact },
  { id: 'code-explainer', name: 'Code snippet explanation', group: 'learning', description: 'Syntax-highlighted code window with numbered explanation points.', contentTypes: ['code-card', 'coding-tips', 'algorithm'], requires: ['codeSnippets'], styles: ['code', 'dark'], defaultTheme: 'premium-dark', build: codeExplainer },
];
