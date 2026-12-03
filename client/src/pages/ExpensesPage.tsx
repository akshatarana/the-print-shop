import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Ban, Plus, Receipt } from 'lucide-react';
import { api, errorMessage, fileUrl } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ConfirmDialog, EmptyState, ErrorState, Field, Loading, PageHeader, Pagination } from '@/components/common';
import { FileUpload } from '@/components/FileUpload';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '@/utils/constants';
import { fdate, money, toMinor } from '@/utils/format';

export default function ExpensesPage() {
  const qc = useQueryClient();
  const [cat, setCat] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [voided, setVoided] = useState(false);
  const [open, setOpen] = useState(false);
  const [voidItem, setVoidItem] = useState<any>(null);
  const { data, isLoading, error } = useQuery({ queryKey: ['expenses', cat, from, to, page, voided], queryFn: () => api.getPaged('/expenses', { category: cat, from, to, page, includeVoided: voided || undefined }) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['expenses'] });
  return (
    <div>
      <PageHeader title="Expenses" description="Basic expense recording. Entries are voided with a reason, never deleted." actions={<Button onClick={() => setOpen(true)}><Plus /> Record expense</Button>} />
      <Card className="mb-4 grid gap-2 p-3 sm:grid-cols-4">
        <Select value={cat} onChange={(e) => { setCat(e.target.value); setPage(1); }} aria-label="Category"><option value="">All categories</option>{Object.entries(EXPENSE_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
        <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={voided} onChange={(e) => setVoided(e.target.checked)} /> Include voided</label>
      </Card>
      {isLoading ? <Loading /> : error ? <ErrorState error={error} /> : !data?.data.length ? <EmptyState icon={Receipt} title="No expenses" /> : (
        <>
          <Card>
            <div className="border-b px-4 py-3 text-right text-sm font-semibold">Total {money(data.meta.totalAmount as number)}</div>
            <Table>
              <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Category</TableHead><TableHead>Description</TableHead><TableHead>Paid to</TableHead><TableHead>Job</TableHead><TableHead className="text-right">Amount</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>{data.data.map((e: any) => (
                <TableRow key={e._id} className={e.voided ? 'opacity-50' : ''}>
                  <TableCell className="whitespace-nowrap">{fdate(e.spentAt)}</TableCell>
                  <TableCell>{EXPENSE_CATEGORIES[e.category]}</TableCell>
                  <TableCell>{e.description}{e.receipt && <a className="block text-xs text-primary" href={fileUrl(e.receipt)} target="_blank" rel="noreferrer">Receipt</a>}{e.voided && <span className="block text-xs text-red-700">Voided: {e.voidReason}</span>}</TableCell>
                  <TableCell>{e.paidTo}<div className="text-xs text-muted-foreground">{PAYMENT_METHODS[e.method]} {e.reference}</div></TableCell>
                  <TableCell>{e.job?.jobNumber ?? '—'}</TableCell>
                  <TableCell className={`text-right tabular-nums ${e.voided ? 'line-through' : ''}`}>{money(e.amount)}</TableCell>
                  <TableCell>{!e.voided && <Button variant="ghost" size="sm" onClick={() => setVoidItem(e)}><Ban /> Void</Button>}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </Card>
          <Pagination page={data.meta.page} pages={data.meta.pages} total={data.meta.total} onPage={setPage} />
        </>
      )}
      {open && <ExpenseDialog onClose={() => setOpen(false)} onDone={refresh} />}
      <ConfirmDialog open={!!voidItem} onOpenChange={(o) => !o && setVoidItem(null)} title={`Void expense of ${voidItem ? money(voidItem.amount) : ''}?`} reasonLabel="Reason" reasonMin={5} destructive confirmLabel="Void expense"
        onConfirm={async (reason) => { try { await api.post(`/expenses/${voidItem._id}/void`, { reason }); toast.success('Expense voided'); refresh(); } catch (e) { toast.error(errorMessage(e)); throw e; } }} />
    </div>
  );
}

function ExpenseDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const jobs = useQuery({ queryKey: ['jobs', 'pick-all'], queryFn: () => api.get('/jobs', { limit: 200 }) });
  const { register, handleSubmit, formState: { isSubmitting } } = useForm({ defaultValues: { category: 'materials', description: '', amount: '', spentAt: new Date().toISOString().slice(0, 10), paidTo: '', method: 'cash', reference: '', job: '' } });
  const submit = async (v: any) => {
    if (!v.description.trim() || !(Number(v.amount) > 0)) return toast.error('Enter a description and amount');
    const form = new FormData();
    Object.entries({ ...v, amount: String(toMinor(v.amount)) }).forEach(([k, val]) => val && form.append(k, String(val)));
    if (files[0]) form.append('receipt', files[0]);
    try { await api.upload('/expenses', form); toast.success('Expense recorded'); onClose(); onDone(); } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Record expense</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="grid gap-3 sm:grid-cols-2">
          <Field label="Category"><Select {...register('category')}>{Object.entries(EXPENSE_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label="Amount" required><Input type="number" step="0.01" {...register('amount')} /></Field>
          <Field label="Description" required className="sm:col-span-2"><Textarea rows={2} {...register('description')} /></Field>
          <Field label="Date"><Input type="date" {...register('spentAt')} /></Field>
          <Field label="Paid to"><Input {...register('paidTo')} /></Field>
          <Field label="Method"><Select {...register('method')}>{Object.entries(PAYMENT_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label="Reference"><Input {...register('reference')} /></Field>
          <Field label="Related job (optional)" className="sm:col-span-2"><Select {...register('job')}><option value="">None</option>{jobs.data?.map((j: any) => <option key={j._id} value={j._id}>{j.jobNumber} – {j.customer?.company || j.customer?.name}</option>)}</Select></Field>
          <Field label="Receipt" className="sm:col-span-2"><FileUpload url="" field="receipt" accept=".jpg,.jpeg,.png,.webp,.pdf" camera collectOnly={setFiles} /></Field>
          <DialogFooter className="sm:col-span-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={isSubmitting}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
