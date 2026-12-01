/**
 * Milestone 1: the complete sample job, driven through the REST API with a separate
 * login for each role (steps 1–15 of the specification).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { freshEnv } from './setup';
import { runScenario, Sessions } from '../src/scripts/lib/lifecycle';

let s: Sessions;
let ids: Record<string, string>;
let result: any;
const steps: string[] = [];

beforeAll(async () => {
  ({ s, ids } = await freshEnv());
  result = await runScenario(s, ids, {
    customer: { name: 'Rahul Verma', company: 'Spice Route Restaurant', phone: '+971 55 000 1111', address: 'Shop 12, Al Karama, Dubai', source: 'walk_in' },
    jobType: 'Acrylic LED Signage', requirements: '3D acrylic letters, front-lit', dimensions: '2400 x 600', unit: 'mm', quantity: 1,
    materials: '10mm acrylic', finishing: 'LED front-lit', amount: 650000, advance: 325000, installation: true,
    log: (m) => steps.push(m),
  });
});
afterAll(async () => {
  await mongoose.disconnect();
});

describe('Complete sample job lifecycle', () => {
  it('runs every step of the demo', () => {
    expect(steps.map((x) => x.split('.')[0])).toEqual(['1', '2', '3–4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14']);
  });

  it('generates a unique, formatted job number', () => {
    expect(result.job.jobNumber).toMatch(/^PS-\d{4}-\d{4}$/);
  });

  it('ends Completed with a zero balance', async () => {
    const detail = await s.owner.ok(s.owner.get(`/api/jobs/${result.job._id}`), 'job');
    expect(detail.job.stage).toBe('completed');
    const fin = await s.owner.ok(s.owner.get(`/api/jobs/${result.job._id}/finance`), 'finance');
    expect(fin.summary.balance).toBe(0);
    expect(fin.summary.paymentStatus).toBe('paid');
    expect(fin.payments).toHaveLength(2);
  });

  it('records every status change with previous/new stage, employee and timestamp', async () => {
    const history = await s.owner.ok(s.owner.get(`/api/jobs/${result.job._id}/history`), 'history');
    expect(history.map((h: any) => h.toStage)).toEqual(['confirmed', 'design', 'customer_approval', 'production', 'quality_check', 'delivery', 'completed']);
    for (const h of history.slice(1)) {
      expect(h.fromStage).toBeTruthy();
      expect(h.changedBy?.name).toBeTruthy();
      expect(h.createdAt).toBeTruthy();
    }
  });

  it('15. owner sees the complete activity history', async () => {
    const acts = await s.owner.ok(s.owner.get(`/api/jobs/${result.job._id}/activity`), 'activity');
    const actions = new Set(acts.map((a: any) => a.action));
    for (const a of ['job.created', 'job.assigned', 'task.created', 'artwork.uploaded', 'artwork.submitted', 'artwork.approved', 'payment.recorded', 'payment.verified', 'job.stage_changed', 'photo.uploaded', 'qc.passed', 'delivery.created', 'delivery.status_changed']) {
      expect(actions, `missing ${a}`).toContain(a);
    }
    const global = await s.owner.ok(s.owner.get('/api/activity?action=auth.login'), 'global activity');
    expect(global.length).toBeGreaterThanOrEqual(7);
  });

  it('notified the people who act next', async () => {
    const designerN = await s.designer.ok(s.designer.get('/api/notifications'), 'n');
    expect(designerN.some((n: any) => n.type === 'job.assigned')).toBe(true);
    const installerN = await s.installer.ok(s.installer.get('/api/notifications'), 'n');
    expect(installerN.some((n: any) => n.type === 'delivery.assigned')).toBe(true);
    const opsN = await s.operations.ok(s.operations.get('/api/notifications'), 'n');
    expect(opsN.some((n: any) => n.type === 'job.created')).toBe(true);
  });

  it('stores photos with original + compressed references', async () => {
    const photos = await s.production.ok(s.production.get(`/api/photos?job=${result.job._id}`), 'photos');
    expect(photos.length).toBeGreaterThanOrEqual(3);
    for (const p of photos) {
      expect(p.original).toBeTruthy();
      expect(p.compressed).toBeTruthy();
      expect(p.jobNumber).toBe(result.job.jobNumber);
      expect(p.uploadedBy.name).toBeTruthy();
    }
    const file = await s.production.agent.get(`/api/files/${photos[0].original._id}?variant=compressed`);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe('image/jpeg');
  });
});
