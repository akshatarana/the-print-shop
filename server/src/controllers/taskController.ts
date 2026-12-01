import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { Job, JobTask, User } from '../models';
import { ApiError } from '../utils/ApiError';
import { created, ok } from '../utils/response';
import { getPagination, pageMeta } from '../utils/pagination';
import { can } from '../middleware/auth';
import { P } from '../config/permissions';
import { jobVisibilityFilter, loadJobForUser, refreshAssignees } from '../services/jobAccess';
import { logActivity } from '../services/activityService';
import { notify, notifyRoles } from '../services/notificationService';
import { saveUpload } from '../services/fileService';

export async function listTasks(req: Request, res: Response) {
  const { page, limit, skip } = getPagination(req, 50);
  const filter: Record<string, any> = {};
  const scope = req.query.scope === 'all' && can(req, P.TASKS_MANAGE) ? 'all' : 'mine';
  if (scope === 'mine') filter.assignee = new Types.ObjectId(req.user!.id);
  if (typeof req.query.status === 'string' && req.query.status) filter.status = req.query.status;
  if (typeof req.query.assignee === 'string' && req.query.assignee && scope === 'all') filter.assignee = new Types.ObjectId(req.query.assignee);
  if (req.query.overdue === 'true') Object.assign(filter, { deadline: { $lt: new Date() }, status: { $ne: 'completed' } });
  if (typeof req.query.job === 'string' && req.query.job) {
    const job = await loadJobForUser(req, req.query.job);
    filter.job = job._id;
    delete filter.assignee;
  } else if (scope === 'all') {
    const visible = await Job.find(jobVisibilityFilter(req)).select('_id').lean();
    filter.job = { $in: visible.map((j) => j._id) };
  }
  const [items, total] = await Promise.all([
    JobTask.find(filter).sort({ status: 1, deadline: 1 }).skip(skip).limit(limit).populate('assignee', 'name role').populate('job', 'jobNumber stage spec.jobType').populate('attachments', 'originalName mimeType').lean(),
    JobTask.countDocuments(filter),
  ]);
  ok(res, items, pageMeta(total, page, limit));
}

export async function createTask(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  if (req.body.assignee && !(await User.exists({ _id: req.body.assignee, active: true }))) throw ApiError.badRequest('Assignee not found');
  const task = await JobTask.create({ ...req.body, job: job._id, createdBy: req.user!.id });
  await refreshAssignees(job._id);
  await logActivity(req, { action: 'task.created', entityType: 'JobTask', entityId: task._id, job, summary: `Task "${task.title}" created on ${job.jobNumber}` });
  if (task.assignee) {
    await notify([task.assignee], { type: 'task.assigned', title: `New task on ${job.jobNumber}: ${task.title}`, message: task.deadline ? `Due ${task.deadline.toDateString()}` : undefined, link: `/jobs/${job._id}?tab=tasks`, job: job._id, task: task._id }, { exclude: req.user!.id });
  }
  created(res, task);
}

const OWN_FIELDS = ['status', 'blockerNote', 'completionNotes'];

export async function updateTask(req: Request, res: Response) {
  const task = await JobTask.findById(req.params.id);
  if (!task) throw ApiError.notFound('Task not found');
  const job = await loadJobForUser(req, String(task.job));
  const manager = can(req, P.TASKS_MANAGE);
  const isAssignee = String(task.assignee ?? '') === req.user!.id;
  if (!manager) {
    if (!isAssignee || !can(req, P.TASKS_UPDATE_OWN)) throw ApiError.forbidden('You can only update your own tasks');
    const extra = Object.keys(req.body).filter((k) => !OWN_FIELDS.includes(k));
    if (extra.length) throw ApiError.forbidden(`You cannot change: ${extra.join(', ')}`);
  }
  if (req.body.status === 'blocked' && !req.body.blockerNote && !task.blockerNote) throw ApiError.badRequest('Describe what is blocking the task');
  const prev = { assignee: task.assignee ? String(task.assignee) : '', deadline: task.deadline?.toISOString() ?? '', status: task.status };
  Object.assign(task, req.body);
  if (req.body.status === 'completed' && prev.status !== 'completed') task.completedAt = new Date();
  if (req.body.status && req.body.status !== 'completed') task.completedAt = undefined;
  if (req.body.deadline !== undefined) task.overdueNotifiedAt = undefined;
  await task.save();
  if (req.body.assignee !== undefined) await refreshAssignees(job._id);

  const changes: string[] = [];
  if (prev.status !== task.status) changes.push(`status ${prev.status} → ${task.status}`);
  if (prev.assignee !== String(task.assignee ?? '')) changes.push('reassigned');
  if (prev.deadline !== (task.deadline?.toISOString() ?? '')) changes.push('deadline changed');
  await logActivity(req, { action: 'task.updated', entityType: 'JobTask', entityId: task._id, job, summary: `Task "${task.title}" on ${job.jobNumber}: ${changes.join(', ') || 'details updated'}`, data: { before: prev, after: { status: task.status, assignee: String(task.assignee ?? ''), deadline: task.deadline } } });

  const link = `/jobs/${job._id}?tab=tasks`;
  if (prev.assignee !== String(task.assignee ?? '')) {
    if (task.assignee) await notify([task.assignee], { type: 'task.assigned', title: `Task reassigned to you on ${job.jobNumber}: ${task.title}`, link, job: job._id, task: task._id }, { exclude: req.user!.id });
    if (prev.assignee) await notify([prev.assignee], { type: 'task.reassigned', title: `Task "${task.title}" on ${job.jobNumber} was reassigned`, link, job: job._id, task: task._id }, { exclude: req.user!.id });
  } else if (prev.deadline !== (task.deadline?.toISOString() ?? '') && task.assignee) {
    await notify([task.assignee], { type: 'task.deadline_changed', title: `Deadline changed: ${task.title} (${job.jobNumber})`, message: task.deadline ? `Now due ${task.deadline.toDateString()}` : 'Deadline removed', link, job: job._id, task: task._id }, { exclude: req.user!.id });
  }
  if (task.status === 'blocked' && prev.status !== 'blocked') {
    await notifyRoles(['operations', 'owner'], { type: 'task.blocked', title: `Blocked: ${task.title} (${job.jobNumber})`, message: task.blockerNote ?? undefined, link, job: job._id, task: task._id }, { exclude: req.user!.id });
  }
  ok(res, task);
}

export async function uploadTaskAttachment(req: Request, res: Response) {
  const task = await JobTask.findById(req.params.id);
  if (!task) throw ApiError.notFound('Task not found');
  const job = await loadJobForUser(req, String(task.job));
  if (!can(req, P.TASKS_MANAGE) && String(task.assignee ?? '') !== req.user!.id) throw ApiError.forbidden();
  const files = (req.files as Express.Multer.File[]) ?? [];
  if (!files.length) throw ApiError.badRequest('Attach a file');
  for (const f of files) {
    const { original } = await saveUpload(req, f, { category: 'task', job, stage: job.stage as any });
    task.attachments.push(original._id);
  }
  await task.save();
  await logActivity(req, { action: 'file.uploaded', entityType: 'JobTask', entityId: task._id, job, summary: `Attached ${files.length} file(s) to task "${task.title}"` });
  ok(res, task);
}
