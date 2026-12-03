import type { Request } from 'express';
import mongoose, { ClientSession } from 'mongoose';
import {
  ArtworkVersion, Delivery, Job, JobAssignment, JobOverride, JobStatusHistory, QualityCheck,
} from '../models';
import { JOB_STAGES, JobStage } from '../models/common';
import { P } from '../config/permissions';
import { can } from '../middleware/auth';
import { ApiError } from '../utils/ApiError';
import { logActivity } from './activityService';
import { notify, notifyRoles, usersWithRoles } from './notificationService';
import { computeJobFinance } from './financeService';

export const STAGE_LABEL: Record<JobStage, string> = {
  confirmed: 'Confirmed',
  design: 'Design',
  customer_approval: 'Customer Approval',
  production: 'Production',
  quality_check: 'Quality Check',
  delivery: 'Delivery / Installation',
  completed: 'Completed',
  on_hold: 'On Hold',
  cancelled: 'Cancelled',
};

/** The default "next action" shown on a job once it reaches each stage (staff can still edit it). */
export const NEXT_ACTION_BY_STAGE: Record<JobStage, string> = {
  confirmed: 'Assign designer',
  design: 'Prepare artwork and submit for approval',
  customer_approval: 'Get customer approval on artwork',
  production: 'Produce job',
  quality_check: 'Complete quality check',
  delivery: 'Deliver / install and record completion',
  completed: 'None – job complete',
  on_hold: 'Resolve hold reason and resume',
  cancelled: 'None – job cancelled',
};

const idx = (s: JobStage) => (JOB_STAGES as readonly string[]).indexOf(s);

/**
 * Which roles may perform a one-step move without the general jobs:stage_any permission.
 * Key = "from>to". Value = permission that grants it.
 */
const ROLE_MOVES: Record<string, string[]> = {
  'design>customer_approval': [P.ARTWORK_UPLOAD],
  'customer_approval>design': [P.ARTWORK_RECORD_APPROVAL, P.ARTWORK_UPLOAD],
  'customer_approval>production': [P.QC_PERFORM],
  'production>quality_check': [P.QC_PERFORM],
  'quality_check>production': [P.QC_PERFORM],
  'quality_check>delivery': [P.QC_PERFORM],
};

export interface GateStatus {
  artworkApproved: boolean;
  artworkOverride: boolean;
  paymentCleared: boolean;
  paymentOverride: boolean;
  qcPassed: boolean;
  deliveryDone: boolean;
  balanceSettled: boolean;
  canStartProduction: boolean;
  canDispatch: boolean;
  canComplete: boolean;
  blockers: { production: string[]; dispatch: string[]; complete: string[] };
}

/** Evaluates every workflow control for a job. Used by the UI and enforced on transitions. */
export async function getGateStatus(jobId: mongoose.Types.ObjectId | string, session?: ClientSession): Promise<GateStatus> {
  const s = session ?? null;
  const job = await Job.findById(jobId).session(s).lean();
  if (!job) throw ApiError.notFound('Job not found');
  const [overrides, latestQc, delivery, finance] = await Promise.all([
    JobOverride.find({ job: jobId, revoked: false }).session(s).lean(),
    QualityCheck.findOne({ job: jobId }).sort({ createdAt: -1 }).session(s).lean(),
    Delivery.findOne({ job: jobId }).session(s).lean(),
    computeJobFinance(jobId, session),
  ]);
  const artworkApproved = !!job.approvedArtwork;
  const artworkOverride = overrides.some((o) => o.type === 'artwork_approval');
  const paymentOverride = overrides.some((o) => o.type === 'payment');
  const paymentCleared = finance.paymentCleared;
  const qcPassed = latestQc?.result === 'passed';
  const deliveryDone = !!delivery && (job.installationRequired ? delivery.status === 'installation_completed' : ['delivered', 'installation_completed'].includes(delivery.status));
  const balanceSettled = finance.balance <= 0 || finance.creditTermsApproved;

  const production: string[] = [];
  if (!artworkApproved && !artworkOverride) production.push('Customer artwork approval has not been recorded (or an authorised override documented).');
  if (!paymentCleared && !paymentOverride) production.push('Advance payment is not verified and no approved credit terms are recorded.');
  const dispatch: string[] = [];
  if (!qcPassed) dispatch.push('A passed quality check is required before dispatch.');
  const complete: string[] = [];
  if (!deliveryDone) complete.push(job.installationRequired ? 'Installation has not been marked completed.' : 'Delivery has not been marked delivered.');
  if (!balanceSettled) complete.push('Outstanding balance must be fully paid (or credit terms approved) before completion.');

  return {
    artworkApproved, artworkOverride, paymentCleared, paymentOverride, qcPassed, deliveryDone, balanceSettled,
    canStartProduction: production.length === 0,
    canDispatch: dispatch.length === 0,
    canComplete: complete.length === 0,
    blockers: { production, dispatch, complete },
  };
}

async function assigneesFor(jobId: unknown, responsibilities: string[], session?: ClientSession) {
  const a = await JobAssignment.find({ job: jobId, active: true, responsibility: { $in: responsibilities } }).select('user').session(session ?? null).lean();
  return a.map((x) => x.user);
}

/**
 * The only way a job's stage changes. Validates permission, ordering and gates,
 * writes JobStatusHistory + ActivityLog, and notifies the people who act next.
 */
export async function changeStage(
  req: Request,
  jobId: string,
  toStage: JobStage,
  opts: { reason?: string; session?: ClientSession; system?: boolean } = {},
) {
  const run = async (session: ClientSession) => {
    const job = await Job.findById(jobId).session(session);
    if (!job) throw ApiError.notFound('Job not found');
    const from = job.stage as JobStage;
    if (from === toStage) throw ApiError.rule(`Job is already in ${STAGE_LABEL[toStage]}`);
    if (from === 'completed' || from === 'cancelled') throw ApiError.rule(`A ${STAGE_LABEL[from].toLowerCase()} job cannot change stage`);

    const anyMove = can(req, P.JOBS_STAGE_ANY);
    if (toStage === 'cancelled') {
      if (!can(req, P.JOBS_CANCEL)) throw ApiError.forbidden('Only authorised staff can cancel a job');
      if (!opts.reason || opts.reason.trim().length < 5) throw ApiError.badRequest('A cancellation reason is required');
    } else if (toStage === 'on_hold') {
      if (!anyMove) throw ApiError.forbidden('Only operations or the owner can put a job on hold');
      if (!opts.reason || opts.reason.trim().length < 3) throw ApiError.badRequest('A reason is required to put a job on hold');
    } else if (from === 'on_hold') {
      if (!anyMove) throw ApiError.forbidden('Only operations or the owner can resume a job');
      const resumeTo = (job.stageBeforeHold as JobStage) ?? 'confirmed';
      if (toStage !== resumeTo) throw ApiError.rule(`Resume this job to ${STAGE_LABEL[resumeTo]} (the stage it was in before it was put on hold)`);
    } else {
      const diff = idx(toStage) - idx(from);
      if (diff > 1) throw ApiError.rule('Jobs move forward one stage at a time so that every stage is recorded');
      const allowed = anyMove || (ROLE_MOVES[`${from}>${toStage}`] ?? []).some((p) => can(req, p as any)) || opts.system;
      if (!allowed) throw ApiError.forbidden(`You cannot move a job from ${STAGE_LABEL[from]} to ${STAGE_LABEL[toStage]}`);
    }

    // ---- Business gates (never silently bypassed) ----
    if (toStage === 'customer_approval') {
      const submitted = await ArtworkVersion.exists({ job: job._id, status: 'submitted' }).session(session);
      if (!submitted) throw ApiError.rule('Upload artwork and submit it for customer approval first');
    }
    if (toStage === 'production' || toStage === 'quality_check' || toStage === 'delivery' || toStage === 'completed') {
      if (idx(toStage) > idx(from) || from === 'on_hold') {
        const gates = await getGateStatus(job._id, session);
        if (toStage === 'production' && !gates.canStartProduction) throw ApiError.rule('Production cannot start yet', gates.blockers.production);
        if (toStage === 'delivery' && !gates.canDispatch) throw ApiError.rule('Dispatch is blocked', gates.blockers.dispatch);
        if (toStage === 'completed' && !gates.canComplete) throw ApiError.rule('The job cannot be completed yet', gates.blockers.complete);
      }
    }

    if (toStage === 'on_hold') job.stageBeforeHold = from;
    if (from === 'on_hold') job.stageBeforeHold = undefined;
    if (toStage === 'completed') job.completedAt = new Date();
    if (toStage === 'cancelled') {
      job.cancelledAt = new Date();
      job.cancelReason = opts.reason;
    }
    if (toStage === 'production' && !job.startDate) job.startDate = new Date();
    // Keep "next action" in step with the workflow unless staff typed a custom one for the old stage.
    if (!job.nextAction || job.nextAction === NEXT_ACTION_BY_STAGE[from]) job.nextAction = NEXT_ACTION_BY_STAGE[toStage];
    job.stage = toStage;
    await job.save({ session });

    await JobStatusHistory.create([{ job: job._id, fromStage: from, toStage, changedBy: req.user!.id, reason: opts.reason }], { session });
    await logActivity(
      req,
      {
        action: toStage === 'cancelled' ? 'job.cancelled' : 'job.stage_changed',
        entityType: 'Job',
        entityId: job._id,
        job,
        summary: `${job.jobNumber} moved from ${STAGE_LABEL[from]} to ${STAGE_LABEL[toStage]}${opts.reason ? ` – ${opts.reason}` : ''}`,
        data: { from, to: toStage, reason: opts.reason },
      },
      session,
    );

    // ---- Notify whoever acts next ----
    const link = `/jobs/${job._id}`;
    const base = { job: job._id, link };
    const nopts = { exclude: req.user!.id, session };
    if (toStage === 'design') {
      await notify(await assigneesFor(job._id, ['design'], session), { ...base, type: 'job.stage', title: `${job.jobNumber} is ready for design` }, nopts);
    } else if (toStage === 'customer_approval') {
      await notifyRoles(['support', 'operations'], { ...base, type: 'approval.pending', title: `Artwork for ${job.jobNumber} awaits customer approval` }, nopts);
    } else if (toStage === 'production') {
      await notify(await assigneesFor(job._id, ['production'], session), { ...base, type: 'job.stage', title: `${job.jobNumber} is released to production` }, nopts);
    } else if (toStage === 'quality_check') {
      const ids = [...(await assigneesFor(job._id, ['production'], session)), ...(await usersWithRoles(['operations']))];
      await notify(ids, { ...base, type: 'qc.requested', title: `Quality check requested for ${job.jobNumber}` }, nopts);
    } else if (toStage === 'delivery') {
      await notify(await assigneesFor(job._id, ['delivery', 'installation', 'production'], session), { ...base, type: 'job.stage', title: `${job.jobNumber} is ready for delivery / installation` }, nopts);
      await notifyRoles(['operations'], { ...base, type: 'job.stage', title: `${job.jobNumber} passed QC and is ready to dispatch` }, nopts);
    } else if (toStage === 'completed' || toStage === 'cancelled' || toStage === 'on_hold') {
      await notifyRoles(['owner', 'operations'], { ...base, type: 'job.stage', title: `${job.jobNumber} is ${STAGE_LABEL[toStage].toLowerCase()}` }, nopts);
    }
    return job;
  };

  if (opts.session) return run(opts.session);
  const session = await mongoose.startSession();
  try {
    let result: Awaited<ReturnType<typeof run>> | undefined;
    await session.withTransaction(async () => {
      result = await run(session);
    });
    return result!;
  } finally {
    await session.endSession();
  }
}
