import { useQuery } from '@tanstack/react-query';
import { api } from '@/services/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loading, StageBadge } from '@/components/common';
import { fdatetime } from '@/utils/format';

export function HistoryTab({ job }: { job: any }) {
  const history = useQuery({ queryKey: ['history', job._id], queryFn: () => api.get(`/jobs/${job._id}/history`) });
  const activity = useQuery({ queryKey: ['activity', job._id], queryFn: () => api.get(`/jobs/${job._id}/activity`) });
  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle className="text-base">Status changes</CardTitle></CardHeader>
        <CardContent>
          {history.isLoading ? <Loading /> : (
            <ol className="relative space-y-4 border-l pl-5">{history.data.map((h: any) => (
              <li key={h._id} className="text-sm">
                <span className="absolute -left-1.5 mt-1 h-3 w-3 rounded-full border-2 border-background bg-primary" />
                <div className="flex flex-wrap items-center gap-1.5">{h.fromStage && <><StageBadge stage={h.fromStage} /> →</>} <StageBadge stage={h.toStage} /></div>
                <p className="mt-1 text-xs text-muted-foreground">{h.changedBy?.name} · {fdatetime(h.createdAt)}</p>
                {h.reason && <p className="text-xs">{h.reason}</p>}
              </li>
            ))}</ol>
          )}
        </CardContent>
      </Card>
      <Card className="lg:col-span-3">
        <CardHeader><CardTitle className="text-base">Activity history</CardTitle></CardHeader>
        <CardContent>
          {activity.isLoading ? <Loading /> : (
            <ul className="space-y-3">{activity.data.map((a: any) => (
              <li key={a._id} className="flex gap-3 text-sm">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${a.action.includes('override') || a.action.includes('reversed') ? 'bg-orange-500' : a.sensitive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                <div className="min-w-0"><p><span className="font-medium">{a.actorName}</span> · {a.summary}</p><p className="text-xs text-muted-foreground">{fdatetime(a.createdAt)} · {a.action}</p></div>
              </li>
            ))}</ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
