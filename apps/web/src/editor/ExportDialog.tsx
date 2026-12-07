import { useState } from 'react';
import JSZip from 'jszip';
import { Link } from 'react-router-dom';
import { Download, Info } from 'lucide-react';
import type { Scene, Content } from '@studio/shared';
import { Button, Dialog, Field, Input, Select, Switch, Badge } from '@/components/ui';
import { exportScene, exportPdf, exportPngZip, standaloneSvg, type ExportFormat } from '@/lib/export';
import { ApiError } from '@/lib/api';
import { download, slugify } from '@/lib/utils';
import { toast, errMsg } from '@/lib/toast';
import { useInvalidate } from '@/lib/queries';
import { useDesignIssues } from './RightPanels';

type Fmt = ExportFormat | 'zip';
const FORMATS: Array<{ v: Fmt; label: string; hint: string; carouselHint?: string }> = [
  { v: 'png', label: 'PNG', hint: 'Best for social posts. 2× gives 2160px-wide crisp output.', carouselHint: 'All slides: a ZIP with one PNG per slide.' },
  { v: 'jpeg', label: 'JPEG', hint: 'Smaller file, no transparency.' },
  { v: 'svg', label: 'SVG', hint: 'Vector, fonts embedded. Editable in Figma/Illustrator.' },
  { v: 'pdf', label: 'PDF', hint: 'Rendered on the server with vector text.', carouselHint: 'All slides: one page per slide (LinkedIn document posts).' },
  { v: 'json', label: 'Project JSON', hint: 'Scene + content; re-importable from the Library.' },
  { v: 'zip', label: 'ZIP bundle', hint: 'PNG (2×), SVG, JSON, captions and alt text.' },
];

export function ExportDialog({ open, onOpenChange, scene, slides, content, title, approved, watermark }: { open: boolean; onOpenChange: (o: boolean) => void; scene: Scene; slides: Scene[]; content: Content; title: string; approved: boolean; watermark: boolean }) {
  const carousel = slides.length > 1;
  const [fmt, setFmt] = useState<Fmt>(carousel ? 'pdf' : 'png');
  const [which, setWhich] = useState<'all' | 'current'>(carousel ? 'all' : 'current');
  const [scale, setScale] = useState(2);
  const [transparent, setTransparent] = useState(false);
  const [serverPref, setServer] = useState(false);
  const [name, setName] = useState(slugify(title));
  const [busy, setBusy] = useState(false);
  const invalidate = useInvalidate();
  const issues = useDesignIssues().filter((i) => i.level === 'error');
  // Watermarked plans render on the server, where the watermark and the monthly quota are applied.
  const server = serverPref || watermark;
  const all = carousel && which === 'all' && (fmt === 'png' || fmt === 'pdf' || fmt === 'zip' || fmt === 'json');

  const projectJson = () => new Blob([JSON.stringify({ format: 'aiinterviewstack-studio-project', version: 1, title, content, scene: slides[0], slides: slides.slice(1) }, null, 2)], { type: 'application/json' });
  const captionsText = () => [
    `# ${content.title}`, '',
    ...Object.entries(content.captions ?? {}).filter(([, v]) => v).flatMap(([k, v]) => [`## ${k}`, v as string, '']),
    '## Hashtags', content.hashtags.join(' '), '', '## Alt text', content.altText ?? '',
  ].join('\n');

  async function run() {
    setBusy(true);
    const base = slugify(name || title);
    try {
      if (fmt === 'json') { download(projectJson(), `${base}.json`); }
      else if (fmt === 'pdf') { download(await exportPdf(all ? slides : [scene]), `${base}.pdf`); }
      else if (fmt === 'png' && all) { download(await exportPngZip(slides, scale, base), `${base}-slides.zip`); }
      else if (fmt === 'zip') {
        const zip = new JSZip();
        if (all) {
          const pngs = await JSZip.loadAsync(await exportPngZip(slides, 2, base));
          for (const [n, f] of Object.entries(pngs.files)) zip.file(n, await f.async('blob'));
        } else {
          zip.file(`${base}@2x.png`, (await exportScene(scene, 'png', 2, false, server)).blob);
          zip.file(`${base}.svg`, server ? (await exportScene(scene, 'svg', 1, false, true)).blob : await standaloneSvg(scene));
        }
        zip.file(`${base}.json`, projectJson());
        zip.file('captions.md', captionsText());
        download(await zip.generateAsync({ type: 'blob' }), `${base}.zip`);
      } else {
        const r = await exportScene(scene, fmt, scale, transparent, server);
        download(r.blob, `${base}${fmt === 'png' || fmt === 'jpeg' ? `@${scale}x` : ''}.${r.ext}`);
        if (r.via === 'server' && !server) toast.info('Exported with the server renderer', 'The browser export failed, so the server rendered it.');
      }
      toast.success('Export ready');
      invalidate('me');
      onOpenChange(false);
    } catch (e) {
      if (e instanceof ApiError && e.status === 402) toast.error('Plan limit reached', e.message);
      else toast.error('Export failed', errMsg(e));
    } finally { setBusy(false); }
  }

  const raster = fmt === 'png' || fmt === 'jpeg';
  const f = FORMATS.find((x) => x.v === fmt)!;
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Export" description={`${scene.width} × ${scene.height} canvas${carousel ? ` · ${slides.length} slides` : ''}`} className="max-w-lg"
      footer={<><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={run} loading={busy}><Download className="h-4 w-4" />Export {f.label}</Button></>}>
      <div className="space-y-4">
        {carousel && (
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Slides to export">
            {(['all', 'current'] as const).map((w) => <button key={w} role="radio" aria-checked={which === w} onClick={() => setWhich(w)} className={`rounded-lg border px-3 py-2 text-sm ${which === w ? 'border-primary bg-primary/10 text-primary' : 'border-line hover:bg-panel2'}`}>{w === 'all' ? `All ${slides.length} slides` : 'Current slide'}</button>)}
          </div>
        )}
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Format">
          {FORMATS.map((x) => <button key={x.v} role="radio" aria-checked={fmt === x.v} onClick={() => setFmt(x.v)} className={`rounded-lg border px-3 py-2 text-sm ${fmt === x.v ? 'border-primary bg-primary/10 text-primary' : 'border-line hover:bg-panel2'}`}>{x.label}</button>)}
        </div>
        <p className="text-xs text-muted">{all && f.carouselHint ? f.carouselHint : f.hint}{carousel && which === 'all' && (fmt === 'jpeg' || fmt === 'svg') ? ' Exports the current slide only.' : ''}</p>
        {raster && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Resolution"><Select value={scale} onChange={(e) => setScale(Number(e.target.value))}>{[1, 2, 3, 4].map((s) => <option key={s} value={s}>{s}× — {scene.width * s}×{scene.height * s}</option>)}</Select></Field>
            <div className="flex flex-col justify-end gap-2 pb-1 text-xs">
              {fmt === 'png' && <label className="flex items-center gap-2"><Switch checked={transparent} onCheckedChange={setTransparent} />Transparent background</label>}
              {!watermark && <label className="flex items-center gap-2"><Switch checked={serverPref} onCheckedChange={setServer} />Use server renderer</label>}
            </div>
          </div>
        )}
        <Field label="File name"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></Field>
        {watermark && fmt !== 'json' && <p className="flex gap-2 rounded-lg border border-line bg-panel2 p-2 text-xs"><Info className="h-4 w-4 shrink-0 text-muted" /><span>Free plan exports carry a small watermark and count towards your monthly exports. <Link to="/billing" className="text-primary underline">Upgrade</Link> to remove it.</span></p>}
        {issues.length > 0 && <p className="flex gap-2 rounded-lg border border-warn/40 bg-warn/5 p-2 text-xs"><Info className="h-4 w-4 shrink-0 text-warn" />{issues.length} design error(s) found on this slide (e.g. overflowing text). Check the Check tab before publishing.</p>}
        {!approved && <p className="text-xs text-muted"><Badge tone="warn">Not approved</Badge> Exports are for review. Approve the content before publishing it anywhere.</p>}
      </div>
    </Dialog>
  );
}
