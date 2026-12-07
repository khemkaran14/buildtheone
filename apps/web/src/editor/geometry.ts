import { connectorPoints, isBox, type Scene, type SceneElement, type BoxElement } from '@studio/shared';

export type Pt = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Topmost visible element under a point. Connectors are hit within `tol` scene units. */
export function hitTest(scene: Scene, p: Pt, tol: number): SceneElement | null {
  for (let i = scene.elements.length - 1; i >= 0; i--) {
    const e = scene.elements[i];
    if (e.hidden) continue;
    if (e.type === 'connector') {
      const pts = connectorPoints(e, scene.elements);
      for (let j = 0; j < pts.length - 1; j++) if (distToSegment(p, pts[j], pts[j + 1]) <= tol + (e.width ?? 3) / 2) return e;
      continue;
    }
    if (p.x >= e.x && p.x <= e.x + e.w && p.y >= e.y && p.y <= e.y + e.h) return e;
  }
  return null;
}

/** Topmost box element under a point (used to attach connector endpoints). */
export function boxAt(scene: Scene, p: Pt, exclude: Set<string>): BoxElement | null {
  for (let i = scene.elements.length - 1; i >= 0; i--) {
    const e = scene.elements[i];
    if (!isBox(e) || e.hidden || exclude.has(e.id)) continue;
    if (e.type === 'text' && e.w * e.h < 2000) continue;
    if (p.x >= e.x && p.x <= e.x + e.w && p.y >= e.y && p.y <= e.y + e.h) return e;
  }
  return null;
}

export function bounds(scene: Scene, ids: string[]): Rect | null {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const e of scene.elements) {
    if (!ids.includes(e.id)) continue;
    const pts = e.type === 'connector' ? connectorPoints(e, scene.elements) : [{ x: e.x, y: e.y }, { x: e.x + e.w, y: e.y + e.h }];
    for (const p of pts) { x1 = Math.min(x1, p.x); y1 = Math.min(y1, p.y); x2 = Math.max(x2, p.x); y2 = Math.max(y2, p.y); }
  }
  return x1 === Infinity ? null : { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

export const intersects = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export interface SnapResult { dx: number; dy: number; guides: Array<{ axis: 'x' | 'y'; pos: number }> }

/** Snaps a moving rectangle's edges/centre to the canvas and other elements' edges/centres. */
export function snapRect(scene: Scene, r: Rect, ignore: Set<string>, tol: number): SnapResult {
  const xs = [0, scene.width / 2, scene.width], ys = [0, scene.height / 2, scene.height];
  for (const e of scene.elements) {
    if (!isBox(e) || e.hidden || ignore.has(e.id)) continue;
    if (e.w > scene.width * 0.95 && e.h > scene.height * 0.95) continue; // full-bleed backgrounds
    xs.push(e.x, e.x + e.w / 2, e.x + e.w); ys.push(e.y, e.y + e.h / 2, e.y + e.h);
  }
  const best = (cands: number[], vals: number[]) => {
    let d = Infinity, pos = 0;
    for (const v of vals) for (const c of cands) { const dd = c - v; if (Math.abs(dd) < Math.abs(d)) { d = dd; pos = c; } }
    return Math.abs(d) <= tol ? { d, pos } : null;
  };
  const bx = best(xs, [r.x, r.x + r.w / 2, r.x + r.w]);
  const by = best(ys, [r.y, r.y + r.h / 2, r.y + r.h]);
  const guides: SnapResult['guides'] = [];
  if (bx) guides.push({ axis: 'x', pos: bx.pos });
  if (by) guides.push({ axis: 'y', pos: by.pos });
  return { dx: bx?.d ?? 0, dy: by?.d ?? 0, guides };
}
