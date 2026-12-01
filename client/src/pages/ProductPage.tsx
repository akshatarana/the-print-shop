import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Clock } from 'lucide-react';
import { api } from '@/services/api';
import { setCurrency } from '@/utils/format';
import { Skeleton } from '@/components/ui/skeleton';
import ProductCard, { PriceLine, ProductImage } from '@/features/catalogue/ProductCard';
import EnquiryForm from '@/features/catalogue/EnquiryForm';
import type { CatalogueMeta, Product } from '@/features/catalogue/types';

export default function ProductPage() {
  const { slug } = useParams();
  const q = useQuery({
    queryKey: ['public-product', slug],
    queryFn: async () => (await api.getPaged<any>(`/public/products/by-slug/${slug}`)) as unknown as { data: { product: Product; related: Product[] }; meta: CatalogueMeta },
    retry: false,
  });
  useEffect(() => { if (q.data?.meta?.currency) setCurrency(q.data.meta.currency); }, [q.data]);
  const p = q.data?.data.product;
  useEffect(() => { if (p) document.title = `${p.name} – The Print Shop`; window.scrollTo(0, 0); }, [p?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isLoading) return <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 md:grid-cols-2"><Skeleton className="aspect-[4/3] rounded-xl" /><div className="space-y-3"><Skeleton className="h-8 w-2/3" /><Skeleton className="h-24" /></div></div>;
  if (q.isError || !p) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Product not found</h1>
        <p className="mt-2 text-slate-600">It may have been renamed or is no longer offered.</p>
        <Link to="/products" className="mt-6 inline-block rounded-lg bg-slate-900 px-5 py-2.5 font-semibold text-white">See all products</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link to="/products" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"><ArrowLeft className="h-4 w-4" /> All products</Link>
      <div className="mt-4 grid gap-8 md:grid-cols-2">
        <div className="self-start overflow-hidden rounded-xl border border-slate-200 bg-slate-100"><ProductImage p={p} className="aspect-[4/3] w-full object-cover" /></div>
        <div>
          <p className="text-sm font-medium uppercase tracking-wide text-slate-500">{p.category}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">{p.name}</h1>
          {p.shortDescription && <p className="mt-3 text-lg text-slate-700">{p.shortDescription}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-slate-50 p-4">
            <PriceLine p={p} className="text-lg" />
            {p.leadTime && <span className="inline-flex items-center gap-1.5 text-sm text-slate-600"><Clock className="h-4 w-4" />Usually ready in {p.leadTime}</span>}
          </div>
          {p.description && <p className="mt-5 whitespace-pre-line leading-relaxed text-slate-700">{p.description}</p>}
          {p.features.length > 0 && (
            <ul className="mt-5 grid gap-2">
              {p.features.map((f) => <li key={f} className="flex gap-2 text-slate-700"><Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />{f}</li>)}
            </ul>
          )}
          <a href="#enquire" className="mt-6 inline-block rounded-lg bg-amber-400 px-5 py-3 font-semibold text-slate-900 hover:bg-amber-300">Get a quote for this</a>
        </div>
      </div>

      <section id="enquire" className="mt-12 scroll-mt-20 rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:p-8">
        <h2 className="text-xl font-bold">Ask for a quote: {p.name}</h2>
        <p className="mb-5 mt-1 text-sm text-slate-600">Share sizes, quantity and your deadline. We'll call you back with a price.</p>
        <EnquiryForm product={p} />
      </section>

      {q.data!.data.related.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-4 text-xl font-bold">More in {p.category}</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{q.data!.data.related.map((r) => <ProductCard key={r._id} p={r} />)}</div>
        </section>
      )}
    </div>
  );
}
