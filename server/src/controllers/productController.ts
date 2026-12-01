import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { Customer, Enquiry, Product, Setting } from '../models';
import { ApiError } from '../utils/ApiError';
import { created, ok } from '../utils/response';
import { escapeRegex } from '../utils/pagination';
import { logActivity } from '../services/activityService';
import { notifyRoles } from '../services/notificationService';
import { nextNumber } from '../services/sequenceService';

const PUBLIC_FIELDS = 'name slug category shortDescription description features startingPrice priceUnit leadTime featured sortOrder imageUpdatedAt';

export function slugify(s: string) {
  return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120) || 'product';
}

async function uniqueSlug(base: string, exceptId?: string) {
  let slug = base;
  for (let i = 2; await Product.exists({ slug, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }); i++) slug = `${base}-${i}`;
  return slug;
}

function withImageUrl(p: any) {
  const o = typeof p.toObject === 'function' ? p.toObject() : p;
  delete o.image;
  o.imageUrl = o.imageUpdatedAt ? `/api/public/products/${o._id}/image?v=${new Date(o.imageUpdatedAt).getTime()}` : null;
  return o;
}

/* ---------------- Public (no sign-in) ---------------- */

export async function listPublicProducts(req: Request, res: Response) {
  const { q, category } = req.query as { q?: string; category?: string };
  const filter: Record<string, unknown> = { active: true };
  if (category) filter.category = category;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { category: rx }, { shortDescription: rx }];
  }
  const [products, categories, settings] = await Promise.all([
    Product.find(filter).select(PUBLIC_FIELDS).sort({ featured: -1, sortOrder: 1, name: 1 }).limit(200).lean(),
    Product.distinct('category', { active: true }),
    Setting.findById('global').select('businessName currency').lean(),
  ]);
  ok(res, products.map(withImageUrl), { categories: categories.sort(), businessName: settings?.businessName ?? 'The Print Shop', currency: settings?.currency ?? 'AED' });
}

export async function getPublicProduct(req: Request, res: Response) {
  const product = await Product.findOne({ slug: String(req.params.slug).toLowerCase(), active: true }).select(PUBLIC_FIELDS).lean();
  if (!product) throw ApiError.notFound('Product not found');
  const [related, settings] = await Promise.all([
    Product.find({ active: true, category: product.category, _id: { $ne: product._id } }).select(PUBLIC_FIELDS).sort({ sortOrder: 1 }).limit(3).lean(),
    Setting.findById('global').select('businessName currency').lean(),
  ]);
  ok(res, { product: withImageUrl(product), related: related.map(withImageUrl) }, { businessName: settings?.businessName ?? 'The Print Shop', currency: settings?.currency ?? 'AED' });
}

/** Public image: only for active products. Staff preview archived ones via /products/:id/image. */
export async function publicProductImage(req: Request, res: Response) {
  const p = await Product.findOne({ _id: req.params.id, active: true }).select('+image').lean();
  if (!p?.image?.data) throw ApiError.notFound('Image not found');
  sendImage(res, p.image, 'public, max-age=86400');
}

export async function staffProductImage(req: Request, res: Response) {
  const p = await Product.findById(req.params.id).select('+image').lean();
  if (!p?.image?.data) throw ApiError.notFound('Image not found');
  sendImage(res, p.image, 'private, max-age=300');
}

function sendImage(res: Response, image: any, cache: string) {
  const buf: Buffer = Buffer.isBuffer(image.data) ? image.data : Buffer.from(image.data.buffer ?? image.data);
  res.setHeader('Content-Type', image.contentType ?? 'image/webp');
  res.setHeader('Cache-Control', cache);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(buf);
}

/** Website enquiry → Customer (matched by phone) + Enquiry (source "website"), then notify Support and Operations. */
export async function createPublicEnquiry(req: Request, res: Response) {
  const { name, phone, email, company, productId, quantity, message } = req.body;
  const product = productId ? await Product.findOne({ _id: productId, active: true }).select('name category').lean() : null;
  const digits = phone.replace(/\D/g, '');
  const phoneRx = new RegExp('^\\D*' + digits.split('').join('\\D*') + '\\D*$');
  const session = await mongoose.startSession();
  let reference = '';
  try {
    await session.withTransaction(async () => {
      let customer = await Customer.findOne({ phone: phoneRx }).session(session);
      if (!customer) [customer] = await Customer.create([{ name, phone, email, company, source: 'website' }], { session });
      reference = await nextNumber('ENQ', session);
      const requirements = [product ? `Product: ${product.name}` : null, message].filter(Boolean).join('\n\n');
      const [enquiry] = await Enquiry.create(
        [{ reference, customer: customer._id, source: 'website', jobType: product?.category, requirements, quantity, status: 'new', nextAction: 'Call customer back', internalNotes: `Submitted from the website by ${name}${email ? ` <${email}>` : ''}` }],
        { session },
      );
      await logActivity({ ip: req.ip }, { action: 'enquiry.website', entityType: 'Enquiry', entityId: enquiry._id, summary: `Website enquiry ${reference} from ${name}${product ? ` about ${product.name}` : ''}` }, session);
      await notifyRoles(['support', 'operations'], { type: 'enquiry.website', title: `New website enquiry ${reference}`, message: `${name}${product ? ` – ${product.name}` : ''}`, link: `/enquiries/${enquiry._id}` }, { session });
    });
  } finally {
    await session.endSession();
  }
  created(res, { reference });
}

/* ---------------- Staff management ---------------- */

export async function listProducts(req: Request, res: Response) {
  const { q, category, includeArchived } = req.query as Record<string, string | undefined>;
  const filter: Record<string, unknown> = includeArchived === 'true' ? {} : { active: true };
  if (category) filter.category = category;
  if (q) filter.name = new RegExp(escapeRegex(q), 'i');
  const products = await Product.find(filter).sort({ active: -1, sortOrder: 1, name: 1 }).limit(500).lean();
  ok(res, products.map((p) => ({ ...withImageUrl(p), imageUrl: p.imageUpdatedAt ? `/api/products/${p._id}/image?v=${new Date(p.imageUpdatedAt).getTime()}` : null })));
}

export async function getProduct(req: Request, res: Response) {
  const p = await Product.findById(req.params.id).lean();
  if (!p) throw ApiError.notFound('Product not found');
  ok(res, { ...withImageUrl(p), imageUrl: p.imageUpdatedAt ? `/api/products/${p._id}/image?v=${new Date(p.imageUpdatedAt).getTime()}` : null });
}

export async function createProduct(req: Request, res: Response) {
  const body = { ...req.body };
  body.slug = await uniqueSlug(body.slug || slugify(body.name));
  if (body.startingPrice === null) delete body.startingPrice;
  const p = await Product.create({ ...body, createdBy: req.user!.id, updatedBy: req.user!.id });
  await logActivity(req, { action: 'product.created', entityType: 'Product', entityId: p._id, summary: `Added product ${p.name}` });
  created(res, withImageUrl(p));
}

export async function updateProduct(req: Request, res: Response) {
  const p = await Product.findById(req.params.id);
  if (!p) throw ApiError.notFound('Product not found');
  const body = { ...req.body };
  if (body.slug !== undefined) body.slug = await uniqueSlug(body.slug || slugify(body.name ?? p.name), String(p._id));
  const unset = body.startingPrice === null;
  if (unset) delete body.startingPrice;
  Object.assign(p, body, { updatedBy: req.user!.id });
  if (unset) p.set('startingPrice', undefined);
  await p.save();
  const action = body.active === false ? 'product.archived' : body.active === true && Object.keys(body).length === 1 ? 'product.restored' : 'product.updated';
  await logActivity(req, { action, entityType: 'Product', entityId: p._id, summary: `${action === 'product.archived' ? 'Archived' : action === 'product.restored' ? 'Restored' : 'Updated'} product ${p.name}`, data: { fields: Object.keys(body) } });
  ok(res, withImageUrl(p));
}

export async function uploadProductImage(req: Request, res: Response) {
  const file = req.file;
  if (!file) throw ApiError.badRequest('Choose an image');
  const p = await Product.findById(req.params.id);
  if (!p) throw ApiError.notFound('Product not found');
  let out: { data: Buffer; info: sharp.OutputInfo };
  try {
    out = await sharp(file.buffer).rotate().resize({ width: 1200, height: 900, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
  } catch {
    throw ApiError.badRequest('That file could not be read as an image');
  }
  p.set('image', { data: out.data, contentType: 'image/webp', width: out.info.width, height: out.info.height });
  p.imageUpdatedAt = new Date();
  p.updatedBy = req.user!.id as any;
  await p.save();
  await logActivity(req, { action: 'product.image', entityType: 'Product', entityId: p._id, summary: `Updated photo for product ${p.name}` });
  ok(res, withImageUrl(p));
}
