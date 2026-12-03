import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { MapPin, Phone, Truck } from 'lucide-react';
import { api } from '@/services/api';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { DeliveryBadge, EmptyState, ErrorState, Loading, PageHeader, StageBadge } from '@/components/common';
import { DELIVERY_STATUS } from '@/utils/constants';
import { fdate, isOverdue } from '@/utils/format';
import { cn } from '@/lib/utils';

export default function DeliveriesPage() {
  const [status, setStatus] = useState('upcoming');
  const { data, isLoading, error } = useQuery({ queryKey: ['deliveries', status], queryFn: () => api.get('/deliveries', status === 'upcoming' ? { upcoming: true } : { status }) });
  return (
    <div>
      <PageHeader title="Deliveries & Installations" description="Scheduled dispatches, site installations and customer confirmations" actions={
        <Select className="w-56" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="upcoming">Upcoming (not completed)</option><option value="">All</option>{Object.entries(DELIVERY_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
      } />
      {isLoading ? <Loading /> : error ? <ErrorState error={error} /> : !data.length ? <EmptyState icon={Truck} title="No deliveries" description="Deliveries are scheduled from the Delivery tab of a job." /> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {data.map((d: any) => {
            const late = !['delivered', 'installation_completed'].includes(d.status) && isOverdue(d.scheduledDate);
            return (
              <Link key={d._id} to={`/jobs/${d.job?._id}?tab=delivery`}>
                <Card className={cn('h-full space-y-2 p-4 transition-shadow hover:shadow-md', late && 'border-red-300')}>
                  <div className="flex items-start justify-between gap-2"><div><p className="font-semibold">{d.jobNumber}</p><p className="text-sm">{d.customer?.company || d.customer?.name}</p></div><DeliveryBadge status={d.status} /></div>
                  <p className="text-xs text-muted-foreground">{d.job?.spec?.jobType} · {d.installationRequired ? 'Installation' : 'Delivery'}</p>
                  <p className="flex items-start gap-1.5 text-sm"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />{d.address}</p>
                  <p className="flex items-center gap-1.5 text-sm"><Phone className="h-3.5 w-3.5" />{d.customer?.phone}</p>
                  <div className="flex items-center justify-between text-xs"><span className={cn(late ? 'font-semibold text-red-600' : 'text-muted-foreground')}>{fdate(d.scheduledDate)}</span><span className="text-muted-foreground">{d.team.map((t: any) => t.name).join(', ') || 'No team'}</span></div>
                  {d.job && <StageBadge stage={d.job.stage} />}
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
