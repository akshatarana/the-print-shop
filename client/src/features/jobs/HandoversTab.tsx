import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { ArrowRightLeft, Check } from 'lucide-react';
import { api, errorMessage } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useStaff } from '@/hooks/useData';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, Field, Loading, StageBadge } from '@/components/common';
import { P } from '@/utils/constants';
import { fdatetime } from '@/utils/format';

export function HandoverCard({ h, onDone }: { h: any; onDone: () => void }) {
  const { user } = useAuth();
  const ack = async () => { try { await api.post(`/handovers/${h._id}/acknowledge`); toast.success('Handover received'); onDone(); } catch (e) { toast.error(errorMessage(e)); } };
  return (
    <Card className="space-y-2 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{h.jobNumber}: {h.fromUser?.name} → {h.toUser?.name}</p>
        <StageBadge stage={h.stage} />
      </div>
      <p className="text-xs text-muted-foreground">{fdatetime(h.createdAt)}{h.acknowledgedAt ? ` · received ${fdatetime(h.acknowledgedAt)}` : ' · not yet acknowledged'}</p>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div><dt className="text-xs font-medium text-muted-foreground">Work completed</dt><dd className="whitespace-pre-wrap">{h.workCompleted}</dd></div>
        {h.pendingWork && <div><dt className="text-xs font-medium text-muted-foreground">Pending work</dt><dd className="whitespace-pre-wrap">{h.pendingWork}</dd></div>}
        {h.issues && <div><dt className="text-xs font-medium text-muted-foreground">Issues / blockers</dt><dd className="whitespace-pre-wrap text-red-700">{h.issues}</dd></div>}
        {h.nextAction && <div><dt className="text-xs font-medium text-muted-foreground">Next action</dt><dd>{h.nextAction}</dd></div>}
      </dl>
      {!h.acknowledgedAt && h.toUser?._id === user?.id && <Button size="sm" onClick={ack}><Check /> Acknowledge receipt</Button>}
    </Card>
  );
}

export function HandoversTab({ job }: { job: any }) {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ['handovers', job._id], queryFn: () => api.get('/handovers', { job: job._id }) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['handovers'] }); qc.invalidateQueries({ queryKey: ['job', job._id] }); };
  return (
    <div className="space-y-3">
      {can(P.HANDOVER_CREATE) && !['completed', 'cancelled'].includes(job.stage) && <Button onClick={() => setOpen(true)}><ArrowRightLeft /> New handover</Button>}
      {isLoading ? <Loading /> : !data?.length ? <EmptyState icon={ArrowRightLeft} title="No handovers" description="Record a handover when passing this job to another employee." /> : data.map((h: any) => <HandoverCard key={h._id} h={h} onDone={refresh} />)}
      {open && <HandoverDialog job={job} onClose={() => setOpen(false)} onDone={refresh} />}
    </div>
  );
}

function HandoverDialog({ job, onClose, onDone }: { job: any; onClose: () => void; onDone: () => void }) {
  const { user } = useAuth();
  const { data: staff } = useStaff();
  const { register, handleSubmit, formState: { isSubmitting } } = useForm({ defaultValues: { toUser: '', workCompleted: '', pendingWork: '', issues: '', nextAction: '' } });
  const submit = async (v: any) => {
    if (!v.toUser || !v.workCompleted.trim()) return toast.error('Choose who receives it and describe the work completed');
    try { await api.post(`/jobs/${job._id}/handovers`, v); toast.success('Handover sent'); onClose(); onDone(); } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Hand over {job.jobNumber}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="space-y-3">
          <Field label="Receiving employee" required><Select {...register('toUser')}><option value="">Select…</option>{staff?.filter((u) => u._id !== user?.id).map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</Select></Field>
          <Field label="Work completed" required><Textarea rows={2} {...register('workCompleted')} /></Field>
          <Field label="Pending work"><Textarea rows={2} {...register('pendingWork')} /></Field>
          <Field label="Issues or blockers"><Textarea rows={2} {...register('issues')} /></Field>
          <Field label="Next action"><Input {...register('nextAction')} /></Field>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={isSubmitting}>Send handover</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
