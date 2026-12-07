import { AlignLeft, AlignCenter, AlignRight, AlignStartVertical, AlignCenterVertical, AlignEndVertical, AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal, AlignHorizontalDistributeCenter, AlignVerticalDistributeCenter, Lock, Unlock, Trash2, Copy, ArrowUpToLine, ArrowDownToLine, ArrowUp, ArrowDown } from 'lucide-react';
import { ICON_IDS, isBox, type SceneElement, type Scene, type BoxElement } from '@studio/shared';
import { useEditor } from './store';
import { bounds } from './geometry';
import { ColorInput, NumInput, Section, Seg } from './controls';
import { Button, Select, Textarea, Input, Switch, Tip } from '@/components/ui';

type Patch = (el: SceneElement) => void;

export function PropertiesPanel() {
  const scene = useEditor((s) => s.scene)!;
  const selected = useEditor((s) => s.selected);
  const { update, deleteSelected, duplicateSelected, reorder } = useEditor.getState();
  const els = selected.map((id) => scene.elements.find((e) => e.id === id)).filter((e): e is SceneElement => !!e);
  const patch = (fn: Patch, key: string) => update((d) => { d.elements.forEach((e) => { if (selected.includes(e.id)) fn(e); }); }, `${key}:${selected.join(',')}`);

  if (!els.length) return <CanvasProps scene={scene} />;
  const el = els[0];
  const multi = els.length > 1;
  const allLocked = els.every((e) => e.locked);

  return (
    <div>
      <div className="flex items-center gap-1 border-b border-line px-3 py-2">
        <span className="mr-auto truncate text-xs font-semibold">{multi ? `${els.length} elements` : el.name ?? el.type}</span>
        <Tip label="Bring to front"><Button size="iconSm" variant="ghost" aria-label="Bring to front" onClick={() => reorder('top')}><ArrowUpToLine className="h-3.5 w-3.5" /></Button></Tip>
        <Tip label="Forward"><Button size="iconSm" variant="ghost" aria-label="Bring forward" onClick={() => reorder('up')}><ArrowUp className="h-3.5 w-3.5" /></Button></Tip>
        <Tip label="Backward"><Button size="iconSm" variant="ghost" aria-label="Send backward" onClick={() => reorder('down')}><ArrowDown className="h-3.5 w-3.5" /></Button></Tip>
        <Tip label="Send to back"><Button size="iconSm" variant="ghost" aria-label="Send to back" onClick={() => reorder('bottom')}><ArrowDownToLine className="h-3.5 w-3.5" /></Button></Tip>
        <Tip label={allLocked ? 'Unlock' : 'Lock'}><Button size="iconSm" variant="ghost" aria-label={allLocked ? 'Unlock' : 'Lock'} onClick={() => patch((e) => { e.locked = !allLocked; }, 'lock')}>{allLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}</Button></Tip>
        <Tip label="Duplicate (Ctrl+D)"><Button size="iconSm" variant="ghost" aria-label="Duplicate" onClick={duplicateSelected}><Copy className="h-3.5 w-3.5" /></Button></Tip>
        <Tip label="Delete (Del)"><Button size="iconSm" variant="ghost" aria-label="Delete" onClick={deleteSelected}><Trash2 className="h-3.5 w-3.5 text-danger" /></Button></Tip>
      </div>
      {multi && <AlignTools scene={scene} ids={selected} />}
      {!multi && isBox(el) && (
        <Section title="Layout">
          <div className="grid grid-cols-2 gap-2">
            <NumInput label="X" value={el.x} onChange={(v) => patch((e) => { if (isBox(e)) e.x = v; }, 'x')} />
            <NumInput label="Y" value={el.y} onChange={(v) => patch((e) => { if (isBox(e)) e.y = v; }, 'y')} />
            <NumInput label="W" value={el.w} min={1} onChange={(v) => patch((e) => { if (isBox(e)) e.w = v; }, 'w')} />
            <NumInput label="H" value={el.h} min={1} onChange={(v) => patch((e) => { if (isBox(e)) e.h = v; }, 'h')} />
            <NumInput label="Rot" value={el.rotation ?? 0} min={-360} max={360} onChange={(v) => patch((e) => { if (isBox(e)) e.rotation = v || undefined; }, 'rot')} />
            <NumInput label="Op %" value={Math.round((el.opacity ?? 1) * 100)} min={0} max={100} onChange={(v) => patch((e) => { e.opacity = v >= 100 ? undefined : v / 100; }, 'op')} />
          </div>
        </Section>
      )}
      {!multi && <Section title="Name"><Input className="h-8 text-xs" value={el.name ?? ''} maxLength={80} placeholder={el.type} onChange={(e) => patch((x) => { x.name = e.target.value || undefined; }, 'name')} /></Section>}
      {el.type === 'text' && <TextProps el={el} multi={multi} patch={patch} />}
      {el.type === 'shape' && <ShapeProps el={el} patch={patch} />}
      {el.type === 'icon' && (
        <Section title="Icon">
          <Select className="h-8 text-xs" value={el.icon} onChange={(e) => patch((x) => { if (x.type === 'icon') x.icon = e.target.value; }, 'icon')}>{ICON_IDS.map((i) => <option key={i}>{i}</option>)}</Select>
          <ColorInput label="Color" value={el.color} onChange={(v) => v && patch((x) => { if (x.type === 'icon') x.color = v; }, 'icolor')} />
          <NumInput label="Stroke" value={el.strokeWidth ?? 2} min={0.5} max={4} step={0.25} onChange={(v) => patch((x) => { if (x.type === 'icon') x.strokeWidth = v; }, 'istroke')} />
        </Section>
      )}
      {el.type === 'code' && !multi && (
        <Section title="Code">
          <Input className="h-8 text-xs" value={el.language} maxLength={30} onChange={(e) => patch((x) => { if (x.type === 'code') x.language = e.target.value; }, 'lang')} aria-label="Language" />
          <Textarea className="h-48 font-mono text-[11px]" spellCheck={false} value={el.code} onChange={(e) => patch((x) => { if (x.type === 'code') x.code = e.target.value; }, 'code')} aria-label="Code" />
          <NumInput label="Size" value={el.fontSize} min={6} max={60} onChange={(v) => patch((x) => { if (x.type === 'code') x.fontSize = v; }, 'cfs')} />
        </Section>
      )}
      {el.type === 'image' && (
        <Section title="Image">
          <Seg label="Fit" value={el.fit ?? 'contain'} options={[{ v: 'contain', label: 'Contain' }, { v: 'cover', label: 'Cover' }]} onChange={(v) => patch((x) => { if (x.type === 'image') x.fit = v; }, 'fit')} />
          <NumInput label="Radius" value={el.radius ?? 0} min={0} onChange={(v) => patch((x) => { if (x.type === 'image') x.radius = v; }, 'irad')} />
        </Section>
      )}
      {el.type === 'connector' && (
        <Section title="Arrow">
          <ColorInput label="Color" value={el.color} onChange={(v) => v && patch((x) => { if (x.type === 'connector') x.color = v; }, 'ccolor')} />
          <NumInput label="Width" value={el.width ?? 3} min={0.5} max={20} step={0.5} onChange={(v) => patch((x) => { if (x.type === 'connector') x.width = v; }, 'cw')} />
          <Seg label="Routing" value={el.routing ?? 'straight'} options={[{ v: 'straight', label: 'Straight' }, { v: 'elbow', label: 'Elbow' }]} onChange={(v) => patch((x) => { if (x.type === 'connector') x.routing = v; }, 'route')} />
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
            <label className="flex items-center gap-2"><Switch checked={!!el.dashed} onCheckedChange={(v) => patch((x) => { if (x.type === 'connector') x.dashed = v; }, 'dash')} />Dashed</label>
            <label className="flex items-center gap-2"><Switch checked={el.arrowEnd !== false} onCheckedChange={(v) => patch((x) => { if (x.type === 'connector') x.arrowEnd = v; }, 'ae')} />End arrow</label>
            <label className="flex items-center gap-2"><Switch checked={!!el.arrowStart} onCheckedChange={(v) => patch((x) => { if (x.type === 'connector') x.arrowStart = v; }, 'as')} />Start arrow</label>
          </div>
          <Input className="h-8 text-xs" placeholder="Label (e.g. HTTPS)" maxLength={60} value={el.label ?? ''} onChange={(e) => patch((x) => { if (x.type === 'connector') x.label = e.target.value || undefined; }, 'clabel')} aria-label="Arrow label" />
          <p className="text-[11px] text-muted">Drag an endpoint onto a shape to attach it. Attached arrows follow when shapes move.</p>
        </Section>
      )}
    </div>
  );
}

function TextProps({ el, multi, patch }: { el: Extract<SceneElement, { type: 'text' }>; multi: boolean; patch: (fn: Patch, key: string) => void }) {
  const t = (fn: (x: Extract<SceneElement, { type: 'text' }>) => void, key: string) => patch((x) => { if (x.type === 'text') fn(x); }, key);
  return (
    <Section title="Text">
      {!multi && <Textarea className="min-h-[72px] text-xs" value={el.text} maxLength={4000} onChange={(e) => t((x) => { x.text = e.target.value; }, 'text')} aria-label="Text content" />}
      <div className="grid grid-cols-2 gap-2">
        <NumInput label="Size" value={el.fontSize} min={4} max={400} onChange={(v) => t((x) => { x.fontSize = v; }, 'fs')} />
        <NumInput label="Line" value={el.lineHeight ?? 1.3} min={0.8} max={3} step={0.05} onChange={(v) => t((x) => { x.lineHeight = v; }, 'lh')} />
        <Select className="h-8 text-xs" value={el.fontWeight} aria-label="Font weight" onChange={(e) => t((x) => { x.fontWeight = Number(e.target.value) as 400; }, 'fw')}>
          {[400, 500, 600, 700, 800].map((w) => <option key={w} value={w}>{({ 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extra bold' } as Record<number, string>)[w]}</option>)}
        </Select>
        <Select className="h-8 text-xs" value={el.fontFamily ?? 'sans'} aria-label="Font family" onChange={(e) => t((x) => { x.fontFamily = e.target.value as 'sans'; }, 'ff')}><option value="sans">Inter</option><option value="mono">JetBrains Mono</option></Select>
      </div>
      <Seg label="Alignment" value={el.align ?? 'left'} options={[{ v: 'left', label: <AlignLeft className="h-3.5 w-3.5" />, title: 'Left' }, { v: 'center', label: <AlignCenter className="h-3.5 w-3.5" />, title: 'Center' }, { v: 'right', label: <AlignRight className="h-3.5 w-3.5" />, title: 'Right' }]} onChange={(v) => t((x) => { x.align = v; }, 'align')} />
      <Seg label="Vertical alignment" value={el.vAlign ?? 'top'} options={[{ v: 'top', label: 'Top' }, { v: 'middle', label: 'Middle' }, { v: 'bottom', label: 'Bottom' }]} onChange={(v) => t((x) => { x.vAlign = v === 'top' ? undefined : v; }, 'valign')} />
      <ColorInput label="Color" value={el.color} onChange={(v) => v && t((x) => { x.color = v; }, 'color')} />
      <div className="flex gap-4 text-xs">
        <label className="flex items-center gap-2"><Switch checked={!!el.uppercase} onCheckedChange={(v) => t((x) => { x.uppercase = v || undefined; }, 'upper')} />Uppercase</label>
        <label className="flex items-center gap-2"><Switch checked={!!el.italic} onCheckedChange={(v) => t((x) => { x.italic = v || undefined; }, 'italic')} />Italic</label>
      </div>
      <NumInput label="Spacing" value={el.letterSpacing ?? 0} min={-5} max={20} step={0.5} onChange={(v) => t((x) => { x.letterSpacing = v || undefined; }, 'ls')} />
    </Section>
  );
}

function ShapeProps({ el, patch }: { el: Extract<SceneElement, { type: 'shape' }>; patch: (fn: Patch, key: string) => void }) {
  const t = (fn: (x: Extract<SceneElement, { type: 'shape' }>) => void, key: string) => patch((x) => { if (x.type === 'shape') fn(x); }, key);
  return (
    <Section title="Shape">
      <Seg label="Shape" value={el.shape} options={[{ v: 'rect', label: 'Rect' }, { v: 'ellipse', label: 'Ellipse' }, { v: 'diamond', label: 'Diamond' }]} onChange={(v) => t((x) => { x.shape = v; }, 'shape')} />
      <ColorInput label="Fill" allowNone value={el.gradient ? el.gradient.from : el.fill} onChange={(v) => t((x) => { x.fill = v ?? 'none'; x.gradient = undefined; }, 'fill')} />
      {el.gradient && <ColorInput label="Gradient" value={el.gradient.to} onChange={(v) => v && t((x) => { if (x.gradient) x.gradient.to = v; }, 'gto')} />}
      <ColorInput label="Border" allowNone value={el.stroke} onChange={(v) => t((x) => { x.stroke = v; x.strokeWidth = v ? x.strokeWidth || 2 : undefined; }, 'stroke')} />
      <div className="grid grid-cols-2 gap-2">
        <NumInput label="Border" value={el.strokeWidth ?? 0} min={0} max={40} onChange={(v) => t((x) => { x.strokeWidth = v; }, 'sw')} />
        {el.shape === 'rect' && <NumInput label="Radius" value={el.radius ?? 0} min={0} max={1000} onChange={(v) => t((x) => { x.radius = v; }, 'rad')} />}
      </div>
      <div className="flex gap-4 text-xs">
        <label className="flex items-center gap-2"><Switch checked={!!el.dashed} onCheckedChange={(v) => t((x) => { x.dashed = v || undefined; }, 'dash')} />Dashed</label>
        <label className="flex items-center gap-2"><Switch checked={!!el.shadow} onCheckedChange={(v) => t((x) => { x.shadow = v || undefined; }, 'shadow')} />Shadow</label>
        <label className="flex items-center gap-2"><Switch checked={!!el.gradient} onCheckedChange={(v) => t((x) => { x.gradient = v ? { from: x.fill && x.fill.startsWith('#') ? x.fill : '#2563EB', to: '#7C3AED', angle: 135 } : undefined; }, 'grad')} />Gradient</label>
      </div>
    </Section>
  );
}

function AlignTools({ scene, ids }: { scene: Scene; ids: string[] }) {
  const { update } = useEditor.getState();
  const b = bounds(scene, ids)!;
  const align = (mode: string) => update((d) => {
    const boxes = d.elements.filter((e): e is BoxElement => ids.includes(e.id) && isBox(e) && !e.locked);
    if (mode === 'dh' || mode === 'dv') {
      const h = mode === 'dh';
      const sorted = [...boxes].sort((p, q) => (h ? p.x + p.w / 2 - (q.x + q.w / 2) : p.y + p.h / 2 - (q.y + q.h / 2)));
      if (sorted.length < 3) return;
      const first = sorted[0], last = sorted[sorted.length - 1];
      const a = h ? first.x + first.w / 2 : first.y + first.h / 2, z = h ? last.x + last.w / 2 : last.y + last.h / 2;
      sorted.forEach((e, i) => { const c = a + ((z - a) * i) / (sorted.length - 1); if (h) e.x = Math.round(c - e.w / 2); else e.y = Math.round(c - e.h / 2); });
      return;
    }
    for (const e of boxes) {
      if (mode === 'l') e.x = b.x; if (mode === 'r') e.x = b.x + b.w - e.w; if (mode === 'ch') e.x = Math.round(b.x + b.w / 2 - e.w / 2);
      if (mode === 't') e.y = b.y; if (mode === 'b') e.y = b.y + b.h - e.h; if (mode === 'cv') e.y = Math.round(b.y + b.h / 2 - e.h / 2);
    }
  });
  const items: Array<[string, React.ComponentType<{ className?: string }>, string]> = [
    ['l', AlignStartVertical, 'Align left'], ['ch', AlignCenterVertical, 'Align centers horizontally'], ['r', AlignEndVertical, 'Align right'],
    ['t', AlignStartHorizontal, 'Align top'], ['cv', AlignCenterHorizontal, 'Align middles'], ['b', AlignEndHorizontal, 'Align bottom'],
    ['dh', AlignHorizontalDistributeCenter, 'Distribute horizontally'], ['dv', AlignVerticalDistributeCenter, 'Distribute vertically'],
  ];
  return (
    <Section title="Align & distribute">
      <div className="flex flex-wrap gap-1">{items.map(([m, I, l]) => <Tip key={m} label={l}><Button size="iconSm" variant="outline" aria-label={l} onClick={() => align(m)}><I className="h-3.5 w-3.5" /></Button></Tip>)}</div>
    </Section>
  );
}

function CanvasProps({ scene }: { scene: Scene }) {
  const { update } = useEditor.getState();
  return (
    <div>
      <Section title="Canvas">
        <p className="text-xs text-muted">{scene.width} × {scene.height}px · {scene.elements.length} elements</p>
        <ColorInput label="Background" value={scene.background.gradient ? scene.background.gradient.from : scene.background.color} onChange={(v) => v && update((d) => { d.background.color = v; d.background.gradient = undefined; }, 'bg')} />
        <Seg label="Pattern" value={scene.background.pattern ?? 'none'} options={[{ v: 'none', label: 'None' }, { v: 'grid', label: 'Grid' }, { v: 'dots', label: 'Dots' }]} onChange={(v) => update((d) => { d.background.pattern = v; d.background.patternColor ??= '#CBD5E1'; })} />
        {scene.background.pattern !== 'none' && <ColorInput label="Pattern" value={scene.background.patternColor} onChange={(v) => v && update((d) => { d.background.patternColor = v; }, 'pc')} />}
      </Section>
      <div className="space-y-1 px-4 py-3 text-[11px] text-muted">
        <p className="font-semibold text-fg">Shortcuts</p>
        <p>Click to select · Shift+click to add · Drag on empty canvas to box-select</p>
        <p>Double-click text to edit · Arrows nudge (Shift = 10px) · Alt while dragging disables snapping</p>
        <p>Ctrl+Z / Ctrl+Shift+Z undo/redo · Ctrl+C/V/D copy, paste, duplicate · Del delete</p>
        <p>Space+drag or middle mouse to pan · Ctrl+scroll to zoom</p>
      </div>
    </div>
  );
}
