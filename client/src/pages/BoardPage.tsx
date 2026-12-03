import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { DndContext, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, DragOverlay, type DragStartEvent } from '@dnd-kit/core';
import { AlertTriangle, Ban, CalendarClock, CreditCard, FileCheck2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage, ApiRequestError } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Avatar, ConfirmDialog, ErrorState, Loading, PageHeader, PriorityBadge } from '@/components/common';
import { STAGE_DOT, STAGE_LABEL, STAGES, P, type Stage } from '@/utils/constants';
import { fdate, isOverdue } from '@/utils/format';
import { cn } from '@/lib/utils';

const COLUMNS: Stage[] = [...STAGES, 'on_hold'];

function JobCard({ job, dragging }: { job: any; dragging?: boolean }) {
  const overdue = !['completed', 'cancelled'].includes(job.stage) && isOverdue(job.productionDeadline);
  return (
    <Card className={cn('space-y-2 p-3 text-sm shadow-sm', overdue && 'border-red-300 bg-red-50/40', dragging && 'rotate-2 shadow-lg')}>
      <div className="flex items-start justify-between gap-2">
        <Link to={`/jobs/${job._id}`} className="font-semibold hover:underline" onPointerDown={(e) => e.stopPropagation()}>{job.jobNumber}</Link>
        <PriorityBadge priority={job.priority} />
      </div>
      <div><p className="truncate font-medium">{job.customer?.company || job.customer?.name}</p><p className="truncate text-xs text-muted-foreground">{job.spec?.jobType}</p></div>
      <div className="flex items-center justify-between gap-2">
        <span className={cn('flex items-center gap-1 text-xs', overdue ? 'font-semibold text-red-600' : 'text-muted-foreground')}>
          {overdue ? <AlertTriangle className="h-3.5 w-3.5" /> : <CalendarClock className="h-3.5 w-3.5" />}{fdate(job.productionDeadline)}
        </span>
        <div className="flex -space-x-1.5">{job.assignees?.slice(0, 3).map((a: any) => <Avatar key={a._id} name={a.name} className="h-6 w-6 text-[10px]" />)}</div>
      </div>
      {(job.isBlocked || (['customer_approval', 'design', 'confirmed'].includes(job.stage) && (!job.approvedArtwork || !job.paymentCleared))) && (
        <div className="flex flex-wrap gap-1 text-[11px]">
          {job.isBlocked && <span className="flex items-center gap-1 rounded bg-red-100 px-1.5 py-0.5 text-red-700"><Ban className="h-3 w-3" />Blocked</span>}
          {job.stage === 'customer_approval' && !job.approvedArtwork && <span className="flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-amber-800"><FileCheck2 className="h-3 w-3" />Awaiting approval</span>}
          {!job.paymentCleared && <span className="flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-slate-700"><CreditCard className="h-3 w-3" />Payment pending</span>}
        </div>
      )}
    </Card>
  );
}

function Draggable({ job, disabled }: { job: any; disabled: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: job._id, data: job, disabled });
  return <div ref={setNodeRef} {...listeners} {...attributes} className={cn('touch-manipulation', isDragging && 'opacity-30', !disabled && 'cursor-grab active:cursor-grabbing')}><JobCard job={job} /></div>;
}

function Column({ stage, jobs, canDrag }: { stage: Stage; jobs: any[]; canDrag: (j: any) => boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  return (
    <div className="flex w-72 shrink-0 flex-col">
      <div className="mb-2 flex items-center gap-2 px-1">
        <span className={cn('h-2 w-2 rounded-full', STAGE_DOT[stage])} />
        <h2 className="text-sm font-semibold">{STAGE_LABEL[stage]}</h2>
        <span className="rounded-full bg-muted px-2 text-xs text-muted-foreground">{jobs.length}</span>
      </div>
      <div ref={setNodeRef} className={cn('flex min-h-40 flex-1 flex-col gap-2 rounded-xl bg-muted/50 p-2 transition-colors', isOver && 'bg-primary/10 ring-2 ring-primary/30')}>
        {jobs.map((j) => <Draggable key={j._id} job={j} disabled={!canDrag(j)} />)}
        {!jobs.length && <p className="py-6 text-center text-xs text-muted-foreground">No jobs</p>}
      </div>
    </div>
  );
}

export default function BoardPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [filter, setFilter] = useState('');
  const [active, setActive] = useState<any>(null);
  const [pending, setPending] = useState<{ job: any; to: Stage } | null>(null);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['board'], queryFn: () => api.get<any[]>('/jobs/board'), refetchInterval: 15_000 });
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }));
  const jobs = useMemo(() => (data ?? []).filter((j) => !filter || `${j.jobNumber} ${j.customer?.name} ${j.customer?.company} ${j.spec?.jobType}`.toLowerCase().includes(filter.toLowerCase())), [data, filter]);
  const canDrag = (j: any) => !['completed', 'cancelled'].includes(j.stage) && (can(P.JOBS_STAGE_ANY) || can(P.QC_PERFORM) || can(P.ARTWORK_UPLOAD));

  const move = async (job: any, to: Stage, reason?: string) => {
    const prev = qc.getQueryData<any[]>(['board']);
    qc.setQueryData<any[]>(['board'], (old) => old?.map((j) => (j._id === job._id ? { ...j, stage: to } : j)));
    try {
      await api.post(`/jobs/${job._id}/stage`, { stage: to, reason });
      toast.success(`${job.jobNumber} moved to ${STAGE_LABEL[to]}`);
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (e) {
      qc.setQueryData(['board'], prev);
      const details = e instanceof ApiRequestError && Array.isArray(e.details) ? (e.details as string[]) : [];
      toast.error(errorMessage(e).split(':')[0], { description: details.length ? details.join(' ') : undefined, duration: 8000 });
    } finally {
      qc.invalidateQueries({ queryKey: ['board'] });
    }
  };

  const onDragEnd = (e: DragEndEvent) => {
    setActive(null);
    const job = e.active.data.current as any;
    const to = e.over?.id as Stage | undefined;
    if (!job || !to || to === job.stage) return;
    if (to === 'on_hold') return setPending({ job, to });
    move(job, to);
  };

  if (isLoading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  return (
    <div>
      <PageHeader title="Workflow Board" description="Drag a job to the next stage. Approval, payment and quality controls are enforced on every move." actions={<Input className="w-60" placeholder="Filter board…" value={filter} onChange={(e) => setFilter(e.target.value)} />} />
      <DndContext sensors={sensors} onDragStart={(e: DragStartEvent) => setActive(e.active.data.current)} onDragEnd={onDragEnd} onDragCancel={() => setActive(null)}>
        <div className="-mx-3 flex gap-3 overflow-x-auto px-3 pb-4 sm:-mx-5 sm:px-5">
          {COLUMNS.map((s) => <Column key={s} stage={s} jobs={jobs.filter((j) => j.stage === s)} canDrag={canDrag} />)}
        </div>
        <DragOverlay>{active && <div className="w-72"><JobCard job={active} dragging /></div>}</DragOverlay>
      </DndContext>
      <ConfirmDialog open={!!pending} onOpenChange={(o) => !o && setPending(null)} title={`Put ${pending?.job.jobNumber} on hold?`} reasonLabel="Reason" reasonMin={3} confirmLabel="Put on hold"
        onConfirm={async (reason) => { if (pending) await move(pending.job, pending.to, reason); }} />
    </div>
  );
}
