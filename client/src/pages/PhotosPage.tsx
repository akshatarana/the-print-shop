import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera } from 'lucide-react';
import { api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState, Field, Loading, PageHeader, Pagination } from '@/components/common';
import { PhotoGrid, PhotoUploader } from '@/features/jobs/PhotosTab';
import { P, STAGE_LABEL, type Stage } from '@/utils/constants';

export default function PhotosPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [stage, setStage] = useState('');
  const [jobId, setJobId] = useState('');
  const [page, setPage] = useState(1);
  const jobs = useQuery({ queryKey: ['jobs', 'photo-pick'], queryFn: () => api.get('/jobs', { stage: 'active', limit: 200 }) });
  const { data, isLoading, error } = useQuery({ queryKey: ['photos', 'all', stage, jobId, page], queryFn: () => api.getPaged('/photos', { stage, job: jobId, page }) });
  const job = jobs.data?.find((j: any) => j._id === jobId);
  return (
    <div className="space-y-4">
      <PageHeader title="Production Photos" description="Progress, quality check and completion photos across your jobs" />
      {can(P.PHOTOS_UPLOAD) && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Camera className="h-4 w-4" /> Quick upload</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Field label="Job"><Select value={jobId} onChange={(e) => { setJobId(e.target.value); setPage(1); }}><option value="">Select a job…</option>{jobs.data?.map((j: any) => <option key={j._id} value={j._id}>{j.jobNumber} – {j.customer?.company || j.customer?.name} ({STAGE_LABEL[j.stage as Stage]})</option>)}</Select></Field>
            {job && <PhotoUploader key={job._id} job={job} onDone={() => qc.invalidateQueries({ queryKey: ['photos'] })} />}
          </CardContent>
        </Card>
      )}
      <Card className="grid gap-2 p-3 sm:grid-cols-3">
        <Select value={stage} onChange={(e) => { setStage(e.target.value); setPage(1); }} aria-label="Stage"><option value="">All stages</option>{(['production', 'quality_check', 'delivery'] as Stage[]).map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</Select>
        {jobId && <Link className="self-center text-sm text-primary" to={`/jobs/${jobId}?tab=photos`}>Open job card →</Link>}
      </Card>
      {isLoading ? <Loading /> : error ? <ErrorState error={error} /> : !data?.data.length ? <EmptyState icon={Camera} title="No photos yet" /> : <><PhotoGrid photos={data.data} showJob /><Pagination page={data.meta.page} pages={data.meta.pages} total={data.meta.total} onPage={setPage} /></>}
    </div>
  );
}
