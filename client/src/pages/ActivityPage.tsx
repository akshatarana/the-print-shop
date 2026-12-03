import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Activity } from 'lucide-react';
import { api } from '@/services/api';
import { useDebounce, useStaff } from '@/hooks/useData';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState, Loading, PageHeader, Pagination } from '@/components/common';
import { fdatetime } from '@/utils/format';

const ACTIONS = ['auth', 'job', 'enquiry', 'quotation', 'customer', 'task', 'artwork', 'payment', 'finance', 'expense', 'delivery', 'qc', 'handover', 'photo', 'staff', 'settings', 'report'];

export default function ActivityPage() {
  const [q, setQ] = useState('');
  const [job, setJob] = useState('');
  const [action, setAction] = useState('');
  const [actor, setActor] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounce(q);
  const dj = useDebounce(job);
  const { data: staff } = useStaff();
  const { data, isLoading } = useQuery({ queryKey: ['activity-log', dq, dj, action, actor, page], queryFn: () => api.getPaged('/activity', { q: dq, job: dj, action, actor, page }), placeholderData: keepPreviousData });
  return (
    <div>
      <PageHeader title="Activity Log" description="Complete, append-only audit trail of sign-ins, job changes, approvals, payments and overrides" />
      <Card className="mb-4 grid gap-2 p-3 sm:grid-cols-4">
        <Input placeholder="Search text…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <Input placeholder="Job number" value={job} onChange={(e) => { setJob(e.target.value); setPage(1); }} />
        <Select value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}><option value="">All actions</option>{ACTIONS.map((a) => <option key={a} value={a}>{a}</option>)}</Select>
        <Select value={actor} onChange={(e) => { setActor(e.target.value); setPage(1); }}><option value="">All employees</option>{staff?.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</Select>
      </Card>
      {isLoading ? <Loading /> : !data?.data.length ? <EmptyState icon={Activity} title="No activity" /> : (
        <>
          <Card>
            <Table>
              <TableHeader><TableRow><TableHead>When</TableHead><TableHead>Employee</TableHead><TableHead>Action</TableHead><TableHead>Job</TableHead><TableHead>Details</TableHead></TableRow></TableHeader>
              <TableBody>{data.data.map((a: any) => (
                <TableRow key={a._id}>
                  <TableCell className="whitespace-nowrap text-xs">{fdatetime(a.createdAt)}</TableCell>
                  <TableCell className="whitespace-nowrap">{a.actorName}</TableCell>
                  <TableCell className="font-mono text-xs">{a.action}</TableCell>
                  <TableCell>{a.job ? <Link className="text-primary hover:underline" to={`/jobs/${a.job}?tab=history`}>{a.jobNumber}</Link> : '—'}</TableCell>
                  <TableCell className="text-sm">{a.summary}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </Card>
          <Pagination page={data.meta.page} pages={data.meta.pages} total={data.meta.total} onPage={setPage} />
        </>
      )}
    </div>
  );
}
