import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { Delivery, Handover, Job, JobAssignment, JobChecklist, ProductionPhoto, QualityCheck, User } from '../models';
import { ApiError } from '../utils/ApiError';
import { created, ok } from '../utils/response';
import { getPagination, pageMeta } from '../utils/pagination';
import { can } from '../middleware/auth';
import { P } from '../config/permissions';
import { canSeeJob, jobVisibilityFilter, loadJobForUser, refreshAssignees } from '../services/jobAccess';
import { saveUpload } from '../services/fileService';
import { logActivity } from '../services/activityService';
import { notify, notifyRoles } from '../services/notificationService';
import { STAGE_LABEL } from '../services/workflowService';

// ---------------- Production photos ----------------

export async function listPhotos(req: Request, res: Response) {
  const { page, limit, skip } = getPagination(req, 48);
  const filter: Record<string, any> = {};
  if (typeof req.query.job === 'string' && req.query.job) filter.job = (await loadJobForUser(req, req.query.job))._id;
  else filter.job = { $in: (await Job.find(jobVisibilityFilter(req)).select('_id').lean()).map((j) => j._id) };
  if (typeof req.query.stage === 'string' && req.query.stage) filter.stage = req.query.stage;
  const [items, total] = await Promise.all([
    ProductionPhoto.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('uploadedBy', 'name').populate('original', 'originalName size mimeType').populate('compressed', 'size').lean(),
    ProductionPhoto.countDocuments(filter),
  ]);
  ok(res, items, pageMeta(total, page, limit));
}

export async function uploadPhotos(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  const files = (req.files as Express.Multer.File[]) ?? [];
  if (!files.length) throw ApiError.badRequest('Attach at least one photo');
  if (['completed', 'cancelled'].includes(job.stage)) throw ApiError.rule('Job is closed');
  const stage = req.body.stage ?? job.stage;
  const category = stage === 'quality_check' ? 'quality' : stage === 'delivery' || stage === 'completed' ? 'delivery' : 'production';
  const photos = [];
  for (const f of files) {
    const { original, compressed } = await saveUpload(req, f, { category, job, stage, compressImage: true });
    photos.push(await ProductionPhoto.create({ job: job._id, jobNumber: job.jobNumber, stage, caption: req.body.caption, original: original._id, compressed: compressed?._id, uploadedBy: req.user!.id }));
  }
  if (stage === 'delivery') {
    await Delivery.updateOne({ job: job._id }, { $push: { completionPhotos: { $each: photos.map((p) => p._id) } } });
  }
  await logActivity(req, { action: 'photo.uploaded', entityType: 'ProductionPhoto', entityId: photos[0]._id, job, summary: `${photos.length} ${STAGE_LABEL[stage as keyof typeof STAGE_LABEL]} photo(s) uploaded for ${job.jobNumber}${req.body.caption ? `: ${req.body.caption}` : ''}` });
  created(res, photos);
}

// ---------------- Quality check ----------------

const DEFAULT_QC = [
  'Dimensions verified', 'Material verified', 'Printing quality checked', 'Finishing completed',
  'Quantity verified', 'Artwork matches approved version', 'Final product photographed',
];

export async function getQc(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  const template = await JobChecklist.findOne({ jobType: job.spec.jobType, kind: 'quality', active: true }).lean();
  const items = template?.items?.length ? template.items.map((i) => ({ label: i.label, required: i.required })) : DEFAULT_QC.map((label) => ({ label, required: true }));
  const history = await QualityCheck.find({ job: job._id }).sort({ createdAt: -1 }).populate('checkedBy', 'name').lean();
  const qcPhotos = await ProductionPhoto.countDocuments({ job: job._id, stage: 'quality_check' });
  ok(res, { template: items, templateSource: template ? job.spec.jobType : 'default', history, qcPhotos });
}

export async function submitQc(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  if (job.stage !== 'quality_check') throw ApiError.rule('Move the job to Quality Check before recording a quality check');
  const template = await JobChecklist.findOne({ jobType: job.spec.jobType, kind: 'quality', active: true }).lean();
  const requiredLabels = (template?.items?.length ? template.items.filter((i) => i.required).map((i) => i.label) : DEFAULT_QC);
  const submitted = new Map<string, any>(req.body.items.map((i: any) => [i.label, i]));
  const missing = requiredLabels.filter((l) => !submitted.has(l));
  if (missing.length) throw ApiError.badRequest(`Checklist is missing required items: ${missing.join(', ')}`);
  const items = req.body.items.map((i: any) => ({ ...i, required: requiredLabels.includes(i.label) }));
  const unchecked = items.filter((i: any) => i.required && !i.checked);
  const photoRequired = requiredLabels.some((l) => /photograph/i.test(l));
  const qcPhotos = await ProductionPhoto.countDocuments({ job: job._id, stage: 'quality_check' });
  const photoMissing = photoRequired && submitted.get(requiredLabels.find((l) => /photograph/i.test(l))!)?.checked && qcPhotos === 0;
  if (photoMissing) throw ApiError.rule('Upload at least one Quality Check photo before ticking "Final product photographed"');
  const result = unchecked.length ? 'failed' : 'passed';
  const qc = await QualityCheck.create({ job: job._id, checklist: template?._id, items, result, notes: req.body.notes, photos: req.body.photoIds, checkedBy: req.user!.id });
  await logActivity(req, { action: `qc.${result}`, entityType: 'QualityCheck', entityId: qc._id, job, summary: `Quality check ${result.toUpperCase()} for ${job.jobNumber}${unchecked.length ? ` – unchecked: ${unchecked.map((u: any) => u.label).join(', ')}` : ''}` });
  await notifyRoles(['operations'], { type: `qc.${result}`, title: `QC ${result} for ${job.jobNumber}`, message: req.body.notes, link: `/jobs/${job._id}?tab=qc`, job: job._id }, { exclude: req.user!.id });
  created(res, qc);
}

// ---------------- Handovers ----------------

export async function listHandovers(req: Request, res: Response) {
  const filter: Record<string, any> = {};
  if (typeof req.query.job === 'string' && req.query.job) filter.job = (await loadJobForUser(req, req.query.job))._id;
  else if (!can(req, P.JOBS_VIEW_ALL)) filter.$or = [{ toUser: new Types.ObjectId(req.user!.id) }, { fromUser: new Types.ObjectId(req.user!.id) }];
  if (req.query.pending === 'true') {
    filter.acknowledgedAt = null;
    filter.toUser = new Types.ObjectId(req.user!.id);
    delete filter.$or;
  }
  const items = await Handover.find(filter).sort({ createdAt: -1 }).limit(200).populate('fromUser', 'name role').populate('toUser', 'name role').lean();
  ok(res, items);
}

export async function createHandover(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  if (req.body.toUser === req.user!.id) throw ApiError.badRequest('Hand over to someone else');
  const to = await User.findOne({ _id: req.body.toUser, active: true }).lean();
  if (!to) throw ApiError.badRequest('Receiving employee not found');
  const h = await Handover.create({ ...req.body, job: job._id, jobNumber: job.jobNumber, fromUser: req.user!.id, stage: job.stage });
  // Receiver must be able to see the job.
  if (!job.assignees.some((a) => String(a) === String(to._id))) {
    const responsibility = to.role === 'designer' ? 'design' : to.role === 'production' ? 'production' : to.role === 'support' ? 'support' : 'coordination';
    await JobAssignment.create({ job: job._id, user: to._id, responsibility, assignedBy: req.user!.id });
    await refreshAssignees(job._id);
  }
  await logActivity(req, { action: 'handover.created', entityType: 'Handover', entityId: h._id, job, summary: `${req.user!.name} handed over ${job.jobNumber} (${STAGE_LABEL[job.stage as keyof typeof STAGE_LABEL]}) to ${to.name}` });
  await notify([to._id], { type: 'handover.received', title: `Handover received: ${job.jobNumber} from ${req.user!.name}`, message: req.body.nextAction, link: `/jobs/${job._id}?tab=handovers`, job: job._id });
  created(res, h);
}

export async function acknowledgeHandover(req: Request, res: Response) {
  const h = await Handover.findById(req.params.id);
  if (!h) throw ApiError.notFound('Handover not found');
  if (String(h.toUser) !== req.user!.id) throw ApiError.forbidden('Only the receiving employee can acknowledge this handover');
  if (h.acknowledgedAt) throw ApiError.rule('Already acknowledged');
  h.acknowledgedAt = new Date();
  await h.save();
  const job = await Job.findById(h.job).lean();
  await logActivity(req, { action: 'handover.acknowledged', entityType: 'Handover', entityId: h._id, job, summary: `${req.user!.name} received the handover for ${h.jobNumber}` });
  await notify([h.fromUser], { type: 'handover.acknowledged', title: `${req.user!.name} acknowledged your handover of ${h.jobNumber}`, link: `/jobs/${h.job}?tab=handovers`, job: h.job });
  ok(res, h);
}

// ---------------- Deliveries & installations ----------------

export async function listDeliveries(req: Request, res: Response) {
  const filter: Record<string, any> = {};
  if (!can(req, P.JOBS_VIEW_ALL)) filter.job = { $in: (await Job.find(jobVisibilityFilter(req)).select('_id').lean()).map((j) => j._id) };
  if (typeof req.query.status === 'string' && req.query.status) filter.status = req.query.status;
  if (req.query.upcoming === 'true') filter.status = { $in: ['pending', 'scheduled', 'in_transit'] };
  const items = await Delivery.find(filter).sort({ scheduledDate: 1 }).limit(300).populate('customer', 'name company phone').populate('team', 'name').populate('job', 'jobNumber stage spec.jobType installationRequired').lean();
  ok(res, items);
}

export async function upsertDelivery(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  if (['completed', 'cancelled'].includes(job.stage)) throw ApiError.rule('Job is closed');
  const team = await User.find({ _id: { $in: req.body.team }, active: true }).select('_id name').lean();
  let d = await Delivery.findOne({ job: job._id });
  const isNew = !d;
  const prevTeam = new Set((d?.team ?? []).map(String));
  if (!d) d = new Delivery({ job: job._id, jobNumber: job.jobNumber, customer: job.customer, createdBy: req.user!.id });
  Object.assign(d, { ...req.body, team: team.map((t) => t._id) });
  if (d.status === 'pending' && d.scheduledDate) d.status = 'scheduled';
  await d.save();
  if (req.body.installationRequired !== job.installationRequired) await Job.updateOne({ _id: job._id }, { installationRequired: req.body.installationRequired });
  await refreshAssignees(job._id);
  await logActivity(req, { action: isNew ? 'delivery.created' : 'delivery.updated', entityType: 'Delivery', entityId: d._id, job, summary: `${isNew ? 'Scheduled' : 'Updated'} ${d.installationRequired ? 'installation' : 'delivery'} for ${job.jobNumber}${d.scheduledDate ? ` on ${d.scheduledDate.toDateString()}` : ''} – team: ${team.map((t) => t.name).join(', ') || 'none'}` });
  const newMembers = team.filter((t) => !prevTeam.has(String(t._id))).map((t) => t._id);
  await notify(newMembers, { type: 'delivery.assigned', title: `${d.installationRequired ? 'Installation' : 'Delivery'} assigned: ${job.jobNumber}`, message: d.scheduledDate ? `Scheduled ${d.scheduledDate.toDateString()} – ${d.address}` : d.address, link: `/jobs/${job._id}?tab=delivery`, job: job._id }, { exclude: req.user!.id });
  ok(res, d);
}

const DELIVERY_ORDER = ['pending', 'scheduled', 'in_transit', 'delivered', 'installation_completed'];

export async function updateDeliveryStatus(req: Request, res: Response) {
  const d = await Delivery.findById(req.params.id);
  if (!d) throw ApiError.notFound('Delivery not found');
  const job = await Job.findById(d.job);
  if (!job || !canSeeJob(req, job)) throw ApiError.notFound('Delivery not found');
  const manager = can(req, P.DELIVERY_MANAGE);
  if (!manager && !d.team.some((t) => String(t) === req.user!.id)) throw ApiError.forbidden('Only the assigned delivery team can update this delivery');
  if (['in_transit', 'delivered', 'installation_completed'].includes(req.body.status) && job.stage !== 'delivery') {
    throw ApiError.rule('The job must pass quality check and be in Delivery / Installation before dispatch');
  }
  if (req.body.status === 'installation_completed' && !d.installationRequired) throw ApiError.rule('This job has no installation – mark it Delivered');
  if (!manager && DELIVERY_ORDER.indexOf(req.body.status) < DELIVERY_ORDER.indexOf(d.status)) throw ApiError.forbidden('Only operations can move a delivery backwards');
  const from = d.status;
  d.status = req.body.status;
  if (req.body.notes) d.notes = req.body.notes;
  if (req.body.customerConfirmation) {
    d.customerConfirmation = { ...req.body.customerConfirmation, confirmedAt: req.body.customerConfirmation.confirmed ? new Date() : undefined };
  }
  if (['delivered', 'installation_completed'].includes(d.status)) d.completedAt = d.completedAt ?? new Date();
  await d.save();
  await logActivity(req, { action: 'delivery.status_changed', entityType: 'Delivery', entityId: d._id, job, summary: `${job.jobNumber} delivery: ${from} → ${d.status}${d.customerConfirmation?.confirmed ? ` (confirmed by ${d.customerConfirmation.name ?? 'customer'})` : ''}`, data: { from, to: d.status } });
  if (['delivered', 'installation_completed'].includes(d.status)) {
    await notifyRoles(['operations', 'owner'], { type: 'delivery.completed', title: `${job.jobNumber} ${d.status === 'delivered' ? 'delivered' : 'installation completed'} – record final payment & close`, link: `/jobs/${job._id}`, job: job._id }, { exclude: req.user!.id });
  }
  ok(res, d);
}
