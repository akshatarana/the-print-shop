import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowRight, CheckCircle2, ChevronDown, CircleAlert, CircleX, PauseCircle, PlayCircle, ShieldAlert, Undo2, XCircle } from 'lucide-react';
import { api, errorMessage, ApiRequestError } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ConfirmDialog, Field } from '@/components/common';
import { P, STAGE_LABEL, STAGES, type Stage } from '@/utils/constants';
import { cn } from '@/lib/utils';

const ROLE_MOVES: Record<string, string[]> = {
  'design>customer_approval': [P.ARTWORK_UPLOAD],
  'customer_approval>design': [P.ARTWORK_RECORD_APPROVAL, P.ARTWORK_UPLOAD],
  'customer_approval>production': [P.QC_PERFORM],
  'production>quality_check': [P.QC_PERFORM],
  'quality_check>production': [P.QC_PERFORM],
  'quality_check>delivery': [P.QC_PERFORM],
};

export function useStageMove(jobId: string) {
  const qc = useQueryClient();
  return async (stage: Stage, reason?: string) => {
    try {
      await api.post(`/jobs/${jobId}/stage`, { stage, reason });
      toast.success(`Moved to ${STAGE_LABEL[stage]}`);
      qc.invalidateQueries({ queryKey: ['job', jobId] });
      qc.invalidateQueries({ queryKey: ['board'] });
      qc.invalidateQueries({ queryKey: ['jobs'] });
    } catch (e) {
      const details = e instanceof ApiRequestError && Array.isArray(e.details) ? (e.details as string[]) : [];
      toast.error(errorMessage(e).split(':')[0], { description: details.join(' ') || undefined, duration: 8000 });
      throw e;
    }
  };
}

function Gate({ ok, label }: { ok: boolean; label: string }) {
  return <li className={cn('flex items-center gap-1.5 text-xs', ok ? 'text-emerald-700' : 'text-red-700')}>{ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <CircleX className="h-3.5 w-3.5" />}{label}</li>;
}

export function StageControl({ job, gates }: { job: any; gates: any }) {
  const { can } = useAuth();
  const move = useStageMove(job._id);
  const [busy, setBusy] = useState(false);
  const [dlg, setDlg] = useState<'hold' | 'cancel' | 'back' | 'override' | null>(null);
  const stage = job.stage as Stage;
  const idx = (STAGES as readonly string[]).indexOf(stage);
  const next = idx >= 0 && idx < STAGES.length - 1 ? (STAGES[idx + 1] as Stage) : null;
  const prev = idx > 0 && stage !== 'completed' ? (STAGES[idx - 1] as Stage) : null;
  const allowed = (from: Stage, to: Stage) => can(P.JOBS_STAGE_ANY) || (ROLE_MOVES[`${from}>${to}`] ?? []).some((p) => can(p));
  const closed = stage === 'completed' || stage === 'cancelled';

  const gateFor: Partial<Record<Stage, { ok: boolean; items: { ok: boolean; label: string }[] }>> = {
    production: { ok: gates.canStartProduction, items: [{ ok: gates.artworkApproved || gates.artworkOverride, label: gates.artworkOverride && !gates.artworkApproved ? 'Artwork – override recorded' : 'Customer artwork approval' }, { ok: gates.paymentCleared || gates.paymentOverride, label: gates.paymentOverride && !gates.paymentCleared ? 'Payment – override recorded' : 'Advance verified / credit terms' }] },
    delivery: { ok: gates.canDispatch, items: [{ ok: gates.qcPassed, label: 'Quality check passed' }] },
    completed: { ok: gates.canComplete, items: [{ ok: gates.deliveryDone, label: job.installationRequired ? 'Installation completed' : 'Delivered' }, { ok: gates.balanceSettled, label: 'Balance settled / credit terms' }] },
  };
  const g = next ? gateFor[next] : undefined;

  const go = async (to: Stage, reason?: string) => { setBusy(true); try { await move(to, reason); } finally { setBusy(false); } };

  if (closed) {
    return (
      <Card className={cn('flex items-center gap-3 p-4 text-sm', stage === 'completed' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800')}>
        {stage === 'completed' ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
        <span>{stage === 'completed' ? 'This job is completed.' : `Cancelled: ${job.cancelReason ?? ''}`}</span>
      </Card>
    );
  }

  return (
    <Card className="p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Workflow</p>
          {stage === 'on_hold' ? (
            <p className="mt-1 text-sm">On hold (was in <b>{STAGE_LABEL[job.stageBeforeHold as Stage]}</b>)</p>
          ) : next ? (
            <div className="mt-1">
              <p className="text-sm">Next stage: <b>{STAGE_LABEL[next]}</b></p>
              {g && <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">{g.items.map((i) => <Gate key={i.label} {...i} />)}</ul>}
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {stage === 'on_hold' && can(P.JOBS_STAGE_ANY) && <Button onClick={() => go(job.stageBeforeHold)} loading={busy}><PlayCircle /> Resume</Button>}
          {next && allowed(stage, next) && (
            <Button onClick={() => go(next)} loading={busy} disabled={g ? !g.ok : false} variant={next === 'completed' ? 'success' : 'default'} title={g && !g.ok ? 'Controls not yet satisfied' : undefined}>
              {next === 'completed' ? <CheckCircle2 /> : <ArrowRight />} {next === 'completed' ? 'Mark completed' : `Move to ${STAGE_LABEL[next]}`}
            </Button>
          )}
          {can(P.OVERRIDE_PRODUCTION) && next === 'production' && !gates.canStartProduction && (
            <Button variant="outline" onClick={() => setDlg('override')}><ShieldAlert /> Record override</Button>
          )}
          {(can(P.JOBS_STAGE_ANY) || can(P.JOBS_CANCEL) || (prev && allowed(stage, prev))) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline">More <ChevronDown /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {prev && stage !== 'on_hold' && allowed(stage, prev) && <DropdownMenuItem onSelect={() => setDlg('back')}><Undo2 /> Send back to {STAGE_LABEL[prev]}</DropdownMenuItem>}
                {can(P.JOBS_STAGE_ANY) && stage !== 'on_hold' && <DropdownMenuItem onSelect={() => setDlg('hold')}><PauseCircle /> Put on hold</DropdownMenuItem>}
                {can(P.JOBS_CANCEL) && <DropdownMenuItem className="text-red-700" onSelect={() => setDlg('cancel')}><XCircle /> Cancel job</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
      {g && !g.ok && next && allowed(stage, next) && (
        <p className="mt-3 flex items-start gap-1.5 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900"><CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {(next === 'production' ? gates.blockers.production : next === 'delivery' ? gates.blockers.dispatch : gates.blockers.complete).join(' ')}
        </p>
      )}
      <ConfirmDialog open={dlg === 'hold'} onOpenChange={(o) => !o && setDlg(null)} title="Put this job on hold?" reasonLabel="Reason" reasonMin={3} confirmLabel="Put on hold" onConfirm={(r) => go('on_hold', r)} />
      <ConfirmDialog open={dlg === 'cancel'} onOpenChange={(o) => !o && setDlg(null)} title={`Cancel ${job.jobNumber}?`} description="Cancelled jobs cannot be reopened. Payments stay on record; refunds can still be recorded." reasonLabel="Cancellation reason" reasonMin={5} confirmLabel="Cancel job" destructive onConfirm={(r) => go('cancelled', r)} />
      <ConfirmDialog open={dlg === 'back'} onOpenChange={(o) => !o && setDlg(null)} title={`Send back to ${prev ? STAGE_LABEL[prev] : ''}?`} reasonLabel="Reason (e.g. rework needed)" reasonMin={3} confirmLabel="Send back" onConfirm={async (r) => { if (prev) await go(prev, r); }} />
      <OverrideDialog open={dlg === 'override'} onOpenChange={(o) => !o && setDlg(null)} job={job} gates={gates} />
    </Card>
  );
}

function OverrideDialog({ open, onOpenChange, job, gates }: { open: boolean; onOpenChange: (o: boolean) => void; job: any; gates: any }) {
  const qc = useQueryClient();
  const [type, setType] = useState<'artwork_approval' | 'payment'>(!gates.artworkApproved && !gates.artworkOverride ? 'artwork_approval' : 'payment');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await api.post(`/jobs/${job._id}/overrides`, { type, reason });
      toast.success('Override recorded in the audit trail');
      setReason(''); onOpenChange(false);
      qc.invalidateQueries({ queryKey: ['job', job._id] });
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Authorised production override</DialogTitle><DialogDescription>Overrides are permanent, visible on the job card and recorded with your name, the reason and the time. Use only when the control genuinely cannot be met.</DialogDescription></DialogHeader>
        <Field label="Control to override"><Select value={type} onChange={(e) => setType(e.target.value as any)}>
          <option value="artwork_approval" disabled={gates.artworkApproved || gates.artworkOverride}>Customer artwork approval</option>
          <option value="payment" disabled={gates.paymentCleared || gates.paymentOverride}>Advance payment / credit terms</option>
        </Select></Field>
        <Field label="Reason" required hint="At least 10 characters"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button variant="destructive" disabled={reason.trim().length < 10} loading={busy} onClick={submit}>Record override</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
