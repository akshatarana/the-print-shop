import { Job, JobTask, Enquiry } from '../models';
import { notify, usersWithRoles } from './notificationService';
import { logger } from '../utils/logger';

const ACTIVE = ['confirmed', 'design', 'customer_approval', 'production', 'quality_check', 'delivery'];

/**
 * Periodic reminders (overdue tasks, overdue jobs, approaching deadlines, follow-ups).
 * dedupeKey makes each reminder fire once per item per day.
 */
export async function runReminderSweep(now = new Date()) {
  const dayKey = now.toISOString().slice(0, 10);
  const tomorrow = new Date(now.getTime() + 86400000);
  const ops = await usersWithRoles(['operations', 'owner']);

  const overdueTasks = await JobTask.find({ status: { $ne: 'completed' }, deadline: { $lt: now }, assignee: { $ne: null } }).populate('job', 'jobNumber').lean();
  for (const t of overdueTasks as any[]) {
    await notify([t.assignee], { type: 'task.overdue', title: `Overdue task: ${t.title} (${t.job?.jobNumber})`, link: `/jobs/${t.job?._id}?tab=tasks`, job: t.job?._id, task: t._id, dedupeKey: `task-overdue:${t._id}:${dayKey}` });
  }
  const overdueJobs = await Job.find({ stage: { $in: ACTIVE }, productionDeadline: { $lt: now } }).select('jobNumber assignees').lean();
  for (const j of overdueJobs) {
    await notify([...j.assignees, ...ops], { type: 'job.overdue', title: `${j.jobNumber} is past its production deadline`, link: `/jobs/${j._id}`, job: j._id, dedupeKey: `job-overdue:${j._id}:${dayKey}` });
  }
  const approaching = await Job.find({ stage: { $in: ACTIVE }, productionDeadline: { $gte: now, $lt: tomorrow } }).select('jobNumber assignees').lean();
  for (const j of approaching) {
    await notify(j.assignees, { type: 'job.deadline_soon', title: `${j.jobNumber} is due within 24 hours`, link: `/jobs/${j._id}`, job: j._id, dedupeKey: `job-soon:${j._id}:${dayKey}` });
  }
  const followUps = await Enquiry.find({ status: { $in: ['new', 'quoted', 'following_up'] }, followUpDate: { $lt: tomorrow }, assignedTo: { $ne: null } }).select('reference assignedTo').lean();
  for (const e of followUps) {
    await notify([e.assignedTo], { type: 'enquiry.follow_up', title: `Follow up enquiry ${e.reference} today`, link: `/enquiries/${e._id}`, dedupeKey: `followup:${e._id}:${dayKey}` });
  }
  return { overdueTasks: overdueTasks.length, overdueJobs: overdueJobs.length, approaching: approaching.length, followUps: followUps.length };
}

export function startScheduler(intervalMs = 15 * 60 * 1000) {
  const tick = () => runReminderSweep().catch((e) => logger.error('Reminder sweep failed', { err: e?.stack }));
  setTimeout(tick, 10_000);
  return setInterval(tick, intervalMs);
}
