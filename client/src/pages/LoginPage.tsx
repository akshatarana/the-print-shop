import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Printer } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { errorMessage } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/common';

const schema = z.object({ email: z.string().email('Enter your work email'), password: z.string().min(1, 'Enter your password') });
type Form = z.infer<typeof schema>;

const DEMO = [
  { label: 'Owner / Admin', email: 'owner@printshop.demo' },
  { label: 'Alisha – Accounts & Ops', email: 'alisha@printshop.demo' },
  { label: 'Customer Support', email: 'support@printshop.demo' },
  { label: 'Designer', email: 'designer@printshop.demo' },
  { label: 'Production', email: 'production@printshop.demo' },
  { label: 'Installer', email: 'installer@printshop.demo' },
];
const SHOW_DEMO = import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO_LOGINS === 'true';

export default function LoginPage() {
  const { user, login } = useAuth();
  const loc = useLocation() as { state?: { from?: string } };
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) });
  if (user) return <Navigate to={loc.state?.from ?? '/'} replace />;

  const onSubmit = async (v: Form) => {
    setError(null);
    try { await login(v.email, v.password); } catch (e) { setError(errorMessage(e)); }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-center gap-3 text-white">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15"><Printer className="h-5 w-5" /></span>
          <div><p className="text-lg font-semibold leading-tight">The Print Shop</p><p className="text-sm text-white/60">Office Workflow Management</p></div>
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Sign in</CardTitle>
            <CardDescription>Use your individual staff account.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <Field label="Email" error={errors.email?.message}><Input type="email" autoComplete="username" {...register('email')} /></Field>
              <Field label="Password" error={errors.password?.message}><Input type="password" autoComplete="current-password" {...register('password')} /></Field>
              {error && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{error}</p>}
              <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>Sign in</Button>
            </form>
          </CardContent>
        </Card>
        {SHOW_DEMO && (
          <Card className="bg-white/95">
            <CardContent className="pt-4 sm:pt-5">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Demo accounts · password Demo@12345</p>
              <div className="grid grid-cols-2 gap-2">
                {DEMO.map((d) => (
                  <Button key={d.email} variant="outline" size="sm" className="justify-start" onClick={() => { setValue('email', d.email); setValue('password', 'Demo@12345'); }}>{d.label}</Button>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
        <p className="text-center text-sm text-slate-300"><a href="/products" className="underline-offset-4 hover:underline">Customer? Browse our products →</a></p>
      </div>
    </div>
  );
}
