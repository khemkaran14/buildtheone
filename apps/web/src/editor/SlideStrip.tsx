import { ArrowLeft, ArrowRight, Copy, Plus, Trash2 } from 'lucide-react';
import { useEditor } from './store';
import { ScenePreview } from '@/components/ScenePreview';
import { Button, Tip } from '@/components/ui';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';

/** Carousel slide navigator shown under the canvas. */
export function SlideStrip({ maxSlides }: { maxSlides: number }) {
  const scene = useEditor((s) => s.scene);
  const slides = useEditor((s) => s.slides);
  const current = useEditor((s) => s.current);
  const st = useEditor.getState;
  const all = slides.map((s, i) => (i === current && scene ? scene : s));
  const full = all.length >= maxSlides;
  const guard = (fn: () => void) => () => { if (full) { toast.info(`Your plan allows ${maxSlides} slides`, 'Upgrade for longer carousels.'); return; } fn(); };
  return (
    <div className="flex shrink-0 items-center gap-3 border-t border-line bg-panel px-3 py-2" role="toolbar" aria-label="Slides">
      <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto py-1">
        {all.map((s, i) => (
          <button key={i} onClick={() => st().goToSlide(i)} aria-label={`Slide ${i + 1}`} aria-current={i === current}
            className={cn('relative h-20 shrink-0 overflow-hidden rounded-md border-2 bg-white', i === current ? 'border-primary' : 'border-transparent hover:border-line')}>
            <ScenePreview scene={s} className="h-full" />
            <span className="absolute bottom-0.5 left-0.5 rounded bg-black/60 px-1 text-[10px] text-white">{i + 1}</span>
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1">
        <span className="mr-1 text-xs tabular-nums text-muted">{current + 1}/{all.length}{maxSlides < 100 ? ` · max ${maxSlides}` : ''}</span>
        <Tip label="Move slide left"><Button size="iconSm" variant="ghost" aria-label="Move slide left" disabled={current === 0} onClick={() => st().moveSlide(current, current - 1)}><ArrowLeft className="h-4 w-4" /></Button></Tip>
        <Tip label="Move slide right"><Button size="iconSm" variant="ghost" aria-label="Move slide right" disabled={current === all.length - 1} onClick={() => st().moveSlide(current, current + 1)}><ArrowRight className="h-4 w-4" /></Button></Tip>
        <Tip label="Duplicate slide"><Button size="iconSm" variant="ghost" aria-label="Duplicate slide" onClick={guard(() => st().duplicateSlide())}><Copy className="h-4 w-4" /></Button></Tip>
        <Tip label="Delete slide"><Button size="iconSm" variant="ghost" aria-label="Delete slide" disabled={all.length <= 1} onClick={() => confirm(`Delete slide ${current + 1}?`) && st().deleteSlide(current)}><Trash2 className="h-4 w-4" /></Button></Tip>
        <Button size="sm" variant="outline" onClick={guard(() => st().addSlide())}><Plus className="h-4 w-4" />Slide</Button>
      </div>
    </div>
  );
}
