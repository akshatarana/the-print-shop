import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckSquare } from 'lucide-react';
import { api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useStaff } from '@/hooks/useData';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState, ErrorState, Loading, PageHeader, Pagination } from '@/components/common';
import { HandoverCard } from '@/features/jobs/HandoversTab';
import { TaskRow } from '@/features/jobs/TasksTab';
import { P, TASK_STATUS } from '@/utils/constants';

export default function TasksPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [scope, setScope] = useState<'mine' | 'all' | 'handovers'>('mine');
  const [status, setStatus] = useState('');
  const [assignee, setAssignee] = useState('');
  const [overdue, setOverdue] = useState(false);
  const [page, setPage] = useState(1);
  const { data: staff } = useStaff();
  const tasks = useQuery({ queryKey: ['tasks', scope, status, assignee, overdue, page], queryFn: () => api.getPaged('/tasks', { scope, status, assignee, overdue: overdue || undefined, page }), enabled: scope !== 'handovers' });
  const handovers = useQuery({ queryKey: ['handovers', 'mine'], queryFn: () => api.get('/handovers'), enabled: scope === 'handovers' });
  const refresh = () => qc.invalidateQueries({ queryKey: ['tasks'] });
  return (
    <div>
      <PageHeader title="Tasks & Assignments" description="Your tasks, team tasks and handovers" />
      <Tabs value={scope} onValueChange={(v) => { setScope(v as any); setPage(1); }}>
        <TabsList><TabsTrigger value="mine">My tasks</TabsTrigger>{can(P.TASKS_MANAGE) && <TabsTrigger value="all">All tasks</TabsTrigger>}<TabsTrigger value="handovers">Handovers</TabsTrigger></TabsList>
      </Tabs>
      {scope !== 'handovers' && (
        <Card className="my-4 grid gap-2 p-3 sm:grid-cols-3">
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">All statuses</option>{Object.entries(TASK_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
          {scope === 'all' && <Select value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="Employee"><option value="">All employees</option>{staff?.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</Select>}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={overdue} onChange={(e) => setOverdue(e.target.checked)} /> Overdue only</label>
        </Card>
      )}
      {scope === 'handovers' ? (
        <div className="mt-4 space-y-3">{handovers.isLoading ? <Loading /> : !handovers.data?.length ? <EmptyState title="No handovers" /> : handovers.data.map((h: any) => <HandoverCard key={h._id} h={h} onDone={() => qc.invalidateQueries({ queryKey: ['handovers'] })} />)}</div>
      ) : tasks.isLoading ? <Loading /> : tasks.error ? <ErrorState error={tasks.error} /> : !tasks.data?.data.length ? <EmptyState icon={CheckSquare} title="No tasks" /> : (
        <div className="space-y-2">
          {tasks.data.data.map((t: any) => <TaskRow key={t._id} t={t} showJob onChanged={refresh} />)}
          <Pagination page={tasks.data.meta.page} pages={tasks.data.meta.pages} total={tasks.data.meta.total} onPage={setPage} />
        </div>
      )}
    </div>
  );
}
