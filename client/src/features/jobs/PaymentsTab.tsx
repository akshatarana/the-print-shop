import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { BadgeCheck, Plus, RotateCcw, Scale, Receipt, Handshake, Pencil } from 'lucide-react';
import { api, errorMessage, fileUrl } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ConfirmDialog, Field, Loading, PaymentBadge, Pill } from '@/components/common';
import { FileUpload } from '@/components/FileUpload';
import { P, PAYMENT_METHODS } from '@/utils/constants';
import { fdate, fdatetime, humanize, money, toMinor, toMajorInput } from '@/utils/format';
import { cn } from '@/lib/utils';

export function PaymentsTab({ job }: { job: any }) {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [dlg, setDlg] = useState<'pay' | 'adj' | 'credit' | 'value' | null>(null);
  const [reverse, setReverse] = useState<any>(null);
  const { data, isLoading } = useQuery({ queryKey: ['finance', job._id], queryFn: () => api.get(`/jobs/${job._id}/finance`) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['finance', job._id] }); qc.invalidateQueries({ queryKey: ['job', job._id] }); qc.invalidateQueries({ queryKey: ['dashboard'] }); };
  if (isLoading) return <Loading />;
  const s = data.summary;
  const verify = async (p: any) => { try { await api.post(`/payments/${p._id}/verify`); toast.success('Payment verified'); refresh(); } catch (e) { toast.error(errorMessage(e)); } };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card className="p-4"><p className="text-xs text-muted-foreground">Order value</p><p className="mt-1 text-lg font-semibold">{money(s.orderValue)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Charges − discounts</p><p className="mt-1 text-lg font-semibold">{money(s.additionalCharges - s.discounts)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Paid (verified) − refunds</p><p className="mt-1 text-lg font-semibold text-emerald-700">{money(s.payments - s.refunds)}</p>{s.pendingVerification > 0 && <p className="text-xs text-amber-700">{money(s.pendingVerification)} awaiting verification</p>}</Card>
        <Card className={cn('p-4', s.balance > 0 ? 'border-red-200' : 'border-emerald-200')}><p className="text-xs text-muted-foreground">Outstanding balance</p><p className={cn('mt-1 text-lg font-semibold', s.balance > 0 ? 'text-red-700' : 'text-emerald-700')}>{money(s.balance)}</p><PaymentBadge status={s.paymentStatus} /></Card>
      </div>
      <p className="text-xs text-muted-foreground">Outstanding = Order value + Additional charges − Discounts − Verified payments + Refunds. Transactions are never deleted; corrections are reversal entries.</p>
      <div className="flex flex-wrap gap-2">
        {can(P.PAYMENTS_RECORD) && <Button onClick={() => setDlg('pay')}><Plus /> Record payment</Button>}
        {can(P.PAYMENTS_ADJUST) && <Button variant="outline" onClick={() => setDlg('adj')}><Scale /> Charge / discount</Button>}
        {can(P.PAYMENTS_ADJUST) && job.stage !== 'cancelled' && <Button variant="outline" onClick={() => setDlg('value')}><Pencil /> Change order value</Button>}
        {can(P.CREDIT_TERMS_APPROVE) && <Button variant="outline" onClick={() => setDlg('credit')}><Handshake /> Credit terms</Button>}
      </div>
      {data.creditTerms?.approved && <p className="rounded-md border border-violet-200 bg-violet-50 px-3 py-2 text-sm text-violet-900">Approved credit terms: {data.creditTerms.days ?? '—'} days{data.creditTerms.notes && ` – ${data.creditTerms.notes}`}</p>}
      {(data.invoiceRef || data.paymentDueDate) && <p className="text-sm text-muted-foreground">Invoice {data.invoiceRef ?? '—'} · due {fdate(data.paymentDueDate)}</p>}
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Receipt className="h-4 w-4" /> Payments</CardTitle></CardHeader>
        <CardContent className="p-0 sm:p-0">
          {!data.payments.length ? <p className="px-5 pb-5 text-sm text-muted-foreground">No payments recorded.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Type</TableHead><TableHead>Method / ref</TableHead><TableHead className="text-right">Amount</TableHead><TableHead>Status</TableHead><TableHead>Recorded</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>{data.payments.map((p: any) => (
                <TableRow key={p._id} className={p.reversed ? 'opacity-60' : ''}>
                  <TableCell className="whitespace-nowrap">{fdate(p.paidAt)}</TableCell>
                  <TableCell>{humanize(p.kind)}</TableCell>
                  <TableCell>{PAYMENT_METHODS[p.method]}{p.transactionRef && <span className="block text-xs text-muted-foreground">{p.transactionRef}</span>}{p.evidence && <a className="block text-xs text-primary" target="_blank" rel="noreferrer" href={fileUrl(p.evidence._id)}>Evidence</a>}</TableCell>
                  <TableCell className={cn('text-right tabular-nums', p.reversed && 'line-through')}>{p.kind === 'refund' ? '−' : ''}{money(p.amount)}</TableCell>
                  <TableCell>{p.reversed ? <Pill className="bg-slate-100 text-slate-600">Reversed</Pill> : p.verified ? <Pill className="bg-emerald-50 text-emerald-700 border-emerald-200">Verified</Pill> : <Pill className="bg-amber-50 text-amber-800 border-amber-200">Pending</Pill>}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{p.recordedBy?.name}{p.verifiedBy && <span className="block">verified by {p.verifiedBy.name}</span>}</TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    {!p.verified && !p.reversed && can(P.PAYMENTS_VERIFY) && <Button size="sm" variant="success" onClick={() => verify(p)}><BadgeCheck /> Verify</Button>}
                    {!p.reversed && can(P.PAYMENTS_ADJUST) && <Button size="sm" variant="ghost" onClick={() => setReverse(p)}><RotateCcw /> Reverse</Button>}
                  </TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      {data.adjustments.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Adjustments & corrections</CardTitle></CardHeader>
          <CardContent><ul className="divide-y text-sm">{data.adjustments.map((a: any) => (
            <li key={a._id} className="flex flex-wrap justify-between gap-2 py-2">
              <span><b>{humanize(a.type)}</b>{a.type === 'order_value_change' ? ` ${money(a.fromValue)} → ${money(a.toValue)}` : ` ${money(a.amount)}`} – {a.reason}</span>
              <span className="text-xs text-muted-foreground">{a.createdBy?.name} · {fdatetime(a.createdAt)}</span>
            </li>
          ))}</ul></CardContent>
        </Card>
      )}
      {dlg === 'pay' && <PaymentDialog job={job} balance={s.balance} onClose={() => setDlg(null)} onDone={refresh} />}
      {dlg === 'adj' && <AdjustmentDialog job={job} onClose={() => setDlg(null)} onDone={refresh} />}
      {dlg === 'credit' && <CreditDialog job={job} current={data.creditTerms} onClose={() => setDlg(null)} onDone={refresh} />}
      {dlg === 'value' && <OrderValueDialog job={job} current={s.orderValue} onClose={() => setDlg(null)} onDone={refresh} />}
      <ConfirmDialog open={!!reverse} onOpenChange={(o) => !o && setReverse(null)} title={`Reverse ${reverse ? money(reverse.amount) : ''} ${reverse?.kind}?`} description="The original entry stays on record, marked reversed, with a reversal entry carrying your reason." reasonLabel="Reason for reversal" reasonMin={5} confirmLabel="Reverse payment" destructive
        onConfirm={async (reason) => { try { await api.post(`/payments/${reverse._id}/reverse`, { reason }); toast.success('Payment reversed'); refresh(); } catch (e) { toast.error(errorMessage(e)); throw e; } }} />
    </div>
  );
}

function PaymentDialog({ job, balance, onClose, onDone }: { job: any; balance: number; onClose: () => void; onDone: () => void }) {
  const { can } = useAuth();
  const [files, setFiles] = useState<File[]>([]);
  const { register, handleSubmit, formState: { isSubmitting } } = useForm({ defaultValues: { kind: job.paymentCleared ? 'receipt' : 'advance', amount: balance > 0 ? toMajorInput(balance) : '', method: 'bank_transfer', paidAt: new Date().toISOString().slice(0, 10), transactionRef: '', notes: '', verifyNow: false } });
  const submit = async (v: any) => {
    if (!(Number(v.amount) > 0)) return toast.error('Enter an amount');
    const form = new FormData();
    form.append('kind', v.kind); form.append('amount', String(toMinor(v.amount))); form.append('method', v.method); form.append('paidAt', v.paidAt);
    if (v.transactionRef) form.append('transactionRef', v.transactionRef);
    if (v.notes) form.append('notes', v.notes);
    form.append('verifyNow', v.verifyNow ? 'true' : 'false');
    if (files[0]) form.append('evidence', files[0]);
    try { await api.upload(`/jobs/${job._id}/payments`, form); toast.success('Payment recorded'); onClose(); onDone(); } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Record payment – {job.jobNumber}</DialogTitle><DialogDescription>Only verified payments reduce the balance and clear the production gate.</DialogDescription></DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="grid gap-3 sm:grid-cols-2">
          <Field label="Type"><Select {...register('kind')}><option value="advance">Advance</option><option value="receipt">Receipt / final payment</option><option value="refund">Refund to customer</option></Select></Field>
          <Field label="Amount" required><Input type="number" step="0.01" min="0" inputMode="decimal" {...register('amount')} /></Field>
          <Field label="Method"><Select {...register('method')}>{Object.entries(PAYMENT_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label="Payment date"><Input type="date" {...register('paidAt')} /></Field>
          <Field label="Transaction reference" className="sm:col-span-2"><Input {...register('transactionRef')} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} {...register('notes')} /></Field>
          <Field label="Receipt / proof (optional)" className="sm:col-span-2"><FileUpload url="" field="evidence" accept=".jpg,.jpeg,.png,.webp,.pdf" camera collectOnly={setFiles} /></Field>
          {can(P.PAYMENTS_VERIFY) && <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="h-4 w-4" {...register('verifyNow')} /> I have confirmed this money was received (verify now)</label>}
          <DialogFooter className="sm:col-span-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={isSubmitting}>Record</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AdjustmentDialog({ job, onClose, onDone }: { job: any; onClose: () => void; onDone: () => void }) {
  const { register, handleSubmit, formState: { isSubmitting } } = useForm({ defaultValues: { type: 'additional_charge', amount: '', reason: '' } });
  const submit = async (v: any) => {
    if (!(Number(v.amount) > 0) || !v.reason.trim()) return toast.error('Enter an amount and reason');
    try { await api.post(`/jobs/${job._id}/adjustments`, { ...v, amount: toMinor(v.amount) }); toast.success('Adjustment recorded'); onClose(); onDone(); } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Additional charge or discount</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="space-y-3">
          <Field label="Type"><Select {...register('type')}><option value="additional_charge">Additional charge</option><option value="discount">Discount</option></Select></Field>
          <Field label="Amount"><Input type="number" step="0.01" {...register('amount')} /></Field>
          <Field label="Reason" required><Textarea rows={2} {...register('reason')} /></Field>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={isSubmitting}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CreditDialog({ job, current, onClose, onDone }: { job: any; current: any; onClose: () => void; onDone: () => void }) {
  const { register, handleSubmit, formState: { isSubmitting } } = useForm({ defaultValues: { approved: current?.approved ?? true, days: current?.days ?? 30, notes: current?.notes ?? '' } });
  const submit = async (v: any) => {
    try { await api.post(`/jobs/${job._id}/credit-terms`, { approved: v.approved, days: Number(v.days), notes: v.notes }); toast.success('Credit terms saved'); onClose(); onDone(); } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Credit terms</DialogTitle><DialogDescription>Approved credit terms clear the payment gate for production and allow completion with a balance.</DialogDescription></DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="space-y-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" {...register('approved')} /> Credit terms approved</label>
          <Field label="Days"><Input type="number" {...register('days')} /></Field>
          <Field label="Notes"><Textarea rows={2} {...register('notes')} /></Field>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={isSubmitting}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function OrderValueDialog({ job, current, onClose, onDone }: { job: any; current: number; onClose: () => void; onDone: () => void }) {
  const { register, handleSubmit, formState: { isSubmitting } } = useForm({ defaultValues: { orderValue: toMajorInput(current), reason: '' } });
  const submit = async (v: any) => {
    if (!v.reason.trim()) return toast.error('Give a reason');
    try { await api.post(`/jobs/${job._id}/order-value`, { orderValue: toMinor(v.orderValue), reason: v.reason }); toast.success('Order value changed'); onClose(); onDone(); } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Change agreed order value</DialogTitle><DialogDescription>The previous value is kept in the adjustment history.</DialogDescription></DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="space-y-3">
          <Field label="New order value"><Input type="number" step="0.01" {...register('orderValue')} /></Field>
          <Field label="Reason" required><Textarea rows={2} {...register('reason')} /></Field>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={isSubmitting}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
