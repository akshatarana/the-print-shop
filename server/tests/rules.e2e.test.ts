/** Business controls and server-side permissions. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { freshEnv } from './setup';
import { runScenario, Sessions } from '../src/scripts/lib/lifecycle';
import { makeImage } from '../src/scripts/lib/demoAssets';
import { Job } from '../src/models';

let app: any;
let s: Sessions;
let ids: Record<string, string>;
let customers: any[];
const base = { jobType: 'Flex Banner', requirements: 'Banner', amount: 100000, advance: 50000 };

beforeAll(async () => {
  ({ app, s, ids, customers } = await freshEnv());
});
afterAll(async () => {
  await mongoose.disconnect();
});

const cust = (i = 0) => ({ id: String(customers[i]._id) });

describe('Production gate', () => {
  it('blocks production without approval and payment, and explains why', async () => {
    const r = await runScenario(s, ids, { ...base, customer: cust(), stopAt: 'customer_approval' });
    const res = await s.operations.post(`/api/jobs/${r.job._id}/stage`, { stage: 'production' });
    expect(res.status).toBe(422);
    expect(res.body.error!.details).toHaveLength(2);
  });

  it('blocks production when artwork is approved but payment is not verified', async () => {
    const r = await runScenario(s, ids, { ...base, customer: cust(), stopAt: 'customer_approval' });
    const art = (await s.support.ok(s.support.get(`/api/jobs/${r.job._id}/artwork`), 'art')).versions[0];
    await s.support.ok(s.support.post(`/api/artwork/${art._id}/decision`, { decision: 'approved', decisionDate: new Date().toISOString(), channel: 'email', customerContact: 'Buyer' }), 'approve');
    const pay = await s.operations.ok(s.operations.post(`/api/jobs/${r.job._id}/payments`, { kind: 'advance', amount: 50000, method: 'cash', paidAt: new Date().toISOString() }), 'unverified payment');
    let res = await s.production.post(`/api/jobs/${r.job._id}/stage`, { stage: 'production' });
    expect(res.status).toBe(422);
    expect(JSON.stringify(res.body.error!.details)).toMatch(/payment/i);
    await s.operations.ok(s.operations.post(`/api/payments/${pay._id}/verify`), 'verify');
    res = await s.production.post(`/api/jobs/${r.job._id}/stage`, { stage: 'production' });
    expect(res.status).toBe(200);
  });

  it('approved credit terms clear the payment gate', async () => {
    const r = await runScenario(s, ids, { ...base, customer: cust(), stopAt: 'customer_approval' });
    const art = (await s.support.ok(s.support.get(`/api/jobs/${r.job._id}/artwork`), 'art')).versions[0];
    await s.support.ok(s.support.post(`/api/artwork/${art._id}/decision`, { decision: 'approved', decisionDate: new Date().toISOString(), channel: 'email', customerContact: 'Buyer' }), 'approve');
    await s.operations.ok(s.operations.post(`/api/jobs/${r.job._id}/credit-terms`, { approved: true, days: 30, notes: 'Corporate account' }), 'credit');
    const res = await s.operations.post(`/api/jobs/${r.job._id}/stage`, { stage: 'production' });
    expect(res.status).toBe(200);
  });

  it('only the owner can override, with a reason, and it is audited', async () => {
    const r = await runScenario(s, ids, { ...base, customer: cust(), stopAt: 'customer_approval' });
    expect((await s.operations.post(`/api/jobs/${r.job._id}/overrides`, { type: 'artwork_approval', reason: 'Customer approved on phone, urgent' })).status).toBe(403);
    expect((await s.owner.post(`/api/jobs/${r.job._id}/overrides`, { type: 'payment', reason: 'short' })).status).toBe(400);
    await s.owner.ok(s.owner.post(`/api/jobs/${r.job._id}/overrides`, { type: 'artwork_approval', reason: 'Customer approved verbally on site visit; email to follow' }), 'override art');
    await s.owner.ok(s.owner.post(`/api/jobs/${r.job._id}/overrides`, { type: 'payment', reason: 'Long-standing customer, cheque collected tomorrow' }), 'override pay');
    expect((await s.operations.post(`/api/jobs/${r.job._id}/stage`, { stage: 'production' })).status).toBe(200);
    const acts = await s.owner.ok(s.owner.get(`/api/jobs/${r.job._id}/activity`), 'acts');
    const ov = acts.filter((a: any) => a.action === 'job.override');
    expect(ov).toHaveLength(2);
    expect(ov[0].actorName).toBe('Farah Siddiqui');
    expect(ov[0].jobNumber).toBe(r.job.jobNumber);
  });
});

describe('Artwork approval rules', () => {
  it('designers cannot record customer approval; uploader can never approve own artwork', async () => {
    const r = await runScenario(s, ids, { ...base, customer: cust(), stopAt: 'customer_approval' });
    const art = r.artwork;
    const body = { decision: 'approved', decisionDate: new Date().toISOString(), channel: 'email', customerContact: 'x' };
    expect((await s.designer.post(`/api/artwork/${art._id}/decision`, body)).status).toBe(403);
    // Operations uploads v2 and tries to approve it
    await s.support.ok(s.support.post(`/api/artwork/${art._id}/decision`, { ...body, decision: 'rejected', comments: 'Logo bigger' }), 'reject');
    const detail = await s.operations.ok(s.operations.get(`/api/jobs/${r.job._id}`), 'job');
    expect(detail.job.stage).toBe('design');
    const v2 = await s.operations.ok(s.operations.upload(`/api/jobs/${r.job._id}/artwork`, [{ field: 'file', buffer: await makeImage('V2', 'x'), name: 'v2.jpg' }]), 'v2');
    await s.operations.ok(s.operations.post(`/api/artwork/${v2._id}/submit`), 'submit v2');
    const res = await s.operations.post(`/api/artwork/${v2._id}/decision`, body);
    expect(res.status).toBe(403);
    expect(res.body.error!.message).toMatch(/you uploaded/);
    const ok = await s.support.post(`/api/artwork/${v2._id}/decision`, body);
    expect(ok.status).toBe(201);
  });
});

describe('Dispatch and completion controls', () => {
  it('blocks dispatch without a passed QC and records failed checks', async () => {
    const r = await runScenario(s, ids, { ...base, customer: cust(), stopAt: 'production' });
    await s.production.ok(s.production.post(`/api/jobs/${r.job._id}/stage`, { stage: 'quality_check' }), 'qc stage');
    expect((await s.production.post(`/api/jobs/${r.job._id}/stage`, { stage: 'delivery' })).status).toBe(422);
    const qc = await s.production.ok(s.production.get(`/api/jobs/${r.job._id}/qc`), 'qc');
    const items = qc.template.map((t: any) => ({ label: t.label, checked: !/Eyelets|photographed/.test(t.label) }));
    const failed = await s.production.ok(s.production.post(`/api/jobs/${r.job._id}/qc`, { items }), 'qc fail');
    expect(failed.result).toBe('failed');
    expect((await s.production.post(`/api/jobs/${r.job._id}/stage`, { stage: 'delivery' })).status).toBe(422);
    // Ticking "photographed" without a QC photo is refused
    const allChecked = qc.template.map((t: any) => ({ label: t.label, checked: true }));
    expect((await s.production.post(`/api/jobs/${r.job._id}/qc`, { items: allChecked })).status).toBe(422);
  });

  it('cannot mark in-transit before the job reaches Delivery', async () => {
    const r = await runScenario(s, ids, { ...base, customer: cust(), stopAt: 'production' });
    const d = await s.operations.ok(s.operations.put(`/api/jobs/${r.job._id}/delivery`, { address: 'X', team: [ids.production] }), 'delivery');
    expect((await s.production.post(`/api/deliveries/${d._id}/status`, { status: 'in_transit' })).status).toBe(422);
  });

  it('cannot complete with an outstanding balance', async () => {
    const r = await runScenario(s, ids, { ...base, customer: cust(), stopAt: 'delivery' });
    const res = await s.operations.post(`/api/jobs/${r.job._id}/stage`, { stage: 'completed' });
    expect(res.status).toBe(422);
    expect(JSON.stringify(res.body.error!.details)).toMatch(/balance/i);
  });

  it('jobs move one stage at a time', async () => {
    const r = await runScenario(s, ids, { ...base, customer: cust(), stopAt: 'confirmed' });
    expect((await s.owner.post(`/api/jobs/${r.job._id}/stage`, { stage: 'production' })).status).toBe(422);
  });

  it('cancellation needs a reason and permission', async () => {
    const r = await runScenario(s, ids, { ...base, customer: cust(), stopAt: 'confirmed' });
    expect((await s.support.post(`/api/jobs/${r.job._id}/stage`, { stage: 'cancelled', reason: 'Customer withdrew' })).status).toBe(403);
    expect((await s.operations.post(`/api/jobs/${r.job._id}/stage`, { stage: 'cancelled' })).status).toBe(400);
    expect((await s.operations.post(`/api/jobs/${r.job._id}/stage`, { stage: 'cancelled', reason: 'Customer withdrew the order' })).status).toBe(200);
  });
});

describe('Finance', () => {
  it('balance = order + charges − discounts − payments + refunds; reversals are traceable', async () => {
    const r = await runScenario(s, ids, { ...base, customer: cust(), stopAt: 'payment' });
    const id = r.job._id;
    await s.operations.ok(s.operations.post(`/api/jobs/${id}/adjustments`, { type: 'additional_charge', amount: 15000, reason: 'Extra eyelets + rush fee' }), 'charge');
    await s.operations.ok(s.operations.post(`/api/jobs/${id}/adjustments`, { type: 'discount', amount: 5000, reason: 'Loyalty discount' }), 'discount');
    const p2 = await s.operations.ok(s.operations.post(`/api/jobs/${id}/payments`, { kind: 'receipt', amount: 30000, method: 'cash', paidAt: new Date().toISOString(), verifyNow: true }), 'receipt');
    await s.operations.ok(s.operations.post(`/api/jobs/${id}/payments`, { kind: 'refund', amount: 10000, method: 'cash', paidAt: new Date().toISOString(), verifyNow: true }), 'refund');
    let f = (await s.operations.ok(s.operations.get(`/api/jobs/${id}/finance`), 'f')).summary;
    // 100000 + 15000 - 5000 - (50000 + 30000) + 10000 = 40000
    expect(f.balance).toBe(40000);
    await s.operations.ok(s.operations.post(`/api/payments/${p2._id}/reverse`, { reason: 'Recorded against wrong job' }), 'reverse');
    const fin = await s.operations.ok(s.operations.get(`/api/jobs/${id}/finance`), 'f');
    f = fin.summary;
    expect(f.balance).toBe(70000);
    expect(fin.payments.find((p: any) => p._id === p2._id).reversed).toBe(true);
    expect(fin.adjustments.some((a: any) => a.type === 'reversal')).toBe(true);
    expect((await s.operations.agent.delete(`/api/payments/${p2._id}`).set('X-Requested-With', 'XMLHttpRequest')).status).toBe(404);
  });

  it('accepts payments sent as multipart form data, as the browser does', async () => {
    const r = await runScenario(s, ids, { ...base, customer: cust(), stopAt: 'payment' });
    const res = await s.operations.agent.post(`/api/jobs/${r.job._id}/payments`).set('X-Requested-With', 'XMLHttpRequest')
      .field('kind', 'receipt').field('amount', '1000').field('method', 'cash').field('paidAt', new Date().toISOString().slice(0, 10)).field('verifyNow', 'true');
    expect(res.status).toBe(201);
    expect(res.body.data.verified).toBe(true);
  });

  it('refund cannot exceed what was paid', async () => {
    const r = await runScenario(s, ids, { ...base, customer: cust(), stopAt: 'payment' });
    expect((await s.operations.post(`/api/jobs/${r.job._id}/payments`, { kind: 'refund', amount: 999999, method: 'cash', paidAt: new Date().toISOString(), verifyNow: true })).status).toBe(422);
  });

  it('job numbers stay unique under concurrent conversions', async () => {
    const enqs = [];
    for (let i = 0; i < 6; i++) enqs.push((await runScenario(s, ids, { ...base, customer: cust(), stopAt: 'quoted' })).enquiry);
    const results = await Promise.all(enqs.map((e) => s.support.post(`/api/enquiries/${e._id}/convert`, { jobType: 'Flex Banner' })));
    const numbers = results.map((r) => r.body.data?.jobNumber);
    expect(results.every((r) => r.status === 201)).toBe(true);
    expect(new Set(numbers).size).toBe(6);
    // double conversion is refused
    expect((await s.support.post(`/api/enquiries/${enqs[0]._id}/convert`, { jobType: 'Flex Banner' })).status).toBe(409);
  });
});

describe('Server-enforced role permissions', () => {
  let assignedJob: any;
  let otherJob: any;
  beforeAll(async () => {
    assignedJob = (await runScenario(s, ids, { ...base, customer: cust(), stopAt: 'payment' })).job;
    otherJob = (await runScenario(s, ids, { ...base, customer: cust(), stopAt: 'confirmed' })).job; // nobody assigned
  });

  it('designer and production only see assigned jobs', async () => {
    for (const who of ['designer', 'production'] as const) {
      const list = await s[who].ok(s[who].get('/api/jobs?limit=200'), 'list');
      const allAssigned = await Job.find({ assignees: ids[who] }).countDocuments();
      expect(list.length).toBe(allAssigned);
      expect(list.some((j: any) => j._id === String(otherJob._id))).toBe(false);
      expect((await s[who].get(`/api/jobs/${otherJob._id}`)).status).toBe(404);
      expect((await s[who].get(`/api/jobs/${assignedJob._id}`)).status).toBe(200);
    }
    expect((await s.designer2.get(`/api/jobs/${assignedJob._id}`)).status).toBe(404);
  });

  it('non-finance roles never receive financial data', async () => {
    for (const who of ['support', 'designer', 'production'] as const) {
      const d = await s[who].ok(s[who].get(`/api/jobs/${assignedJob._id}`), 'job');
      for (const f of ['orderValue', 'balance', 'paymentStatus', 'creditTerms', 'invoiceRef']) expect(d.job[f], `${who} sees ${f}`).toBeUndefined();
      expect(d.job.quotation?.amount).toBeUndefined();
      expect((await s[who].get(`/api/jobs/${assignedJob._id}/finance`)).status).toBe(403);
      expect((await s[who].get('/api/payments')).status).toBe(403);
      expect((await s[who].get('/api/expenses')).status).toBe(403);
      expect((await s[who].get('/api/reports/customer-balances')).status).toBe(who === 'support' ? 404 : 403);
      const acts = await s[who].ok(s[who].get(`/api/jobs/${assignedJob._id}/activity`), 'acts');
      expect(acts.some((a: any) => a.sensitive)).toBe(false);
      const list = await s[who].ok(s[who].get('/api/jobs'), 'list');
      expect(list.every((j: any) => j.orderValue === undefined)).toBe(true);
    }
    const dash = await s.support.ok(s.support.get('/api/dashboard'), 'dash');
    expect(dash.outstanding).toBeUndefined();
  });

  it('module access matrix', async () => {
    const matrix: [keyof Sessions, string, number][] = [
      ['designer', '/api/customers', 403], ['production', '/api/enquiries', 403], ['designer', '/api/enquiries', 403],
      ['support', '/api/activity', 403], ['operations', '/api/activity', 403], ['owner', '/api/activity', 200],
      ['operations', '/api/roles', 403], ['owner', '/api/roles', 200], ['support', '/api/customers', 200],
      ['operations', '/api/payments', 200], ['production', '/api/deliveries', 200], ['designer', '/api/deliveries', 403],
    ];
    for (const [who, url, status] of matrix) expect((await s[who].get(url)).status, `${who} GET ${url}`).toBe(status);
    expect((await s.operations.post('/api/users', { name: 'X', email: 'x@x.com', role: 'owner', password: 'abcdefghijk' })).status).toBe(403);
    expect((await s.operations.put('/api/settings', { currency: 'USD' })).status).toBe(403);
    expect((await s.support.post(`/api/jobs/${assignedJob._id}/payments`, { kind: 'receipt', amount: 100, method: 'cash', paidAt: new Date().toISOString() })).status).toBe(403);
    expect((await s.designer.post(`/api/jobs/${assignedJob._id}/assignments`, { userId: ids.designer2, responsibility: 'design' })).status).toBe(403);
  });

  it('production staff can only update their own tasks, limited fields', async () => {
    const t = await s.operations.ok(s.operations.post(`/api/jobs/${assignedJob._id}/tasks`, { title: 'Print', assignee: ids.production }), 'task');
    expect((await s.production.patch(`/api/tasks/${t._id}`, { deadline: new Date().toISOString() })).status).toBe(403);
    expect((await s.installer.patch(`/api/tasks/${t._id}`, { status: 'in_progress' })).status).toBe(404);
    expect((await s.production.patch(`/api/tasks/${t._id}`, { status: 'blocked' })).status).toBe(400);
    expect((await s.production.patch(`/api/tasks/${t._id}`, { status: 'blocked', blockerNote: 'Out of vinyl' })).status).toBe(200);
  });

  it('files are only served to authorised users', async () => {
    const r = await runScenario(s, ids, { ...base, customer: cust(), stopAt: 'customer_approval' });
    const art = await s.operations.ok(s.operations.get(`/api/jobs/${r.job._id}/artwork`), 'art');
    const fileId = art.versions[0].file._id;
    expect((await s.designer.agent.get(`/api/files/${fileId}`)).status).toBe(200);
    expect((await s.designer2.agent.get(`/api/files/${fileId}`)).status).toBe(404);
    expect((await request(app).get(`/api/files/${fileId}`)).status).toBe(401);
    const pay = await s.operations.ok(s.operations.upload(`/api/jobs/${r.job._id}/payments`, [{ field: 'evidence', buffer: await makeImage('RECEIPT', 'x'), name: 'r.jpg' }], { kind: 'advance', amount: '100', method: 'cash', paidAt: new Date().toISOString() }), 'pay');
    expect((await s.support.agent.get(`/api/files/${pay.evidence}`)).status).toBe(404);
    expect((await s.operations.agent.get(`/api/files/${pay.evidence}`)).status).toBe(200);
  });

  it('rejects bad file types', async () => {
    const res = await s.production.upload(`/api/jobs/${assignedJob._id}/photos`, [{ field: 'photos', buffer: Buffer.from('MZ...'), name: 'virus.exe', type: 'application/x-msdownload' }]);
    expect(res.status).toBe(400);
  });
});

describe('Security basics', () => {
  it('requires authentication and the CSRF header', async () => {
    expect((await request(app).get('/api/jobs')).status).toBe(401);
    const noCsrf = await s.operations.agent.post('/api/customers').send({ name: 'A', phone: '12345' });
    expect(noCsrf.status).toBe(403);
  });

  it('locks an account after repeated failed logins and audits them', async () => {
    const a = request.agent(app);
    for (let i = 0; i < 5; i++) await a.post('/api/auth/login').set('X-Requested-With', 'XMLHttpRequest').send({ email: 'designer2@printshop.demo', password: 'wrong' });
    const locked = await a.post('/api/auth/login').set('X-Requested-With', 'XMLHttpRequest').send({ email: 'designer2@printshop.demo', password: 'Demo@12345' });
    expect(locked.status).toBe(423);
    const acts = await s.owner.ok(s.owner.get('/api/activity?action=auth.login_failed'), 'a');
    expect(acts.length).toBeGreaterThanOrEqual(5);
  });

  it('session cookie is httpOnly + SameSite=Strict', async () => {
    const r = await request(app).post('/api/auth/login').set('X-Requested-With', 'XMLHttpRequest').send({ email: 'owner@printshop.demo', password: 'Demo@12345' });
    const cookie = String(r.headers['set-cookie']);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
  });

  it('deactivated staff are signed out immediately', async () => {
    await s.owner.ok(s.owner.patch(`/api/users/${ids.designer2}`, { active: false }), 'deactivate');
    expect((await s.designer2.get('/api/auth/me')).status).toBe(401);
  });
});
