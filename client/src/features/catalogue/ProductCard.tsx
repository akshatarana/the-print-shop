import { Link } from 'react-router-dom';
import { Clock, ImageOff } from 'lucide-react';
import { money } from '@/utils/format';
import type { Product } from './types';

export function PriceLine({ p, className }: { p: Product; className?: string }) {
  return (
    <p className={className}>
      {p.startingPrice != null ? (
        <><span className="text-slate-500">From </span><span className="font-semibold text-slate-900">{money(p.startingPrice)}</span>{p.priceUnit && <span className="text-slate-500"> {p.priceUnit}</span>}</>
      ) : (
        <span className="font-medium text-slate-700">Price on request</span>
      )}
    </p>
  );
}

export function ProductImage({ p, className }: { p: Product; className?: string }) {
  return p.imageUrl ? (
    <img src={p.imageUrl} alt={p.name} loading="lazy" className={className} />
  ) : (
    <div className={`grid place-items-center bg-slate-100 text-slate-400 ${className}`}><ImageOff className="h-8 w-8" /></div>
  );
}

export default function ProductCard({ p }: { p: Product }) {
  return (
    <Link to={`/products/${p.slug}`} className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900">
      <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
        <ProductImage p={p} className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
        {p.featured && <span className="absolute left-3 top-3 rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-semibold text-slate-900">Popular</span>}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{p.category}</p>
        <h3 className="text-base font-semibold leading-snug group-hover:underline">{p.name}</h3>
        {p.shortDescription && <p className="line-clamp-2 text-sm text-slate-600">{p.shortDescription}</p>}
        <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-2 text-sm">
          <PriceLine p={p} />
          {p.leadTime && <span className="inline-flex items-center gap-1 text-xs text-slate-500"><Clock className="h-3.5 w-3.5" />{p.leadTime}</span>}
        </div>
      </div>
    </Link>
  );
}
