import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** Color swatch + hex input. Only valid colors are committed. */
export function ColorInput({ value, onChange, label, allowNone }: { value?: string; onChange: (v: string | undefined) => void; label: string; allowNone?: boolean }) {
  const [text, setText] = useState(value ?? '');
  useEffect(() => setText(value ?? ''), [value]);
  const swatch = value && HEX.test(value) ? (value.length === 4 ? '#' + value.slice(1).split('').map((c) => c + c).join('') : value.slice(0, 7)) : '#000000';
  return (
    <label className="flex items-center gap-2">
      <span className="w-16 shrink-0 text-[11px] text-muted">{label}</span>
      <input type="color" aria-label={label} value={swatch} onChange={(e) => onChange(e.target.value.toUpperCase())} className="h-7 w-7 shrink-0 cursor-pointer rounded border border-line bg-transparent p-0.5" />
      <input
        className="h-7 min-w-0 flex-1 rounded-md border border-line bg-panel px-2 font-mono text-[11px]" value={text} placeholder={allowNone ? 'none' : ''}
        onChange={(e) => { setText(e.target.value); if (HEX.test(e.target.value)) onChange(e.target.value.toUpperCase()); if (allowNone && e.target.value === '') onChange(undefined); }}
        onBlur={() => setText(value ?? '')}
      />
    </label>
  );
}

/** Numeric input that commits on change and tolerates partial typing. */
export function NumInput({ value, onChange, label, min, max, step = 1, className }: { value: number | undefined; onChange: (v: number) => void; label: string; min?: number; max?: number; step?: number; className?: string }) {
  const [text, setText] = useState(value === undefined ? '' : String(Math.round(value * 100) / 100));
  useEffect(() => setText(value === undefined ? '' : String(Math.round(value * 100) / 100)), [value]);
  return (
    <label className={cn('flex items-center gap-1.5 rounded-md border border-line bg-panel px-2', className)}>
      <span className="text-[10px] font-semibold uppercase text-muted">{label}</span>
      <input
        type="number" aria-label={label} className="h-7 w-full min-w-0 bg-transparent text-xs outline-none" value={text} min={min} max={max} step={step}
        onChange={(e) => { setText(e.target.value); const n = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(n)) onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n))); }}
      />
    </label>
  );
}

export function Section({ title, children, actions }: { title: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <section className="border-b border-line px-4 py-3">
      <div className="mb-2 flex items-center justify-between"><h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted">{title}</h3>{actions}</div>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

export function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: Array<{ v: T; label: React.ReactNode; title?: string }>; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-md border border-line p-0.5">
      {options.map((o) => (
        <button key={String(o.v)} role="radio" aria-checked={o.v === value} title={o.title} onClick={() => onChange(o.v)} className={cn('flex h-6 flex-1 items-center justify-center rounded text-[11px]', o.v === value ? 'bg-primary text-white' : 'text-muted hover:bg-panel2')}>{o.label}</button>
      ))}
    </div>
  );
}
