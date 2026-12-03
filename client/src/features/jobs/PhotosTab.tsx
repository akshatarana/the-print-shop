import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera } from 'lucide-react';
import { api, fileUrl } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, Field, Loading, StageBadge } from '@/components/common';
import { FileUpload } from '@/components/FileUpload';
import { P, STAGE_LABEL, type Stage } from '@/utils/constants';
import { fdatetime } from '@/utils/format';

export function PhotoGrid({ photos, showJob }: { photos: any[]; showJob?: boolean }) {
  const [open, setOpen] = useState<any>(null);
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {photos.map((p) => (
          <button key={p._id} onClick={() => setOpen(p)} className="group overflow-hidden rounded-lg border bg-card text-left">
            <div className="aspect-square overflow-hidden bg-muted"><img src={fileUrl(p.original._id, { compressed: true })} alt={p.caption ?? ''} className="h-full w-full object-cover transition-transform group-hover:scale-105" loading="lazy" /></div>
            <div className="space-y-1 p-2">
              <div className="flex items-center justify-between gap-1">{showJob && <span className="text-xs font-semibold">{p.jobNumber}</span>}<StageBadge stage={p.stage} /></div>
              {p.caption && <p className="line-clamp-2 text-xs">{p.caption}</p>}
              <p className="text-[11px] text-muted-foreground">{p.uploadedBy?.name} · {fdatetime(p.createdAt)}</p>
            </div>
          </button>
        ))}
      </div>
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="sm:max-w-4xl">
          <DialogTitle className="text-base">{open?.jobNumber} · {open && STAGE_LABEL[open.stage as Stage]}</DialogTitle>
          {open && <>
            <img src={fileUrl(open.original._id, { compressed: true })} alt="" className="max-h-[70vh] w-full rounded-md object-contain" />
            <p className="text-sm">{open.caption}</p>
            <p className="text-xs text-muted-foreground">Uploaded by {open.uploadedBy?.name} · {fdatetime(open.createdAt)} · <a className="text-primary" href={fileUrl(open.original._id, { download: true })}>Download original</a></p>
          </>}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Mobile-first: big "Take photo" button, caption, stage defaults to the job's current stage. */
export function PhotoUploader({ job, onDone }: { job: any; onDone: () => void }) {
  const [caption, setCaption] = useState('');
  const [stage, setStage] = useState(job.stage);
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Camera className="h-4 w-4" /> Add progress photos</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Stage"><Select value={stage} onChange={(e) => setStage(e.target.value)}>{['production', 'quality_check', 'delivery', job.stage].filter((v, i, a) => a.indexOf(v) === i).map((s) => <option key={s} value={s}>{STAGE_LABEL[s as Stage]}</option>)}</Select></Field>
          <Field label="Caption / progress note"><Input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="e.g. Printing done, lamination next" /></Field>
        </div>
        <FileUpload url={`/jobs/${job._id}/photos`} field="photos" accept="image/*,.jpg,.jpeg,.png,.webp,.heic" multiple camera extra={{ caption, stage }} buttonLabel="Upload" onDone={() => { setCaption(''); onDone(); }} />
      </CardContent>
    </Card>
  );
}

export function PhotosTab({ job }: { job: any }) {
  const { can } = useAuth();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['photos', job._id], queryFn: () => api.get('/photos', { job: job._id, limit: 200 }) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['photos'] }); qc.invalidateQueries({ queryKey: ['job', job._id] }); qc.invalidateQueries({ queryKey: ['qc', job._id] }); };
  return (
    <div className="space-y-4">
      {can(P.PHOTOS_UPLOAD) && !['completed', 'cancelled'].includes(job.stage) && <PhotoUploader job={job} onDone={refresh} />}
      {isLoading ? <Loading /> : !data?.length ? <EmptyState icon={Camera} title="No photos yet" /> : <PhotoGrid photos={data} />}
    </div>
  );
}
