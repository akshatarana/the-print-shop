import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ErrorState, Loading, PageHeader, PaymentBadge, PriorityBadge, StageBadge } from '@/components/common';
import { StageControl } from '@/features/jobs/StageControl';
import { OverviewTab } from '@/features/jobs/OverviewTab';
import { TasksTab } from '@/features/jobs/TasksTab';
import { ArtworkTab } from '@/features/jobs/ArtworkTab';
import { PhotosTab } from '@/features/jobs/PhotosTab';
import { QcTab } from '@/features/jobs/QcTab';
import { DeliveryTab } from '@/features/jobs/DeliveryTab';
import { PaymentsTab } from '@/features/jobs/PaymentsTab';
import { HandoversTab } from '@/features/jobs/HandoversTab';
import { HistoryTab } from '@/features/jobs/HistoryTab';
import { P, STAGES } from '@/utils/constants';
import { fdate, isOverdue, money } from '@/utils/format';
import { cn } from '@/lib/utils';

export default function JobDetailPage() {
  const { id } = useParams();
  const [sp, setSp] = useSearchParams();
  const { can } = useAuth();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['job', id], queryFn: () => api.get(`/jobs/${id}`), refetchInterval: 20_000 });
  if (isLoading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  const { job, gates, counts } = data;
  const tab = sp.get('tab') ?? 'overview';
  const fin = can(P.FINANCE_VIEW);
  const overdue = !['completed', 'cancelled'].includes(job.stage) && isOverdue(job.productionDeadline);
  const idx = (STAGES as readonly string[]).indexOf(job.stage);

  return (
    <div className="space-y-4">
      <PageHeader
        back={<Link to="/jobs" className="mb-1 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Jobs</Link>}
        title={<span className="flex flex-wrap items-center gap-2">{job.jobNumber} <StageBadge stage={job.stage} /> <PriorityBadge priority={job.priority} />{fin && <PaymentBadge status={job.paymentStatus} />}</span>}
        description={<>{job.customer.company || job.customer.name} · {job.spec.jobType} · <span className={cn(overdue && 'font-semibold text-red-600')}>{overdue && <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />}due {fdate(job.productionDeadline)}</span>{fin && <> · balance <b>{money(job.balance)}</b></>}</>}
      />
      <div className="hidden gap-1 sm:flex" aria-label="Workflow progress">
        {STAGES.map((s, i) => <div key={s} className={cn('h-1.5 flex-1 rounded-full', idx >= i || job.stage === 'completed' ? 'bg-primary' : 'bg-muted', job.stage === 'cancelled' && 'bg-red-200')} title={s} />)}
      </div>
      <StageControl job={job} gates={gates} />
      <Tabs value={tab} onValueChange={(v) => { const n = new URLSearchParams(sp); n.set('tab', v); setSp(n, { replace: true }); }}>
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger value="overview">Job card</TabsTrigger>
          <TabsTrigger value="tasks">Tasks {counts.tasks > 0 && <span className="text-xs text-muted-foreground">{counts.tasks}</span>}</TabsTrigger>
          <TabsTrigger value="artwork">Artwork {counts.artwork > 0 && <span className="text-xs text-muted-foreground">{counts.artwork}</span>}</TabsTrigger>
          <TabsTrigger value="photos">Photos {counts.photos > 0 && <span className="text-xs text-muted-foreground">{counts.photos}</span>}</TabsTrigger>
          <TabsTrigger value="qc">Quality check</TabsTrigger>
          <TabsTrigger value="delivery">Delivery</TabsTrigger>
          {fin && <TabsTrigger value="payments">Payments</TabsTrigger>}
          <TabsTrigger value="handovers">Handovers {counts.handovers > 0 && <span className="text-xs text-muted-foreground">{counts.handovers}</span>}</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
        <TabsContent value="overview"><OverviewTab data={data} /></TabsContent>
        <TabsContent value="tasks"><TasksTab job={job} /></TabsContent>
        <TabsContent value="artwork"><ArtworkTab job={job} /></TabsContent>
        <TabsContent value="photos"><PhotosTab job={job} /></TabsContent>
        <TabsContent value="qc"><QcTab job={job} /></TabsContent>
        <TabsContent value="delivery"><DeliveryTab job={job} /></TabsContent>
        {fin && <TabsContent value="payments"><PaymentsTab job={job} /></TabsContent>}
        <TabsContent value="handovers"><HandoversTab job={job} /></TabsContent>
        <TabsContent value="history"><HistoryTab job={job} /></TabsContent>
      </Tabs>
    </div>
  );
}
