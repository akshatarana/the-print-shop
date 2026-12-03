import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Archive, ExternalLink, ImageOff, Package, Pencil, Plus, RotateCcw, Star } from 'lucide-react';
import { api, errorMessage } from '@/services/api';
import { money, toMajorInput, toMinor } from '@/utils/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, ErrorState, Field, Loading, PageHeader, Pill } from '@/components/common';
import { FileUpload } from '@/components/FileUpload';
import type { Product } from '@/features/catalogue/types';

/** Staff management of the public catalogue shown at /products. */
export default function ProductsAdminPage() {
  const qc = useQueryClient();
  const [showArchived, setShowArchived] = useState(false);
  const [edit, setEdit] = useState<Product | 'new' | null>(null);
  const q = useQuery({ queryKey: ['products-admin', showArchived], queryFn: () => api.get<Product[]>('/products', { includeArchived: showArchived ? 'true' : undefined }) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['products-admin'] }); qc.invalidateQueries({ queryKey: ['public-products'] }); };

  const setActive = async (p: Product, active: boolean) => {
    try { await api.patch(`/products/${p._id}`, { active }); toast.success(active ? `${p.name} is back in the catalogue` : `${p.name} archived and hidden from the website`); refresh(); }
    catch (e) { toast.error(errorMessage(e)); }
  };

  return (
    <div>
      <PageHeader title="Product Catalogue" description="What customers see on the public products page. Archived products are hidden, not deleted."
        actions={<>
          <Button variant="outline" asChild><a href="/products" target="_blank" rel="noreferrer"><ExternalLink /> View website</a></Button>
          <Button onClick={() => setEdit('new')}><Plus /> New product</Button>
        </>} />
      <label className="mb-4 flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived products</label>
      {q.isLoading ? <Loading /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !q.data?.length ? (
        <EmptyState icon={Package} title="No products yet" description="Add the products and services you want customers to see." action={<Button onClick={() => setEdit('new')}><Plus /> New product</Button>} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {q.data.map((p) => (
            <Card key={p._id} className={`overflow-hidden ${p.active === false ? 'opacity-60' : ''}`}>
              <div className="relative aspect-[4/3] bg-muted">
                {p.imageUrl ? <img src={p.imageUrl} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-muted-foreground"><ImageOff className="h-6 w-6" /></div>}
                <div className="absolute left-2 top-2 flex gap-1">
                  {p.active === false && <Pill className="bg-slate-800 text-white">Archived</Pill>}
                  {p.featured && <Pill className="bg-amber-300 text-slate-900"><Star className="h-3 w-3" /> Featured</Pill>}
                </div>
              </div>
              <div className="space-y-1 p-4">
                <p className="text-xs text-muted-foreground">{p.category}</p>
                <p className="font-semibold">{p.name}</p>
                <p className="text-sm text-muted-foreground">{p.startingPrice != null ? `From ${money(p.startingPrice)}${p.priceUnit ? ` ${p.priceUnit}` : ''}` : 'Price on request'}</p>
                <div className="flex flex-wrap gap-2 pt-2">
                  <Button size="sm" variant="outline" onClick={() => setEdit(p)}><Pencil /> Edit</Button>
                  {p.active === false
                    ? <Button size="sm" variant="ghost" onClick={() => setActive(p, true)}><RotateCcw /> Restore</Button>
                    : <Button size="sm" variant="ghost" onClick={() => setActive(p, false)}><Archive /> Archive</Button>}
                  {p.active !== false && <Button size="sm" variant="ghost" asChild><a href={`/products/${p.slug}`} target="_blank" rel="noreferrer"><ExternalLink /> Open</a></Button>}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      {edit && <ProductDialog product={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={refresh} />}
    </div>
  );
}

function ProductDialog({ product, onClose, onSaved }: { product: Product | null; onClose: () => void; onSaved: () => void }) {
  const [current, setCurrent] = useState<Product | null>(product);
  const { register, handleSubmit, formState: { isSubmitting, errors } } = useForm({
    defaultValues: {
      name: product?.name ?? '', category: product?.category ?? '', shortDescription: product?.shortDescription ?? '', description: product?.description ?? '',
      features: (product?.features ?? []).join('\n'), startingPrice: toMajorInput(product?.startingPrice), priceUnit: product?.priceUnit ?? '', leadTime: product?.leadTime ?? '',
      featured: product?.featured ?? false, sortOrder: String(product?.sortOrder ?? 0),
    },
  });
  const submit = async (v: any) => {
    const body = {
      name: v.name, category: v.category, shortDescription: v.shortDescription, description: v.description,
      features: String(v.features).split('\n').map((s: string) => s.trim()).filter(Boolean),
      startingPrice: v.startingPrice === '' ? null : toMinor(v.startingPrice), priceUnit: v.priceUnit, leadTime: v.leadTime,
      featured: !!v.featured, sortOrder: Number(v.sortOrder) || 0,
    };
    try {
      const saved = current ? await api.patch<Product>(`/products/${current._id}`, body) : await api.post<Product>('/products', body);
      onSaved();
      if (!current) { toast.success('Product created. Now add a photo.'); setCurrent(saved); } else { toast.success('Product saved'); onClose(); }
    } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>{current ? `Edit ${current.name}` : 'New product'}</DialogTitle><DialogDescription>Shown on the public products page. Prices are "from" prices; leave blank for "price on request".</DialogDescription></DialogHeader>
        <form onSubmit={handleSubmit(submit)} className="grid gap-3 sm:grid-cols-2">
          <Field label="Name" required error={errors.name ? 'Enter a name' : undefined}><Input {...register('name', { required: true })} /></Field>
          <Field label="Category" required hint="Products with the same category are grouped together" error={errors.category ? 'Enter a category' : undefined}><Input {...register('category', { required: true })} /></Field>
          <Field label="Short description" className="sm:col-span-2" hint="One line shown on the product card"><Input maxLength={300} {...register('shortDescription')} /></Field>
          <Field label="Full description" className="sm:col-span-2"><Textarea rows={3} {...register('description')} /></Field>
          <Field label="Key features" className="sm:col-span-2" hint="One per line"><Textarea rows={4} {...register('features')} /></Field>
          <Field label="Starting price"><Input type="number" step="0.01" min="0" inputMode="decimal" {...register('startingPrice')} /></Field>
          <Field label="Price unit" hint='e.g. "per sq ft", "per 500 cards"'><Input {...register('priceUnit')} /></Field>
          <Field label="Lead time" hint='e.g. "2–3 working days"'><Input {...register('leadTime')} /></Field>
          <Field label="Sort order" hint="Lower numbers show first"><Input type="number" {...register('sortOrder')} /></Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="h-4 w-4" {...register('featured')} /> Feature this product (shown first, with a "Popular" badge)</label>
          {current && (
            <div className="space-y-2 rounded-lg border p-3 sm:col-span-2">
              <p className="text-sm font-medium">Photo</p>
              {current.imageUrl && <img src={current.imageUrl} alt="" className="h-32 rounded-md object-cover" />}
              <FileUpload url={`/products/${current._id}/image`} field="image" accept="image/*,.jpg,.jpeg,.png,.webp" camera buttonLabel={current.imageUrl ? 'Replace photo' : 'Upload photo'}
                onDone={(p: Product) => { setCurrent({ ...current, imageUrl: p.imageUrl ? `/api/products/${current._id}/image?v=${Date.now()}` : null }); onSaved(); }} />
              <p className="text-xs text-muted-foreground">Landscape photos work best. Images are resized and compressed automatically.</p>
            </div>
          )}
          <DialogFooter className="sm:col-span-2"><Button type="button" variant="outline" onClick={onClose}>{current && !product ? 'Done' : 'Cancel'}</Button><Button type="submit" loading={isSubmitting}>{current ? 'Save' : 'Create product'}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
