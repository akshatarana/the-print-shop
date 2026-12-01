import { cloneElement, isValidElement, useId, useState, type ReactElement, type ReactNode } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { ENQUIRY_STATUS, PRIORITY_STYLE, STAGE_DOT, STAGE_LABEL, STAGE_STYLE, TASK_STATUS, DELIVERY_STATUS, PAYMENT_STATUS, type Stage } from '@/utils/constants';
import { humanize, initials } from '@/utils/format';

export function Pill({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={cn('inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap', className)}>{children}</span>;
}
export const StageBadge = ({ stage }: { stage: Stage }) => (
  <Pill className={STAGE_STYLE[stage]}><span className={cn('h-1.5 w-1.5 rounded-full', STAGE_DOT[stage])} />{STAGE_LABEL[stage] ?? stage}</Pill>
);
export const PriorityBadge = ({ priority }: { priority: string }) => <Pill className={PRIORITY_STYLE[priority]}>{humanize(priority)}</Pill>;
export const EnquiryBadge = ({ status }: { status: string }) => <Pill className={ENQUIRY_STATUS[status]?.style}>{ENQUIRY_STATUS[status]?.label ?? status}</Pill>;
export const TaskBadge = ({ status }: { status: string }) => <Pill className={TASK_STATUS[status]?.style}>{TASK_STATUS[status]?.label ?? status}</Pill>;
export const DeliveryBadge = ({ status }: { status: string }) => <Pill className={DELIVERY_STATUS[status]?.style}>{DELIVERY_STATUS[status]?.label ?? status}</Pill>;
export const PaymentBadge = ({ status }: { status: string }) => <Pill className={PAYMENT_STATUS[status]?.style}>{PAYMENT_STATUS[status]?.label ?? status}</Pill>;

export function Avatar({ name, className }: { name?: string; className?: string }) {
  return <span title={name} className={cn('inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-200 text-[11px] font-semibold text-slate-700 ring-2 ring-background', className)}>{initials(name)}</span>;
}

export function PageHeader({ title, description, actions, back }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back}
        <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
        {description && <div className="mt-1 text-sm text-muted-foreground">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action }: { icon?: any; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed bg-card/50 px-6 py-12 text-center">
      <div className="mb-3 rounded-full bg-muted p-3"><Icon className="h-6 w-6 text-muted-foreground" /></div>
      <p className="font-medium">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Loading({ label = 'Loading…', className }: { label?: string; className?: string }) {
  return <div className={cn('flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground', className)}><Loader2 className="h-4 w-4 animate-spin" />{label}</div>;
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-6 py-8 text-center text-sm text-red-800">
      <AlertTriangle className="h-6 w-6" />
      <p>{error instanceof Error ? error.message : 'Something went wrong'}</p>
      {onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function Field({ label, error, hint, children, className, required }: { label: string; error?: string; hint?: string; children: ReactNode; className?: string; required?: boolean }) {
  const autoId = useId();
  // Link the label to its control (accessibility + reliable testing) when the child is a single element.
  const el = isValidElement(children) ? (children as ReactElement<{ id?: string }>) : null;
  const id = el ? el.props.id ?? autoId : undefined;
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id}>{label}{required && <span className="text-red-600"> *</span>}</Label>
      {el ? cloneElement(el, { id, ...(required ? { 'aria-required': true } : {}), ...(error ? { 'aria-invalid': true } : {}) } as any) : children}
      {error ? <p className="text-xs text-red-600">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function Pagination({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (p: number) => void }) {
  if (pages <= 1) return <p className="px-1 pt-3 text-xs text-muted-foreground">{total} record{total === 1 ? '' : 's'}</p>;
  return (
    <div className="flex items-center justify-between px-1 pt-3 text-sm">
      <span className="text-xs text-muted-foreground">{total} records · page {page} of {pages}</span>
      <div className="flex gap-1">
        <Button variant="outline" size="icon" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft /></Button>
        <Button variant="outline" size="icon" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight /></Button>
      </div>
    </div>
  );
}

export function StatCard({ label, value, icon: Icon, tone = 'default', hint, onClick }: { label: string; value: ReactNode; icon?: any; tone?: 'default' | 'warn' | 'danger' | 'good'; hint?: string; onClick?: () => void }) {
  const tones = { default: 'text-slate-600 bg-slate-100', warn: 'text-amber-700 bg-amber-100', danger: 'text-red-700 bg-red-100', good: 'text-emerald-700 bg-emerald-100' };
  return (
    <Card className={cn('p-4', onClick && 'cursor-pointer transition-shadow hover:shadow-md')} onClick={onClick}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums">{value}</p>
          {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
        </div>
        {Icon && <div className={cn('rounded-lg p-2', tones[tone])}><Icon className="h-5 w-5" /></div>}
      </div>
    </Card>
  );
}

/** Confirmation for important actions; optional required reason. */
export function ConfirmDialog({
  open, onOpenChange, title, description, confirmLabel = 'Confirm', destructive, reasonLabel, reasonMin = 0, onConfirm,
}: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: ReactNode; confirmLabel?: string; destructive?: boolean;
  reasonLabel?: string; reasonMin?: number; onConfirm: (reason?: string) => Promise<unknown> | void;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const invalid = !!reasonLabel && reason.trim().length < Math.max(1, reasonMin);
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) setReason(''); onOpenChange(o); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription asChild><div>{description}</div></DialogDescription>}
        </DialogHeader>
        {reasonLabel && (
          <Field label={reasonLabel} required hint={reasonMin ? `At least ${reasonMin} characters` : undefined}>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
          </Field>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            variant={destructive ? 'destructive' : 'default'} loading={busy} disabled={invalid}
            onClick={async () => {
              setBusy(true);
              try { await onConfirm(reasonLabel ? reason.trim() : undefined); setReason(''); onOpenChange(false); } finally { setBusy(false); }
            }}
          >{confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function KV({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words text-sm">{children ?? '—'}</dd>
    </div>
  );
}
