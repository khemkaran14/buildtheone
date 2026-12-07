import { useState } from 'react';
import JSZip from 'jszip';
import { Download, Info } from 'lucide-react';
import type { Scene, Content } from '@studio/shared';
import { Button, Dialog, Field, Input, Select, Switch, Badge } from '@/components/ui';
import { exportScene, standaloneSvg, type ExportFormat } from '@/lib/export';
import { download, slugify } from '@/lib/utils';
import { toast, errMsg } from '@/lib/toast';
import { useDesignIssues } from './RightPanels';

type Fmt = ExportFormat | 'zip';
const FORMATS: Array<{ v: Fmt; label: string; hint: string }> = [
  { v: 'png', label: 'PNG', hint: 'Best for social posts. 2× gives 2160px-wide crisp output.' },
  { v: 'jpeg', label: 'JPEG', hint: 'Smaller file, no transparency.' },
  { v: 'svg', label: 'SVG', hint: 'Vector, fonts embedded. Editable in Figma/Illustrator.' },
  { v: 'pdf', label: 'PDF', hint: 'Rendered on the server with vector text.' },
  { v: 'json', label: 'Project JSON', hint: 'Scene + content; re-importable from the Library.' },
  { v: 'zip', label: 'ZIP bundle', hint: 'PNG (2×), SVG, JSON, captions and alt text.' },
];

export function ExportDialog({ open, onOpenChange, scene, content, title, approved }: { open: boolean; onOpenChange: (o: boolean) => void; scene: Scene; content: Content; title: string; approved: boolean }) {
  const [fmt, setFmt] = useState<Fmt>('png');
  const [scale, setScale] = useState(2);
  const [transparent, setTransparent] = useState(false);
  const [server, setServer] = useState(false);
  const [name, setName] = useState(slugify(title));
  const [busy, setBusy] = useState(false);
  const issues = useDesignIssues().filter((i) => i.level === 'error');

  const projectJson = () => new Blob([JSON.stringify({ format: 'aiinterviewstack-studio-project', version: 1, title, content, scene }, null, 2)], { type: 'application/json' });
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
      else if (fmt === 'zip') {
        const zip = new JSZip();
        const png = await exportScene(scene, 'png', 2, false, server);
        zip.file(`${base}@2x.png`, png.blob);
        zip.file(`${base}.svg`, await standaloneSvg(scene));
        zip.file(`${base}.json`, projectJson());
        zip.file('captions.md', captionsText());
        download(await zip.generateAsync({ type: 'blob' }), `${base}.zip`);
      } else {
        const r = await exportScene(scene, fmt, scale, transparent, server);
        download(r.blob, `${base}${fmt === 'png' || fmt === 'jpeg' ? `@${scale}x` : ''}.${r.ext}`);
        if (r.via === 'server' && !server && fmt !== 'pdf') toast.info('Exported with the server renderer', 'The browser export failed, so the server rendered it.');
      }
      toast.success('Export ready');
      onOpenChange(false);
    } catch (e) { toast.error('Export failed', errMsg(e)); } finally { setBusy(false); }
  }

  const raster = fmt === 'png' || fmt === 'jpeg';
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Export" description={`${scene.width} × ${scene.height} canvas`} className="max-w-lg"
      footer={<><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={run} loading={busy}><Download className="h-4 w-4" />Export {FORMATS.find((f) => f.v === fmt)!.label}</Button></>}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Format">
          {FORMATS.map((f) => <button key={f.v} role="radio" aria-checked={fmt === f.v} onClick={() => setFmt(f.v)} className={`rounded-lg border px-3 py-2 text-sm ${fmt === f.v ? 'border-primary bg-primary/10 text-primary' : 'border-line hover:bg-panel2'}`}>{f.label}</button>)}
        </div>
        <p className="text-xs text-muted">{FORMATS.find((f) => f.v === fmt)!.hint}</p>
        {raster && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Resolution"><Select value={scale} onChange={(e) => setScale(Number(e.target.value))}>{[1, 2, 3, 4].map((s) => <option key={s} value={s}>{s}× — {scene.width * s}×{scene.height * s}</option>)}</Select></Field>
            <div className="flex flex-col justify-end gap-2 pb-1 text-xs">
              {fmt === 'png' && <label className="flex items-center gap-2"><Switch checked={transparent} onCheckedChange={setTransparent} />Transparent background</label>}
              <label className="flex items-center gap-2"><Switch checked={server} onCheckedChange={setServer} />Use server renderer</label>
            </div>
          </div>
        )}
        <Field label="File name"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></Field>
        {issues.length > 0 && <p className="flex gap-2 rounded-lg border border-warn/40 bg-warn/5 p-2 text-xs"><Info className="h-4 w-4 shrink-0 text-warn" />{issues.length} design error(s) found (e.g. overflowing text). Check the Check tab before publishing.</p>}
        {!approved && <p className="text-xs text-muted"><Badge tone="warn">Not approved</Badge> Exports are for review. Approve the content before publishing it anywhere.</p>}
      </div>
    </Dialog>
  );
}
