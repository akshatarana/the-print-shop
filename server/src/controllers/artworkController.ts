import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { ArtworkApproval, ArtworkVersion, Job, JobAssignment } from '../models';
import { ApiError } from '../utils/ApiError';
import { created, ok } from '../utils/response';
import { can } from '../middleware/auth';
import { P } from '../config/permissions';
import { jobVisibilityFilter, loadJobForUser } from '../services/jobAccess';
import { saveUpload } from '../services/fileService';
import { logActivity } from '../services/activityService';
import { notify, notifyRoles } from '../services/notificationService';
import { changeStage } from '../services/workflowService';

export async function listArtwork(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  const [versions, approvals] = await Promise.all([
    ArtworkVersion.find({ job: job._id }).sort({ version: -1 }).populate('file', 'originalName mimeType size').populate('uploadedBy', 'name').populate('submittedBy', 'name').lean(),
    ArtworkApproval.find({ job: job._id }).sort({ createdAt: -1 }).populate('recordedBy', 'name').populate('evidence', 'originalName mimeType').lean(),
  ]);
  ok(res, { versions, approvals, approvedArtwork: job.approvedArtwork });
}

export async function uploadArtwork(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  if (!req.file) throw ApiError.badRequest('Attach the artwork file');
  if (!['confirmed', 'design', 'customer_approval'].includes(job.stage)) throw ApiError.rule('Artwork can only be uploaded before production starts');
  const session = await mongoose.startSession();
  let version: any;
  try {
    await session.withTransaction(async () => {
      const last = await ArtworkVersion.findOne({ job: job._id }).sort({ version: -1 }).session(session);
      const { original } = await saveUpload(req, req.file!, { category: 'artwork', job, stage: job.stage as any, compressImage: true }, session);
      [version] = await ArtworkVersion.create([{ job: job._id, version: (last?.version ?? 0) + 1, file: original._id, notes: req.body.notes, uploadedBy: req.user!.id }], { session });
      await logActivity(req, { action: 'artwork.uploaded', entityType: 'ArtworkVersion', entityId: version._id, job, summary: `Artwork v${version.version} uploaded for ${job.jobNumber} (${req.file!.originalname})` }, session);
    });
  } finally {
    await session.endSession();
  }
  // Starting artwork moves a freshly confirmed job into Design.
  if (job.stage === 'confirmed' && (can(req, P.JOBS_STAGE_ANY) || can(req, P.ARTWORK_UPLOAD))) {
    await changeStage(req, String(job._id), 'design', { reason: 'Artwork upload started', system: true });
  }
  created(res, version);
}

export async function submitArtwork(req: Request, res: Response) {
  const version = await ArtworkVersion.findById(req.params.id);
  if (!version) throw ApiError.notFound('Artwork not found');
  const job = await loadJobForUser(req, String(version.job));
  if (version.status !== 'draft') throw ApiError.rule(`This version is already ${version.status}`);
  if (!['design', 'customer_approval', 'confirmed'].includes(job.stage)) throw ApiError.rule('Artwork can only be submitted before production');
  version.status = 'submitted';
  version.submittedAt = new Date();
  version.submittedBy = req.user!.id as any;
  await version.save();
  await logActivity(req, { action: 'artwork.submitted', entityType: 'ArtworkVersion', entityId: version._id, job, summary: `Artwork v${version.version} for ${job.jobNumber} submitted for customer approval` });
  if (job.stage === 'confirmed') await changeStage(req, String(job._id), 'design', { reason: 'Artwork prepared', system: true });
  const fresh = await Job.findById(job._id);
  if (fresh!.stage === 'design') await changeStage(req, String(job._id), 'customer_approval', { reason: `Artwork v${version.version} submitted` });
  else await notifyRoles(['support', 'operations'], { type: 'approval.pending', title: `Artwork v${version.version} for ${job.jobNumber} awaits customer approval`, link: `/jobs/${job._id}?tab=artwork`, job: job._id }, { exclude: req.user!.id });
  ok(res, version);
}

/**
 * Records the CUSTOMER's decision. Requires artwork:record_approval (not given to designers),
 * and the person who uploaded the version can never record its approval.
 */
export async function recordDecision(req: Request, res: Response) {
  const version = await ArtworkVersion.findById(req.params.id);
  if (!version) throw ApiError.notFound('Artwork not found');
  const job = await loadJobForUser(req, String(version.job));
  if (String(version.uploadedBy) === req.user!.id) throw ApiError.forbidden('You cannot record the customer decision on artwork you uploaded');
  if (version.status !== 'submitted') throw ApiError.rule('Only artwork submitted to the customer can be approved or rejected');
  if (req.body.decision === 'approved' && !req.file && !req.body.customerContact) {
    throw ApiError.badRequest('Attach approval evidence (screenshot/email) or name the customer contact who approved');
  }
  const session = await mongoose.startSession();
  let approval: any;
  try {
    await session.withTransaction(async () => {
      let evidenceId;
      if (req.file) evidenceId = (await saveUpload(req, req.file, { category: 'approval', job, stage: job.stage as any, compressImage: true }, session)).original._id;
      [approval] = await ArtworkApproval.create([{ job: job._id, artworkVersion: version._id, decision: req.body.decision, decisionDate: req.body.decisionDate, customerContact: req.body.customerContact, channel: req.body.channel, comments: req.body.comments, evidence: evidenceId, recordedBy: req.user!.id }], { session });
      version.status = req.body.decision;
      await version.save({ session });
      if (req.body.decision === 'approved') {
        await ArtworkVersion.updateMany({ job: job._id, _id: { $ne: version._id }, status: 'approved' }, { status: 'rejected' }, { session });
        await Job.updateOne({ _id: job._id }, { approvedArtwork: version._id, artworkApprovedAt: req.body.decisionDate, nextAction: 'Verify advance payment / release to production' }, { session });
      }
      await logActivity(req, { action: req.body.decision === 'approved' ? 'artwork.approved' : 'artwork.rejected', entityType: 'ArtworkApproval', entityId: approval._id, job, summary: `Customer ${req.body.decision} artwork v${version.version} for ${job.jobNumber} via ${req.body.channel}${req.body.customerContact ? ` (${req.body.customerContact})` : ''}${req.body.comments ? ` – "${req.body.comments}"` : ''}`, data: { version: version.version, decision: req.body.decision } }, session);
    });
  } finally {
    await session.endSession();
  }
  const designers = (await JobAssignment.find({ job: job._id, responsibility: 'design', active: true }).lean()).map((a) => a.user);
  if (req.body.decision === 'rejected') {
    if (job.stage === 'customer_approval') await changeStage(req, String(job._id), 'design', { reason: `Customer requested revisions on v${version.version}`, system: true });
    await notify([...designers, version.uploadedBy], { type: 'artwork.rejected', title: `Revisions requested on ${job.jobNumber} (v${version.version})`, message: req.body.comments, link: `/jobs/${job._id}?tab=artwork`, job: job._id }, { exclude: req.user!.id });
  } else {
    await notify(designers, { type: 'artwork.approved', title: `Customer approved artwork v${version.version} for ${job.jobNumber}`, link: `/jobs/${job._id}?tab=artwork`, job: job._id }, { exclude: req.user!.id });
    const fresh = await Job.findById(job._id).lean();
    await notifyRoles(['operations'], {
      type: fresh?.paymentCleared ? 'job.ready_production' : 'payment.verification_required',
      title: fresh?.paymentCleared ? `${job.jobNumber} is approved and ready for production` : `${job.jobNumber}: artwork approved – advance payment needs verification`,
      link: `/jobs/${job._id}`, job: job._id,
    }, { exclude: req.user!.id });
  }
  created(res, approval);
}

/** Approvals queue: submitted artwork awaiting a customer decision on visible jobs. */
export async function pendingApprovals(req: Request, res: Response) {
  const jobs = await Job.find({ ...jobVisibilityFilter(req), stage: { $nin: ['completed', 'cancelled'] } }).select('_id').lean();
  const status = req.query.status === 'decided' ? { $in: ['approved', 'rejected'] } : 'submitted';
  const versions = await ArtworkVersion.find({ job: { $in: jobs.map((j) => j._id) }, status })
    .sort({ submittedAt: -1 })
    .limit(200)
    .populate({ path: 'job', select: 'jobNumber customer stage spec.jobType', populate: { path: 'customer', select: 'name company phone' } })
    .populate('file', 'originalName mimeType')
    .populate('uploadedBy', 'name')
    .lean();
  ok(res, versions);
}
