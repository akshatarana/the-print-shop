import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { ActivityLog, Customer, Enquiry, FileReference, Job, JobChecklist, Notification, Quotation, Setting } from '../models';
import { ApiError } from '../utils/ApiError';
import { ok } from '../utils/response';
import { escapeRegex, getPagination, pageMeta } from '../utils/pagination';
import { can } from '../middleware/auth';
import { P } from '../config/permissions';
import { jobVisibilityFilter } from '../services/jobAccess';
import { assertCanAccessFile, openFileStream } from '../services/fileService';
import { logActivity } from '../services/activityService';
import { storageStatus } from '../services/storage';

// ---------- Notifications ----------
export async function listNotifications(req: Request, res: Response) {
  const { page, limit, skip } = getPagination(req, 30);
  const filter: Record<string, unknown> = { user: req.user!.id };
  if (req.query.unread === 'true') filter.read = false;
  const [items, total, unread] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ user: req.user!.id, read: false }),
  ]);
  ok(res, items, { ...pageMeta(total, page, limit), unread });
}
export async function unreadCount(req: Request, res: Response) {
  ok(res, { unread: await Notification.countDocuments({ user: req.user!.id, read: false }) });
}
export async function markRead(req: Request, res: Response) {
  const r = await Notification.updateOne({ _id: req.params.id, user: req.user!.id }, { read: true, readAt: new Date() });
  if (!r.matchedCount) throw ApiError.notFound('Notification not found');
  ok(res, { read: true });
}
export async function markAllRead(req: Request, res: Response) {
  await Notification.updateMany({ user: req.user!.id, read: false }, { read: true, readAt: new Date() });
  ok(res, { read: true });
}

// ---------- Global search ----------
export async function search(req: Request, res: Response) {
  const q = String(req.query.q ?? '').trim();
  if (q.length < 2) return ok(res, { jobs: [], customers: [], enquiries: [] });
  const rx = new RegExp(escapeRegex(q), 'i');
  const result: Record<string, unknown[]> = { jobs: [], customers: [], enquiries: [] };
  const customerIds = can(req, P.CUSTOMERS_VIEW) || can(req, P.JOBS_VIEW_ALL) || can(req, P.JOBS_VIEW_ASSIGNED)
    ? (await Customer.find({ $or: [{ name: rx }, { company: rx }, { phone: rx }, { email: rx }] }).select('_id name company phone').limit(20).lean())
    : [];
  if (can(req, P.CUSTOMERS_VIEW)) result.customers = customerIds.slice(0, 8);
  result.jobs = await Job.find({ ...jobVisibilityFilter(req), $or: [{ jobNumber: rx }, { customer: { $in: customerIds.map((c) => c._id) } }] }).select('jobNumber stage spec.jobType customer').populate('customer', 'name company').limit(10).lean();
  if (can(req, P.ENQUIRIES_VIEW)) {
    const quotes = await Quotation.find({ reference: rx }).select('enquiry').limit(10).lean();
    result.enquiries = await Enquiry.find({ $or: [{ reference: rx }, { _id: { $in: quotes.map((x) => x.enquiry) } }, { customer: { $in: customerIds.map((c) => c._id) } }] }).select('reference status customer jobType').populate('customer', 'name company').populate('latestQuotation', 'reference').limit(8).lean();
  }
  ok(res, result);
}

// ---------- Activity log ----------
export async function listActivity(req: Request, res: Response) {
  const { page, limit, skip } = getPagination(req, 50);
  const filter: Record<string, any> = {};
  if (typeof req.query.action === 'string' && req.query.action) filter.action = new RegExp('^' + escapeRegex(req.query.action));
  if (typeof req.query.actor === 'string' && Types.ObjectId.isValid(req.query.actor)) filter.actor = new Types.ObjectId(req.query.actor);
  if (typeof req.query.job === 'string' && req.query.job) filter.jobNumber = new RegExp(escapeRegex(req.query.job), 'i');
  if (typeof req.query.q === 'string' && req.query.q) filter.summary = new RegExp(escapeRegex(req.query.q), 'i');
  const [items, total] = await Promise.all([ActivityLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(), ActivityLog.countDocuments(filter)]);
  ok(res, items, pageMeta(total, page, limit));
}

// ---------- Settings ----------
export async function getSettings(req: Request, res: Response) {
  const s = (await Setting.findById('global').lean()) ?? { businessName: 'The Print Shop', currency: 'AED', jobTypes: [] };
  ok(res, { ...s, storage: can(req, P.SETTINGS_MANAGE) ? storageStatus() : undefined });
}
export async function updateSettings(req: Request, res: Response) {
  const s = await Setting.findByIdAndUpdate('global', { ...req.body, updatedBy: req.user!.id }, { upsert: true, new: true });
  await logActivity(req, { action: 'settings.updated', entityType: 'Setting', summary: `Updated settings: ${Object.keys(req.body).join(', ')}` });
  ok(res, s);
}
export async function listChecklists(_req: Request, res: Response) {
  ok(res, await JobChecklist.find({ active: true }).sort({ jobType: 1 }).lean());
}
export async function upsertChecklist(req: Request, res: Response) {
  const c = await JobChecklist.findOneAndUpdate({ jobType: req.body.jobType, kind: req.body.kind }, { ...req.body, active: true, updatedBy: req.user!.id }, { upsert: true, new: true, runValidators: true });
  await logActivity(req, { action: 'settings.checklist', entityType: 'JobChecklist', entityId: c._id, summary: `Updated ${req.body.kind} checklist for ${req.body.jobType} (${req.body.items.length} items)` });
  ok(res, c);
}

// ---------- Files (authenticated streaming; no public URLs) ----------
export async function downloadFile(req: Request, res: Response) {
  if (!Types.ObjectId.isValid(String(req.params.id))) throw ApiError.notFound('File not found');
  let file = await FileReference.findById(req.params.id).lean();
  if (!file) throw ApiError.notFound('File not found');
  await assertCanAccessFile(req, file);
  if (req.query.variant === 'compressed' && file.variant === 'original') {
    const c = await FileReference.findOne({ variantOf: file._id, variant: 'compressed' }).lean();
    if (c) file = c;
  }
  const stream = await openFileStream(file as any);
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const inline = /^image\/(jpeg|png|webp)$|^application\/pdf$/.test(file.mimeType) && req.query.download !== '1';
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(file.originalName)}"`);
  if (file.mimeType === 'image/svg+xml') res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}
