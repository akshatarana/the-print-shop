import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { KeyRound, Plus, UserCog, Pencil } from 'lucide-react';
import { api, errorMessage } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, EmptyState, Field, Loading, PageHeader, Pill } from '@/components/common';
import { P, ROLE_LABEL } from '@/utils/constants';
import { ago } from '@/utils/format';

export default function StaffPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [dlg, setDlg] = useState<{ kind: 'new' | 'edit' | 'pw'; u?: any } | null>(null);
  const users = useQuery({ queryKey: ['users', 'manage'], queryFn: () => api.get('/users', { all: true }) });
  const roles = useQuery({ queryKey: ['roles'], queryFn: () => api.get('/roles') });
  const refresh = () => qc.invalidateQueries({ queryKey: ['users'] });
  return (
    <div>
      <PageHeader title="Staff Management" description="Individual employee accounts and role permissions" actions={<Button onClick={() => setDlg({ kind: 'new' })}><Plus /> Add employee</Button>} />
      <Tabs defaultValue="staff">
        <TabsList><TabsTrigger value="staff">Employees</TabsTrigger><TabsTrigger value="roles">Role permissions</TabsTrigger></TabsList>
        <TabsContent value="staff">
          {users.isLoading ? <Loading /> : !users.data?.length ? <EmptyState icon={UserCog} title="No staff" /> : (
            <Card>
              <Table>
                <TableHeader><TableRow><TableHead>Employee</TableHead><TableHead>Role</TableHead><TableHead>Phone</TableHead><TableHead>Last sign-in</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>{users.data.map((u: any) => (
                  <TableRow key={u._id}>
                    <TableCell><div className="flex items-center gap-2"><Avatar name={u.name} /><div><p className="font-medium">{u.name}</p><p className="text-xs text-muted-foreground">{u.email}</p></div></div></TableCell>
                    <TableCell>{ROLE_LABEL[u.role]}<div className="text-xs text-muted-foreground">{u.title}</div></TableCell>
                    <TableCell>{u.phone ?? '—'}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{u.lastLoginAt ? ago(u.lastLoginAt) : 'Never'}</TableCell>
                    <TableCell>{u.active ? <Pill className="bg-emerald-50 text-emerald-700 border-emerald-200">Active</Pill> : <Pill className="bg-slate-100 text-slate-600">Deactivated</Pill>}</TableCell>
                    <TableCell className="whitespace-nowrap text-right">
                      <Button variant="ghost" size="sm" onClick={() => setDlg({ kind: 'edit', u })}><Pencil /> Edit</Button>
                      <Button variant="ghost" size="sm" onClick={() => setDlg({ kind: 'pw', u })}><KeyRound /> Reset password</Button>
                    </TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>
        <TabsContent value="roles">
          {roles.isLoading ? <Loading /> : roles.data && <RolesEditor data={roles.data} />}
        </TabsContent>
      </Tabs>
      {dlg?.kind === 'new' && <UserDialog onClose={() => setDlg(null)} onDone={refresh} />}
      {dlg?.kind === 'edit' && <UserDialog u={dlg.u} self={dlg.u._id === user?.id} onClose={() => setDlg(null)} onDone={refresh} />}
      {dlg?.kind === 'pw' && <PasswordDialog u={dlg.u} onClose={() => setDlg(null)} />}
    </div>
  );
}

/** Permission matrix. The owner can tick/untick permissions for every role except Owner; the server re-checks every change. */
function RolesEditor({ data }: { data: { roles: any[]; permissions: { key: string; group: string; label: string; sensitive?: boolean }[] } }) {
  const qc = useQueryClient();
  const { can } = useAuth();
  const editable = can(P.SETTINGS_MANAGE);
  const [draft, setDraft] = useState<Record<string, Set<string>>>({});
  const [saving, setSaving] = useState(false);
  const current = (r: any) => draft[r.key] ?? new Set<string>(r.permissions);
  const dirty = Object.keys(draft);
  const toggle = (r: any, p: string) => {
    const next = new Set(current(r));
    next.has(p) ? next.delete(p) : next.add(p);
    setDraft({ ...draft, [r.key]: next });
  };
  const save = async () => {
    setSaving(true);
    try {
      for (const key of dirty) await api.put(`/roles/${key}/permissions`, { permissions: [...draft[key]] });
      toast.success('Role permissions saved. They apply to those staff straight away.');
      setDraft({});
    } catch (e) { toast.error(errorMessage(e)); } finally {
      setSaving(false);
      qc.invalidateQueries({ queryKey: ['roles'] });
    }
  };
  const reset = async (r: any) => {
    try {
      await api.post(`/roles/${r.key}/reset`);
      toast.success(`${r.name} reset to its default permissions`);
      const { [r.key]: _, ...rest } = draft;
      setDraft(rest);
      qc.invalidateQueries({ queryKey: ['roles'] });
    } catch (e) { toast.error(errorMessage(e)); }
  };
  const groups = [...new Set(data.permissions.map((p) => p.group))];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Role permissions</CardTitle>
        <p className="text-sm text-muted-foreground">
          {editable ? <>Tick what each role may do, then save. The Owner role always has full access. Items marked <span className="text-amber-600">●</span> expose money or admin controls; give them only to people who need them. Every change is recorded in the activity log.</>
            : 'Enforced by the server on every request. Only the owner can change role permissions.'}
        </p>
      </CardHeader>
      <CardContent className="max-h-[70vh] overflow-auto p-0 sm:p-0">
        <table className="w-full text-xs">
          <thead className="sticky top-0 z-20">
            <tr className="border-b bg-slate-50">
              <th className="sticky left-0 z-10 min-w-36 bg-slate-50 px-3 py-2 text-left">Permission</th>
              {data.roles.map((r: any) => (
                <th key={r.key} className="min-w-20 bg-slate-50 px-2 py-2 text-center align-bottom">
                  <div>{r.name}</div>
                  <div className="font-normal text-muted-foreground">{r.activeUsers} staff{r.customized && ' · customised'}</div>
                  {editable && r.editable && r.customized && !draft[r.key] && <button type="button" className="font-normal text-primary underline" onClick={() => reset(r)}>Reset to default</button>}
                </th>
              ))}
            </tr>
          </thead>
          {groups.map((g) => (
            <tbody key={g}>
              <tr className="border-b bg-slate-50"><td className="sticky left-0 bg-slate-50 px-3 py-1.5 font-semibold">{g}</td><td colSpan={data.roles.length} /></tr>
              {data.permissions.filter((p) => p.group === g).map((p) => (
                <tr key={p.key} className="border-b">
                  <td className="sticky left-0 bg-white px-3 py-1.5">{p.label}{p.sensitive && <span className="ml-1 text-amber-600" title="Sensitive">●</span>}</td>
                  {data.roles.map((r: any) => {
                    const on = current(r).has(p.key);
                    return (
                      <td key={r.key} className="text-center">
                        {editable && r.editable
                          ? <input type="checkbox" className="size-4 accent-primary" checked={on} onChange={() => toggle(r, p.key)} aria-label={`${r.name}: ${p.label}`} />
                          : on ? <span className="text-emerald-600" aria-label="allowed">✓</span> : <span className="text-slate-300" aria-label="not allowed">–</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </CardContent>
      {editable && dirty.length > 0 && (
        <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t bg-white p-3">
          <span className="mr-auto text-sm text-muted-foreground">Unsaved changes to {dirty.map((k) => data.roles.find((r: any) => r.key === k)?.name).join(', ')}</span>
          <Button variant="outline" onClick={() => setDraft({})}>Discard</Button>
          <Button loading={saving} onClick={save}>Save permissions</Button>
        </div>
      )}
    </Card>
  );
}

function UserDialog({ u, self, onClose, onDone }: { u?: any; self?: boolean; onClose: () => void; onDone: () => void }) {
  const { register, handleSubmit, formState: { isSubmitting } } = useForm({ defaultValues: { name: u?.name ?? '', email: u?.email ?? '', phone: u?.phone ?? '', title: u?.title ?? '', role: u?.role ?? 'production', password: '', active: u?.active ?? true } });
  const submit = async (v: any) => {
    try {
      if (u) await api.patch(`/users/${u._id}`, { name: v.name, phone: v.phone, title: v.title, role: v.role, active: v.active });
      else await api.post('/users', { name: v.name, email: v.email, phone: v.phone, title: v.title, role: v.role, password: v.password });
      toast.success(u ? 'Employee updated' : 'Account created'); onClose(); onDone();
    } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{u ? `Edit ${u.name}` : 'Add employee'}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name" required><Input {...register('name')} /></Field>
          <Field label="Email (login)" required><Input type="email" disabled={!!u} {...register('email')} /></Field>
          <Field label="Phone"><Input {...register('phone')} /></Field>
          <Field label="Job title"><Input {...register('title')} /></Field>
          <Field label="Role"><Select disabled={self} {...register('role')}>{Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          {!u && <Field label="Initial password" required hint="At least 10 characters; ask them to change it"><Input type="password" {...register('password')} /></Field>}
          {u && !self && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" {...register('active')} /> Account active</label>}
          <DialogFooter className="sm:col-span-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={isSubmitting}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PasswordDialog({ u, onClose }: { u: any; onClose: () => void }) {
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Reset password for {u.name}</DialogTitle></DialogHeader>
        <Field label="New password" hint="At least 10 characters. They will be signed out everywhere."><Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={pw.length < 10} loading={busy} onClick={async () => { setBusy(true); try { await api.post(`/users/${u._id}/reset-password`, { password: pw }); toast.success('Password reset'); onClose(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); } }}>Reset</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
