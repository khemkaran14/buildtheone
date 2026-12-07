import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import * as DialogP from '@radix-ui/react-dialog';
import * as TabsP from '@radix-ui/react-tabs';
import * as SwitchP from '@radix-ui/react-switch';
import * as TooltipP from '@radix-ui/react-tooltip';
import { X, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const buttonV = cva('inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none select-none', {
  variants: {
    variant: {
      default: 'bg-primary text-white hover:bg-primary/90 shadow-sm',
      accent: 'bg-accent text-white hover:bg-accent/90 shadow-sm',
      success: 'bg-success text-white hover:bg-success/90',
      outline: 'border border-line bg-panel hover:bg-panel2',
      ghost: 'hover:bg-panel2',
      danger: 'bg-danger text-white hover:bg-danger/90',
      subtle: 'bg-panel2 hover:bg-line/70',
    },
    size: { sm: 'h-8 px-3 text-xs', md: 'h-9 px-4', lg: 'h-11 px-5 text-base', icon: 'h-9 w-9', iconSm: 'h-8 w-8' },
  },
  defaultVariants: { variant: 'default', size: 'md' },
});
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonV> { loading?: boolean }
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, loading, children, disabled, ...p }, ref) => (
  <button ref={ref} className={cn(buttonV({ variant, size }), className)} disabled={disabled || loading} {...p}>
    {loading && <Loader2 className="h-4 w-4 animate-spin" />}{children}
  </button>
));
Button.displayName = 'Button';

const field = 'w-full rounded-lg border border-line bg-panel px-3 text-sm placeholder:text-muted/70 focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60';
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => <input ref={ref} className={cn(field, 'h-9', className)} {...p} />);
Input.displayName = 'Input';
export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => <textarea ref={ref} className={cn(field, 'py-2 min-h-[80px]', className)} {...p} />);
Textarea.displayName = 'Textarea';
export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...p }, ref) => <select ref={ref} className={cn(field, 'h-9 pr-8', className)} {...p}>{children}</select>);
Select.displayName = 'Select';
export const Label = ({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) => <label className={cn('text-xs font-medium text-muted', className)} {...p} />;

export function Field({ label, hint, error, children, className }: { label: string; hint?: string; error?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label>{label}</Label>
      {children}
      {error ? <p className="text-xs text-danger">{error}</p> : hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => <div className={cn('rounded-2xl border border-line bg-panel', className)} {...p} />;

const badgeV = cva('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', {
  variants: { tone: { default: 'bg-panel2 text-muted', primary: 'bg-primary/15 text-primary', accent: 'bg-accent/15 text-accent', success: 'bg-success/15 text-success', danger: 'bg-danger/15 text-danger', warn: 'bg-warn/15 text-warn' } },
  defaultVariants: { tone: 'default' },
});
export const Badge = ({ className, tone, ...p }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeV>) => <span className={cn(badgeV({ tone }), className)} {...p} />;

export function Dialog({ open, onOpenChange, title, description, children, className, footer }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; children?: React.ReactNode; className?: string; footer?: React.ReactNode }) {
  return (
    <DialogP.Root open={open} onOpenChange={onOpenChange}>
      <DialogP.Portal>
        <DialogP.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
        <DialogP.Content className={cn('fixed left-1/2 top-1/2 z-50 flex max-h-[90vh] w-[95vw] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-line bg-panel shadow-2xl', className)}>
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div>
              <DialogP.Title className="text-base font-semibold">{title}</DialogP.Title>
              {description ? <DialogP.Description className="mt-1 text-sm text-muted">{description}</DialogP.Description> : <DialogP.Description className="sr-only">{title}</DialogP.Description>}
            </div>
            <DialogP.Close className="rounded-md p-1 text-muted hover:bg-panel2" aria-label="Close"><X className="h-4 w-4" /></DialogP.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-auto px-5 py-4">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
        </DialogP.Content>
      </DialogP.Portal>
    </DialogP.Root>
  );
}

export const Tabs = TabsP.Root;
export const TabsList = ({ className, ...p }: TabsP.TabsListProps) => <TabsP.List className={cn('inline-flex items-center gap-1 rounded-lg bg-panel2 p-1', className)} {...p} />;
export const TabsTrigger = ({ className, ...p }: TabsP.TabsTriggerProps) => <TabsP.Trigger className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-muted transition data-[state=active]:bg-panel data-[state=active]:text-fg data-[state=active]:shadow-sm', className)} {...p} />;
export const TabsContent = TabsP.Content;

export const Switch = ({ className, ...p }: SwitchP.SwitchProps) => (
  <SwitchP.Root className={cn('relative h-5 w-9 shrink-0 rounded-full bg-line transition data-[state=checked]:bg-primary', className)} {...p}>
    <SwitchP.Thumb className="block h-4 w-4 translate-x-0.5 rounded-full bg-white shadow transition data-[state=checked]:translate-x-[18px]" />
  </SwitchP.Root>
);

export const TooltipProvider = TooltipP.Provider;
export function Tip({ label, children, side = 'bottom' }: { label: string; children: React.ReactElement; side?: 'top' | 'bottom' | 'left' | 'right' }) {
  return (
    <TooltipP.Root delayDuration={300}>
      <TooltipP.Trigger asChild>{children}</TooltipP.Trigger>
      <TooltipP.Portal><TooltipP.Content side={side} sideOffset={6} className="z-[60] rounded-md bg-fg px-2 py-1 text-xs text-bg shadow">{label}</TooltipP.Content></TooltipP.Portal>
    </TooltipP.Root>
  );
}

export const Spinner = ({ className }: { className?: string }) => <Loader2 className={cn('h-5 w-5 animate-spin text-muted', className)} />;

export function EmptyState({ icon: Icon, title, body, action }: { icon: React.ComponentType<{ className?: string }>; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line px-6 py-14 text-center">
      <div className="mb-3 rounded-xl bg-panel2 p-3"><Icon className="h-6 w-6 text-muted" /></div>
      <h3 className="font-semibold">{title}</h3>
      {body && <p className="mt-1 max-w-md text-sm text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
