import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, ClipboardCheck, XCircle } from 'lucide-react';
import { api, errorMessage } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Loading } from '@/components/common';
import { PhotoUploader } from './PhotosTab';
import { P } from '@/utils/constants';
import { fdatetime } from '@/utils/format';
import { cn } from '@/lib/utils';

export function QcTab({ job }: { job: any }) {
  const { can } = useAuth();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['qc', job._id], queryFn: () => api.get(`/jobs/${job._id}/qc`) });
  const [items, setItems] = useState<any[]>([]);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setItems(data.template.map((t: any) => ({ ...t, checked: false }))); }, [data]);
  if (isLoading) return <Loading />;
  const active = job.stage === 'quality_check' && can(P.QC_PERFORM);
  const allRequired = items.filter((i) => i.required).every((i) => i.checked);
  const submit = async () => {
    setBusy(true);
    try {
      const r = await api.post(`/jobs/${job._id}/qc`, { items: items.map(({ label, required, checked }) => ({ label, required, checked })), notes });
      toast[r.result === 'passed' ? 'success' : 'error'](`Quality check ${r.result}`);
      setNotes('');
      qc.invalidateQueries({ queryKey: ['qc', job._id] });
      qc.invalidateQueries({ queryKey: ['job', job._id] });
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-4">
      {active && (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base"><ClipboardCheck className="h-4 w-4" /> Quality checklist – {job.spec.jobType}</CardTitle>
              <p className="text-xs text-muted-foreground">{data.templateSource === 'default' ? 'Standard checklist' : 'Checklist for this job type'} · {data.qcPhotos} QC photo(s) uploaded</p>
            </CardHeader>
            <CardContent className="space-y-3">
              <ul className="space-y-1">{items.map((it, i) => (
                <li key={it.label}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2.5 hover:bg-muted/50">
                    <Checkbox checked={it.checked} onCheckedChange={(c) => setItems((arr) => arr.map((x, j) => (j === i ? { ...x, checked: !!c } : x)))} />
                    <span className="text-sm">{it.label}{it.required && <span className="text-red-600"> *</span>}</span>
                  </label>
                </li>
              ))}</ul>
              <Textarea placeholder="Notes (issues found, rework needed…)" value={notes} onChange={(e) => setNotes(e.target.value)} />
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={submit} loading={busy} variant={allRequired ? 'success' : 'destructive'}>{allRequired ? <><CheckCircle2 /> Record PASS</> : <><XCircle /> Record FAIL</>}</Button>
                <span className="text-xs text-muted-foreground">{allRequired ? 'All required checks ticked.' : 'Unticked required items will record a failed check.'}</span>
              </div>
            </CardContent>
          </Card>
          {can(P.PHOTOS_UPLOAD) && <PhotoUploader job={{ ...job, stage: 'quality_check' }} onDone={() => qc.invalidateQueries({ queryKey: ['qc', job._id] })} />}
        </>
      )}
      {!active && job.stage !== 'quality_check' && !data.history.length && <p className="rounded-md border bg-muted/30 px-3 py-6 text-center text-sm text-muted-foreground">Quality check happens when the job reaches the Quality Check stage. Dispatch is blocked until a check passes.</p>}
      {data.history.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Quality check history</CardTitle></CardHeader>
          <CardContent className="space-y-3">{data.history.map((h: any) => (
            <div key={h._id} className={cn('rounded-lg border p-3', h.result === 'passed' ? 'border-emerald-200 bg-emerald-50/50' : 'border-red-200 bg-red-50/50')}>
              <p className="flex items-center gap-1.5 text-sm font-semibold">{h.result === 'passed' ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <XCircle className="h-4 w-4 text-red-600" />} {h.result.toUpperCase()} · {h.checkedBy?.name} · {fdatetime(h.createdAt)}</p>
              <ul className="mt-1.5 grid gap-x-4 text-xs sm:grid-cols-2">{h.items.map((i: any) => <li key={i.label} className={i.checked ? 'text-emerald-800' : 'text-red-700'}>{i.checked ? '✓' : '✗'} {i.label}</li>)}</ul>
              {h.notes && <p className="mt-1.5 text-sm">{h.notes}</p>}
            </div>
          ))}</CardContent>
        </Card>
      )}
    </div>
  );
}
