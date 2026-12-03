import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { MapPin, Pencil, Truck } from 'lucide-react';
import { api, errorMessage } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useStaff } from '@/hooks/useData';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DeliveryBadge, EmptyState, Field, KV, Loading } from '@/components/common';
import { PhotoGrid, PhotoUploader } from './PhotosTab';
import { DELIVERY_STATUS, P } from '@/utils/constants';
import { fdate, fdatetime, toDateInput } from '@/utils/format';

const ORDER = ['pending', 'scheduled', 'in_transit', 'delivered', 'installation_completed'];

export function DeliveryTab({ job }: { job: any }) {
  const { can, user } = useAuth();
  const qc = useQueryClient();
  const [edit, setEdit] = useState(false);
  const [statusDlg, setStatusDlg] = useState<string | null>(null);
  const { data: d, isLoading } = useQuery({ queryKey: ['delivery', job._id], queryFn: () => api.get(`/jobs/${job._id}/delivery`) });
  const photos = useQuery({ queryKey: ['photos', job._id, 'delivery'], queryFn: () => api.get('/photos', { job: job._id, stage: 'delivery' }) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['delivery', job._id] }); qc.invalidateQueries({ queryKey: ['job', job._id] }); qc.invalidateQueries({ queryKey: ['photos'] }); };
  if (isLoading) return <Loading />;
  const closed = ['completed', 'cancelled'].includes(job.stage);
  const onTeam = d?.team?.some((t: any) => t._id === user?.id);
  const canUpdate = d && (can(P.DELIVERY_MANAGE) || (can(P.DELIVERY_UPDATE) && onTeam)) && !closed;
  const nextStatuses = d ? ORDER.filter((s) => ORDER.indexOf(s) > ORDER.indexOf(d.status) && (d.installationRequired || s !== 'installation_completed') && !(d.installationRequired && s === 'delivered')) : [];

  return (
    <div className="space-y-4">
      {!d ? (
        <EmptyState icon={Truck} title="Delivery not scheduled" description="Schedule the delivery or installation and assign the team. Dispatch itself is only possible after quality check passes."
          action={can(P.DELIVERY_MANAGE) && !closed ? <Button onClick={() => setEdit(true)}>Schedule delivery / installation</Button> : undefined} />
      ) : (
        <Card>
          <CardHeader className="flex-row items-start justify-between space-y-0">
            <div><CardTitle className="text-base">{d.installationRequired ? 'Installation' : 'Delivery'}</CardTitle><div className="mt-1.5"><DeliveryBadge status={d.status} /></div></div>
            {can(P.DELIVERY_MANAGE) && !closed && <Button variant="outline" size="sm" onClick={() => setEdit(true)}><Pencil /> Edit</Button>}
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <KV label="Address" className="col-span-2"><a className="inline-flex items-center gap-1 text-primary" target="_blank" rel="noreferrer" href={`https://maps.google.com/?q=${encodeURIComponent(d.address)}`}><MapPin className="h-3.5 w-3.5" />{d.address}</a></KV>
              <KV label="Scheduled">{fdate(d.scheduledDate)}</KV>
              <KV label="Team">{d.team.map((t: any) => t.name).join(', ') || '—'}</KV>
              {d.installationRequirements && <KV label="Installation requirements" className="col-span-2">{d.installationRequirements}</KV>}
              {d.notes && <KV label="Notes" className="col-span-2 sm:col-span-3"><span className="whitespace-pre-wrap">{d.notes}</span></KV>}
              {d.customerConfirmation?.confirmed && <KV label="Customer confirmation" className="col-span-2">Confirmed by {d.customerConfirmation.name} · {fdatetime(d.customerConfirmation.confirmedAt)}{d.customerConfirmation.notes && ` – ${d.customerConfirmation.notes}`}</KV>}
            </dl>
            {canUpdate && nextStatuses.length > 0 && (
              <div className="flex flex-wrap gap-2 border-t pt-3">
                {nextStatuses.map((s) => <Button key={s} variant={['delivered', 'installation_completed'].includes(s) ? 'success' : 'outline'} onClick={() => setStatusDlg(s)} disabled={['in_transit', 'delivered', 'installation_completed'].includes(s) && job.stage !== 'delivery'}>Mark {DELIVERY_STATUS[s].label}</Button>)}
                {job.stage !== 'delivery' && <p className="w-full text-xs text-muted-foreground">Dispatch unlocks once the job passes quality check and moves to Delivery / Installation.</p>}
              </div>
            )}
          </CardContent>
        </Card>
      )}
      {d && (canUpdate || can(P.PHOTOS_UPLOAD)) && job.stage === 'delivery' && <PhotoUploader job={{ ...job, stage: 'delivery' }} onDone={refresh} />}
      {photos.data?.length > 0 && <Card><CardHeader><CardTitle className="text-base">Completion photos</CardTitle></CardHeader><CardContent><PhotoGrid photos={photos.data} /></CardContent></Card>}
      {edit && <DeliveryDialog job={job} delivery={d} onClose={() => setEdit(false)} onDone={refresh} />}
      {statusDlg && <StatusDialog delivery={d} status={statusDlg} onClose={() => setStatusDlg(null)} onDone={refresh} />}
    </div>
  );
}

function DeliveryDialog({ job, delivery, onClose, onDone }: { job: any; delivery: any; onClose: () => void; onDone: () => void }) {
  const { data: staff } = useStaff(['production', 'operations']);
  const [team, setTeam] = useState<string[]>(delivery?.team?.map((t: any) => t._id) ?? []);
  const { register, handleSubmit, formState: { isSubmitting } } = useForm({
    defaultValues: { address: delivery?.address ?? job.customer?.address ?? '', scheduledDate: toDateInput(delivery?.scheduledDate ?? job.deliveryDate), installationRequired: delivery?.installationRequired ?? job.installationRequired, installationRequirements: delivery?.installationRequirements ?? job.installationDetails ?? '', notes: delivery?.notes ?? '' },
  });
  const submit = async (v: any) => {
    try { await api.put(`/jobs/${job._id}/delivery`, { ...v, scheduledDate: v.scheduledDate || undefined, team }); toast.success('Delivery saved – team notified'); onClose(); onDone(); } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Delivery / installation</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="space-y-3">
          <Field label="Delivery address" required><Textarea rows={2} {...register('address', { required: true })} /></Field>
          <Field label="Scheduled date"><Input type="date" {...register('scheduledDate')} /></Field>
          <Field label="Assigned team">
            <div className="grid grid-cols-2 gap-1.5">{staff?.map((u) => (
              <label key={u._id} className="flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm"><input type="checkbox" className="h-4 w-4" checked={team.includes(u._id)} onChange={(e) => setTeam((t) => (e.target.checked ? [...t, u._id] : t.filter((x) => x !== u._id)))} />{u.name}</label>
            ))}</div>
          </Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" {...register('installationRequired')} /> Installation required</label>
          <Field label="Installation requirements"><Textarea rows={2} {...register('installationRequirements')} /></Field>
          <Field label="Notes"><Textarea rows={2} {...register('notes')} /></Field>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={isSubmitting}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function StatusDialog({ delivery, status, onClose, onDone }: { delivery: any; status: string; onClose: () => void; onDone: () => void }) {
  const final = ['delivered', 'installation_completed'].includes(status);
  const { register, handleSubmit, formState: { isSubmitting } } = useForm({ defaultValues: { notes: '', confirmed: final, name: '', cnotes: '' } });
  const submit = async (v: any) => {
    try {
      await api.post(`/deliveries/${delivery._id}/status`, { status, notes: v.notes || undefined, customerConfirmation: final ? { confirmed: v.confirmed, name: v.name || undefined, notes: v.cnotes || undefined } : undefined });
      toast.success(`Marked ${DELIVERY_STATUS[status].label}`); onClose(); onDone();
    } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Mark {DELIVERY_STATUS[status].label}</DialogTitle>{final && <DialogDescription>Upload completion photos from the Delivery tab before or after confirming.</DialogDescription>}</DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="space-y-3">
          <Field label="Notes"><Textarea rows={2} {...register('notes')} /></Field>
          {final && <>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" {...register('confirmed')} /> Customer confirmed receipt</label>
            <Field label="Received by (customer name)"><Input {...register('name')} /></Field>
            <Field label="Customer comments"><Input {...register('cnotes')} /></Field>
          </>}
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={isSubmitting}>Confirm</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
