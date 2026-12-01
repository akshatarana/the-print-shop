import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { HardDrive, Plus, Trash2 } from 'lucide-react';
import { api, errorMessage } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/hooks/useData';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Field, Loading, PageHeader } from '@/components/common';
import { P } from '@/utils/constants';

function AccountSettings() {
  const { user } = useAuth();
  const { register, handleSubmit, reset, formState: { isSubmitting } } = useForm({ defaultValues: { currentPassword: '', newPassword: '', confirm: '' } });
  const submit = async (v: any) => {
    if (v.newPassword !== v.confirm) return toast.error('New passwords do not match');
    if (v.newPassword.length < 10) return toast.error('Use at least 10 characters');
    try { await api.post('/auth/change-password', { currentPassword: v.currentPassword, newPassword: v.newPassword }); toast.success('Password changed. Other sessions were signed out.'); reset(); } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Card className="max-w-lg">
      <CardHeader><CardTitle className="text-base">My account</CardTitle><CardDescription>{user?.name} · {user?.email} · {user?.roleName}</CardDescription></CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(submit)} className="space-y-3">
          <Field label="Current password"><Input type="password" autoComplete="current-password" {...register('currentPassword')} /></Field>
          <Field label="New password" hint="At least 10 characters"><Input type="password" autoComplete="new-password" {...register('newPassword')} /></Field>
          <Field label="Confirm new password"><Input type="password" autoComplete="new-password" {...register('confirm')} /></Field>
          <Button type="submit" loading={isSubmitting}>Change password</Button>
        </form>
      </CardContent>
    </Card>
  );
}

function BusinessSettings() {
  const qc = useQueryClient();
  const { data } = useSettings();
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState('');
  const [types, setTypes] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) { setName(data.businessName); setCurrency(data.currency); setTypes((data.jobTypes ?? []).join('\n')); } }, [data]);
  if (!data) return <Loading />;
  const save = async () => {
    setBusy(true);
    try { await api.put('/settings', { businessName: name, currency, jobTypes: types.split('\n').map((s) => s.trim()).filter(Boolean) }); toast.success('Settings saved'); qc.invalidateQueries({ queryKey: ['settings'] }); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="text-base">Business</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Field label="Business name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Currency (ISO code)" hint="e.g. AED, INR, USD"><Input maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} /></Field>
          <Field label="Job types (one per line)"><Textarea rows={8} value={types} onChange={(e) => setTypes(e.target.value)} /></Field>
          <Button onClick={save} loading={busy}>Save</Button>
        </CardContent>
      </Card>
      {data.storage && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><HardDrive className="h-4 w-4" /> File storage</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>Active storage: <b>{data.storage.active === 'gdrive' ? 'Google Drive' : 'Private server disk'}</b></p>
            <p>Google Drive credentials: {data.storage.googleDriveConfigured ? <span className="text-emerald-700">configured</span> : <span className="text-amber-700">not configured</span>}</p>
            <p className="text-muted-foreground">Files are never public: every download goes through the server and is permission-checked. To switch to Google Drive, set STORAGE_DRIVER=gdrive and the Google OAuth variables on the server (see docs/GOOGLE_DRIVE.md).</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function ChecklistSettings() {
  const qc = useQueryClient();
  const { data: settings } = useSettings();
  const { data, isLoading } = useQuery({ queryKey: ['checklists'], queryFn: () => api.get('/settings/checklists') });
  const [jobType, setJobType] = useState('');
  const [items, setItems] = useState<{ label: string; required: boolean }[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const existing = data?.find((c: any) => c.jobType === jobType && c.kind === 'quality');
    setItems(existing ? existing.items.map((i: any) => ({ label: i.label, required: i.required })) : jobType ? ['Dimensions verified', 'Material verified', 'Printing quality checked', 'Finishing completed', 'Quantity verified', 'Artwork matches approved version', 'Final product photographed'].map((label) => ({ label, required: true })) : []);
  }, [jobType, data]);
  if (isLoading) return <Loading />;
  const save = async () => {
    setBusy(true);
    try { await api.put('/settings/checklists', { jobType, kind: 'quality', items: items.filter((i) => i.label.trim()) }); toast.success('Checklist saved'); qc.invalidateQueries({ queryKey: ['checklists'] }); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Card className="max-w-2xl">
      <CardHeader><CardTitle className="text-base">Quality checklists by job type</CardTitle><CardDescription>Job types without their own checklist use the standard one. Include an item containing “photographed” to require a QC photo.</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        <Select value={jobType} onChange={(e) => setJobType(e.target.value)}><option value="">Choose a job type…</option>{settings?.jobTypes?.map((t: string) => <option key={t} value={t}>{t}{data?.some((c: any) => c.jobType === t) ? ' ✓' : ''}</option>)}</Select>
        {jobType && (
          <>
            <ul className="space-y-2">{items.map((it, i) => (
              <li key={i} className="flex items-center gap-2">
                <Input value={it.label} onChange={(e) => setItems((a) => a.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                <label className="flex shrink-0 items-center gap-1 text-xs"><input type="checkbox" checked={it.required} onChange={(e) => setItems((a) => a.map((x, j) => (j === i ? { ...x, required: e.target.checked } : x)))} /> Required</label>
                <Button variant="ghost" size="icon" onClick={() => setItems((a) => a.filter((_, j) => j !== i))} aria-label="Remove item"><Trash2 /></Button>
              </li>
            ))}</ul>
            <div className="flex gap-2"><Button variant="outline" onClick={() => setItems((a) => [...a, { label: '', required: true }])}><Plus /> Add item</Button><Button onClick={save} loading={busy} disabled={!items.some((i) => i.label.trim())}>Save checklist</Button></div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function SettingsPage() {
  const { can } = useAuth();
  const owner = can(P.SETTINGS_MANAGE);
  return (
    <div>
      <PageHeader title="Settings" />
      <Tabs defaultValue="account">
        <TabsList><TabsTrigger value="account">My account</TabsTrigger>{owner && <TabsTrigger value="business">Business</TabsTrigger>}{owner && <TabsTrigger value="checklists">Checklists</TabsTrigger>}</TabsList>
        <TabsContent value="account"><AccountSettings /></TabsContent>
        {owner && <TabsContent value="business"><BusinessSettings /></TabsContent>}
        {owner && <TabsContent value="checklists"><ChecklistSettings /></TabsContent>}
      </Tabs>
    </div>
  );
}
