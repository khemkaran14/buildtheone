import { useEffect, useMemo, useState } from 'react';
import { Plus, Check, Upload, Trash2, Palette } from 'lucide-react';
import { DEFAULT_BRAND, generateScene, type Brand } from '@studio/shared';
import { useBrands, useInvalidate } from '@/lib/queries';
import { api } from '@/lib/api';
import { Button, Card, Field, Input, Textarea, Select, Switch, PageHeader, Badge, Dialog } from '@/components/ui';
import { ScenePreview } from '@/components/ScenePreview';
import { sampleContentFor } from '@/lib/samples';
import { toast, errMsg } from '@/lib/toast';
import type { BrandDoc } from '@/lib/types';

const COLOR_LABELS: Array<[keyof Brand['colors'], string]> = [['dark', 'Navy / dark'], ['primary', 'Primary'], ['accent', 'Accent'], ['success', 'Success'], ['secondary', 'Secondary'], ['light', 'Light background'], ['white', 'White']];

function LogoUpload({ label, value, onChange, dark }: { label: string; value?: string; onChange: (v?: string) => void; dark?: boolean }) {
  const [busy, setBusy] = useState(false);
  async function up(f: File) {
    setBusy(true);
    try { const fd = new FormData(); fd.append('file', f); fd.append('kind', 'logo'); const r = await api.upload<{ asset: { url: string } }>('/api/assets', fd); onChange(r.asset.url); }
    catch (e) { toast.error('Upload failed', errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <Field label={label} hint="PNG, JPEG, WebP or SVG (sanitized), max 5 MB">
      <div className="flex items-center gap-3">
        <div className={`grid h-14 w-40 place-items-center rounded-lg border border-line ${dark ? 'bg-[#0F172A]' : 'bg-white'}`}>{value ? <img src={value} alt={label} className="max-h-10 max-w-[140px] object-contain" /> : <span className="text-xs text-slate-400">No logo</span>}</div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs hover:bg-panel2">
          <Upload className="h-3.5 w-3.5" />{busy ? 'Uploading…' : 'Upload'}
          <input type="file" className="hidden" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(e) => { const f = e.target.files?.[0]; if (f) void up(f); e.target.value = ''; }} />
        </label>
        {value && <Button variant="ghost" size="sm" onClick={() => onChange(undefined)}>Remove</Button>}
      </div>
    </Field>
  );
}

export function BrandKitPage() {
  const q = useBrands();
  const inv = useInvalidate();
  const [selId, setSelId] = useState<string | null>(null);
  const [draft, setDraft] = useState<BrandDoc | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const sel = q.data?.brands.find((b) => b._id === (selId ?? q.data?.activeBrandId)) ?? q.data?.brands[0];
  useEffect(() => { if (sel) setDraft(structuredClone(sel)); }, [sel?._id, sel?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const preview = useMemo(() => draft && generateScene(sampleContentFor('comparison-2col'), { templateId: 'comparison-2col', themeId: 'clean-white', brand: draft, width: 1080, height: 1350 }).scene, [draft]);
  if (!draft || !sel) return <div className="p-8"><div className="skeleton h-96" /></div>;
  const upd = (p: Partial<BrandDoc>) => setDraft({ ...draft, ...p });

  async function save() {
    setSaving(true);
    try {
      const { _id, ownerId, createdAt, updatedAt, ...body } = draft as BrandDoc & { ownerId?: string; createdAt?: string; updatedAt?: string };
      await api.put(`/api/brands/${_id}`, body);
      toast.success('Brand saved'); inv('brands');
    } catch (e) { toast.error('Could not save brand', errMsg(e)); } finally { setSaving(false); }
  }
  async function create() {
    try { const r = await api.post<{ brand: BrandDoc }>('/api/brands', { ...DEFAULT_BRAND, name: 'New brand' }); inv('brands'); setSelId(r.brand._id); toast.success('Brand profile created'); }
    catch (e) { toast.error('Could not create brand', errMsg(e)); }
  }
  async function activate() {
    try { await api.post(`/api/brands/${sel!._id}/activate`); inv('brands', 'me'); toast.success(`${sel!.name} is now the active brand`); }
    catch (e) { toast.error('Failed', errMsg(e)); }
  }
  async function del() {
    try { await api.del(`/api/brands/${sel!._id}`); setSelId(null); inv('brands', 'me'); toast.success('Brand deleted'); }
    catch (e) { toast.error('Could not delete', errMsg(e)); } finally { setConfirmDel(false); }
  }
  const active = q.data?.activeBrandId === sel._id;

  return (
    <div className="mx-auto max-w-7xl p-6 lg:p-8">
      <PageHeader title="Brand Kit" description="Brand profiles control footers, logos, colors, CTAs and voice. Branding stays subtle; education comes first." actions={<Button variant="outline" onClick={create}><Plus className="h-4 w-4" />New brand profile</Button>} />
      <div className="mb-6 flex flex-wrap gap-2">
        {q.data?.brands.map((b) => (
          <button key={b._id} onClick={() => setSelId(b._id)} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${b._id === sel._id ? 'border-primary bg-primary/10' : 'border-line bg-panel hover:bg-panel2'}`}>
            <span className="h-3 w-3 rounded-full" style={{ background: b.colors.primary }} />{b.name}{b._id === q.data?.activeBrandId && <Badge tone="success">Active</Badge>}
          </button>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <Card className="space-y-6 p-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Brand name"><Input value={draft.name} onChange={(e) => upd({ name: e.target.value })} /></Field>
            <Field label="Website"><Input value={draft.website} onChange={(e) => upd({ website: e.target.value })} /></Field>
            <Field label="Tagline" className="md:col-span-2"><Input value={draft.tagline} onChange={(e) => upd({ tagline: e.target.value })} /></Field>
          </div>
          <div>
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Palette className="h-4 w-4" />Colors</h3>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {COLOR_LABELS.map(([k, label]) => (
                <Field key={k} label={label}>
                  <div className="flex items-center gap-2">
                    <input type="color" value={draft.colors[k]} onChange={(e) => upd({ colors: { ...draft.colors, [k]: e.target.value.toUpperCase() } })} className="h-9 w-10 cursor-pointer rounded border border-line bg-transparent" aria-label={label} />
                    <Input value={draft.colors[k]} onChange={(e) => upd({ colors: { ...draft.colors, [k]: e.target.value } })} className="font-mono text-xs" />
                  </div>
                </Field>
              ))}
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <LogoUpload label="Logo for light backgrounds" value={draft.logoLight} onChange={(v) => upd({ logoLight: v })} />
            <LogoUpload label="Logo for dark backgrounds" value={draft.logoDark} onChange={(v) => upd({ logoDark: v })} dark />
          </div>
          <p className="-mt-3 text-xs text-muted">When no official logo is uploaded, the footer shows the brand name as text. No logo is invented.</p>
          <div className="grid gap-4 md:grid-cols-3">
            {(['linkedin', 'instagram', 'x', 'facebook', 'telegram', 'whatsapp'] as const).map((h) => (
              <Field key={h} label={`${h[0].toUpperCase()}${h.slice(1)} handle`}><Input value={draft.handles[h] ?? ''} onChange={(e) => upd({ handles: { ...draft.handles, [h]: e.target.value } })} placeholder="@handle or URL" /></Field>
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Default hashtags" hint="Space separated, e.g. #SystemDesign #TechInterviews"><Input value={draft.defaultHashtags.join(' ')} onChange={(e) => upd({ defaultHashtags: e.target.value.split(/\s+/).filter(Boolean).map((t) => (t.startsWith('#') ? t : `#${t}`)) })} /></Field>
            <Field label="Call to action"><Input value={draft.ctaText} onChange={(e) => upd({ ctaText: e.target.value })} /></Field>
            <Field label="Footer style"><Select value={draft.footerStyle} onChange={(e) => upd({ footerStyle: e.target.value as Brand['footerStyle'] })}><option value="minimal">Minimal (rule + name + URL)</option><option value="bar">Solid bar</option><option value="none">None</option></Select></Field>
            <label className="flex items-center justify-between rounded-lg border border-line px-3 text-sm">Show watermark<Switch checked={draft.showWatermark} onCheckedChange={(v) => upd({ showWatermark: v })} /></label>
            <Field label="Brand voice" className="md:col-span-2" hint="Used in AI prompts"><Textarea value={draft.voice} onChange={(e) => upd({ voice: e.target.value })} /></Field>
          </div>
          <div className="flex flex-wrap gap-2 border-t border-line pt-5">
            <Button onClick={save} loading={saving}>Save brand</Button>
            {!active && <Button variant="outline" onClick={activate}><Check className="h-4 w-4" />Set as active brand</Button>}
            <Button variant="ghost" className="ml-auto text-danger" onClick={() => setConfirmDel(true)} disabled={(q.data?.brands.length ?? 0) <= 1}><Trash2 className="h-4 w-4" />Delete</Button>
          </div>
        </Card>
        <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
          <h3 className="text-sm font-semibold">Live preview</h3>
          {preview && <ScenePreview scene={preview} className="rounded-xl border border-line shadow-xl" />}
          <p className="text-xs text-muted">Uploaded logos appear in the studio and in exports. The preview uses the "Clean white engineering" theme, which follows brand colors.</p>
        </div>
      </div>
      <Dialog open={confirmDel} onOpenChange={setConfirmDel} title={`Delete ${sel.name}?`} footer={<><Button variant="outline" onClick={() => setConfirmDel(false)}>Cancel</Button><Button variant="danger" onClick={del}>Delete</Button></>}>
        <p className="text-sm text-muted">Projects that used this brand keep their current design.</p>
      </Dialog>
    </div>
  );
}
