import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Plus, Paperclip, Pencil } from 'lucide-react';
import { api, errorMessage, fileUrl } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useStaff } from '@/hooks/useData';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, Field, Loading, PriorityBadge, TaskBadge } from '@/components/common';
import { FileUpload } from '@/components/FileUpload';
import { P, TASK_STATUS } from '@/utils/constants';
import { fdate, humanize, isOverdue, toDateInput } from '@/utils/format';
import { cn } from '@/lib/utils';

export function TaskRow({ t, showJob, onChanged }: { t: any; showJob?: boolean; onChanged: () => void }) {
  const { user, can } = useAuth();
  const [edit, setEdit] = useState(false);
  const mine = t.assignee?._id === user?.id;
  const manage = can(P.TASKS_MANAGE);
  const setStatus = async (status: string) => {
    let blockerNote: string | undefined;
    let completionNotes: string | undefined;
    if (status === 'blocked') { blockerNote = window.prompt('What is blocking this task?') ?? undefined; if (!blockerNote) return; }
    if (status === 'completed') completionNotes = window.prompt('Completion notes (optional)') ?? undefined;
    try { await api.patch(`/tasks/${t._id}`, { status, blockerNote, completionNotes: completionNotes || undefined }); toast.success(`Task ${TASK_STATUS[status].label.toLowerCase()}`); onChanged(); } catch (e) { toast.error(errorMessage(e)); }
  };
  const overdue = t.status !== 'completed' && isOverdue(t.deadline);
  return (
    <Card className={cn('p-3', overdue && 'border-red-300')}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-medium">{t.title}</p>
          {showJob && t.job && <a href={`/jobs/${t.job._id}?tab=tasks`} className="text-xs text-primary hover:underline">{t.job.jobNumber} · {t.job.spec?.jobType}</a>}
          {t.description && <p className="mt-0.5 whitespace-pre-wrap text-sm text-muted-foreground">{t.description}</p>}
          <p className="mt-1 text-xs text-muted-foreground">{t.assignee?.name ?? 'Unassigned'} · {t.startDate && `start ${fdate(t.startDate)} · `}<span className={cn(overdue && 'font-semibold text-red-600')}>due {fdate(t.deadline)}</span></p>
          {t.status === 'blocked' && t.blockerNote && <p className="mt-1 text-xs text-red-700">Blocked: {t.blockerNote}</p>}
          {t.completionNotes && <p className="mt-1 text-xs text-emerald-700">Done: {t.completionNotes}</p>}
          {t.attachments?.length > 0 && <div className="mt-1 flex flex-wrap gap-2">{t.attachments.map((a: any) => <a key={a._id} href={fileUrl(a._id)} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs text-primary hover:underline"><Paperclip className="h-3 w-3" />{a.originalName}</a>)}</div>}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <PriorityBadge priority={t.priority} />
          <TaskBadge status={t.status} />
          {(mine || manage) && (
            <Select className="h-8 w-36 text-xs" value="" onChange={(e) => e.target.value && setStatus(e.target.value)} aria-label="Update status">
              <option value="">Update status…</option>
              {Object.entries(TASK_STATUS).filter(([k]) => k !== t.status).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </Select>
          )}
          {manage && <Button variant="ghost" size="icon" onClick={() => setEdit(true)} aria-label="Edit task"><Pencil /></Button>}
        </div>
      </div>
      {(mine || manage) && t.status !== 'completed' && (
        <details className="mt-2 text-sm"><summary className="cursor-pointer text-xs text-muted-foreground">Attach file</summary>
          <div className="mt-2"><FileUpload url={`/tasks/${t._id}/attachments`} field="files" accept=".jpg,.jpeg,.png,.webp,.pdf,.ai,.eps,.psd,.cdr,.svg,.zip" multiple onDone={onChanged} /></div>
        </details>
      )}
      {edit && <TaskDialog jobId={t.job?._id ?? t.job} task={t} onClose={() => setEdit(false)} onDone={onChanged} />}
    </Card>
  );
}

export function TaskDialog({ jobId, task, onClose, onDone }: { jobId: string; task?: any; onClose: () => void; onDone: () => void }) {
  const { data: staff } = useStaff();
  const { register, handleSubmit, formState: { isSubmitting } } = useForm({
    defaultValues: { title: task?.title ?? '', description: task?.description ?? '', assignee: task?.assignee?._id ?? '', startDate: toDateInput(task?.startDate), deadline: toDateInput(task?.deadline), priority: task?.priority ?? 'normal' },
  });
  const submit = async (v: any) => {
    if (!v.title.trim()) return toast.error('Give the task a title');
    const body = { ...v, assignee: v.assignee || undefined, startDate: v.startDate || (task ? null : undefined), deadline: v.deadline || (task ? null : undefined) };
    try {
      if (task) await api.patch(`/tasks/${task._id}`, body); else await api.post(`/jobs/${jobId}/tasks`, body);
      toast.success(task ? 'Task updated' : 'Task created – assignee notified'); onClose(); onDone();
    } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{task ? 'Edit task' : 'New task'}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="grid gap-3 sm:grid-cols-2">
          <Field label="Title" required className="sm:col-span-2"><Input {...register('title')} /></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea {...register('description')} /></Field>
          <Field label="Assigned employee"><Select {...register('assignee')}><option value="">Unassigned</option>{staff?.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</Select></Field>
          <Field label="Priority"><Select {...register('priority')}>{['low', 'normal', 'high', 'urgent'].map((p) => <option key={p} value={p}>{humanize(p)}</option>)}</Select></Field>
          <Field label="Start date"><Input type="date" {...register('startDate')} /></Field>
          <Field label="Deadline"><Input type="date" {...register('deadline')} /></Field>
          <DialogFooter className="sm:col-span-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={isSubmitting}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TasksTab({ job }: { job: any }) {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [create, setCreate] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ['tasks', 'job', job._id], queryFn: () => api.get('/tasks', { job: job._id, limit: 200 }) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['tasks'] }); qc.invalidateQueries({ queryKey: ['job', job._id] }); };
  return (
    <div className="space-y-3">
      {can(P.TASKS_MANAGE) && !['completed', 'cancelled'].includes(job.stage) && <Button onClick={() => setCreate(true)}><Plus /> New task</Button>}
      {isLoading ? <Loading /> : !data?.length ? <EmptyState title="No tasks on this job" /> : data.map((t: any) => <TaskRow key={t._id} t={t} onChanged={refresh} />)}
      {create && <TaskDialog jobId={job._id} onClose={() => setCreate(false)} onDone={refresh} />}
    </div>
  );
}
