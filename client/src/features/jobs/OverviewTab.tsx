import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Pencil, Plus, Trash2, Paperclip, Ban, ShieldAlert } from 'lucide-react';
import { api, errorMessage, fileUrl } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useSettings, useStaff } from '@/hooks/useData';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Avatar, ConfirmDialog, Field, KV } from '@/components/common';
import { FileUpload } from '@/components/FileUpload';
import { P, RESPONSIBILITIES, ROLE_LABEL, UNITS } from '@/utils/constants';
import { bytes, fdate, fdatetime, humanize, isOverdue, toDateInput } from '@/utils/format';
import { cn } from '@/lib/utils';

export function OverviewTab({ data }: { data: any }) {
  const { job, assignments, references, overrides } = data;
  const { can } = useAuth();
  const qc = useQueryClient();
  const [edit, setEdit] = useState(false);
  const [assign, setAssign] = useState(false);
  const [remove, setRemove] = useState<any>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['job', job._id] });
  const closed = ['completed', 'cancelled'].includes(job.stage);
  const c = job.customer;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {job.isBlocked && <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"><Ban className="mt-0.5 h-4 w-4" /><span><b>Blocked:</b> {job.blockers}</span></div>}
        {overrides.length > 0 && (
          <div className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-900">
            {overrides.map((o: any) => <p key={o._id} className="flex items-start gap-2"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /><span><b>Override ({o.type === 'payment' ? 'payment gate' : 'artwork approval'})</b> by {o.authorisedBy?.name} on {fdatetime(o.createdAt)}: {o.reason}</span></p>)}
          </div>
        )}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0"><CardTitle className="text-base">Job specification</CardTitle>{can(P.JOBS_EDIT) && !closed && <Button variant="outline" size="sm" onClick={() => setEdit(true)}><Pencil /> Edit</Button>}</CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <KV label="Job type">{job.spec.jobType}</KV>
              <KV label="Quantity">{job.spec.quantity ?? '—'}</KV>
              <KV label="Dimensions">{job.spec.dimensions ? `${job.spec.dimensions} ${job.spec.unit ?? ''}` : '—'}</KV>
              <KV label="Description" className="col-span-2 sm:col-span-3"><span className="whitespace-pre-wrap">{job.spec.description}</span></KV>
              <KV label="Material">{job.spec.material}</KV>
              <KV label="Finishing">{job.spec.finishing}</KV>
              <KV label="Priority">{humanize(job.priority)}</KV>
              {job.spec.specialInstructions && <KV label="Special instructions" className="col-span-2 sm:col-span-3"><span className="whitespace-pre-wrap font-medium text-amber-900">{job.spec.specialInstructions}</span></KV>}
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Schedule</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <KV label="Created">{fdate(job.createdAt)}</KV>
              <KV label="Start date">{fdate(job.startDate)}</KV>
              <KV label="Production deadline"><span className={cn(!closed && isOverdue(job.productionDeadline) && 'font-semibold text-red-600')}>{fdate(job.productionDeadline)}</span></KV>
              <KV label="Delivery date">{fdate(job.deliveryDate)}</KV>
              <KV label="Installation">{job.installationRequired ? 'Required' : 'Not required'}</KV>
              {job.installationDetails && <KV label="Installation details" className="col-span-2 sm:col-span-3">{job.installationDetails}</KV>}
              <KV label="Next action" className="col-span-2">{job.nextAction}</KV>
              <KV label="Approved artwork">{job.approvedArtwork ? `v${job.approvedArtwork.version} (${fdate(job.artworkApprovedAt)})` : 'Not yet approved'}</KV>
              <KV label="Payment gate">{job.paymentCleared ? <span className="text-emerald-700">Cleared</span> : <span className="text-amber-700">Pending</span>}</KV>
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0"><CardTitle className="text-base">Reference images & files</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {references.length ? (
              <ul className="grid gap-2 sm:grid-cols-2">{references.map((f: any) => (
                <li key={f._id}><a href={fileUrl(f._id)} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-md border p-2 text-sm hover:bg-muted/50">
                  {f.mimeType.startsWith('image/') ? <img src={fileUrl(f._id, { compressed: true })} alt="" className="h-10 w-10 rounded object-cover" /> : <Paperclip className="h-4 w-4" />}
                  <span className="min-w-0 truncate">{f.originalName}<span className="block text-xs text-muted-foreground">{bytes(f.size)} · {f.uploadedBy?.name}</span></span>
                </a></li>
              ))}</ul>
            ) : <p className="text-sm text-muted-foreground">No reference files.</p>}
            {!closed && <FileUpload url={`/jobs/${job._id}/references`} field="files" accept=".jpg,.jpeg,.png,.webp,.pdf,.ai,.eps,.psd,.cdr,.svg,.zip" multiple buttonLabel="Upload references" onDone={refresh} />}
          </CardContent>
        </Card>
      </div>
      <div className="space-y-4">
        <Card>
          <CardHeader><CardTitle className="text-base">Customer</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            {can(P.CUSTOMERS_VIEW) ? <Link to={`/customers/${c._id}`} className="font-medium hover:underline">{c.name}</Link> : <p className="font-medium">{c.name}</p>}
            {c.company && <p>{c.company}</p>}
            <p><a href={`tel:${c.phone}`} className="text-primary">{c.phone}</a></p>
            {c.email && <p><a className="text-primary" href={`mailto:${c.email}`}>{c.email}</a></p>}
            {c.address && <p className="text-muted-foreground">{c.address}</p>}
            {job.enquiry && <p className="pt-2 text-xs text-muted-foreground">From enquiry {can(P.ENQUIRIES_VIEW) ? <Link className="text-primary" to={`/enquiries/${job.enquiry._id}`}>{job.enquiry.reference}</Link> : job.enquiry.reference}{job.quotation && ` · quotation ${job.quotation.reference}`}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0"><CardTitle className="text-base">Assigned employees</CardTitle>{can(P.JOBS_ASSIGN) && !closed && <Button size="sm" variant="outline" onClick={() => setAssign(true)}><Plus /> Assign</Button>}</CardHeader>
          <CardContent>
            {!assignments.length ? <p className="text-sm text-muted-foreground">Nobody assigned yet.</p> : (
              <ul className="space-y-2">{assignments.map((a: any) => (
                <li key={a._id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2"><Avatar name={a.user?.name} /><span><span className="font-medium">{a.user?.name}</span><span className="block text-xs text-muted-foreground">{RESPONSIBILITIES[a.responsibility]} · by {a.assignedBy?.name}</span></span></span>
                  {can(P.JOBS_ASSIGN) && !closed && <Button variant="ghost" size="icon" onClick={() => setRemove(a)} aria-label="Remove assignment"><Trash2 /></Button>}
                </li>
              ))}</ul>
            )}
          </CardContent>
        </Card>
      </div>
      {edit && <EditJobDialog job={job} onClose={() => setEdit(false)} onDone={refresh} />}
      <AssignDialog open={assign} onOpenChange={setAssign} jobId={job._id} onDone={refresh} />
      <ConfirmDialog open={!!remove} onOpenChange={(o) => !o && setRemove(null)} title={`Remove ${remove?.user?.name}?`} description={`They will no longer be responsible for ${RESPONSIBILITIES[remove?.responsibility]} on this job.`} confirmLabel="Remove" destructive
        onConfirm={async () => { try { await api.del(`/jobs/${job._id}/assignments/${remove._id}`); toast.success('Assignment removed'); refresh(); } catch (e) { toast.error(errorMessage(e)); throw e; } }} />
    </div>
  );
}

function AssignDialog({ open, onOpenChange, jobId, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; jobId: string; onDone: () => void }) {
  const { data: staff } = useStaff();
  const [userId, setUserId] = useState('');
  const [resp, setResp] = useState('design');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try { await api.post(`/jobs/${jobId}/assignments`, { userId, responsibility: resp }); toast.success('Employee assigned and notified'); onOpenChange(false); setUserId(''); onDone(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Assign employee</DialogTitle></DialogHeader>
        <Field label="Responsibility"><Select value={resp} onChange={(e) => setResp(e.target.value)}>{Object.entries(RESPONSIBILITIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Employee"><Select value={userId} onChange={(e) => setUserId(e.target.value)}><option value="">Select…</option>{staff?.map((u) => <option key={u._id} value={u._id}>{u.name} – {ROLE_LABEL[u.role]}</option>)}</Select></Field>
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button disabled={!userId} loading={busy} onClick={submit}>Assign</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditJobDialog({ job, onClose, onDone }: { job: any; onClose: () => void; onDone: () => void }) {
  const { can } = useAuth();
  const { data: settings } = useSettings();
  const { register, handleSubmit, watch, formState: { isSubmitting } } = useForm({
    defaultValues: {
      jobType: job.spec.jobType, description: job.spec.description ?? '', dimensions: job.spec.dimensions ?? '', unit: job.spec.unit ?? '', quantity: job.spec.quantity ?? '', material: job.spec.material ?? '', finishing: job.spec.finishing ?? '', specialInstructions: job.spec.specialInstructions ?? '',
      priority: job.priority, startDate: toDateInput(job.startDate), productionDeadline: toDateInput(job.productionDeadline), deliveryDate: toDateInput(job.deliveryDate),
      installationRequired: job.installationRequired, installationDetails: job.installationDetails ?? '', isBlocked: job.isBlocked, blockers: job.blockers ?? '', nextAction: job.nextAction ?? '',
      invoiceRef: job.invoiceRef ?? '', paymentDueDate: toDateInput(job.paymentDueDate),
    },
  });
  const blocked = watch('isBlocked');
  const submit = async (v: any) => {
    try {
      const body: any = {
        spec: { jobType: v.jobType, description: v.description, dimensions: v.dimensions, unit: v.unit || undefined, quantity: v.quantity === '' ? undefined : Number(v.quantity), material: v.material, finishing: v.finishing, specialInstructions: v.specialInstructions },
        priority: v.priority, startDate: v.startDate || null, productionDeadline: v.productionDeadline || null, deliveryDate: v.deliveryDate || null,
        installationRequired: v.installationRequired, installationDetails: v.installationDetails, isBlocked: v.isBlocked, blockers: v.blockers, nextAction: v.nextAction,
      };
      if (can(P.PAYMENTS_RECORD)) { body.invoiceRef = v.invoiceRef; body.paymentDueDate = v.paymentDueDate || null; }
      await api.patch(`/jobs/${job._id}`, body);
      toast.success('Job updated'); onClose(); onDone();
    } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>Edit {job.jobNumber}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="grid gap-3 sm:grid-cols-2">
          <Field label="Job type"><Select {...register('jobType')}>{[...new Set([job.spec.jobType, ...(settings?.jobTypes ?? [])])].map((t: string) => <option key={t}>{t}</option>)}</Select></Field>
          <Field label="Priority"><Select {...register('priority')}>{['low', 'normal', 'high', 'urgent'].map((p) => <option key={p} value={p}>{humanize(p)}</option>)}</Select></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea {...register('description')} /></Field>
          <Field label="Dimensions"><Input {...register('dimensions')} /></Field>
          <Field label="Unit"><Select {...register('unit')}><option value="">—</option>{UNITS.map((u) => <option key={u}>{u}</option>)}</Select></Field>
          <Field label="Quantity"><Input type="number" {...register('quantity')} /></Field>
          <Field label="Material"><Input {...register('material')} /></Field>
          <Field label="Finishing" className="sm:col-span-2"><Input {...register('finishing')} /></Field>
          <Field label="Special instructions" className="sm:col-span-2"><Textarea rows={2} {...register('specialInstructions')} /></Field>
          <Field label="Start date"><Input type="date" {...register('startDate')} /></Field>
          <Field label="Production deadline" hint="Assigned staff are notified of changes"><Input type="date" {...register('productionDeadline')} /></Field>
          <Field label="Delivery date"><Input type="date" {...register('deliveryDate')} /></Field>
          <Field label="Next action"><Input {...register('nextAction')} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" {...register('installationRequired')} /> Installation required</label>
          <Field label="Installation details" className="sm:col-span-2"><Textarea rows={2} {...register('installationDetails')} /></Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="h-4 w-4" {...register('isBlocked')} /> Job is blocked</label>
          {blocked && <Field label="Blockers" className="sm:col-span-2"><Textarea rows={2} {...register('blockers')} /></Field>}
          {can(P.PAYMENTS_RECORD) && <><Field label="Invoice reference"><Input {...register('invoiceRef')} /></Field><Field label="Payment due date"><Input type="date" {...register('paymentDueDate')} /></Field></>}
          <DialogFooter className="sm:col-span-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={isSubmitting}>Save changes</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
