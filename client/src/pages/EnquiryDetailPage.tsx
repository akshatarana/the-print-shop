import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRightCircle, FileText, MessageSquare, Pencil, XCircle } from 'lucide-react';
import { api, errorMessage, fileUrl } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useSettings, useStaff } from '@/hooks/useData';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ConfirmDialog, EnquiryBadge, ErrorState, Field, KV, Loading, PageHeader, Pill } from '@/components/common';
import { FileUpload } from '@/components/FileUpload';
import { P, SOURCES, UNITS } from '@/utils/constants';
import { ago, fdate, humanize, isOverdue, money, toDateInput, toMinor, toMajorInput } from '@/utils/format';
import { cn } from '@/lib/utils';

export default function EnquiryDetailPage() {
  const { id } = useParams();
  const { can } = useAuth();
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['enquiry', id], queryFn: () => api.get(`/enquiries/${id}`) });
  const [dlg, setDlg] = useState<'quote' | 'convert' | 'edit' | 'lost' | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['enquiry', id] }); qc.invalidateQueries({ queryKey: ['enquiries'] }); };
  if (isLoading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  const { enquiry: e, quotations, interactions } = data;
  const open = !['won', 'lost'].includes(e.status);
  const manage = can(P.ENQUIRIES_MANAGE);

  return (
    <div>
      <PageHeader
        back={<Link to="/enquiries" className="mb-1 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Enquiries</Link>}
        title={<span className="flex flex-wrap items-center gap-2">{e.reference} <EnquiryBadge status={e.status} /></span>}
        description={<>{e.customer.name}{e.customer.company && ` · ${e.customer.company}`} · registered {fdate(e.createdAt)} by {e.createdBy?.name}</>}
        actions={
          <>
            {open && manage && <Button variant="outline" onClick={() => setDlg('edit')}><Pencil /> Edit</Button>}
            {open && can(P.QUOTATIONS_MANAGE) && <Button variant="outline" onClick={() => setDlg('quote')}><FileText /> New quotation</Button>}
            {open && manage && <Button variant="outline" onClick={() => setDlg('lost')}><XCircle /> Mark lost</Button>}
            {open && can(P.ENQUIRIES_CONVERT) && <Button onClick={() => setDlg('convert')}><ArrowRightCircle /> Convert to job</Button>}
            {e.job && <Button asChild><Link to={`/jobs/${e.job._id}`}>Open job {e.job.jobNumber}</Link></Button>}
          </>
        }
      />
      {e.status === 'lost' && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">Lost: {e.lostReason}</p>}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader><CardTitle className="text-base">Requirement</CardTitle></CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <KV label="Job type">{e.jobType}</KV>
                <KV label="Quantity">{e.quantity ?? '—'} {e.unit === 'pcs' ? 'pcs' : ''}</KV>
                <KV label="Dimensions">{e.dimensions ? `${e.dimensions} ${e.unit ?? ''}` : '—'}</KV>
                <KV label="Requirements" className="col-span-2 sm:col-span-3"><span className="whitespace-pre-wrap">{e.requirements}</span></KV>
                <KV label="Materials">{e.materials}</KV>
                <KV label="Finishing">{e.finishing}</KV>
                <KV label="Requested delivery">{fdate(e.requestedDeliveryDate)}</KV>
                <KV label="Quoted amount">{e.quotedAmount != null ? money(e.quotedAmount) : '—'}</KV>
                <KV label="Source">{SOURCES[e.source] ?? e.source}</KV>
                <KV label="Assigned to">{e.assignedTo?.name}</KV>
                <KV label="Next action">{e.nextAction}</KV>
                <KV label="Follow-up date"><span className={cn(open && isOverdue(e.followUpDate) && 'font-medium text-red-600')}>{fdate(e.followUpDate)}</span></KV>
                {e.internalNotes && <KV label="Internal notes" className="col-span-2 sm:col-span-3"><span className="whitespace-pre-wrap">{e.internalNotes}</span></KV>}
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0"><CardTitle className="text-base">Quotations</CardTitle></CardHeader>
            <CardContent>
              {!quotations.length ? <p className="py-4 text-center text-sm text-muted-foreground">No quotations yet.</p> : (
                <ul className="divide-y">{quotations.map((q: any) => (
                  <li key={q._id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <div className="min-w-0"><p className="font-medium">{q.reference} · {money(q.amount)}</p><p className="text-xs text-muted-foreground">{fdate(q.createdAt)} by {q.createdBy?.name}{q.validUntil && ` · valid until ${fdate(q.validUntil)}`}</p>{q.description && <p className="mt-0.5 text-xs">{q.description}</p>}</div>
                    <div className="flex items-center gap-2">
                      {q.attachment && <a className="text-xs text-primary hover:underline" href={fileUrl(q.attachment._id)} target="_blank" rel="noreferrer">{q.attachment.originalName}</a>}
                      <Pill className={q.status === 'accepted' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : q.status === 'superseded' ? 'bg-slate-50 text-slate-500' : 'bg-violet-50 text-violet-700 border-violet-200'}>{humanize(q.status)}</Pill>
                    </div>
                  </li>
                ))}</ul>
              )}
            </CardContent>
          </Card>
        </div>
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Customer</CardTitle></CardHeader>
            <CardContent className="space-y-1 text-sm">
              <Link to={`/customers/${e.customer._id}`} className="font-medium hover:underline">{e.customer.name}</Link>
              {e.customer.company && <p>{e.customer.company}</p>}
              <p><a href={`tel:${e.customer.phone}`} className="text-primary">{e.customer.phone}</a></p>
              {e.customer.email && <p><a href={`mailto:${e.customer.email}`} className="text-primary">{e.customer.email}</a></p>}
              {e.customer.address && <p className="text-muted-foreground">{e.customer.address}</p>}
            </CardContent>
          </Card>
          <Interactions enquiry={e} interactions={interactions} canLog={open && manage} onDone={refresh} />
        </div>
      </div>
      <QuotationDialog open={dlg === 'quote'} onOpenChange={(o) => setDlg(o ? 'quote' : null)} enquiryId={e._id} onDone={refresh} />
      <ConvertDialog open={dlg === 'convert'} onOpenChange={(o) => setDlg(o ? 'convert' : null)} enquiry={e} quotations={quotations} />
      <EditEnquiryDialog open={dlg === 'edit'} onOpenChange={(o) => setDlg(o ? 'edit' : null)} enquiry={e} onDone={refresh} />
      <ConfirmDialog open={dlg === 'lost'} onOpenChange={(o) => setDlg(o ? 'lost' : null)} title={`Mark ${e.reference} as lost?`} reasonLabel="Why was it lost?" reasonMin={3} confirmLabel="Mark lost" destructive
        onConfirm={async (reason) => { try { await api.post(`/enquiries/${e._id}/status`, { status: 'lost', lostReason: reason }); toast.success('Enquiry marked lost'); refresh(); } catch (err) { toast.error(errorMessage(err)); throw err; } }} />
    </div>
  );
}

function Interactions({ enquiry, interactions, canLog, onDone }: { enquiry: any; interactions: any[]; canLog: boolean; onDone: () => void }) {
  const { register, handleSubmit, reset, formState: { isSubmitting } } = useForm({ defaultValues: { channel: 'call', summary: '', followUpDate: '', nextAction: '' } });
  const submit = async (v: any) => {
    if (!v.summary.trim()) return toast.error('Write what was discussed');
    try { await api.post(`/enquiries/${enquiry._id}/interactions`, { ...v, followUpDate: v.followUpDate || undefined, nextAction: v.nextAction || undefined }); toast.success('Interaction logged'); reset(); onDone(); } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2 text-base"><MessageSquare className="h-4 w-4" /> Customer communication</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {canLog && (
          <form onSubmit={handleSubmit(submit)} className="space-y-2 rounded-lg border bg-muted/30 p-3">
            <Select {...register('channel')}>{['call', 'whatsapp', 'email', 'visit', 'sms', 'other'].map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select>
            <Textarea placeholder="What was discussed?" rows={2} {...register('summary')} />
            <div className="grid grid-cols-2 gap-2"><Input type="date" aria-label="Next follow-up" {...register('followUpDate')} /><Input placeholder="Next action" {...register('nextAction')} /></div>
            <Button type="submit" size="sm" loading={isSubmitting}>Log interaction</Button>
          </form>
        )}
        {!interactions.length ? <p className="text-center text-sm text-muted-foreground">No interactions logged.</p> : (
          <ol className="space-y-3">{interactions.map((i) => (
            <li key={i._id} className="border-l-2 border-primary/30 pl-3 text-sm"><p className="text-xs text-muted-foreground">{humanize(i.channel)} · {i.by?.name} · {ago(i.createdAt)}</p><p className="whitespace-pre-wrap">{i.summary}</p></li>
          ))}</ol>
        )}
      </CardContent>
    </Card>
  );
}

function QuotationDialog({ open, onOpenChange, enquiryId, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; enquiryId: string; onDone: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const { register, handleSubmit, reset } = useForm({ defaultValues: { amount: '', description: '', validUntil: '' } });
  const submit = async (v: any) => {
    if (!(Number(v.amount) >= 0) || v.amount === '') return toast.error('Enter the quoted amount');
    const form = new FormData();
    form.append('amount', String(toMinor(v.amount)));
    if (v.description) form.append('description', v.description);
    if (v.validUntil) form.append('validUntil', v.validUntil);
    if (files[0]) form.append('attachment', files[0]);
    setBusy(true);
    try { const q = await api.upload(`/enquiries/${enquiryId}/quotations`, form); toast.success(`Quotation ${q.reference} created`); reset(); setFiles([]); onOpenChange(false); onDone(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>New quotation</DialogTitle><DialogDescription>A reference number is generated automatically. Earlier open quotations are marked superseded.</DialogDescription></DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="space-y-3">
          <Field label="Quoted amount" required><Input type="number" step="0.01" min="0" inputMode="decimal" {...register('amount')} /></Field>
          <Field label="Description / line items"><Textarea {...register('description')} /></Field>
          <Field label="Valid until"><Input type="date" {...register('validUntil')} /></Field>
          <Field label="Quotation attachment (PDF / image)"><FileUpload url="" field="attachment" accept=".pdf,.jpg,.jpeg,.png,.webp" collectOnly={setFiles} /></Field>
          <DialogFooter><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" loading={busy}>Create quotation</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ConvertDialog({ open, onOpenChange, enquiry: e, quotations }: { open: boolean; onOpenChange: (o: boolean) => void; enquiry: any; quotations: any[] }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const { can } = useAuth();
  const { data: settings } = useSettings();
  const latest = quotations.find((q) => q._id === e.latestQuotation?._id || q._id === e.latestQuotation) ?? quotations[0];
  const { register, handleSubmit, watch, formState: { isSubmitting } } = useForm({
    values: {
      jobType: e.jobType ?? '', description: e.requirements ?? '', dimensions: e.dimensions ?? '', unit: e.unit ?? '', quantity: e.quantity ?? '', material: e.materials ?? '', finishing: e.finishing ?? '',
      specialInstructions: '', priority: 'normal', productionDeadline: '', deliveryDate: toDateInput(e.requestedDeliveryDate), installationRequired: false, installationDetails: '',
      orderValue: toMajorInput(latest?.amount ?? e.quotedAmount), quotationId: latest?._id ?? '',
    },
  });
  const install = watch('installationRequired');
  const submit = async (v: any) => {
    try {
      const body: any = { ...v, quantity: v.quantity === '' ? undefined : Number(v.quantity), unit: v.unit || undefined, quotationId: v.quotationId || undefined, productionDeadline: v.productionDeadline || undefined, deliveryDate: v.deliveryDate || undefined };
      if (can(P.FINANCE_VIEW) && v.orderValue !== '') body.orderValue = toMinor(v.orderValue); else delete body.orderValue;
      const job = await api.post(`/enquiries/${e._id}/convert`, body);
      toast.success(`Job ${job.jobNumber} created`);
      qc.invalidateQueries();
      onOpenChange(false);
      nav(`/jobs/${job._id}`);
    } catch (err) { toast.error(errorMessage(err)); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>Convert {e.reference} to a job</DialogTitle><DialogDescription>Customer and requirement details are copied over. A unique job number is generated and the enquiry is marked Won.</DialogDescription></DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="grid gap-3 sm:grid-cols-2">
          <Field label="Job type" required><Select {...register('jobType', { required: true })}>{settings?.jobTypes?.map((t: string) => <option key={t}>{t}</option>)}</Select></Field>
          <Field label="Priority"><Select {...register('priority')}>{['low', 'normal', 'high', 'urgent'].map((p) => <option key={p} value={p}>{humanize(p)}</option>)}</Select></Field>
          <Field label="Product description" className="sm:col-span-2"><Textarea {...register('description')} /></Field>
          <Field label="Dimensions"><Input {...register('dimensions')} /></Field>
          <Field label="Unit"><Select {...register('unit')}><option value="">—</option>{UNITS.map((u) => <option key={u}>{u}</option>)}</Select></Field>
          <Field label="Quantity"><Input type="number" {...register('quantity')} /></Field>
          <Field label="Material"><Input {...register('material')} /></Field>
          <Field label="Finishing" className="sm:col-span-2"><Input {...register('finishing')} /></Field>
          <Field label="Special instructions" className="sm:col-span-2"><Textarea rows={2} {...register('specialInstructions')} /></Field>
          <Field label="Production deadline"><Input type="date" {...register('productionDeadline')} /></Field>
          <Field label="Delivery date"><Input type="date" {...register('deliveryDate')} /></Field>
          {quotations.length > 0 && <Field label="Accepted quotation"><Select {...register('quotationId')}>{quotations.map((q) => <option key={q._id} value={q._id}>{q.reference} · {money(q.amount)}</option>)}</Select></Field>}
          {can(P.FINANCE_VIEW) && <Field label="Agreed order value" hint="Defaults to the quotation amount"><Input type="number" step="0.01" {...register('orderValue')} /></Field>}
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="h-4 w-4" {...register('installationRequired')} /> Installation required</label>
          {install && <Field label="Installation details" className="sm:col-span-2"><Textarea rows={2} {...register('installationDetails')} /></Field>}
          <DialogFooter className="sm:col-span-2"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" loading={isSubmitting}>Create job</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditEnquiryDialog({ open, onOpenChange, enquiry: e, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; enquiry: any; onDone: () => void }) {
  const { data: staff } = useStaff(['support', 'operations', 'owner']);
  const { register, handleSubmit, formState: { isSubmitting } } = useForm({
    values: { requirements: e.requirements, dimensions: e.dimensions ?? '', materials: e.materials ?? '', finishing: e.finishing ?? '', quantity: e.quantity ?? '', assignedTo: e.assignedTo?._id ?? '', nextAction: e.nextAction ?? '', followUpDate: toDateInput(e.followUpDate), internalNotes: e.internalNotes ?? '', following: e.status === 'following_up' },
  });
  const submit = async (v: any) => {
    try {
      const { following, ...rest } = v;
      await api.patch(`/enquiries/${e._id}`, { ...rest, quantity: v.quantity === '' ? undefined : Number(v.quantity), followUpDate: v.followUpDate || null, assignedTo: v.assignedTo || undefined });
      if (following && e.status !== 'following_up') await api.post(`/enquiries/${e._id}/status`, { status: 'following_up' });
      toast.success('Enquiry updated'); onOpenChange(false); onDone();
    } catch (err) { toast.error(errorMessage(err)); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader><DialogTitle>Edit enquiry</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="grid gap-3 sm:grid-cols-2">
          <Field label="Requirements" className="sm:col-span-2"><Textarea {...register('requirements')} /></Field>
          <Field label="Dimensions"><Input {...register('dimensions')} /></Field>
          <Field label="Quantity"><Input type="number" {...register('quantity')} /></Field>
          <Field label="Materials"><Input {...register('materials')} /></Field>
          <Field label="Finishing"><Input {...register('finishing')} /></Field>
          <Field label="Assigned employee"><Select {...register('assignedTo')}>{staff?.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</Select></Field>
          <Field label="Follow-up date"><Input type="date" {...register('followUpDate')} /></Field>
          <Field label="Next action" className="sm:col-span-2"><Input {...register('nextAction')} /></Field>
          <Field label="Internal notes" className="sm:col-span-2"><Textarea rows={2} {...register('internalNotes')} /></Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="h-4 w-4" {...register('following')} /> Status: Following up</label>
          <DialogFooter className="sm:col-span-2"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" loading={isSubmitting}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
