import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2 } from 'lucide-react';
import { api, errorMessage } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Field } from '@/components/common';
import type { Product } from './types';

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(160),
  phone: z.string().trim().regex(/^[+\d][\d\s()-]{5,}$/, 'Enter a valid phone number').max(40),
  email: z.string().trim().email('Enter a valid email').or(z.literal('')),
  company: z.string().trim().max(160),
  productId: z.string(),
  quantity: z.string().regex(/^\d*$/, 'Whole number only'),
  message: z.string().trim().min(5, 'Tell us a little about what you need').max(2000),
  website: z.string().max(0), // honeypot
});
type Form = z.infer<typeof schema>;

/** Public quote request → creates a website enquiry for the Support team. */
export default function EnquiryForm({ product, products }: { product?: Product; products?: Product[] }) {
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', phone: '', email: '', company: '', productId: product?._id ?? '', quantity: '', message: '', website: '' },
  });

  const submit = async (v: Form) => {
    setError(null);
    try {
      const r = await api.post<{ reference: string }>('/public/enquiries', { ...v, quantity: v.quantity || undefined, productId: v.productId || undefined });
      setDone(r.reference);
      reset();
    } catch (e) { setError(errorMessage(e)); }
  };

  if (done) {
    return (
      <div role="status" className="flex flex-col items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <CheckCircle2 className="h-10 w-10 text-emerald-600" />
        <p className="text-lg font-semibold text-emerald-900">Thank you, we've got your request</p>
        <p className="text-sm text-emerald-800">Your reference is <b>{done}</b>. Our team will call you back, usually within one working day.</p>
        <Button variant="outline" onClick={() => setDone(null)}>Send another request</Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="grid gap-3 sm:grid-cols-2">
      <Field label="Your name" required error={errors.name?.message}><Input autoComplete="name" {...register('name')} /></Field>
      <Field label="Phone / WhatsApp" required error={errors.phone?.message}><Input type="tel" autoComplete="tel" inputMode="tel" {...register('phone')} /></Field>
      <Field label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" {...register('email')} /></Field>
      <Field label="Company"><Input autoComplete="organization" {...register('company')} /></Field>
      {products && !product && (
        <Field label="Product"><Select {...register('productId')}><option value="">Not sure yet</option>{products.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</Select></Field>
      )}
      <Field label="Quantity" error={errors.quantity?.message}><Input inputMode="numeric" placeholder="e.g. 2" {...register('quantity')} /></Field>
      <Field label="What do you need?" required className="sm:col-span-2" error={errors.message?.message}>
        <Textarea rows={4} placeholder="Size, material, deadline, where it will be installed…" {...register('message')} />
      </Field>
      {/* Honeypot: hidden from people, bots fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" {...register('website')} /></label></div>
      {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{error}</p>}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" size="lg" loading={isSubmitting} className="bg-slate-900 hover:bg-slate-800">Request a quote</Button>
        <p className="text-xs text-slate-500">We'll only use your details to reply to this request.</p>
      </div>
    </form>
  );
}
