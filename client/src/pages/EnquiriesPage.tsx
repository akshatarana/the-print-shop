import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus, Inbox } from 'lucide-react';
import { api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useDebounce, useStaff } from '@/hooks/useData';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState, EnquiryBadge, ErrorState, Loading, PageHeader, Pagination } from '@/components/common';
import { ENQUIRY_STATUS, P } from '@/utils/constants';
import { fdate, isOverdue, isToday, money } from '@/utils/format';
import { cn } from '@/lib/utils';
import { NewEnquiryDialog } from '@/features/enquiries/NewEnquiryDialog';

export default function EnquiriesPage() {
  const [sp, setSp] = useSearchParams();
  const { can } = useAuth();
  const nav = useNavigate();
  const [q, setQ] = useState(sp.get('q') ?? '');
  const dq = useDebounce(q);
  const [open, setOpen] = useState(false);
  const page = Number(sp.get('page') ?? 1);
  const filters = { status: sp.get('status') ?? '', assignedTo: sp.get('assignedTo') ?? '', followUp: sp.get('followUp') ?? '' };
  const { data: staff } = useStaff(['support', 'operations', 'owner']);
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); n.delete('page'); setSp(n); };
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['enquiries', filters, dq, page],
    queryFn: () => api.getPaged('/enquiries', { ...filters, q: dq, page }),
    placeholderData: keepPreviousData,
  });

  return (
    <div>
      <PageHeader title="Enquiries" description="Customer enquiries, quotations and follow-ups" actions={can(P.ENQUIRIES_MANAGE) && <Button onClick={() => setOpen(true)}><Plus /> New enquiry</Button>} />
      <Card className="mb-4 grid gap-2 p-3 sm:grid-cols-4">
        <Input placeholder="Search reference, customer, phone…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select value={filters.status} onChange={(e) => set('status', e.target.value)} aria-label="Status"><option value="">All statuses</option>{Object.entries(ENQUIRY_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
        <Select value={filters.assignedTo} onChange={(e) => set('assignedTo', e.target.value)} aria-label="Employee"><option value="">All employees</option>{staff?.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</Select>
        <Select value={filters.followUp} onChange={(e) => set('followUp', e.target.value)} aria-label="Follow-up"><option value="">Any follow-up date</option><option value="overdue">Follow-up overdue</option><option value="today">Follow-up today</option><option value="week">Follow-up this week</option></Select>
      </Card>
      {isLoading ? <Loading /> : error ? <ErrorState error={error} onRetry={refetch} /> : !data?.data.length ? (
        <EmptyState icon={Inbox} title="No enquiries found" description="Try different filters, or register a new enquiry." />
      ) : (
        <>
          <Card className="hidden md:block">
            <Table>
              <TableHeader><TableRow><TableHead>Reference</TableHead><TableHead>Customer</TableHead><TableHead>Requirement</TableHead><TableHead>Quote</TableHead><TableHead>Assigned</TableHead><TableHead>Follow-up</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
              <TableBody>
                {data.data.map((e: any) => (
                  <TableRow key={e._id} className="cursor-pointer" onClick={() => nav(`/enquiries/${e._id}`)}>
                    <TableCell className="font-medium">{e.reference}</TableCell>
                    <TableCell><div>{e.customer?.name}</div><div className="text-xs text-muted-foreground">{e.customer?.company} {e.customer?.phone}</div></TableCell>
                    <TableCell className="max-w-xs"><div className="truncate">{e.jobType}</div><div className="truncate text-xs text-muted-foreground">{e.requirements}</div></TableCell>
                    <TableCell className="whitespace-nowrap">{e.quotedAmount != null ? money(e.quotedAmount) : '—'}<div className="text-xs text-muted-foreground">{e.latestQuotation?.reference}</div></TableCell>
                    <TableCell>{e.assignedTo?.name ?? '—'}</TableCell>
                    <TableCell className={cn('whitespace-nowrap', ['new', 'quoted', 'following_up'].includes(e.status) && isOverdue(e.followUpDate) && 'font-medium text-red-600', isToday(e.followUpDate) && 'font-medium text-amber-700')}>{fdate(e.followUpDate)}</TableCell>
                    <TableCell><EnquiryBadge status={e.status} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          <div className="space-y-2 md:hidden">
            {data.data.map((e: any) => (
              <Link key={e._id} to={`/enquiries/${e._id}`}>
                <Card className="mb-2 p-3">
                  <div className="flex items-start justify-between gap-2"><div><p className="font-medium">{e.reference}</p><p className="text-sm">{e.customer?.company || e.customer?.name}</p></div><EnquiryBadge status={e.status} /></div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{e.jobType} · {e.requirements}</p>
                  <p className={cn('mt-1 text-xs text-muted-foreground', isOverdue(e.followUpDate) && ['new', 'quoted', 'following_up'].includes(e.status) && 'text-red-600')}>Follow-up {fdate(e.followUpDate)} · {e.assignedTo?.name}</p>
                </Card>
              </Link>
            ))}
          </div>
          <Pagination page={data.meta.page} pages={data.meta.pages} total={data.meta.total} onPage={(p) => { const n = new URLSearchParams(sp); n.set('page', String(p)); setSp(n); }} />
        </>
      )}
      <NewEnquiryDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}
