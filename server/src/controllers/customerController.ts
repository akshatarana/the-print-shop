import type { Request, Response } from 'express';
import { parse } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import { Customer, Enquiry, Job, Interaction } from '../models';
import { ApiError } from '../utils/ApiError';
import { created, ok } from '../utils/response';
import { escapeRegex, getPagination, pageMeta } from '../utils/pagination';
import { logActivity } from '../services/activityService';
import { jobDTO, jobVisibilityFilter } from '../services/jobAccess';
import { customerSchema } from '../validators/customers';

export async function listCustomers(req: Request, res: Response) {
  const { page, limit, skip } = getPagination(req);
  const filter: Record<string, unknown> = { archived: false };
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { company: rx }, { phone: rx }, { email: rx }];
  }
  const [items, total] = await Promise.all([
    Customer.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
    Customer.countDocuments(filter),
  ]);
  ok(res, items, pageMeta(total, page, limit));
}

export async function getCustomer(req: Request, res: Response) {
  const customer = await Customer.findById(req.params.id).lean();
  if (!customer) throw ApiError.notFound('Customer not found');
  const [enquiries, jobs, interactions] = await Promise.all([
    Enquiry.find({ customer: customer._id }).sort({ createdAt: -1 }).limit(50).select('reference status requirements followUpDate createdAt quotedAmount').lean(),
    Job.find({ customer: customer._id, ...jobVisibilityFilter(req) }).sort({ createdAt: -1 }).limit(50).lean(),
    Interaction.find({ customer: customer._id }).sort({ createdAt: -1 }).limit(50).populate('by', 'name').lean(),
  ]);
  ok(res, { customer, enquiries, jobs: jobs.map((j) => jobDTO(req, j)), interactions });
}

export async function createCustomer(req: Request, res: Response) {
  const customer = await Customer.create({ ...req.body, createdBy: req.user!.id });
  await logActivity(req, { action: 'customer.created', entityType: 'Customer', entityId: customer._id, summary: `Added customer ${customer.name}` });
  created(res, customer);
}

export async function updateCustomer(req: Request, res: Response) {
  const customer = await Customer.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!customer) throw ApiError.notFound('Customer not found');
  await logActivity(req, { action: 'customer.updated', entityType: 'Customer', entityId: customer._id, summary: `Updated customer ${customer.name}`, data: { fields: Object.keys(req.body) } });
  ok(res, customer);
}

const TEMPLATE_COLUMNS = ['name', 'company', 'phone', 'email', 'address', 'source', 'notes'];

export async function importTemplate(_req: Request, res: Response) {
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="customers-import-template.csv"');
  res.send(TEMPLATE_COLUMNS.join(',') + '\nRahul Mehta,Mehta Traders,+971501234567,rahul@example.com,"Shop 4, Al Quoz",walk_in,Prefers WhatsApp\n');
}

/** Validated CSV/XLSX import. Dry run by default (?commit=true to save). Rows with errors are reported, never half-saved. */
export async function importCustomers(req: Request, res: Response) {
  const file = req.file;
  if (!file) throw ApiError.badRequest('Attach a .csv or .xlsx file');
  let rows: Record<string, string>[] = [];
  if (/\.csv$/i.test(file.originalname)) {
    rows = parse(file.buffer, { columns: (h: string[]) => h.map((x) => x.trim().toLowerCase()), skip_empty_lines: true, trim: true });
  } else if (/\.xlsx$/i.test(file.originalname)) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(file.buffer as any);
    const ws = wb.worksheets[0];
    const header = (ws.getRow(1).values as any[]).slice(1).map((h) => String(h ?? '').trim().toLowerCase());
    ws.eachRow((row, n) => {
      if (n === 1) return;
      const vals = (row.values as any[]).slice(1);
      const obj: Record<string, string> = {};
      header.forEach((h, i) => (obj[h] = vals[i] == null ? '' : String(typeof vals[i] === 'object' && vals[i].text ? vals[i].text : vals[i])));
      rows.push(obj);
    });
  } else throw ApiError.badRequest('Only .csv and .xlsx files are supported');
  if (rows.length > 5000) throw ApiError.badRequest('Import at most 5000 rows at a time');

  const valid: any[] = [];
  const errors: { row: number; message: string }[] = [];
  const seenPhones = new Set<string>();
  for (const [i, r] of rows.entries()) {
    const parsed = customerSchema.safeParse({ ...r, source: r.source || undefined });
    if (!parsed.success) {
      errors.push({ row: i + 2, message: parsed.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`).join('; ') });
      continue;
    }
    if (seenPhones.has(parsed.data.phone)) {
      errors.push({ row: i + 2, message: `Duplicate phone ${parsed.data.phone} in file` });
      continue;
    }
    seenPhones.add(parsed.data.phone);
    valid.push(parsed.data);
  }
  const existing = await Customer.find({ phone: { $in: valid.map((v) => v.phone) } }).select('phone').lean();
  const existingPhones = new Set(existing.map((e) => e.phone));
  const toInsert = valid.filter((v) => !existingPhones.has(v.phone));
  const skipped = valid.length - toInsert.length;

  let inserted = 0;
  if (req.query.commit === 'true' && toInsert.length) {
    const docs = await Customer.insertMany(toInsert.map((v) => ({ ...v, createdBy: req.user!.id })));
    inserted = docs.length;
    await logActivity(req, { action: 'customer.imported', entityType: 'Customer', summary: `Imported ${inserted} customers from ${file.originalname}` });
  }
  ok(res, { totalRows: rows.length, valid: toInsert.length, skippedExisting: skipped, errors, inserted, committed: req.query.commit === 'true' });
}
