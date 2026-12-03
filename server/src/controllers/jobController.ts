import type { Request, Response } from 'express';
import mongoose, { Types } from 'mongoose';
import {
  ActivityLog, ArtworkVersion, Customer, Delivery, FileReference, Handover, Job, JobAssignment, JobOverride, JobStatusHistory,
  JobTask, PaymentAdjustment, ProductionPhoto, QualityCheck, User,
} from '../models';
import { ApiError } from '../utils/ApiError';
import { created, ok } from '../utils/response';
import { escapeRegex, getPagination, pageMeta } from '../utils/pagination';
import { can } from '../middleware/auth';
import { P } from '../config/permissions';
import { jobDTO, jobVisibilityFilter, loadJobForUser, refreshAssignees } from '../services/jobAccess';
import { changeStage, getGateStatus, STAGE_LABEL } from '../services/workflowService';
import { logActivity } from '../services/activityService';
import { notify, notifyRoles } from '../services/notificationService';
import { refreshJobFinance } from '../services/financeService';
import { saveUpload } from '../services/fileService';

const startOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const ACTIVE = ['confirmed', 'design', 'customer_approval', 'production', 'quality_check', 'delivery', 'on_hold'];

export async function buildJobFilter(req: Request) {
  const { q, stage, priority, assignee, customer, deadline, paymentStatus } = req.query as Record<string, string | undefined>;
  const filter: Record<string, any> = { ...jobVisibilityFilter(req) };
  if (stage === 'active') filter.stage = { $in: ACTIVE };
  else if (stage) filter.stage = stage;
  if (priority) filter.priority = priority;
  if (customer) filter.customer = new Types.ObjectId(customer);
  if (assignee) filter.$and = [...(filter.$and ?? []), { assignees: new Types.ObjectId(assignee) }];
  if (paymentStatus && can(req, P.FINANCE_VIEW)) filter.paymentStatus = paymentStatus;
  const today = startOfDay();
  if (deadline === 'overdue') Object.assign(filter, { productionDeadline: { $lt: today }, stage: filter.stage ?? { $in: ACTIVE } });
  if (deadline === 'today') filter.productionDeadline = { $gte: today, $lt: new Date(today.getTime() + 86400000) };
  if (deadline === 'week') filter.productionDeadline = { $gte: today, $lt: new Date(today.getTime() + 7 * 86400000) };
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    const customers = await Customer.find({ $or: [{ name: rx }, { company: rx }, { phone: rx }] }).select('_id').limit(200).lean();
    filter.$and = [...(filter.$and ?? []), { $or: [{ jobNumber: rx }, { 'spec.jobType': rx }, { 'spec.description': rx }, { customer: { $in: customers.map((c) => c._id) } }] }];
  }
  return filter;
}

export async function listJobs(req: Request, res: Response) {
  const { page, limit, skip } = getPagination(req);
  const filter = await buildJobFilter(req);
  const [items, total] = await Promise.all([
    Job.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('customer', 'name company phone').populate('assignees', 'name role').lean(),
    Job.countDocuments(filter),
  ]);
  ok(res, items.map((j) => jobDTO(req, j)), pageMeta(total, page, limit));
}

/** Kanban data: all visible non-archived jobs (completed/cancelled limited to last 30 days). */
export async function board(req: Request, res: Response) {
  const since = new Date(Date.now() - 30 * 86400000);
  const filter = {
    ...jobVisibilityFilter(req),
    $or: [{ stage: { $in: ACTIVE } }, { stage: 'completed', completedAt: { $gte: since } }, { stage: 'cancelled', cancelledAt: { $gte: since } }],
  };
  const jobs = await Job.find(filter)
    .select('jobNumber customer spec.jobType stage priority productionDeadline deliveryDate assignees isBlocked paymentCleared approvedArtwork updatedAt')
    .populate('customer', 'name company')
    .populate('assignees', 'name role')
    .sort({ productionDeadline: 1 })
    .lean();
  ok(res, jobs);
}

export async function getJob(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  await job.populate([
    { path: 'customer' },
    { path: 'enquiry', select: 'reference' },
    { path: 'quotation', select: 'reference amount' },
    { path: 'createdBy', select: 'name' },
    { path: 'approvedArtwork', populate: { path: 'file', select: 'originalName mimeType size' } },
  ]);
  const [assignments, gates, overrides, counts, references] = await Promise.all([
    JobAssignment.find({ job: job._id, active: true }).populate('user', 'name role title').populate('assignedBy', 'name').lean(),
    getGateStatus(job._id),
    JobOverride.find({ job: job._id }).populate('authorisedBy', 'name').sort({ createdAt: -1 }).lean(),
    Promise.all([
      JobTask.countDocuments({ job: job._id }),
      ArtworkVersion.countDocuments({ job: job._id }),
      ProductionPhoto.countDocuments({ job: job._id }),
      Handover.countDocuments({ job: job._id }),
      QualityCheck.countDocuments({ job: job._id }),
    ]),
    FileReference.find({ job: job._id, category: 'reference', variant: 'original' }).select('originalName mimeType size createdAt uploadedBy').populate('uploadedBy', 'name').lean(),
  ]);
  const dto = jobDTO(req, job);
  if (!can(req, P.FINANCE_VIEW) && dto.quotation) delete dto.quotation.amount;
  ok(res, {
    job: dto,
    assignments,
    gates,
    overrides,
    references,
    counts: { tasks: counts[0], artwork: counts[1], photos: counts[2], handovers: counts[3], qualityChecks: counts[4] },
  });
}

export async function updateJob(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  if (['completed', 'cancelled'].includes(job.stage)) throw ApiError.rule('Completed or cancelled jobs cannot be edited');
  const body = { ...req.body };
  if ((body.invoiceRef !== undefined || body.paymentDueDate !== undefined) && !can(req, P.PAYMENTS_RECORD)) throw ApiError.forbidden();
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  const track = (k: string, oldV: unknown, newV: unknown) => {
    if (String(oldV ?? '') !== String(newV ?? '')) {
      before[k] = oldV;
      after[k] = newV;
    }
  };
  if (body.spec) {
    for (const [k, v] of Object.entries(body.spec)) {
      track(`spec.${k}`, (job.spec as any)[k], v);
      (job.spec as any)[k] = v;
    }
    delete body.spec;
  }
  const deadlineChanged = body.productionDeadline !== undefined && String(job.productionDeadline ?? '') !== String(body.productionDeadline ?? '');
  for (const [k, v] of Object.entries(body)) {
    track(k, (job as any)[k], v);
    (job as any)[k] = v;
  }
  await job.save();
  if (Object.keys(after).length) {
    const sensitive = Object.keys(after).some((k) => ['invoiceRef', 'paymentDueDate'].includes(k));
    await logActivity(req, { action: 'job.updated', entityType: 'Job', entityId: job._id, job, summary: `Updated ${job.jobNumber}: ${Object.keys(after).join(', ')}`, data: { before, after }, sensitive });
  }
  if (body.isBlocked === true && before.isBlocked !== undefined) {
    await notifyRoles(['operations', 'owner'], { type: 'job.blocked', title: `${job.jobNumber} is blocked`, message: job.blockers ?? undefined, link: `/jobs/${job._id}`, job: job._id }, { exclude: req.user!.id });
  }
  if (deadlineChanged) {
    await notify(job.assignees, { type: 'job.deadline_changed', title: `Deadline changed for ${job.jobNumber}`, message: job.productionDeadline ? `New production deadline: ${job.productionDeadline.toDateString()}` : 'Deadline removed', link: `/jobs/${job._id}`, job: job._id }, { exclude: req.user!.id });
  }
  ok(res, jobDTO(req, job));
}

export async function moveStage(req: Request, res: Response) {
  await loadJobForUser(req, String(req.params.id));
  const job = await changeStage(req, String(req.params.id), req.body.stage, { reason: req.body.reason });
  ok(res, jobDTO(req, job));
}

export async function statusHistory(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  const history = await JobStatusHistory.find({ job: job._id }).sort({ createdAt: 1 }).populate('changedBy', 'name role').lean();
  ok(res, history.map((h) => ({ ...h, fromLabel: h.fromStage ? STAGE_LABEL[h.fromStage as keyof typeof STAGE_LABEL] : null, toLabel: STAGE_LABEL[h.toStage as keyof typeof STAGE_LABEL] })));
}

export async function jobActivity(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  const filter: Record<string, unknown> = { job: job._id };
  if (!can(req, P.FINANCE_VIEW)) filter.sensitive = { $ne: true };
  const items = await ActivityLog.find(filter).sort({ createdAt: -1 }).limit(500).lean();
  ok(res, items);
}

export async function addAssignment(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  const user = await User.findOne({ _id: req.body.userId, active: true }).lean();
  if (!user) throw ApiError.badRequest('Employee not found or inactive');
  const exists = await JobAssignment.findOne({ job: job._id, user: user._id, responsibility: req.body.responsibility, active: true });
  if (exists) throw ApiError.conflict(`${user.name} is already assigned for ${req.body.responsibility}`);
  const session = await mongoose.startSession();
  let assignment: any;
  try {
    await session.withTransaction(async () => {
      [assignment] = await JobAssignment.create([{ job: job._id, user: user._id, responsibility: req.body.responsibility, assignedBy: req.user!.id }], { session });
      await refreshAssignees(job._id, session);
      if (req.body.responsibility === 'design' && job.nextAction === 'Assign designer') await Job.updateOne({ _id: job._id }, { nextAction: 'Prepare artwork' }, { session });
      await logActivity(req, { action: 'job.assigned', entityType: 'Job', entityId: job._id, job, summary: `Assigned ${user.name} to ${job.jobNumber} (${req.body.responsibility})`, data: { user: user.name, responsibility: req.body.responsibility } }, session);
      await notify([user._id], { type: 'job.assigned', title: `You have been assigned to ${job.jobNumber}`, message: `Responsibility: ${req.body.responsibility} – ${job.spec.jobType}`, link: `/jobs/${job._id}`, job: job._id }, { exclude: req.user!.id, session });
    });
  } finally {
    await session.endSession();
  }
  created(res, assignment);
}

export async function removeAssignment(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  const a = await JobAssignment.findOne({ _id: req.params.assignmentId, job: job._id, active: true }).populate<{ user: { name: string; _id: Types.ObjectId } }>('user', 'name');
  if (!a) throw ApiError.notFound('Assignment not found');
  a.active = false;
  a.removedAt = new Date();
  a.removedBy = new Types.ObjectId(req.user!.id);
  await a.save();
  await refreshAssignees(job._id);
  await logActivity(req, { action: 'job.unassigned', entityType: 'Job', entityId: job._id, job, summary: `Removed ${a.user.name} from ${job.jobNumber} (${a.responsibility})` });
  await notify([a.user._id], { type: 'job.reassigned', title: `You were removed from ${job.jobNumber}`, link: `/notifications`, job: job._id }, { exclude: req.user!.id });
  ok(res, { removed: true });
}

/** Owner-only documented override of a production gate. */
export async function createOverride(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  if (['completed', 'cancelled'].includes(job.stage)) throw ApiError.rule('Job is closed');
  const ov = await JobOverride.create({ job: job._id, jobNumber: job.jobNumber, type: req.body.type, reason: req.body.reason, authorisedBy: req.user!.id });
  await logActivity(req, {
    action: 'job.override', entityType: 'JobOverride', entityId: ov._id, job,
    summary: `OVERRIDE (${req.body.type === 'payment' ? 'payment gate' : 'artwork approval gate'}) authorised by ${req.user!.name} on ${job.jobNumber}: ${req.body.reason}`,
    data: { type: req.body.type, reason: req.body.reason },
  });
  await notifyRoles(['owner', 'operations'], { type: 'job.override', title: `Override recorded on ${job.jobNumber}`, message: req.body.reason, link: `/jobs/${job._id}`, job: job._id }, { exclude: req.user!.id });
  created(res, ov);
}

export async function setCreditTerms(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  const before = job.creditTerms?.approved ?? false;
  job.creditTerms = { approved: req.body.approved, days: req.body.days, notes: req.body.notes, approvedBy: new Types.ObjectId(req.user!.id), approvedAt: new Date() } as any;
  await job.save();
  await refreshJobFinance(job._id);
  await logActivity(req, { action: 'finance.credit_terms', entityType: 'Job', entityId: job._id, job, summary: `${req.body.approved ? `Approved ${req.body.days ?? ''} day credit terms` : 'Withdrew credit terms'} for ${job.jobNumber}`, data: { before, after: req.body }, sensitive: true });
  ok(res, jobDTO(req, await Job.findById(job._id)));
}

export async function changeOrderValue(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  const fromValue = job.orderValue;
  if (fromValue === req.body.orderValue) throw ApiError.badRequest('Order value is unchanged');
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await Job.updateOne({ _id: job._id }, { orderValue: req.body.orderValue }, { session });
      await PaymentAdjustment.create([{ job: job._id, type: 'order_value_change', fromValue, toValue: req.body.orderValue, reason: req.body.reason, createdBy: req.user!.id }], { session });
      await refreshJobFinance(job._id, session);
      await logActivity(req, { action: 'finance.order_value_changed', entityType: 'Job', entityId: job._id, job, summary: `Order value of ${job.jobNumber} changed: ${fromValue / 100} → ${req.body.orderValue / 100} (${req.body.reason})`, data: { fromValue, toValue: req.body.orderValue }, sensitive: true }, session);
    });
  } finally {
    await session.endSession();
  }
  ok(res, jobDTO(req, await Job.findById(job._id)));
}

export async function uploadReferences(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  const files = (req.files as Express.Multer.File[]) ?? [];
  if (!files.length) throw ApiError.badRequest('Attach at least one file');
  const saved = [];
  for (const f of files) saved.push((await saveUpload(req, f, { category: 'reference', job, stage: job.stage as any })).original);
  await logActivity(req, { action: 'file.uploaded', entityType: 'Job', entityId: job._id, job, summary: `Uploaded ${files.length} reference file(s) to ${job.jobNumber}` });
  created(res, saved);
}

export async function getDeliveryForJob(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  const d = await Delivery.findOne({ job: job._id }).populate('team', 'name role').populate({ path: 'completionPhotos', populate: { path: 'compressed original', select: 'originalName' } }).lean();
  ok(res, d);
}
