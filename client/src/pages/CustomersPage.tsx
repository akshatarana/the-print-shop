import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Download, Plus, Upload, Users } from 'lucide-react';
import { api, errorMessage, http } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useDebounce } from '@/hooks/useData';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, ErrorState, Field, Loading, PageHeader, Pagination } from '@/components/common';
import { P, SOURCES } from '@/utils/constants';
import { fdate } from '@/utils/format';

export const customerSchema = z.object({
  name: z.string().min(1, 'Required'), company: z.string().optional(), phone: z.string().min(5, 'Enter a valid phone number'),
  email: z.string().email('Invalid email').optional().or(z.literal('')), address: z.string().optional(), source: z.string().optional(), notes: z.string().optional(),
});
type CustomerForm = z.infer<typeof customerSchema>;

export function CustomerDialog({ open, onOpenChange, customer, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; customer?: any; onDone?: (c: any) => void }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<CustomerForm>({ resolver: zodResolver(customerSchema), values: customer ? { name: customer.name, company: customer.company ?? '', phone: customer.phone, email: customer.email ?? '', address: customer.address ?? '', source: customer.source ?? 'other', notes: customer.notes ?? '' } : { name: '', phone: '', source: 'walk_in' } as any });
  const submit = async (v: CustomerForm) => {
    try {
      const c = customer ? await api.patch(`/customers/${customer._id}`, v) : await api.post('/customers', v);
      toast.success(customer ? 'Customer updated' : 'Customer added');
      onOpenChange(false);
      onDone?.(c);
    } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{customer ? 'Edit customer' : 'New customer'}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="grid gap-3 sm:grid-cols-2" noValidate>
          <Field label="Customer name" required error={errors.name?.message}><Input {...register('name')} /></Field>
          <Field label="Company"><Input {...register('company')} /></Field>
          <Field label="Phone" required error={errors.phone?.message}><Input type="tel" {...register('phone')} /></Field>
          <Field label="Email" error={errors.email?.message}><Input type="email" {...register('email')} /></Field>
          <Field label="Address" className="sm:col-span-2"><Input {...register('address')} /></Field>
          <Field label="Enquiry source"><Select {...register('source')}>{Object.entries(SOURCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} {...register('notes')} /></Field>
          <DialogFooter className="sm:col-span-2"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" loading={isSubmitting}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const run = async (commit: boolean) => {
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    setBusy(true);
    try {
      const r = await api.upload(`/customers/import${commit ? '?commit=true' : ''}`, form);
      setPreview(r);
      if (commit) { toast.success(`Imported ${r.inserted} customers`); qc.invalidateQueries({ queryKey: ['customers'] }); }
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  const template = async () => {
    const r = await http.get('/customers/import/template', { responseType: 'blob' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(r.data); a.download = 'customers-import-template.csv'; a.click();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) { setPreview(null); setFile(null); } }}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader><DialogTitle>Import customers</DialogTitle><DialogDescription>Upload a CSV or Excel (.xlsx) file using the template columns. Rows are validated first; nothing is saved until you confirm. Existing phone numbers are skipped.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Button variant="link" className="h-auto p-0" onClick={template}><Download /> Download CSV template</Button>
          <Input type="file" accept=".csv,.xlsx" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); }} />
          {preview && (
            <div className="rounded-md border bg-muted/40 p-3 text-sm">
              <p>{preview.totalRows} rows · <b>{preview.valid}</b> ready to import · {preview.skippedExisting} already exist · {preview.errors.length} with errors{preview.committed && ` · ${preview.inserted} imported`}</p>
              {preview.errors.length > 0 && <ul className="mt-2 max-h-40 list-disc overflow-y-auto pl-5 text-xs text-red-700">{preview.errors.map((e: any) => <li key={e.row}>Row {e.row}: {e.message}</li>)}</ul>}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={!file} loading={busy && !preview} onClick={() => run(false)}>Validate</Button>
          <Button disabled={!preview || preview.committed || !preview.valid} loading={busy && !!preview} onClick={() => run(true)}>Import {preview?.valid ?? ''} customers</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function CustomersPage() {
  const { can } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [dlg, setDlg] = useState<'new' | 'import' | null>(null);
  const dq = useDebounce(q);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['customers', dq, page], queryFn: () => api.getPaged('/customers', { q: dq, page }), placeholderData: keepPreviousData });
  return (
    <div>
      <PageHeader title="Customers" description="Customer directory with enquiry and job history"
        actions={<>
          {can(P.CUSTOMERS_IMPORT) && <Button variant="outline" onClick={() => setDlg('import')}><Upload /> Import</Button>}
          {can(P.CUSTOMERS_MANAGE) && <Button onClick={() => setDlg('new')}><Plus /> New customer</Button>}
        </>} />
      <Card className="mb-4 p-3"><Input placeholder="Search name, company, phone or email…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></Card>
      {isLoading ? <Loading /> : error ? <ErrorState error={error} onRetry={refetch} /> : !data?.data.length ? <EmptyState icon={Users} title="No customers found" /> : (
        <>
          <Card className="hidden md:block">
            <Table>
              <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Company</TableHead><TableHead>Phone</TableHead><TableHead>Email</TableHead><TableHead>Source</TableHead><TableHead>Added</TableHead></TableRow></TableHeader>
              <TableBody>{data.data.map((c: any) => (
                <TableRow key={c._id} className="cursor-pointer" onClick={() => nav(`/customers/${c._id}`)}>
                  <TableCell className="font-medium">{c.name}</TableCell><TableCell>{c.company || '—'}</TableCell><TableCell>{c.phone}</TableCell><TableCell>{c.email || '—'}</TableCell><TableCell>{SOURCES[c.source] ?? c.source}</TableCell><TableCell>{fdate(c.createdAt)}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </Card>
          <div className="md:hidden">{data.data.map((c: any) => (
            <Link key={c._id} to={`/customers/${c._id}`}><Card className="mb-2 p-3"><p className="font-medium">{c.name}</p><p className="text-sm text-muted-foreground">{c.company} {c.phone}</p></Card></Link>
          ))}</div>
          <Pagination page={data.meta.page} pages={data.meta.pages} total={data.meta.total} onPage={setPage} />
        </>
      )}
      <CustomerDialog open={dlg === 'new'} onOpenChange={(o) => setDlg(o ? 'new' : null)} onDone={(c) => { qc.invalidateQueries({ queryKey: ['customers'] }); nav(`/customers/${c._id}`); }} />
      <ImportDialog open={dlg === 'import'} onOpenChange={(o) => setDlg(o ? 'import' : null)} />
    </div>
  );
}
