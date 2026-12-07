import { Sparkles } from 'lucide-react';
import { Card } from '@/components/ui';
import { useAuthStatus } from '@/lib/queries';

export function AuthShell({ subtitle, children, wide }: { subtitle: string; children: React.ReactNode; wide?: boolean }) {
  const status = useAuthStatus();
  return (
    <div className="grid h-full place-items-center overflow-y-auto bg-[radial-gradient(ellipse_at_top,hsl(var(--primary)/0.18),transparent_60%)] p-6">
      <Card className={`w-full ${wide ? 'max-w-lg' : 'max-w-sm'} p-7 shadow-2xl`}>
        <div className="mb-6 flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-primary to-[#7C3AED] text-white"><Sparkles className="h-5 w-5" /></div>
          <div>
            <h1 className="text-lg font-bold leading-tight">{status.data?.appName ?? 'Content Studio'}</h1>
            <p className="text-xs text-muted">{subtitle}</p>
          </div>
        </div>
        {children}
      </Card>
    </div>
  );
}

export const ErrorNote = ({ msg }: { msg: string }) => (msg ? <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{msg}</p> : null);
