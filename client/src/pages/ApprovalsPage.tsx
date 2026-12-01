import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileCheck2 } from 'lucide-react';
import { api, fileUrl } from '@/services/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState, ErrorState, Loading, PageHeader, Pill, StageBadge } from '@/components/common';
import { ago, humanize } from '@/utils/format';

export default function ApprovalsPage() {
  const [status, setStatus] = useState<'pending' | 'decided'>('pending');
  const { data, isLoading, error } = useQuery({ queryKey: ['approvals', status], queryFn: () => api.get('/approvals', { status }) });
  return (
    <div>
      <PageHeader title="Approvals" description="Artwork submitted to customers and their decisions" />
      <Tabs value={status} onValueChange={(v) => setStatus(v as any)} className="mb-4"><TabsList><TabsTrigger value="pending">Awaiting customer</TabsTrigger><TabsTrigger value="decided">Decided</TabsTrigger></TabsList></Tabs>
      {isLoading ? <Loading /> : error ? <ErrorState error={error} /> : !data.length ? <EmptyState icon={FileCheck2} title={status === 'pending' ? 'Nothing awaiting approval' : 'No decisions yet'} /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((v: any) => (
            <Card key={v._id} className="overflow-hidden">
              <div className="aspect-[16/9] bg-muted">{/^image\//.test(v.file?.mimeType) ? <img src={fileUrl(v.file._id, { compressed: true })} alt="" className="h-full w-full object-contain" loading="lazy" /> : <div className="flex h-full items-center justify-center text-sm text-muted-foreground">{v.file?.originalName}</div>}</div>
              <div className="space-y-2 p-3">
                <div className="flex items-center justify-between"><p className="font-semibold">{v.job?.jobNumber} · v{v.version}</p>{status === 'pending' ? <StageBadge stage={v.job?.stage} /> : <Pill className={v.status === 'approved' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'}>{humanize(v.status)}</Pill>}</div>
                <p className="text-sm">{v.job?.customer?.company || v.job?.customer?.name} <span className="text-muted-foreground">· {v.job?.customer?.phone}</span></p>
                <p className="text-xs text-muted-foreground">{v.job?.spec?.jobType} · by {v.uploadedBy?.name} · submitted {ago(v.submittedAt)}</p>
                <Button asChild size="sm" className="w-full"><Link to={`/jobs/${v.job?._id}?tab=artwork`}>{status === 'pending' ? 'Open & record decision' : 'Open job'}</Link></Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
