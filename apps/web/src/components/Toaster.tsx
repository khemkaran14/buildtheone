import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useToasts } from '@/lib/toast';

export function Toaster() {
  const { toasts, dismiss } = useToasts();
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[360px] flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto flex gap-3 rounded-xl border border-line bg-panel p-3 shadow-xl">
          {t.kind === 'success' ? <CheckCircle2 className="h-5 w-5 shrink-0 text-success" /> : t.kind === 'error' ? <AlertCircle className="h-5 w-5 shrink-0 text-danger" /> : <Info className="h-5 w-5 shrink-0 text-primary" />}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{t.title}</p>
            {t.body && <p className="mt-0.5 break-words text-xs text-muted">{t.body}</p>}
          </div>
          <button onClick={() => dismiss(t.id)} className="self-start text-muted hover:text-fg" aria-label="Dismiss"><X className="h-4 w-4" /></button>
        </div>
      ))}
    </div>
  );
}
