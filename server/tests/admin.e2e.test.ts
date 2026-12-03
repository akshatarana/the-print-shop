/** Job import, editable role permissions, overdue payment reminders, next-action automation. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import ExcelJS from 'exceljs';
import { freshEnv } from './setup';
import { Sessions } from '../src/scripts/lib/lifecycle';
import { Customer, Job, Migration, Notification, Payment, Role } from '../src/models';
import { MIGRATIONS, runMigrations } from '../src/migrations';
import { runReminderSweep } from '../src/services/scheduler';
import { syncDefaultRoles } from '../src/services/roleService';
import { DEFAULT_ROLES } from '../src/config/permissions';

let s: Sessions;
const csv = (text: string, name = 'jobs.csv') => [{ field: 'file', buffer: Buffer.from(text), name, type: 'text/csv' }];
const HEAD = 'customer_phone,customer_name,company,job_type,description,dimensions,unit,quantity,material,finishing,priority,stage,production_deadline,delivery_date,order_value,amount_paid,legacy_ref';

beforeAll(async () => {
  ({ s } = await freshEnv());
});
afterAll(async () => {
  await mongoose.disconnect();
});

describe('Job import', () => {
  const file = [
    HEAD,
    '+971 55 999 0001,Omar Retail,Omar LLC,Shop Signage,Fascia,4 x 1,m,1,ACP,LED,High,production,2026-12-20,24/12/2026,"4,500.00","2,000",OLD-1',
    '+971 55 999 0001,,,Flyers,A5 flyers,,,500,,,,confirmed,,,300,,OLD-2',
    '+971 55 999 0002,,,Banner,,,,1,,,,design,,,100,,OLD-3', // new customer without name
    '+971 55 999 0003,Sara,,Stickers,,,,abc,,,,shipping,31/02/2026,,10,20,OLD-4', // several errors
    '+971 55 999 0004,Dup,,Banner,,,,1,,,,,,,,,OLD-1', // duplicate legacy ref
  ].join('\n');

  it('serves a template and only lets operations/owner import', async () => {
    const t = await s.operations.get('/api/jobs/import/template');
    expect(t.status).toBe(200);
    expect((t as any).text.split('\n')[0]).toBe(HEAD);
    expect((await s.support.get('/api/jobs/import/template')).status).toBe(403);
    expect((await s.designer.upload('/api/jobs/import', csv(file))).status).toBe(403);
  });

  it('dry-runs with row-level errors and saves nothing', async () => {
    const before = await Job.countDocuments();
    const r = await s.operations.ok(s.operations.upload('/api/jobs/import', csv(file)), 'dry run');
    expect(r.committed).toBe(false);
    expect(r.totalRows).toBe(5);
    expect(r.valid).toBe(2);
    expect(r.newCustomers).toBe(1);
    expect(r.errors.map((e: any) => e.row)).toEqual([4, 5, 6]);
    expect(r.errors[0].message).toMatch(/customer_name is required/);
    expect(r.errors[1].message).toMatch(/quantity/);
    expect(r.errors[1].message).toMatch(/stage/);
    expect(r.errors[1].message).toMatch(/31\/02\/2026/);
    expect(r.errors[2].message).toMatch(/Duplicate legacy_ref/);
    expect(await Job.countDocuments()).toBe(before);
  });

  it('commits valid rows with new job numbers, customers, payments and balances', async () => {
    const r = await s.operations.ok(s.operations.upload('/api/jobs/import?commit=true', csv(file)), 'commit');
    expect(r.inserted).toBe(2);
    expect(r.jobNumbers[0]).toMatch(/^PS-\d{4}-\d{4}$/);
    const job = await Job.findOne({ legacyRef: 'OLD-1' }).lean();
    expect(job!.stage).toBe('production');
    expect(job!.priority).toBe('high');
    expect(job!.orderValue).toBe(450000);
    expect(job!.balance).toBe(250000);
    expect(job!.deliveryDate!.toISOString().slice(0, 10)).toBe('2026-12-24');
    expect(job!.nextAction).toBe('Produce job');
    const pay = await Payment.findOne({ job: job!._id }).lean();
    expect(pay!.verified).toBe(true);
    expect(pay!.amount).toBe(200000);
    const omar = await Customer.find({ phone: '+971 55 999 0001' }).lean();
    expect(omar).toHaveLength(1);
    expect((await Job.findOne({ legacyRef: 'OLD-2' }).lean())!.customer.toString()).toBe(omar[0]._id.toString());
  });

  it('skips already-imported rows when the same file is uploaded again', async () => {
    const r = await s.operations.ok(s.operations.upload('/api/jobs/import?commit=true', csv(file)), 'again');
    expect(r.inserted).toBe(0);
    expect(r.skippedExisting).toBe(2);
  });

  it('reads Excel files too', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Jobs');
    ws.addRow(HEAD.split(','));
    ws.addRow(['+971 55 999 0009', 'Excel Co', '', 'Vehicle Wrap', '', '', '', 2, '', '', '', 'completed', '', new Date('2026-11-30'), 1200, 1200, 'XL-1']);
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    const r = await s.owner.ok(s.owner.upload('/api/jobs/import?commit=true', [{ field: 'file', buffer, name: 'jobs.xlsx', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }]), 'xlsx');
    expect(r.errors).toEqual([]);
    const job = await Job.findOne({ legacyRef: 'XL-1' }).lean();
    expect(job!.stage).toBe('completed');
    expect(job!.paymentStatus).toBe('paid');
    expect(job!.deliveryDate!.toISOString().slice(0, 10)).toBe('2026-11-30');
  });

  it('accepts customer CSV imports (spreadsheet upload filter)', async () => {
    const r = await s.operations.upload('/api/customers/import', csv('name,phone\nNew Person,+971 55 111 2222', 'customers.csv'));
    expect(r.status).toBe(200);
    expect(r.body.data.valid).toBe(1);
    const bad = await s.operations.upload('/api/customers/import', [{ field: 'file', buffer: Buffer.from('x'), name: 'evil.exe', type: 'application/octet-stream' }]);
    expect(bad.status).toBe(400);
  });
});

describe('Editable role permissions', () => {
  it('lets the owner change a role, takes effect immediately, and survives restart sync', async () => {
    const list = await s.owner.ok(s.owner.get('/api/roles'), 'roles');
    const support = list.roles.find((r: any) => r.key === 'support');
    expect(list.permissions.find((p: any) => p.key === 'finance:view').sensitive).toBe(true);
    expect(support.editable).toBe(true);

    expect((await s.support.get('/api/expenses')).status).toBe(403);
    const perms = [...support.permissions, 'finance:view', 'expenses:manage'];
    await s.owner.ok(s.owner.put('/api/roles/support/permissions', { permissions: perms }), 'update');
    expect((await s.support.get('/api/expenses')).status).toBe(200);

    await syncDefaultRoles();
    const role = await Role.findOne({ key: 'support' }).lean();
    expect(role!.customized).toBe(true);
    expect(role!.permissions).toContain('expenses:manage');

    await s.owner.ok(s.owner.post('/api/roles/support/reset'), 'reset');
    expect((await s.support.get('/api/expenses')).status).toBe(403);
    expect((await Role.findOne({ key: 'support' }).lean())!.permissions).toEqual(DEFAULT_ROLES.support.permissions);
  });

  it('refuses unsafe or unauthorised edits', async () => {
    expect((await s.owner.put('/api/roles/owner/permissions', { permissions: [] })).status).toBe(422);
    expect((await s.owner.put('/api/roles/designer/permissions', { permissions: ['dashboard:view'] })).status).toBe(422);
    expect((await s.owner.put('/api/roles/designer/permissions', { permissions: ['jobs:view_assigned', 'payments:record'] })).status).toBe(422);
    expect((await s.owner.put('/api/roles/designer/permissions', { permissions: ['jobs:view_assigned', 'made:up'] })).status).toBe(400);
    expect((await s.operations.put('/api/roles/designer/permissions', { permissions: ['jobs:view_assigned'] })).status).toBe(403);
  });
});

describe('Overdue payment reminders and next action', () => {
  it('notifies finance staff (not support) about overdue balances, once a day', async () => {
    const job = await Job.findOne({ legacyRef: 'OLD-1' });
    job!.paymentDueDate = new Date(Date.now() - 2 * 86400000 - 3600000); // 3rd day late
    await job!.save();
    const res = await runReminderSweep();
    expect(res.overduePayments).toBeGreaterThanOrEqual(1);
    await runReminderSweep();
    const notes = await Notification.find({ type: 'payment.overdue', job: job!._id }).populate('user', 'role').lean();
    const roles = notes.map((n: any) => n.user.role).sort();
    expect(roles).toEqual(['operations', 'owner']);
    expect(notes[0].message).toMatch(/2,500\.00 outstanding, 3 days past due/);
  });

  it('updates next action when the stage changes, unless staff wrote their own', async () => {
    const job = await Job.findOne({ legacyRef: 'OLD-2' }).lean();
    expect(job!.nextAction).toBe('Assign designer');
    await s.operations.ok(s.operations.post(`/api/jobs/${job!._id}/stage`, { stage: 'design' }), 'to design');
    expect((await Job.findById(job!._id).lean())!.nextAction).toBe('Prepare artwork and submit for approval');
    await s.operations.ok(s.operations.patch(`/api/jobs/${job!._id}`, { nextAction: 'Wait for logo from customer' }), 'custom');
    await s.operations.ok(s.operations.post(`/api/jobs/${job!._id}/stage`, { stage: 'on_hold', reason: 'Customer travelling' }), 'hold');
    expect((await Job.findById(job!._id).lean())!.nextAction).toBe('Wait for logo from customer');
  });
});

describe('Migrations', () => {
  it('applies pending migrations once and records them', async () => {
    await Migration.deleteMany({});
    let calls = 0;
    const list = [...MIGRATIONS, { id: 'test-999', description: 'test', up: async () => { calls++; } }];
    const first = await runMigrations(list, () => {});
    expect(first).toContain('test-999');
    expect(first).toHaveLength(MIGRATIONS.length + 1);
    expect(await runMigrations(list, () => {})).toEqual([]);
    expect(calls).toBe(1);
  });
});
