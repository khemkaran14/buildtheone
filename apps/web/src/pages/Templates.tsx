import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TEMPLATE_DEFS, TEMPLATE_GROUP_LABELS, THEMES, CONTENT_TYPES, SIZE_PRESETS, generateScene } from '@studio/shared';
import { useActiveBrand } from '@/lib/queries';
import { sampleContentFor } from '@/lib/samples';
import { PageHeader, Select, Badge, Button, Card, Dialog } from '@/components/ui';
import { ScenePreview } from '@/components/ScenePreview';

export function TemplatesPage() {
  const nav = useNavigate();
  const { brand } = useActiveBrand();
  const [group, setGroup] = useState('');
  const [type, setType] = useState('');
  const [style, setStyle] = useState('');
  const [theme, setTheme] = useState('');
  const [size, setSize] = useState('li-portrait');
  const [open, setOpen] = useState<string | null>(null);
  const preset = SIZE_PRESETS.find((s) => s.id === size)!;
  const styles = [...new Set(TEMPLATE_DEFS.flatMap((t) => t.styles))];
  const list = TEMPLATE_DEFS.filter((t) => (!group || t.group === group) && (!type || t.contentTypes.includes(type)) && (!style || t.styles.includes(style)));
  const scenes = useMemo(() => Object.fromEntries(list.map((t) => [t.id, generateScene(sampleContentFor(t.id), { templateId: t.id, themeId: theme || undefined, brand, width: preset.width, height: preset.height }).scene])), [list.map((t) => t.id).join(), theme, brand, preset]);
  const openTpl = TEMPLATE_DEFS.find((t) => t.id === open);
  return (
    <div className="mx-auto max-w-7xl p-6 lg:p-8">
      <PageHeader title="Template Library" description={`${TEMPLATE_DEFS.length} data-driven layouts (Phase 1). Each fills its content slots automatically and adapts to any size and theme.`} />
      <div className="mb-6 flex flex-wrap gap-2">
        <Select className="w-44" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Category"><option value="">All categories</option>{Object.entries(TEMPLATE_GROUP_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Select className="w-56" value={type} onChange={(e) => setType(e.target.value)} aria-label="Content type"><option value="">All content types</option>{CONTENT_TYPES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select>
        <Select className="w-36" value={style} onChange={(e) => setStyle(e.target.value)} aria-label="Style"><option value="">All styles</option>{styles.map((s) => <option key={s}>{s}</option>)}</Select>
        <Select className="w-56" value={theme} onChange={(e) => setTheme(e.target.value)} aria-label="Theme"><option value="">Template default theme</option>{THEMES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>
        <Select className="w-52" value={size} onChange={(e) => setSize(e.target.value)} aria-label="Size">{SIZE_PRESETS.map((s) => <option key={s.id} value={s.id}>{s.label} ({s.width}×{s.height})</option>)}</Select>
      </div>
      <div className="grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-4">
        {list.map((t) => (
          <Card key={t.id} className="group overflow-hidden transition hover:border-primary/50">
            <button className="block w-full bg-panel2/60 p-3" onClick={() => setOpen(t.id)} aria-label={`Preview ${t.name}`}><ScenePreview scene={scenes[t.id]} className="rounded-lg shadow" /></button>
            <div className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">{t.name}</h3><Badge tone="primary">{TEMPLATE_GROUP_LABELS[t.group]}</Badge></div>
              <p className="line-clamp-2 text-xs text-muted">{t.description}</p>
              <Button size="sm" className="w-full" onClick={() => nav(`/create?template=${t.id}`)}>Use template</Button>
            </div>
          </Card>
        ))}
      </div>
      <Dialog open={!!openTpl} onOpenChange={(o) => !o && setOpen(null)} title={openTpl?.name ?? ''} description={openTpl?.description} className="max-w-3xl"
        footer={<Button onClick={() => nav(`/create?template=${open}`)}>Use this template</Button>}>
        {openTpl && <div className="mx-auto max-w-md"><ScenePreview scene={scenes[openTpl.id]} className="rounded-lg shadow-xl" /></div>}
        {openTpl && <p className="mt-3 text-xs text-muted">Content slots: {openTpl.requires.join(', ')} · Suited for: {openTpl.contentTypes.map((c) => CONTENT_TYPES.find((x) => x.id === c)?.label ?? c).join(', ')}</p>}
      </Dialog>
    </div>
  );
}
