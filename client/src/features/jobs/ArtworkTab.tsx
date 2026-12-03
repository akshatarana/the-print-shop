import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { CheckCircle2, Download, FileImage, Send, XCircle } from 'lucide-react';
import { api, errorMessage, fileUrl } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, Field, Loading, Pill } from '@/components/common';
import { FileUpload } from '@/components/FileUpload';
import { P } from '@/utils/constants';
import { fdate, fdatetime, humanize } from '@/utils/format';

const VSTYLE: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-700 border-slate-200', submitted: 'bg-amber-50 text-amber-800 border-amber-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200', rejected: 'bg-red-50 text-red-700 border-red-200',
};

export function ArtworkTab({ job }: { job: any }) {
  const { can, user } = useAuth();
  const qc = useQueryClient();
  const [decide, setDecide] = useState<any>(null);
  const [notes, setNotes] = useState('');
  const { data, isLoading } = useQuery({ queryKey: ['artwork', job._id], queryFn: () => api.get(`/jobs/${job._id}/artwork`) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['artwork', job._id] }); qc.invalidateQueries({ queryKey: ['job', job._id] }); qc.invalidateQueries({ queryKey: ['approvals'] }); };
  const canUpload = can(P.ARTWORK_UPLOAD) && ['confirmed', 'design', 'customer_approval'].includes(job.stage);
  const submit = async (v: any) => {
    try { await api.post(`/artwork/${v._id}/submit`); toast.success(`v${v.version} submitted for customer approval`); refresh(); } catch (e) { toast.error(errorMessage(e)); }
  };
  if (isLoading) return <Loading />;
  return (
    <div className="space-y-4">
      {canUpload && (
        <Card>
          <CardHeader><CardTitle className="text-base">Upload artwork version</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <Input placeholder="Notes for this version (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
            <FileUpload url={`/jobs/${job._id}/artwork`} field="file" accept=".pdf,.ai,.eps,.psd,.cdr,.svg,.tif,.tiff,.jpg,.jpeg,.png,.webp,.zip" extra={{ notes }} buttonLabel="Upload artwork" onDone={() => { setNotes(''); refresh(); }} />
          </CardContent>
        </Card>
      )}
      {!data.versions.length ? <EmptyState icon={FileImage} title="No artwork uploaded yet" /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.versions.map((v: any) => {
            const isImg = /^image\/(jpeg|png|webp)/.test(v.file?.mimeType);
            return (
              <Card key={v._id} className={v._id === (data.approvedArtwork ?? '') ? 'ring-2 ring-emerald-400' : ''}>
                <a href={fileUrl(v.file._id)} target="_blank" rel="noreferrer" className="block aspect-[4/3] overflow-hidden rounded-t-xl bg-muted">
                  {isImg ? <img src={fileUrl(v.file._id, { compressed: true })} alt={`Artwork v${v.version}`} className="h-full w-full object-contain" loading="lazy" /> : <div className="flex h-full items-center justify-center text-sm text-muted-foreground"><FileImage className="mr-2 h-5 w-5" />{v.file.originalName}</div>}
                </a>
                <div className="space-y-2 p-3">
                  <div className="flex items-center justify-between"><p className="font-semibold">Version {v.version}</p><Pill className={VSTYLE[v.status]}>{humanize(v.status)}</Pill></div>
                  <p className="text-xs text-muted-foreground">{v.uploadedBy?.name} · {fdatetime(v.createdAt)}</p>
                  {v.notes && <p className="text-sm">{v.notes}</p>}
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline" size="sm"><a href={fileUrl(v.file._id, { download: true })}><Download /> Download</a></Button>
                    {v.status === 'draft' && can(P.ARTWORK_UPLOAD) && canUpload && <Button size="sm" onClick={() => submit(v)}><Send /> Submit for approval</Button>}
                    {v.status === 'submitted' && can(P.ARTWORK_RECORD_APPROVAL) && v.uploadedBy?._id !== user?.id && <Button size="sm" variant="success" onClick={() => setDecide(v)}><CheckCircle2 /> Record customer decision</Button>}
                  </div>
                  {v.status === 'submitted' && can(P.ARTWORK_RECORD_APPROVAL) && v.uploadedBy?._id === user?.id && <p className="text-xs text-muted-foreground">You uploaded this version, so someone else must record the customer's decision.</p>}
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {data.approvals.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Approval history</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y">{data.approvals.map((a: any) => {
              const v = data.versions.find((x: any) => x._id === a.artworkVersion);
              return (
                <li key={a._id} className="flex flex-wrap items-start justify-between gap-2 py-2.5 text-sm">
                  <div>
                    <p className="flex items-center gap-1.5 font-medium">{a.decision === 'approved' ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <XCircle className="h-4 w-4 text-red-600" />} v{v?.version} {a.decision} on {fdate(a.decisionDate)}</p>
                    <p className="text-xs text-muted-foreground">via {humanize(a.channel)}{a.customerContact && ` · ${a.customerContact}`} · recorded by {a.recordedBy?.name}</p>
                    {a.comments && <p className="mt-0.5">“{a.comments}”</p>}
                  </div>
                  {a.evidence && <a className="text-xs text-primary hover:underline" href={fileUrl(a.evidence._id)} target="_blank" rel="noreferrer">Evidence: {a.evidence.originalName}</a>}
                </li>
              );
            })}</ul>
          </CardContent>
        </Card>
      )}
      {decide && <DecisionDialog version={decide} onClose={() => setDecide(null)} onDone={refresh} />}
    </div>
  );
}

function DecisionDialog({ version, onClose, onDone }: { version: any; onClose: () => void; onDone: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const { register, handleSubmit, watch, formState: { isSubmitting } } = useForm({ defaultValues: { decision: 'approved', decisionDate: new Date().toISOString().slice(0, 10), channel: 'whatsapp', customerContact: '', comments: '' } });
  const decision = watch('decision');
  const submit = async (v: any) => {
    if (v.decision === 'approved' && !files.length && !v.customerContact) return toast.error('Attach evidence or name the customer contact who approved');
    if (v.decision === 'rejected' && !v.comments) return toast.error('Record the customer\'s revision comments');
    const form = new FormData();
    Object.entries(v).forEach(([k, val]) => val && form.append(k, String(val)));
    if (files[0]) form.append('evidence', files[0]);
    try { await api.upload(`/artwork/${version._id}/decision`, form); toast.success(v.decision === 'approved' ? 'Approval recorded' : 'Revision request recorded – designer notified'); onClose(); onDone(); } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Customer decision – artwork v{version.version}</DialogTitle><DialogDescription>Record what the customer told you. This is permanent and appears in the job history.</DialogDescription></DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="grid gap-3 sm:grid-cols-2">
          <Field label="Decision"><Select {...register('decision')}><option value="approved">Approved</option><option value="rejected">Revisions requested</option></Select></Field>
          <Field label="Decision date"><Input type="date" {...register('decisionDate')} /></Field>
          <Field label="Received via"><Select {...register('channel')}>{['whatsapp', 'email', 'in_person', 'phone', 'other'].map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select></Field>
          <Field label="Customer contact"><Input placeholder="Who approved?" {...register('customerContact')} /></Field>
          <Field label={decision === 'rejected' ? 'Revision comments' : 'Comments'} required={decision === 'rejected'} className="sm:col-span-2"><Textarea {...register('comments')} /></Field>
          <Field label="Approval evidence (screenshot, email PDF)" className="sm:col-span-2"><FileUpload url="" field="evidence" accept=".jpg,.jpeg,.png,.webp,.pdf" camera collectOnly={setFiles} /></Field>
          <DialogFooter className="sm:col-span-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={isSubmitting} variant={decision === 'approved' ? 'success' : 'destructive'}>{decision === 'approved' ? 'Record approval' : 'Request revisions'}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
