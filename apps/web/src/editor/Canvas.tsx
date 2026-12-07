import { useEffect, useMemo, useRef, useState } from 'react';
import { renderSceneToSvg, connectorPoints, textContentHeight, isBox, type Scene, type SceneElement, type TextElement } from '@studio/shared';
import { useEditor } from './store';
import { hitTest, boxAt, bounds, intersects, snapRect, type Pt, type Rect } from './geometry';

type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
type Drag =
  | { kind: 'move'; start: Pt; orig: Scene; ids: string[]; key: string; moved: boolean }
  | { kind: 'resize'; start: Pt; orig: Scene; id: string; handle: Handle; key: string }
  | { kind: 'endpoint'; id: string; which: 'from' | 'to'; key: string }
  | { kind: 'marquee'; start: Pt; cur: Pt; additive: boolean }
  | { kind: 'pan'; sx: number; sy: number; sl: number; st: number };

const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const CURSORS: Record<Handle, string> = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize' };
const MARGIN = 80;

function handlePos(r: Rect, h: Handle): Pt {
  const x = h.includes('w') ? r.x : h.includes('e') ? r.x + r.w : r.x + r.w / 2;
  const y = h.includes('n') ? r.y : h.includes('s') ? r.y + r.h : r.y + r.h / 2;
  return { x, y };
}

export function Canvas({ zoom, onZoom, viewportRef }: { zoom: number; onZoom: (z: number) => void; viewportRef: React.RefObject<HTMLDivElement> }) {
  const scene = useEditor((s) => s.scene)!;
  const selected = useEditor((s) => s.selected);
  const editingText = useEditor((s) => s.editingText);
  const { update, select, setEditingText } = useEditor.getState();
  const overlay = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const [guides, setGuides] = useState<Array<{ axis: 'x' | 'y'; pos: number }>>([]);
  const [marquee, setMarquee] = useState<Rect | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const space = useRef(false);

  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.code === 'Space' && !(e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')) { space.current = true; } };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') space.current = false; };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  // While editing text inline, hide the rendered copy so the textarea is the only visible text.
  const renderScene = useMemo(() => (editingText ? { ...scene, elements: scene.elements.map((e) => (e.id === editingText ? { ...e, opacity: 0 } : e)) } : scene), [scene, editingText]);
  const svg = useMemo(() => renderSceneToSvg(renderScene).replace(/^<svg /, '<svg style="width:100%;height:100%;display:block" '), [renderScene]);

  const toScene = (e: { clientX: number; clientY: number }): Pt => {
    const r = overlay.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / zoom, y: (e.clientY - r.top) / zoom };
  };
  const tol = 8 / zoom;
  const single = selected.length === 1 ? scene.elements.find((e) => e.id === selected[0]) : undefined;

  function onPointerDown(e: React.PointerEvent) {
    if (e.button === 1 || space.current) {
      const vp = viewportRef.current!;
      drag.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, sl: vp.scrollLeft, st: vp.scrollTop };
      overlay.current!.setPointerCapture(e.pointerId);
      return;
    }
    if (e.button !== 0) return;
    if (editingText) setEditingText(null);
    const p = toScene(e);
    const target = (e.target as Element).getAttribute('data-handle');
    const key = `drag:${Date.now()}`;
    if (target && single) {
      overlay.current!.setPointerCapture(e.pointerId);
      if (target === 'from' || target === 'to') drag.current = { kind: 'endpoint', id: single.id, which: target, key };
      else drag.current = { kind: 'resize', start: p, orig: scene, id: single.id, handle: target as Handle, key };
      return;
    }
    const hit = hitTest(scene, p, tol);
    if (!hit) {
      drag.current = { kind: 'marquee', start: p, cur: p, additive: e.shiftKey };
      if (!e.shiftKey) select([]);
      overlay.current!.setPointerCapture(e.pointerId);
      return;
    }
    let ids = selected;
    if (e.shiftKey) ids = selected.includes(hit.id) ? selected.filter((i) => i !== hit.id) : [...selected, hit.id];
    else if (!selected.includes(hit.id)) ids = [hit.id];
    select(ids);
    if (ids.includes(hit.id)) {
      drag.current = { kind: 'move', start: p, orig: scene, ids, key, moved: false };
      overlay.current!.setPointerCapture(e.pointerId);
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    const p = toScene(e);
    if (!d) { const h = hitTest(scene, p, tol); setHover(h?.id ?? null); return; }
    if (d.kind === 'pan') {
      const vp = viewportRef.current!;
      vp.scrollLeft = d.sl - (e.clientX - d.sx); vp.scrollTop = d.st - (e.clientY - d.sy);
      return;
    }
    if (d.kind === 'marquee') { d.cur = p; setMarquee({ x: Math.min(d.start.x, p.x), y: Math.min(d.start.y, p.y), w: Math.abs(p.x - d.start.x), h: Math.abs(p.y - d.start.y) }); return; }
    if (d.kind === 'move') {
      let dx = p.x - d.start.x, dy = p.y - d.start.y;
      if (!d.moved && Math.hypot(dx, dy) * zoom < 3) return;
      d.moved = true;
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const movable = new Set(d.ids.filter((id) => { const el = d.orig.elements.find((x) => x.id === id); return el && !el.locked; }));
      const b = bounds(d.orig, [...movable]);
      if (b && !e.altKey) {
        const sn = snapRect(d.orig, { ...b, x: b.x + dx, y: b.y + dy }, movable, 6 / zoom);
        dx += sn.dx; dy += sn.dy; setGuides(sn.guides);
      }
      update((draft) => {
        draft.elements.forEach((el, i) => {
          if (!movable.has(el.id)) return;
          const o = d.orig.elements[i];
          if (isBox(el) && isBox(o)) { el.x = Math.round(o.x + dx); el.y = Math.round(o.y + dy); }
          else if (el.type === 'connector' && o.type === 'connector') {
            if ('x' in o.from) el.from = { x: Math.round(o.from.x + dx), y: Math.round(o.from.y + dy) };
            if ('x' in o.to) el.to = { x: Math.round(o.to.x + dx), y: Math.round(o.to.y + dy) };
          }
        });
      }, d.key);
      return;
    }
    if (d.kind === 'resize') {
      const o = d.orig.elements.find((x) => x.id === d.id);
      if (!o || !isBox(o) || o.locked) return;
      const dx = p.x - d.start.x, dy = p.y - d.start.y;
      let { x, y, w, h } = o;
      if (d.handle.includes('e')) w = o.w + dx;
      if (d.handle.includes('s')) h = o.h + dy;
      if (d.handle.includes('w')) { w = o.w - dx; x = o.x + dx; }
      if (d.handle.includes('n')) { h = o.h - dy; y = o.y + dy; }
      const keepRatio = e.shiftKey !== (o.type === 'icon' || o.type === 'image');
      if (keepRatio && d.handle.length === 2 && o.w && o.h) {
        const ratio = o.w / o.h;
        if (w / h > ratio) w = h * ratio; else h = w / ratio;
        if (d.handle.includes('w')) x = o.x + o.w - w;
        if (d.handle.includes('n')) y = o.y + o.h - h;
      }
      w = Math.max(4, w); h = Math.max(4, h);
      update((draft) => { const el = draft.elements.find((x2) => x2.id === d.id); if (el && isBox(el)) { el.x = Math.round(x); el.y = Math.round(y); el.w = Math.round(w); el.h = Math.round(h); } }, d.key);
      return;
    }
    if (d.kind === 'endpoint') {
      const conn = scene.elements.find((x) => x.id === d.id);
      if (!conn || conn.type !== 'connector') return;
      const other = conn[d.which === 'from' ? 'to' : 'from'];
      const box = boxAt(scene, p, new Set('ref' in other ? [other.ref] : []));
      setDropTarget(box?.id ?? null);
      update((draft) => { const c = draft.elements.find((x) => x.id === d.id); if (c?.type === 'connector') c[d.which] = { x: Math.round(p.x), y: Math.round(p.y) }; }, d.key);
    }
  }

  function onPointerUp(e: React.PointerEvent) {
    const d = drag.current;
    drag.current = null;
    setGuides([]);
    if (!d) return;
    if (d.kind === 'marquee') {
      setMarquee(null);
      const r = { x: Math.min(d.start.x, d.cur.x), y: Math.min(d.start.y, d.cur.y), w: Math.abs(d.cur.x - d.start.x), h: Math.abs(d.cur.y - d.start.y) };
      if (r.w * zoom < 4 && r.h * zoom < 4) return;
      const ids = scene.elements.filter((el) => {
        if (el.hidden) return false;
        const b = bounds(scene, [el.id]);
        // Ignore full-canvas backgrounds so a marquee does not grab them.
        return b && intersects(r, b) && !(b.w >= scene.width * 0.95 && b.h >= scene.height * 0.95);
      }).map((el) => el.id);
      select(d.additive ? [...new Set([...useEditor.getState().selected, ...ids])] : ids);
    }
    if (d.kind === 'endpoint') {
      const p = toScene(e);
      const target = dropTarget;
      setDropTarget(null);
      update((draft) => { const c = draft.elements.find((x) => x.id === d.id); if (c?.type === 'connector') c[d.which] = target ? { ref: target } : { x: Math.round(p.x), y: Math.round(p.y) }; }, d.key);
    }
  }

  function onDoubleClick(e: React.MouseEvent) {
    const hit = hitTest(scene, toScene(e), tol);
    if (hit?.type === 'text' && !hit.locked) { select([hit.id]); setEditingText(hit.id); }
  }

  function onWheel(e: React.WheelEvent) {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    onZoom(Math.min(4, Math.max(0.1, zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1))));
  }

  const selBoxes = selected.map((id) => scene.elements.find((e) => e.id === id)).filter((e): e is SceneElement => !!e);
  const editing = editingText ? (scene.elements.find((e) => e.id === editingText) as TextElement | undefined) : undefined;
  const sw = 1.5 / zoom;
  const hs = 9 / zoom;

  return (
    <div className="relative" style={{ width: scene.width * zoom + MARGIN * 2, height: scene.height * zoom + MARGIN * 2 }} onWheel={onWheel}>
      <div className="absolute shadow-2xl ring-1 ring-black/5" style={{ left: MARGIN, top: MARGIN, width: scene.width * zoom, height: scene.height * zoom }}>
        <div className="absolute inset-0" dangerouslySetInnerHTML={{ __html: svg }} />
        <svg
          ref={overlay} className="absolute inset-0 h-full w-full touch-none select-none" viewBox={`0 0 ${scene.width} ${scene.height}`}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerLeave={() => setHover(null)} onDoubleClick={onDoubleClick}
          style={{ cursor: space.current ? 'grab' : hover ? 'move' : 'default' }} role="application" aria-label="Design canvas"
        >
          {hover && !selected.includes(hover) && (() => { const b = bounds(scene, [hover]); return b && <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="none" stroke="#3B82F6" strokeOpacity={0.5} strokeWidth={sw} pointerEvents="none" />; })()}
          {selBoxes.map((el) => {
            const b = bounds(scene, [el.id]);
            if (!b) return null;
            if (el.type === 'connector') {
              const pts = connectorPoints(el, scene.elements);
              return <polyline key={el.id} points={pts.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke="#3B82F6" strokeWidth={sw * 2} strokeOpacity={0.6} pointerEvents="none" />;
            }
            return <rect key={el.id} x={b.x} y={b.y} width={b.w} height={b.h} fill="none" stroke={el.locked ? '#94A3B8' : '#3B82F6'} strokeWidth={sw} strokeDasharray={el.locked ? `${4 / zoom}` : undefined} pointerEvents="none" />;
          })}
          {selBoxes.length > 1 && (() => { const b = bounds(scene, selected); return b && <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="none" stroke="#3B82F6" strokeWidth={sw} strokeDasharray={`${6 / zoom} ${4 / zoom}`} pointerEvents="none" />; })()}
          {single && isBox(single) && !single.locked && !editing && HANDLES.map((h) => {
            const q = handlePos(single, h);
            return <rect key={h} data-handle={h} x={q.x - hs / 2} y={q.y - hs / 2} width={hs} height={hs} rx={2 / zoom} fill="#FFFFFF" stroke="#3B82F6" strokeWidth={sw} style={{ cursor: CURSORS[h] }} />;
          })}
          {single?.type === 'connector' && !single.locked && (() => {
            const pts = connectorPoints(single, scene.elements);
            return (['from', 'to'] as const).map((w) => { const q = w === 'from' ? pts[0] : pts[pts.length - 1]; return <circle key={w} data-handle={w} cx={q.x} cy={q.y} r={7 / zoom} fill={'ref' in single[w] ? '#3B82F6' : '#FFFFFF'} stroke="#3B82F6" strokeWidth={sw} style={{ cursor: 'crosshair' }} />; });
          })()}
          {dropTarget && (() => { const b = bounds(scene, [dropTarget]); return b && <rect x={b.x - 4 / zoom} y={b.y - 4 / zoom} width={b.w + 8 / zoom} height={b.h + 8 / zoom} fill="#3B82F6" fillOpacity={0.08} stroke="#3B82F6" strokeWidth={sw * 2} pointerEvents="none" />; })()}
          {guides.map((g, i) => g.axis === 'x'
            ? <line key={i} x1={g.pos} x2={g.pos} y1={0} y2={scene.height} stroke="#F43F5E" strokeWidth={sw} pointerEvents="none" />
            : <line key={i} y1={g.pos} y2={g.pos} x1={0} x2={scene.width} stroke="#F43F5E" strokeWidth={sw} pointerEvents="none" />)}
          {marquee && <rect x={marquee.x} y={marquee.y} width={marquee.w} height={marquee.h} fill="#3B82F6" fillOpacity={0.08} stroke="#3B82F6" strokeWidth={sw} pointerEvents="none" />}
        </svg>
        {editing && (
          <textarea
            autoFocus aria-label="Edit text" value={editing.text} spellCheck
            onChange={(e) => update((d) => { const t = d.elements.find((x) => x.id === editing.id); if (t?.type === 'text') { t.text = e.target.value; t.h = Math.max(t.h, Math.ceil(textContentHeight(t))); } }, `text:${editing.id}`)}
            onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setEditingText(null); } e.stopPropagation(); }}
            onBlur={() => setEditingText(null)}
            className="absolute resize-none overflow-hidden border-0 bg-transparent p-0 outline outline-2 outline-blue-500"
            style={{
              left: editing.x * zoom, top: editing.y * zoom, width: editing.w * zoom, minHeight: editing.h * zoom,
              fontSize: editing.fontSize * zoom, fontWeight: editing.fontWeight, lineHeight: editing.lineHeight ?? 1.3, color: editing.color,
              fontFamily: editing.fontFamily === 'mono' ? "'JetBrains Mono', monospace" : 'Inter, sans-serif', textAlign: editing.align ?? 'left',
              textTransform: editing.uppercase ? 'uppercase' : undefined, letterSpacing: editing.letterSpacing ? editing.letterSpacing * zoom : undefined, fontStyle: editing.italic ? 'italic' : undefined,
            }}
          />
        )}
      </div>
    </div>
  );
}
