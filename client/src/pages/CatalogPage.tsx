import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Search, ShieldCheck, Truck, Wrench } from 'lucide-react';
import { api } from '@/services/api';
import { setCurrency } from '@/utils/format';
import { useDebounce } from '@/hooks/useData';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import ProductCard from '@/features/catalogue/ProductCard';
import EnquiryForm from '@/features/catalogue/EnquiryForm';
import type { CatalogueMeta, Product } from '@/features/catalogue/types';

export default function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const category = params.get('category') ?? '';
  const [q, setQ] = useState(params.get('q') ?? '');
  const dq = useDebounce(q, 250);

  useEffect(() => { document.title = 'Products – The Print Shop'; }, []);
  useEffect(() => {
    const next = new URLSearchParams(params);
    if (dq) next.set('q', dq); else next.delete('q');
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
  }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = useQuery({
    queryKey: ['public-products'],
    queryFn: async () => (await api.getPaged<Product>('/public/products')) as unknown as { data: Product[]; meta: CatalogueMeta },
  });
  useEffect(() => { if (all.data?.meta?.currency) setCurrency(all.data.meta.currency); }, [all.data]);

  const list = (all.data?.data ?? []).filter((p) => (!category || p.category === category) && (!dq || `${p.name} ${p.category} ${p.shortDescription ?? ''}`.toLowerCase().includes(dq.toLowerCase())));
  const categories = all.data?.meta?.categories ?? [];
  const setCategory = (c: string) => { const n = new URLSearchParams(params); if (c) n.set('category', c); else n.delete('category'); setParams(n, { replace: true }); };

  return (
    <>
      <section className="bg-slate-900 text-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 md:grid-cols-[1.4fr_1fr] md:py-20">
          <div>
            <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-amber-400">Printing · Signage · Branding</p>
            <h1 className="text-4xl font-bold leading-tight tracking-tight md:text-5xl">Signs and prints that get your business noticed</h1>
            <p className="mt-4 max-w-xl text-lg text-slate-300">From a single banner to a full shop front, we design, print and install. Browse what we make, then ask us for a quote.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href="#catalogue" className="rounded-lg bg-amber-400 px-5 py-3 font-semibold text-slate-900 hover:bg-amber-300">Browse products</a>
              <a href="#quote" className="rounded-lg border border-white/30 px-5 py-3 font-semibold hover:bg-white/10">Request a quote</a>
            </div>
          </div>
          <ul className="grid content-center gap-4 text-sm">
            {[[Wrench, 'In-house design & production', 'Proofs approved by you before anything is printed.'], [ShieldCheck, 'Quality checked', 'Every job passes a checklist before it leaves.'], [Truck, 'Delivery & installation', 'Our own team fits signage on site.']].map(([Icon, t, d]: any) => (
              <li key={t} className="flex gap-3 rounded-xl bg-white/5 p-4"><Icon className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" /><div><p className="font-semibold">{t}</p><p className="text-slate-400">{d}</p></div></li>
            ))}
          </ul>
        </div>
      </section>

      <section id="catalogue" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Our products</h2>
            <p className="text-slate-600">Prices are starting points. Your quote depends on size, material and quantity.</p>
          </div>
          <label className="relative w-full md:w-72">
            <span className="sr-only">Search products</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products…" className="pl-9" />
          </label>
        </div>

        <div className="mt-5 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Categories">
          {['', ...categories].map((c) => (
            <button key={c || 'all'} role="tab" aria-selected={category === c} onClick={() => setCategory(c)}
              className={cn('shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition', category === c ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 text-slate-700 hover:border-slate-500')}>
              {c || 'All'}
            </button>
          ))}
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {all.isLoading && Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[4/5] rounded-xl" />)}
          {list.map((p) => <ProductCard key={p._id} p={p} />)}
        </div>
        {all.isError && <p className="mt-6 text-red-600">The catalogue couldn't load. Please refresh the page.</p>}
        {!all.isLoading && !all.isError && list.length === 0 && (
          <p className="mt-6 rounded-xl border border-dashed p-8 text-center text-slate-500">No products match. Try another search, or <a href="#quote" className="underline">tell us what you need</a>.</p>
        )}
      </section>

      <section id="quote" className="scroll-mt-20 border-t border-slate-200 bg-slate-50">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-[1fr_1.5fr]">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Request a quote</h2>
            <p className="mt-2 text-slate-600">Tell us what you have in mind. A member of our team will call you back with a price and timeline, usually within one working day.</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><EnquiryForm products={all.data?.data} /></div>
        </div>
      </section>
    </>
  );
}
