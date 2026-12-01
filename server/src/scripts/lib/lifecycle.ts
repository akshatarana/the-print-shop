import type { Express } from 'express';
import { ApiSession } from './apiClient';
import { DEMO_PASSWORD, DEMO_USERS } from './baseData';
import { makeImage } from './demoAssets';

export type Sessions = Record<string, ApiSession>;

export async function loginAll(app: Express): Promise<{ s: Sessions; ids: Record<string, string> }> {
  const s: Sessions = {};
  const ids: Record<string, string> = {};
  for (const u of DEMO_USERS) {
    s[u.key] = new ApiSession(app, u.key);
    ids[u.key] = (await s[u.key].login(u.email, DEMO_PASSWORD)).id;
  }
  return { s, ids };
}

export function minimalPdf(text: string): Buffer {
  const stream = `BT /F1 18 Tf 72 720 Td (${text.replace(/[()\\]/g, '')}) Tj ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out);
}

export const STOPS = ['enquiry', 'quoted', 'confirmed', 'design', 'customer_approval', 'payment', 'production', 'quality_check', 'delivery', 'completed'] as const;
export type Stop = (typeof STOPS)[number];

export interface ScenarioInput {
  customer: { name: string; company?: string; phone: string; email?: string; address?: string; source?: string } | { id: string };
  jobType: string;
  requirements: string;
  dimensions?: string;
  unit?: string;
  quantity?: number;
  materials?: string;
  finishing?: string;
  amount: number; // minor units
  advance: number; // minor units
  installation?: boolean;
  deadlineDays?: number;
  priority?: string;
  stopAt?: Stop;
  log?: (step: string) => void;
}

const reached = (stop: Stop, target: Stop) => STOPS.indexOf(stop) >= STOPS.indexOf(target);
const days = (n: number) => new Date(Date.now() + n * 86400000).toISOString();

/**
 * Drives one job through the real REST API exactly as staff would, role by role.
 * Used by the seed script (sample data) and by the end-to-end test.
 */
export async function runScenario(s: Sessions, ids: Record<string, string>, input: ScenarioInput) {
  const stop = input.stopAt ?? 'completed';
  const log = input.log ?? (() => {});
  const out: Record<string, any> = {};

  // 1. Customer Support registers the enquiry
  const enquiry = await s.support.ok(
    s.support.post('/api/enquiries', {
      ...('id' in input.customer ? { customerId: input.customer.id } : { customer: input.customer }),
      source: 'whatsapp',
      jobType: input.jobType,
      requirements: input.requirements,
      dimensions: input.dimensions,
      unit: input.unit,
      quantity: input.quantity,
      materials: input.materials,
      finishing: input.finishing,
      requestedDeliveryDate: days((input.deadlineDays ?? 7) + 2),
      followUpDate: days(1),
      nextAction: 'Send quotation',
    }),
    'create enquiry',
  );
  out.enquiry = enquiry;
  log(`1. Support registered enquiry ${enquiry.reference}`);
  if (stop === 'enquiry') return out;

  // 2. Quotation with PDF attachment
  out.quotation = await s.support.ok(
    s.support.upload(`/api/enquiries/${enquiry._id}/quotations`, [{ field: 'attachment', buffer: minimalPdf(`Quotation for ${input.jobType}`), name: 'quotation.pdf', type: 'application/pdf' }], {
      amount: String(input.amount), description: `${input.jobType} – ${input.requirements}`, validUntil: days(14),
    }),
    'create quotation',
  );
  await s.support.ok(s.support.post(`/api/enquiries/${enquiry._id}/interactions`, { channel: 'whatsapp', summary: 'Sent quotation PDF on WhatsApp; customer reviewing with partner.', followUpDate: days(1) }), 'log interaction');
  log(`2. Quotation ${out.quotation.reference} created and sent`);
  if (stop === 'quoted') return out;

  // 3/4. Convert to job – system allocates the job number
  const job = await s.support.ok(
    s.support.post(`/api/enquiries/${enquiry._id}/convert`, {
      jobType: input.jobType, priority: input.priority ?? 'normal',
      productionDeadline: days(input.deadlineDays ?? 7), deliveryDate: days((input.deadlineDays ?? 7) + 1),
      installationRequired: !!input.installation, installationDetails: input.installation ? 'Install on shop front; ladder + 2 technicians, after 10pm (mall rules)' : undefined,
      specialInstructions: 'Match brand colours exactly (Pantone 186C red).',
    }),
    'convert enquiry',
  );
  out.job = job;
  log(`3–4. Enquiry converted → job ${job.jobNumber}`);
  if (stop === 'confirmed') return out;

  // 5. Operations assigns designer + production + installer, and creates a task
  await s.operations.ok(s.operations.post(`/api/jobs/${job._id}/assignments`, { userId: ids.designer, responsibility: 'design' }), 'assign designer');
  await s.operations.ok(s.operations.post(`/api/jobs/${job._id}/assignments`, { userId: ids.production, responsibility: 'production' }), 'assign production');
  if (input.installation) await s.operations.ok(s.operations.post(`/api/jobs/${job._id}/assignments`, { userId: ids.installer, responsibility: 'installation' }), 'assign installer');
  out.task = await s.operations.ok(s.operations.post(`/api/jobs/${job._id}/tasks`, { title: 'Prepare artwork proof', assignee: ids.designer, deadline: days(2), priority: 'high', description: 'Use customer logo from WhatsApp; two layout options.' }), 'create task');
  log('5. Operations assigned designer & production staff');

  // 6. Designer uploads artwork and submits for approval
  await s.designer.ok(s.designer.patch(`/api/tasks/${out.task._id}`, { status: 'in_progress' }), 'designer starts task');
  const art = await s.designer.ok(
    s.designer.upload(`/api/jobs/${job._id}/artwork`, [{ field: 'file', buffer: await makeImage(input.jobType.toUpperCase(), `Proof v1 – ${job.jobNumber}`, '#b91c1c'), name: `${job.jobNumber}-proof-v1.jpg` }], { notes: 'Layout A with logo left' }),
    'upload artwork',
  );
  await s.designer.ok(s.designer.post(`/api/artwork/${art._id}/submit`), 'submit artwork');
  await s.designer.ok(s.designer.patch(`/api/tasks/${out.task._id}`, { status: 'completed', completionNotes: 'Proof v1 sent for approval' }), 'designer completes task');
  out.artwork = art;
  log('6. Designer uploaded artwork v1 and submitted it for customer approval');
  if (stop === 'design' || stop === 'customer_approval') return out;

  // 7. Customer approval recorded by Support (with evidence)
  await s.support.ok(
    s.support.upload(`/api/artwork/${art._id}/decision`, [{ field: 'evidence', buffer: await makeImage('APPROVED ✓', 'WhatsApp screenshot from customer', '#166534', 800, 600), name: 'whatsapp-approval.jpg' }], {
      decision: 'approved', decisionDate: new Date().toISOString(), channel: 'whatsapp', customerContact: 'customer' in input && 'name' in input.customer ? input.customer.name : 'Customer', comments: 'Approved, go ahead',
    }),
    'record approval',
  );
  log('7. Customer approval recorded with WhatsApp evidence');

  // 8. Advance payment recorded and verified by Accounts
  const adv = await s.operations.ok(s.operations.post(`/api/jobs/${job._id}/payments`, { kind: 'advance', amount: input.advance, method: 'bank_transfer', paidAt: new Date().toISOString(), transactionRef: `TRF-${Math.floor(Math.random() * 900000 + 100000)}` }), 'record advance');
  await s.operations.ok(s.operations.post(`/api/payments/${adv._id}/verify`), 'verify advance');
  out.advance = adv;
  log('8. Advance payment recorded and verified');
  if (stop === 'payment') return out;

  // 9. Production staff receive the job and start production
  await s.production.ok(s.production.post(`/api/jobs/${job._id}/stage`, { stage: 'production' }), 'start production');
  log('9. Production received the job and moved it into Production');

  // 10. Progress photos from the shop floor
  await s.production.ok(
    s.production.upload(`/api/jobs/${job._id}/photos`, [
      { field: 'photos', buffer: await makeImage('PRINTING', `${job.jobNumber} – on the printer`, '#334155'), name: 'IMG_2041.jpg' },
      { field: 'photos', buffer: await makeImage('FINISHING', `${job.jobNumber} – cutting & finishing`, '#475569'), name: 'IMG_2042.jpg' },
    ], { caption: 'Printing done, finishing in progress' }),
    'upload progress photos',
  );
  log('10. Production uploaded progress photos');
  if (stop === 'production') return out;

  // 11. Quality check
  await s.production.ok(s.production.post(`/api/jobs/${job._id}/stage`, { stage: 'quality_check' }), 'move to QC');
  await s.production.ok(s.production.upload(`/api/jobs/${job._id}/photos`, [{ field: 'photos', buffer: await makeImage('FINAL PRODUCT', `${job.jobNumber} – ready for QC`, '#0f766e'), name: 'IMG_2050.jpg' }], { caption: 'Final product photo' }), 'qc photo');
  const qc = await s.production.ok(s.production.get(`/api/jobs/${job._id}/qc`), 'get qc template');
  await s.production.ok(s.production.post(`/api/jobs/${job._id}/qc`, { items: qc.template.map((t: any) => ({ label: t.label, required: t.required, checked: true })), notes: 'All checks OK' }), 'submit QC');
  log('11. Quality check passed');
  if (stop === 'quality_check') return out;
  await s.production.ok(s.production.post(`/api/jobs/${job._id}/stage`, { stage: 'delivery' }), 'move to delivery');

  // 12. Delivery / installation
  const customerDoc = await s.operations.ok(s.operations.get(`/api/jobs/${job._id}`), 'job detail');
  const delivery = await s.operations.ok(
    s.operations.put(`/api/jobs/${job._id}/delivery`, {
      address: customerDoc.job.customer.address ?? 'Customer site', scheduledDate: days(1), team: [input.installation ? ids.installer : ids.production],
      installationRequired: !!input.installation, installationRequirements: input.installation ? 'Drill + anchors, 2-person ladder, power point near sign' : undefined,
    }),
    'schedule delivery',
  );
  const crew = input.installation ? s.installer : s.production;
  await crew.ok(crew.post(`/api/deliveries/${delivery._id}/status`, { status: 'in_transit' }), 'in transit');
  await crew.ok(crew.upload(`/api/jobs/${job._id}/photos`, [{ field: 'photos', buffer: await makeImage(input.installation ? 'INSTALLED' : 'DELIVERED', `${job.jobNumber} – at customer site`, '#1d4ed8'), name: 'IMG_2077.jpg' }], { caption: input.installation ? 'Installed and lit' : 'Handed over at reception', stage: 'delivery' }), 'completion photo');
  await crew.ok(crew.post(`/api/deliveries/${delivery._id}/status`, { status: input.installation ? 'installation_completed' : 'delivered', customerConfirmation: { confirmed: true, name: 'name' in input.customer ? input.customer.name : 'Customer', notes: 'Customer satisfied' } }), 'complete delivery');
  log(`12. ${input.installation ? 'Installation' : 'Delivery'} recorded with customer confirmation`);
  if (stop === 'delivery') return out;

  // 13. Final payment
  const fin = await s.operations.ok(s.operations.get(`/api/jobs/${job._id}/finance`), 'finance');
  if (fin.summary.balance > 0) {
    await s.operations.ok(s.operations.post(`/api/jobs/${job._id}/payments`, { kind: 'receipt', amount: fin.summary.balance, method: 'card', paidAt: new Date().toISOString(), transactionRef: 'POS-88213', verifyNow: true }), 'final payment');
  }
  log('13. Final payment recorded and verified');

  // 14. Completed
  out.job = await s.operations.ok(s.operations.post(`/api/jobs/${job._id}/stage`, { stage: 'completed' }), 'complete job');
  log('14. Job marked Completed');
  return out;
}
