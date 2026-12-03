import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Pencil, FileSpreadsheet } from 'lucide-react';
import { api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EnquiryBadge, ErrorState, KV, Loading, PageHeader, StageBadge } from '@/components/common';
import { CustomerDialog } from './CustomersPage';
import { P, SOURCES } from '@/utils/constants';
import { ago, fdate, humanize, money } from '@/utils/format';

export default function CustomerDetailPage() {
  const { id } = useParams();
  const { can } = useAuth();
  const qc = useQueryClient();
  const [edit, setEdit] = useState(false);
  const [stmt, setStmt] = useState(false);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['customer', id], queryFn: () => api.get(`/customers/${id}`) });
  const statement = useQuery({ queryKey: ['statement', id], queryFn: () => api.get(`/customers/${id}/statement`), enabled: stmt });
  if (isLoading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  const { customer: c, enquiries, jobs, interactions } = data;
  return (
    <div>
      <PageHeader back={<Link to="/customers" className="mb-1 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Customers</Link>}
        title={c.name} description={c.company}
        actions={<>
          {can(P.FINANCE_VIEW) && <Button variant="outline" onClick={() => setStmt(true)}><FileSpreadsheet /> Statement</Button>}
          {can(P.CUSTOMERS_MANAGE) && <Button variant="outline" onClick={() => setEdit(true)}><Pencil /> Edit</Button>}
        </>} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card><CardHeader><CardTitle className="text-base">Contact</CardTitle></CardHeader><CardContent><dl className="space-y-3">
          <KV label="Phone"><a className="text-primary" href={`tel:${c.phone}`}>{c.phone}</a></KV>
          <KV label="Email">{c.email ? <a className="text-primary" href={`mailto:${c.email}`}>{c.email}</a> : '—'}</KV>
          <KV label="Address">{c.address}</KV>
          <KV label="Source">{SOURCES[c.source] ?? c.source}</KV>
          {c.notes && <KV label="Notes">{c.notes}</KV>}
        </dl></CardContent></Card>
        <div className="space-y-4 lg:col-span-2">
          <Card><CardHeader><CardTitle className="text-base">Jobs ({jobs.length})</CardTitle></CardHeader><CardContent>
            {!jobs.length ? <p className="text-sm text-muted-foreground">No jobs.</p> : <ul className="divide-y">{jobs.map((j: any) => (
              <li key={j._id}><Link to={`/jobs/${j._id}`} className="flex items-center justify-between gap-2 py-2 text-sm hover:underline"><span><span className="font-medium">{j.jobNumber}</span> · {j.spec.jobType} · {fdate(j.createdAt)}{j.balance != null && j.balance > 0 && <span className="text-red-600"> · due {money(j.balance)}</span>}</span><StageBadge stage={j.stage} /></Link></li>
            ))}</ul>}
          </CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Enquiries ({enquiries.length})</CardTitle></CardHeader><CardContent>
            {!enquiries.length ? <p className="text-sm text-muted-foreground">No enquiries.</p> : <ul className="divide-y">{enquiries.map((e: any) => (
              <li key={e._id}><Link to={`/enquiries/${e._id}`} className="flex items-center justify-between gap-2 py-2 text-sm hover:underline"><span className="truncate"><span className="font-medium">{e.reference}</span> · {e.requirements}</span><EnquiryBadge status={e.status} /></Link></li>
            ))}</ul>}
          </CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Communication</CardTitle></CardHeader><CardContent>
            {!interactions.length ? <p className="text-sm text-muted-foreground">Nothing logged.</p> : <ol className="space-y-2">{interactions.map((i: any) => <li key={i._id} className="border-l-2 border-primary/30 pl-3 text-sm"><p className="text-xs text-muted-foreground">{humanize(i.channel)} · {i.by?.name} · {ago(i.createdAt)}</p><p>{i.summary}</p></li>)}</ol>}
          </CardContent></Card>
        </div>
      </div>
      <CustomerDialog open={edit} onOpenChange={setEdit} customer={c} onDone={() => qc.invalidateQueries({ queryKey: ['customer', id] })} />
      <Dialog open={stmt} onOpenChange={setStmt}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader><DialogTitle>Customer statement – {c.company || c.name}</DialogTitle></DialogHeader>
          {statement.isLoading ? <Loading /> : statement.data && (
            <div className="space-y-2">
              <Table>
                <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Job</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Debit</TableHead><TableHead className="text-right">Credit</TableHead><TableHead className="text-right">Balance</TableHead></TableRow></TableHeader>
                <TableBody>{statement.data.lines.map((l: any, i: number) => (
                  <TableRow key={i}><TableCell className="whitespace-nowrap">{fdate(l.date)}</TableCell><TableCell>{l.jobNumber}</TableCell><TableCell>{l.description}</TableCell><TableCell className="text-right tabular-nums">{l.debit ? money(l.debit) : ''}</TableCell><TableCell className="text-right tabular-nums">{l.credit ? money(l.credit) : ''}</TableCell><TableCell className="text-right tabular-nums">{money(l.balance)}</TableCell></TableRow>
                ))}</TableBody>
              </Table>
              <p className="text-right font-semibold">Balance due: {money(statement.data.balance)}</p>
              <div className="text-right"><Button variant="outline" size="sm" onClick={() => window.print()}>Print</Button></div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
