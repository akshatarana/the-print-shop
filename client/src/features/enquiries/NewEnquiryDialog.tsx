import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, errorMessage } from '@/services/api';
import { useDebounce, useSettings, useStaff } from '@/hooks/useData';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Field } from '@/components/common';
import { SOURCES, UNITS } from '@/utils/constants';
import { useAuth } from '@/context/AuthContext';

const schema = z.object({
  name: z.string().optional(), company: z.string().optional(), phone: z.string().optional(), email: z.string().email('Invalid email').optional().or(z.literal('')), address: z.string().optional(),
  source: z.string().min(1), jobType: z.string().min(1, 'Choose a job type'), requirements: z.string().min(3, 'Describe what the customer needs'),
  dimensions: z.string().optional(), unit: z.string().optional(), quantity: z.string().optional(), materials: z.string().optional(), finishing: z.string().optional(),
  requestedDeliveryDate: z.string().optional(), followUpDate: z.string().optional(), nextAction: z.string().optional(), internalNotes: z.string().optional(), assignedTo: z.string().optional(),
});
type Form = z.infer<typeof schema>;

export function NewEnquiryDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { data: settings } = useSettings();
  const { data: staff } = useStaff(['support', 'operations', 'owner']);
  const [customer, setCustomer] = useState<any | null>(null);
  const [search, setSearch] = useState('');
  const ds = useDebounce(search);
  const { data: matches } = useQuery({ queryKey: ['customers', 'pick', ds], queryFn: () => api.get('/customers', { q: ds, limit: 6 }), enabled: ds.length >= 2 && !customer });
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { source: 'walk_in', assignedTo: user?.id } });

  const submit = async (v: Form) => {
    if (!customer && (!v.name || !v.phone)) {
      if (!v.name) setError('name', { message: 'Customer name is required' });
      if (!v.phone) setError('phone', { message: 'Phone number is required' });
      return;
    }
    try {
      const body: any = {
        source: v.source, jobType: v.jobType, requirements: v.requirements, dimensions: v.dimensions, unit: v.unit || undefined, quantity: v.quantity ? Number(v.quantity) : undefined,
        materials: v.materials, finishing: v.finishing, requestedDeliveryDate: v.requestedDeliveryDate || undefined, followUpDate: v.followUpDate || undefined,
        nextAction: v.nextAction, internalNotes: v.internalNotes, assignedTo: v.assignedTo || undefined,
      };
      if (customer) body.customerId = customer._id;
      else body.customer = { name: v.name, company: v.company, phone: v.phone, email: v.email, address: v.address, source: v.source };
      const e = await api.post('/enquiries', body);
      toast.success(`Enquiry ${e.reference} registered`);
      qc.invalidateQueries({ queryKey: ['enquiries'] });
      reset(); setCustomer(null); setSearch('');
      onOpenChange(false);
      nav(`/enquiries/${e._id}`);
    } catch (err) { toast.error(errorMessage(err)); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>New enquiry</DialogTitle><DialogDescription>Register a customer enquiry. Existing customers are found by name, company or phone.</DialogDescription></DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="space-y-5" noValidate>
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">Customer</h3>
            {customer ? (
              <div className="flex items-center justify-between rounded-md border bg-muted/40 px-3 py-2 text-sm">
                <span><span className="font-medium">{customer.name}</span> {customer.company && `· ${customer.company}`} · {customer.phone}</span>
                <Button type="button" variant="ghost" size="sm" onClick={() => setCustomer(null)}>Change</Button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Input placeholder="Search existing customer by name, company or phone…" value={search} onChange={(e) => setSearch(e.target.value)} />
                  {matches?.length > 0 && (
                    <div className="absolute z-10 mt-1 w-full rounded-md border bg-popover p-1 shadow-md">
                      {matches.map((c: any) => <button type="button" key={c._id} className="block w-full rounded px-2 py-1.5 text-left text-sm hover:bg-accent" onClick={() => setCustomer(c)}>{c.name} {c.company && `· ${c.company}`} <span className="text-muted-foreground">{c.phone}</span></button>)}
                    </div>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">…or enter a new customer:</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Customer name" required error={errors.name?.message}><Input {...register('name')} /></Field>
                  <Field label="Company"><Input {...register('company')} /></Field>
                  <Field label="Phone" required error={errors.phone?.message}><Input type="tel" {...register('phone')} /></Field>
                  <Field label="Email" error={errors.email?.message}><Input type="email" {...register('email')} /></Field>
                  <Field label="Address" className="sm:col-span-2"><Input {...register('address')} /></Field>
                </div>
              </>
            )}
            <Field label="Enquiry source"><Select {...register('source')}>{Object.entries(SOURCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          </section>
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">Requirement</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Job type" required error={errors.jobType?.message}><Select {...register('jobType')} defaultValue=""><option value="" disabled>Select…</option>{settings?.jobTypes?.map((t: string) => <option key={t}>{t}</option>)}</Select></Field>
              <Field label="Quantity"><Input type="number" min={0} inputMode="numeric" {...register('quantity')} /></Field>
              <Field label="Product requirements" required className="sm:col-span-2" error={errors.requirements?.message}><Textarea {...register('requirements')} /></Field>
              <Field label="Dimensions"><Input placeholder="e.g. 2400 x 600" {...register('dimensions')} /></Field>
              <Field label="Unit"><Select {...register('unit')}><option value="">—</option>{UNITS.map((u) => <option key={u}>{u}</option>)}</Select></Field>
              <Field label="Materials"><Input {...register('materials')} /></Field>
              <Field label="Finishing"><Input {...register('finishing')} /></Field>
              <Field label="Requested delivery date"><Input type="date" {...register('requestedDeliveryDate')} /></Field>
              <Field label="Assigned employee"><Select {...register('assignedTo')}>{staff?.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</Select></Field>
              <Field label="Next action"><Input placeholder="e.g. Send quotation" {...register('nextAction')} /></Field>
              <Field label="Follow-up date"><Input type="date" {...register('followUpDate')} /></Field>
              <Field label="Internal notes" className="sm:col-span-2"><Textarea rows={2} {...register('internalNotes')} /></Field>
            </div>
          </section>
          <DialogFooter><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" loading={isSubmitting}>Register enquiry</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
