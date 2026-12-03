/** Public product catalogue, website enquiries and catalogue management permissions. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { freshEnv } from './setup';
import { Sessions } from '../src/scripts/lib/lifecycle';
import { makeImage } from '../src/scripts/lib/demoAssets';
import { seedDemoProducts, DEMO_PRODUCTS } from '../src/scripts/lib/demoProducts';
import { Customer, Enquiry, Notification } from '../src/models';

let app: any;
let s: Sessions;
const pub = () => request(app);
const XRW = { 'X-Requested-With': 'XMLHttpRequest' };

beforeAll(async () => {
  ({ app, s } = await freshEnv());
  await seedDemoProducts(() => {});
});
afterAll(async () => {
  await mongoose.disconnect();
});

describe('Public catalogue', () => {
  it('lists active products with categories and image URLs, without signing in', async () => {
    const res = await pub().get('/api/public/products');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(DEMO_PRODUCTS.length);
    expect(res.body.meta.categories.length).toBeGreaterThan(2);
    const p = res.body.data[0];
    expect(p.imageUrl).toMatch(/^\/api\/public\/products\/[a-f0-9]{24}\/image\?v=\d+$/);
    expect(p.image).toBeUndefined();
    expect(p.createdBy).toBeUndefined();
    const img = await pub().get(p.imageUrl);
    expect(img.status).toBe(200);
    expect(img.headers['content-type']).toBe('image/webp');
  });

  it('filters by category and search, and shows a product by its slug', async () => {
    const cat = await pub().get('/api/public/products').query({ category: 'Signage' });
    expect(cat.body.data.every((p: any) => p.category === 'Signage')).toBe(true);
    const q = await pub().get('/api/public/products').query({ q: 'vehicle' });
    expect(q.body.data[0].slug).toBe('vehicle-branding');
    const one = await pub().get('/api/public/products/by-slug/vehicle-branding');
    expect(one.status).toBe(200);
    expect(one.body.data.product.name).toBe('Vehicle Branding');
  });

  it('hides archived products and their images from the public', async () => {
    const list = await s.owner.ok(s.owner.get('/api/products'), 'staff list');
    const target = list.find((p: any) => p.slug === 'window-frosting');
    await s.owner.ok(s.owner.patch(`/api/products/${target._id}`, { active: false }), 'archive');
    expect((await pub().get('/api/public/products/by-slug/window-frosting')).status).toBe(404);
    expect((await pub().get(`/api/public/products/${target._id}/image`)).status).toBe(404);
    expect((await s.owner.get(`/api/products/${target._id}/image`)).status).toBe(200);
    const all = await s.owner.ok(s.owner.get('/api/products?includeArchived=true'), 'all');
    expect(all.some((p: any) => p._id === target._id && p.active === false)).toBe(true);
  });
});

describe('Website enquiries', () => {
  it('creates a customer and a website enquiry, and notifies support', async () => {
    const product = (await pub().get('/api/public/products/by-slug/flex-banners')).body.data.product;
    const res = await pub().post('/api/public/enquiries').set(XRW).send({ name: 'Web Visitor', phone: '+971 55 123 9876', email: 'web@example.com', productId: product._id, quantity: 2, message: 'Need 2 banners 10x4 ft for a sale' });
    expect(res.status).toBe(201);
    expect(res.body.data.reference).toMatch(/^ENQ-\d{4}-\d{4}$/);
    expect(Object.keys(res.body.data)).toEqual(['reference']);
    const enq = await Enquiry.findOne({ reference: res.body.data.reference }).lean();
    expect(enq!.source).toBe('website');
    expect(enq!.jobType).toBe('Banners & Display');
    expect(enq!.requirements).toContain('Product: Flex Banners');
    const support = await s.support.ok(s.support.get('/api/auth/me'), 'me');
    expect(await Notification.countDocuments({ user: support.id ?? support._id, type: 'enquiry.website' })).toBe(1);
    // Same phone written differently → same customer
    await pub().post('/api/public/enquiries').set(XRW).send({ name: 'Web Visitor', phone: '+97155 1239876', message: 'Also need a standee' }).expect(201);
    expect(await Customer.countDocuments({ name: 'Web Visitor' })).toBe(1);
  });

  it('rejects bots (honeypot), bad phones and requests without the CSRF header', async () => {
    expect((await pub().post('/api/public/enquiries').set(XRW).send({ name: 'Bot', phone: '+971501112222', message: 'spam', website: 'http://spam' })).status).toBe(400);
    expect((await pub().post('/api/public/enquiries').set(XRW).send({ name: 'X', phone: 'call me', message: 'hi' })).status).toBe(400);
    expect((await pub().post('/api/public/enquiries').send({ name: 'X', phone: '+971501112222', message: 'hi' })).status).toBe(403);
  });
});

describe('Catalogue management', () => {
  it('only owner, operations and support can manage products', async () => {
    for (const who of ['designer', 'production']) {
      expect((await s[who].get('/api/products')).status).toBe(403);
      expect((await s[who].post('/api/products', { name: 'X', category: 'Y' })).status).toBe(403);
    }
    expect((await pub().get('/api/products')).status).toBe(401);
    const created = await s.support.ok(s.support.post('/api/products', { name: 'Car Magnets', category: 'Vehicle Graphics', startingPrice: 9900, features: ['Removable'] }), 'create');
    expect(created.slug).toBe('car-magnets');
    const dup = await s.operations.ok(s.operations.post('/api/products', { name: 'Car Magnets', category: 'Vehicle Graphics' }), 'dup');
    expect(dup.slug).toBe('car-magnets-2');
  });

  it('accepts a photo upload, compresses it to WebP and rejects non-images', async () => {
    const p = await s.owner.ok(s.owner.post('/api/products', { name: 'Canvas Prints', category: 'Print' }), 'create');
    const jpg = await makeImage('Canvas', 'test', '#333', 2400, 1600);
    const up = await s.owner.agent.post(`/api/products/${p._id}/image`).set(XRW).attach('image', jpg, { filename: 'canvas.jpg', contentType: 'image/jpeg' });
    expect(up.status).toBe(200);
    expect(up.body.data.imageUrl).toBeTruthy();
    const img = await pub().get(up.body.data.imageUrl);
    expect(img.headers['content-type']).toBe('image/webp');
    expect(img.body.length).toBeLessThan(jpg.length);
    const bad = await s.owner.agent.post(`/api/products/${p._id}/image`).set(XRW).attach('image', Buffer.from('%PDF-1.4'), { filename: 'x.pdf', contentType: 'application/pdf' });
    expect(bad.status).toBe(400);
  });
});
