import { Job, JobTask, Enquiry, Role, User, Setting } from '../models';
import { P } from '../config/permissions';
import { toMajor } from '../utils/money';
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
  const overduePayments = await remindOverduePayments(now, dayKey);
  return { overdueTasks: overdueTasks.length, overdueJobs: overdueJobs.length, approaching: approaching.length, followUps: followUps.length, overduePayments };
}

const DAY = 86400000;

/**
 * Overdue payments: a job with an outstanding balance whose payment due date has passed
 * (or, for approved credit terms, whose completion date + credit days has passed).
 * Only people whose role can see money are told, on day 1, 3, 7 and then weekly.
 */
async function remindOverduePayments(now: Date, dayKey: string) {
  const jobs = await Job.find({
    stage: { $ne: 'cancelled' },
    balance: { $gt: 0 },
    $or: [{ paymentDueDate: { $lt: now } }, { paymentDueDate: null, 'creditTerms.approved': true, completedAt: { $ne: null } }],
  })
    .select('jobNumber balance paymentDueDate creditTerms completedAt customer')
    .populate('customer', 'name company')
    .lean();
  const roles = await Role.find({ permissions: P.FINANCE_VIEW }).distinct('key');
  const finance = (await User.find({ role: { $in: roles }, active: true }).select('_id').lean()).map((u) => u._id);
  const currency = ((await Setting.findById('global').lean()) as any)?.currency ?? 'AED';
  let count = 0;
  for (const j of jobs as any[]) {
    const due: Date | null = j.paymentDueDate ?? (j.completedAt && j.creditTerms?.days != null ? new Date(new Date(j.completedAt).getTime() + j.creditTerms.days * DAY) : null);
    if (!due || due >= now) continue;
    count++;
    const daysLate = Math.floor((now.getTime() - due.getTime()) / DAY) + 1;
    if (!(daysLate === 1 || daysLate === 3 || daysLate % 7 === 0)) continue;
    const who = j.customer ? j.customer.company || j.customer.name : 'customer';
    await notify(finance, {
      type: 'payment.overdue',
      title: `Payment overdue on ${j.jobNumber} (${who})`,
      message: `${currency} ${toMajor(j.balance).toLocaleString('en', { minimumFractionDigits: 2 })} outstanding, ${daysLate} day${daysLate === 1 ? '' : 's'} past due`,
      link: `/jobs/${j._id}?tab=payments`,
      job: j._id,
      dedupeKey: `payment-overdue:${j._id}:${dayKey}`,
    });
  }
  return count;
}

export function startScheduler(intervalMs = 15 * 60 * 1000) {
  const tick = () => runReminderSweep().catch((e) => logger.error('Reminder sweep failed', { err: e?.stack }));
  setTimeout(tick, 10_000);
  return setInterval(tick, intervalMs);
}
