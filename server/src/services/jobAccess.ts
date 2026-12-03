import type { Request } from 'express';
import { Types, ClientSession } from 'mongoose';
import { Delivery, Job, JobAssignment, JobTask } from '../models';
import { P } from '../config/permissions';
import { ApiError } from '../utils/ApiError';
import { can } from '../middleware/auth';

/** Mongo filter limiting jobs to what the current user may see. */
export function jobVisibilityFilter(req: Request): Record<string, unknown> {
  if (can(req, P.JOBS_VIEW_ALL)) return {};
  if (can(req, P.JOBS_VIEW_ASSIGNED)) return { assignees: new Types.ObjectId(req.user!.id) };
  return { _id: { $exists: false } };
}

export function canSeeJob(req: Request, job: { assignees?: unknown[] }) {
  if (can(req, P.JOBS_VIEW_ALL)) return true;
  if (can(req, P.JOBS_VIEW_ASSIGNED)) return (job.assignees ?? []).some((a) => String(a) === req.user!.id);
  return false;
}

/** Loads a job the user is allowed to see; 404 (not 403) to avoid leaking existence. */
export async function loadJobForUser(req: Request, id: string, session?: ClientSession) {
  if (!Types.ObjectId.isValid(id)) throw ApiError.notFound('Job not found');
  const job = await Job.findById(id).session(session ?? null);
  if (!job || !canSeeJob(req, job)) throw ApiError.notFound('Job not found');
  return job;
}

const FINANCE_FIELDS = ['orderValue', 'invoiceRef', 'paymentDueDate', 'creditTerms', 'balance', 'paymentStatus'];

/** Strips financial fields for roles without finance:view. */
export function jobDTO(req: Request, job: any) {
  const obj = typeof job?.toObject === 'function' ? job.toObject() : { ...job };
  if (!can(req, P.FINANCE_VIEW)) for (const f of FINANCE_FIELDS) delete obj[f];
  return obj;
}

/** Recompute denormalised assignee list from assignments, tasks and delivery team. */
export async function refreshAssignees(jobId: Types.ObjectId | string, session?: ClientSession) {
  const [assignments, tasks, delivery] = await Promise.all([
    JobAssignment.find({ job: jobId, active: true }).select('user').session(session ?? null).lean(),
    JobTask.find({ job: jobId, assignee: { $ne: null } }).select('assignee').session(session ?? null).lean(),
    Delivery.findOne({ job: jobId }).select('team').session(session ?? null).lean(),
  ]);
  const ids = new Set<string>();
  assignments.forEach((a) => ids.add(String(a.user)));
  tasks.forEach((t) => t.assignee && ids.add(String(t.assignee)));
  delivery?.team?.forEach((u) => ids.add(String(u)));
  await Job.updateOne({ _id: jobId }, { $set: { assignees: [...ids].map((i) => new Types.ObjectId(i)) } }, { session });
}
