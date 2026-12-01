import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BadgeCheck, CreditCard } from 'lucide-react';
import { api, errorMessage } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState, ErrorState, Loading, PageHeader, Pagination, PaymentBadge, Pill, StageBadge } from '@/components/common';
import { P, PAYMENT_METHODS } from '@/utils/constants';
import { fdate, humanize, isOverdue, money } from '@/utils/format';

export default function PaymentsPage() {
  const [sp] = useSearchParams();
  const { can } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState(sp.get('unverified') ? 'unverified' : 'outstanding');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const outstanding = useQuery({ queryKey: ['outstanding', tab], queryFn: () => api.get('/payments/outstanding', { overdue: tab === 'overdue' || undefined }), enabled: tab === 'outstanding' || tab === 'overdue' });
  const payments = useQuery({ queryKey: ['payments', tab, from, to, page], queryFn: () => api.getPaged('/payments', { unverified: tab === 'unverified' || undefined, from, to, page }), enabled: tab === 'history' || tab === 'unverified' });
  const verify = async (p: any) => { try { await api.post(`/payments/${p._id}/verify`); toast.success('Verified'); qc.invalidateQueries({ queryKey: ['payments'] }); qc.invalidateQueries({ queryKey: ['outstanding'] }); } catch (e) { toast.error(errorMessage(e)); } };
  const total = outstanding.data?.reduce((s: number, j: any) => s + j.balance, 0) ?? 0;
  return (
    <div>
      <PageHeader title="Payments" description="Outstanding balances, payment verification and history. Record payments from each job's Payments tab." />
      <Tabs value={tab} onValueChange={(v) => { setTab(v); setPage(1); }} className="mb-4">
        <TabsList><TabsTrigger value="outstanding">Outstanding</TabsTrigger><TabsTrigger value="overdue">Overdue</TabsTrigger><TabsTrigger value="unverified">To verify</TabsTrigger><TabsTrigger value="history">History</TabsTrigger></TabsList>
      </Tabs>
      {(tab === 'outstanding' || tab === 'overdue') && (outstanding.isLoading ? <Loading /> : outstanding.error ? <ErrorState error={outstanding.error} /> : !outstanding.data.length ? <EmptyState icon={CreditCard} title="No outstanding balances" /> : (
        <Card>
          <div className="flex items-center justify-between border-b px-4 py-3 text-sm"><span>{outstanding.data.length} jobs</span><span className="font-semibold">Total {money(total)}</span></div>
          <Table>
            <TableHeader><TableRow><TableHead>Job</TableHead><TableHead>Customer</TableHead><TableHead>Stage</TableHead><TableHead>Status</TableHead><TableHead>Due date</TableHead><TableHead className="text-right">Order value</TableHead><TableHead className="text-right">Balance</TableHead></TableRow></TableHeader>
            <TableBody>{outstanding.data.map((j: any) => (
              <TableRow key={j._id}>
                <TableCell><Link className="font-medium text-primary hover:underline" to={`/jobs/${j._id}?tab=payments`}>{j.jobNumber}</Link></TableCell>
                <TableCell>{j.customer?.company || j.customer?.name}<div className="text-xs text-muted-foreground">{j.customer?.phone}</div></TableCell>
                <TableCell><StageBadge stage={j.stage} /></TableCell>
                <TableCell><PaymentBadge status={j.paymentStatus} /></TableCell>
                <TableCell className={isOverdue(j.paymentDueDate) ? 'font-medium text-red-600' : ''}>{fdate(j.paymentDueDate)}</TableCell>
                <TableCell className="text-right tabular-nums">{money(j.orderValue)}</TableCell>
                <TableCell className="text-right font-medium tabular-nums">{money(j.balance)}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </Card>
      ))}
      {(tab === 'history' || tab === 'unverified') && (
        <>
          {tab === 'history' && <Card className="mb-4 grid grid-cols-2 gap-2 p-3 sm:w-96"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" /><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" /></Card>}
          {payments.isLoading ? <Loading /> : payments.error ? <ErrorState error={payments.error} /> : !payments.data?.data.length ? <EmptyState icon={CreditCard} title="No payments" /> : (
            <Card>
              <Table>
                <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Job</TableHead><TableHead>Customer</TableHead><TableHead>Type</TableHead><TableHead>Method / ref</TableHead><TableHead className="text-right">Amount</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>{payments.data.data.map((p: any) => (
                  <TableRow key={p._id}>
                    <TableCell>{fdate(p.paidAt)}</TableCell>
                    <TableCell><Link className="text-primary hover:underline" to={`/jobs/${p.job?._id}?tab=payments`}>{p.job?.jobNumber}</Link></TableCell>
                    <TableCell>{p.customer?.company || p.customer?.name}</TableCell>
                    <TableCell>{humanize(p.kind)}</TableCell>
                    <TableCell>{PAYMENT_METHODS[p.method]}<div className="text-xs text-muted-foreground">{p.transactionRef}</div></TableCell>
                    <TableCell className="text-right tabular-nums">{p.kind === 'refund' ? '−' : ''}{money(p.amount)}</TableCell>
                    <TableCell>{p.reversed ? <Pill className="bg-slate-100">Reversed</Pill> : p.verified ? <Pill className="bg-emerald-50 text-emerald-700 border-emerald-200">Verified</Pill> : <Pill className="bg-amber-50 text-amber-800 border-amber-200">Pending</Pill>}</TableCell>
                    <TableCell>{!p.verified && !p.reversed && can(P.PAYMENTS_VERIFY) && <Button size="sm" variant="success" onClick={() => verify(p)}><BadgeCheck /> Verify</Button>}</TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            </Card>
          )}
          {payments.data && <Pagination page={payments.data.meta.page} pages={payments.data.meta.pages} total={payments.data.meta.total} onPage={setPage} />}
        </>
      )}
    </div>
  );
}
