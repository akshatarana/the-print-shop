import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Customer, Job, JobStatusHistory, Payment } from '../models';
import { ALL_JOB_STAGES, PRIORITIES, UNITS } from '../models/common';
import { env } from '../config/env';
import { ok } from '../utils/response';
import { toMinor } from '../utils/money';
import { readImportFile } from '../utils/importFile';
import { logActivity } from '../services/activityService';
import { nextNumber } from '../services/sequenceService';
import { refreshJobFinance } from '../services/financeService';
import { NEXT_ACTION_BY_STAGE } from '../services/workflowService';

export const JOB_TEMPLATE_COLUMNS = [
  'customer_phone', 'customer_name', 'company', 'job_type', 'description', 'dimensions', 'unit', 'quantity', 'material', 'finishing',
  'priority', 'stage', 'production_deadline', 'delivery_date', 'order_value', 'amount_paid', 'legacy_ref',
] as const;

const blank = (v: unknown) => (v === '' || v == null ? undefined : v);
const optText = (max: number) => z.preprocess(blank, z.string().trim().max(max).optional());

/** Accepts 2026-12-31, 31/12/2026 or 31-12-2026 (day first, as used locally). */
const dateCell = z.preprocess(blank, z.string().optional()).transform((v, ctx) => {
  if (!v) return undefined;
  let parts: [number, number, number] | null = null;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v);
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v);
  if (iso) parts = [+iso[1], +iso[2], +iso[3]];
  else if (dmy) parts = [+dmy[3], +dmy[2], +dmy[1]];
  const d = parts ? new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])) : null;
  // Reject dates that roll over (31/02 would otherwise become 3 March).
  if (!d || !parts || d.getUTCMonth() !== parts[1] - 1 || d.getUTCDate() !== parts[2]) {
    ctx.addIssue({ code: 'custom', message: `"${v}" is not a date (use YYYY-MM-DD or DD/MM/YYYY)` });
    return z.NEVER;
  }
  return d;
});

/** Money in major units as typed by staff ("1,250.50"); stored as minor units. */
const moneyCell = z.preprocess(blank, z.string().optional()).transform((v, ctx) => {
  if (!v) return 0;
  const n = Number(v.replace(/[, ]/g, ''));
  if (!Number.isFinite(n) || n < 0 || n > 1e10) {
    ctx.addIssue({ code: 'custom', message: `"${v}" is not a valid amount` });
    return z.NEVER;
  }
  return toMinor(n);
});

const lower = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().toLowerCase().replace(/[\s-]+/g, '_') : undefined);

export const jobImportRow = z
  .object({
    customer_phone: z.string().trim().min(5, 'customer_phone is required').max(40),
    customer_name: optText(160),
    company: optText(160),
    job_type: z.string().trim().min(1, 'job_type is required').max(120),
    description: optText(4000),
    dimensions: optText(200),
    unit: z.preprocess(lower, z.enum(UNITS).optional()),
    quantity: z.preprocess(blank, z.coerce.number().int().min(1).max(1_000_000).optional()),
    material: optText(300),
    finishing: optText(300),
    priority: z.preprocess(lower, z.enum(PRIORITIES).default('normal')),
    stage: z.preprocess(lower, z.enum(ALL_JOB_STAGES).default('confirmed')),
    production_deadline: dateCell,
    delivery_date: dateCell,
    order_value: moneyCell,
    amount_paid: moneyCell,
    legacy_ref: optText(80),
  })
  .superRefine((r, ctx) => {
    if (r.amount_paid > r.order_value && r.order_value > 0) ctx.addIssue({ code: 'custom', path: ['amount_paid'], message: 'amount_paid is more than order_value' });
    if (r.stage === 'cancelled') ctx.addIssue({ code: 'custom', path: ['stage'], message: 'Cancelled jobs are not imported' });
  });
type Row = z.infer<typeof jobImportRow>;

export async function jobImportTemplate(_req: Request, res: Response) {
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="jobs-import-template.csv"');
  res.send(
    JOB_TEMPLATE_COLUMNS.join(',') +
      '\n+971501234567,Rahul Mehta,Mehta Traders,Shop Signage,"Front fascia, 3D letters",4 x 1,m,1,ACP + acrylic,LED backlit,high,production,2026-12-20,2026-12-24,"4,500.00","2,000.00",OLD-1043\n',
  );
}

/**
 * Validated CSV/XLSX job import for moving work over from a previous system.
 * Dry run by default (?commit=true saves). Each job gets a new PS job number; the old
 * number is kept as legacy_ref and re-importing the same legacy_ref is refused.
 * Customers are matched by phone and created when new. amount_paid is recorded as one
 * verified payment noted "Imported from previous system" so balances are right from day one.
 */
export async function importJobs(req: Request, res: Response) {
  const rows = await readImportFile(req.file);
  const commit = req.query.commit === 'true';
  const errors: { row: number; message: string }[] = [];
  const valid: { row: number; data: Row }[] = [];
  const seenRefs = new Set<string>();
  for (const [i, raw] of rows.entries()) {
    const parsed = jobImportRow.safeParse(raw);
    if (!parsed.success) {
      errors.push({ row: i + 2, message: parsed.error.issues.map((x) => `${x.path.join('.') || 'row'}: ${x.message}`).join('; ') });
      continue;
    }
    const ref = parsed.data.legacy_ref;
    if (ref) {
      if (seenRefs.has(ref)) {
        errors.push({ row: i + 2, message: `Duplicate legacy_ref ${ref} in file` });
        continue;
      }
      seenRefs.add(ref);
    }
    valid.push({ row: i + 2, data: parsed.data });
  }

  // Already-imported legacy refs are skipped, so re-running a file is safe.
  const existingRefs = new Set(
    (await Job.find({ legacyRef: { $in: [...seenRefs] } }).select('legacyRef').lean()).map((j) => j.legacyRef as string),
  );
  const phones = [...new Set(valid.map((v) => v.data.customer_phone))];
  const customers = await Customer.find({ phone: { $in: phones } }).select('phone name').lean();
  const byPhone = new Map(customers.map((c) => [c.phone, c._id]));
  const newCustomerPhones = new Set<string>();
  const toImport: typeof valid = [];
  let skippedExisting = 0;
  for (const v of valid) {
    if (v.data.legacy_ref && existingRefs.has(v.data.legacy_ref)) {
      skippedExisting++;
      continue;
    }
    if (!byPhone.has(v.data.customer_phone) && !newCustomerPhones.has(v.data.customer_phone)) {
      if (!v.data.customer_name) {
        errors.push({ row: v.row, message: `customer_name is required for new customer ${v.data.customer_phone}` });
        continue;
      }
      newCustomerPhones.add(v.data.customer_phone);
    }
    toImport.push(v);
  }
  errors.sort((a, b) => a.row - b.row);

  let inserted = 0;
  const jobNumbers: string[] = [];
  if (commit && toImport.length) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        inserted = 0;
        jobNumbers.length = 0;
        const customerIds = new Map(byPhone);
        for (const { data: d } of toImport) {
          let customerId = customerIds.get(d.customer_phone);
          if (!customerId) {
            const [c] = await Customer.create([{ name: d.customer_name, company: d.company, phone: d.customer_phone, source: 'repeat_customer', createdBy: req.user!.id }], { session });
            customerId = c._id;
            customerIds.set(d.customer_phone, customerId);
          }
          const jobNumber = await nextNumber(env.jobNumberPrefix, session);
          const done = d.stage === 'completed';
          const [job] = await Job.create(
            [
              {
                jobNumber,
                customer: customerId,
                spec: { jobType: d.job_type, description: d.description, dimensions: d.dimensions, unit: d.unit, quantity: d.quantity, material: d.material, finishing: d.finishing },
                stage: d.stage,
                priority: d.priority,
                startDate: new Date(),
                productionDeadline: d.production_deadline,
                deliveryDate: d.delivery_date,
                orderValue: d.order_value,
                legacyRef: d.legacy_ref,
                nextAction: NEXT_ACTION_BY_STAGE[d.stage],
                completedAt: done ? new Date() : undefined,
                createdBy: req.user!.id,
              },
            ],
            { session },
          );
          if (d.amount_paid > 0) {
            await Payment.create(
              [{ job: job._id, customer: customerId, kind: 'advance', amount: d.amount_paid, method: 'other', paidAt: new Date(), notes: 'Imported from previous system', verified: true, verifiedBy: req.user!.id, verifiedAt: new Date(), recordedBy: req.user!.id }],
              { session },
            );
          }
          await JobStatusHistory.create([{ job: job._id, toStage: d.stage, changedBy: req.user!.id, reason: `Imported${d.legacy_ref ? ` (previous ref ${d.legacy_ref})` : ''}` }], { session });
          await refreshJobFinance(job._id, session);
          jobNumbers.push(jobNumber);
          inserted++;
        }
        await logActivity(req, { action: 'job.imported', entityType: 'Job', summary: `Imported ${inserted} jobs from ${req.file!.originalname} (${jobNumbers[0]} to ${jobNumbers[jobNumbers.length - 1]})`, data: { count: inserted, newCustomers: newCustomerPhones.size } }, session);
      });
    } finally {
      await session.endSession();
    }
  }
  ok(res, {
    totalRows: rows.length,
    valid: toImport.length,
    newCustomers: newCustomerPhones.size,
    skippedExisting,
    errors,
    inserted,
    jobNumbers,
    committed: commit,
  });
}
