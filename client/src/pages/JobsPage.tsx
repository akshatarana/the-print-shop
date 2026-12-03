import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertTriangle, ClipboardList, Download, Upload } from 'lucide-react';
import { ImportDialog } from '@/components/ImportDialog';
import { api, http } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useDebounce, useStaff } from '@/hooks/useData';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, EmptyState, ErrorState, Loading, PageHeader, Pagination, PaymentBadge, PriorityBadge, StageBadge } from '@/components/common';
import { P, PAYMENT_STATUS, STAGE_LABEL, type Stage } from '@/utils/constants';
import { fdate, isOverdue, money } from '@/utils/format';
import { cn } from '@/lib/utils';

export default function JobsPage() {
  const [sp, setSp] = useSearchParams();
  const { can } = useAuth();
  const nav = useNavigate();
  const [q, setQ] = useState(sp.get('q') ?? '');
  const dq = useDebounce(q);
  const page = Number(sp.get('page') ?? 1);
  const f = { stage: sp.get('stage') ?? '', priority: sp.get('priority') ?? '', assignee: sp.get('assignee') ?? '', deadline: sp.get('deadline') ?? '', paymentStatus: sp.get('paymentStatus') ?? '' };
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); n.delete('page'); setSp(n); };
  const fin = can(P.FINANCE_VIEW);
  const [importOpen, setImportOpen] = useState(false);
  const { data: staff } = useStaff();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['jobs', f, dq, page], queryFn: () => api.getPaged('/jobs', { ...f, q: dq, page }), placeholderData: keepPreviousData, refetchInterval: 30_000 });
  const overdue = (j: any) => !['completed', 'cancelled'].includes(j.stage) && isOverdue(j.productionDeadline);

  const exportCsv = async () => {
    const r = await http.get('/reports/overdue-jobs', { params: { format: 'csv' }, responseType: 'blob' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(r.data); a.download = 'overdue-jobs.csv'; a.click();
  };

  return (
    <div>
      <PageHeader title="Jobs" description={can(P.JOBS_VIEW_ALL) ? 'All jobs from confirmation to completion' : 'Jobs assigned to you'}
        actions={<>
          {can(P.JOBS_IMPORT) && <Button variant="outline" onClick={() => setImportOpen(true)}><Upload /> Import jobs</Button>}
          {can(P.DATA_EXPORT) && <Button variant="outline" onClick={exportCsv}><Download /> Export overdue</Button>}
        </>} />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} title="Import jobs" noun="jobs" endpoint="/jobs/import"
        templateFile="jobs-import-template.csv" invalidate={['jobs', 'customers', 'dashboard']}
        description="Bring in jobs from your previous system or spreadsheet. Each row becomes a job with a new PS number; rows are checked first and nothing is saved until you confirm."
        help={<ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
          <li>Required: <b>customer_phone</b> and <b>job_type</b>. New customers also need <b>customer_name</b>; existing ones are matched by phone.</li>
          <li><b>stage</b>: confirmed, design, customer_approval, production, quality_check, delivery, completed or on_hold (default confirmed).</li>
          <li>Dates as 2026-12-31 or 31/12/2026. Amounts in normal currency, e.g. 1,250.50. <b>amount_paid</b> is saved as one verified payment.</li>
          <li>Put your old job number in <b>legacy_ref</b>: the same ref is never imported twice, so a file can be re-run safely.</li>
        </ul>}
        summary={(r) => <>{r.totalRows} rows · <b>{r.valid}</b> ready to import · {r.newCustomers} new customers · {r.skippedExisting} already imported</>} />
      <Card className="mb-4 grid gap-2 p-3 sm:grid-cols-3 lg:grid-cols-6">
        <Input className="sm:col-span-3 lg:col-span-1" placeholder="Job no., customer, phone…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select value={f.stage} onChange={(e) => set('stage', e.target.value)} aria-label="Stage"><option value="">All stages</option><option value="active">All active</option>{Object.entries(STAGE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Select value={f.priority} onChange={(e) => set('priority', e.target.value)} aria-label="Priority"><option value="">Any priority</option>{['urgent', 'high', 'normal', 'low'].map((p) => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}</Select>
        <Select value={f.assignee} onChange={(e) => set('assignee', e.target.value)} aria-label="Employee"><option value="">Any employee</option>{staff?.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</Select>
        <Select value={f.deadline} onChange={(e) => set('deadline', e.target.value)} aria-label="Deadline"><option value="">Any deadline</option><option value="overdue">Overdue</option><option value="today">Due today</option><option value="week">Due this week</option></Select>
        {fin && <Select value={f.paymentStatus} onChange={(e) => set('paymentStatus', e.target.value)} aria-label="Payment status"><option value="">Any payment status</option>{Object.entries(PAYMENT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>}
      </Card>
      {isLoading ? <Loading /> : error ? <ErrorState error={error} onRetry={refetch} /> : !data?.data.length ? <EmptyState icon={ClipboardList} title="No jobs match" /> : (
        <>
          <Card className="hidden md:block">
            <Table>
              <TableHeader><TableRow><TableHead>Job</TableHead><TableHead>Customer</TableHead><TableHead>Job type</TableHead><TableHead>Stage</TableHead><TableHead>Priority</TableHead><TableHead>Assigned</TableHead><TableHead>Deadline</TableHead>{fin && <TableHead>Payment</TableHead>}{fin && <TableHead className="text-right">Balance</TableHead>}</TableRow></TableHeader>
              <TableBody>{data.data.map((j: any) => (
                <TableRow key={j._id} className="cursor-pointer" onClick={() => nav(`/jobs/${j._id}`)}>
                  <TableCell className="font-medium whitespace-nowrap">{overdue(j) && <AlertTriangle className="mr-1 inline h-3.5 w-3.5 text-red-500" />}{j.jobNumber}</TableCell>
                  <TableCell><div>{j.customer?.company || j.customer?.name}</div><div className="text-xs text-muted-foreground">{j.customer?.phone}</div></TableCell>
                  <TableCell>{j.spec.jobType}</TableCell>
                  <TableCell><StageBadge stage={j.stage as Stage} /></TableCell>
                  <TableCell><PriorityBadge priority={j.priority} /></TableCell>
                  <TableCell><div className="flex -space-x-1.5">{j.assignees?.slice(0, 4).map((a: any) => <Avatar key={a._id} name={a.name} />)}</div></TableCell>
                  <TableCell className={cn('whitespace-nowrap', overdue(j) && 'font-medium text-red-600')}>{fdate(j.productionDeadline)}</TableCell>
                  {fin && <TableCell><PaymentBadge status={j.paymentStatus} /></TableCell>}
                  {fin && <TableCell className="text-right tabular-nums">{money(j.balance)}</TableCell>}
                </TableRow>
              ))}</TableBody>
            </Table>
          </Card>
          <div className="md:hidden">{data.data.map((j: any) => (
            <Link key={j._id} to={`/jobs/${j._id}`}>
              <Card className={cn('mb-2 p-3', overdue(j) && 'border-red-300')}>
                <div className="flex items-start justify-between gap-2"><div><p className="font-medium">{j.jobNumber}</p><p className="text-sm">{j.customer?.company || j.customer?.name}</p></div><StageBadge stage={j.stage} /></div>
                <p className="mt-1 text-sm text-muted-foreground">{j.spec.jobType}</p>
                <div className="mt-2 flex items-center justify-between"><PriorityBadge priority={j.priority} /><span className={cn('text-xs', overdue(j) ? 'font-medium text-red-600' : 'text-muted-foreground')}>{overdue(j) && '⚠ '}Due {fdate(j.productionDeadline)}</span></div>
              </Card>
            </Link>
          ))}</div>
          <Pagination page={data.meta.page} pages={data.meta.pages} total={data.meta.total} onPage={(p) => { const n = new URLSearchParams(sp); n.set('page', String(p)); setSp(n); }} />
        </>
      )}
    </div>
  );
}
