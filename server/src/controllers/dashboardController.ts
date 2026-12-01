import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { ActivityLog, ArtworkVersion, Delivery, Enquiry, Handover, Job, JobTask, Payment, User } from '../models';
import { ok } from '../utils/response';
import { can } from '../middleware/auth';
import { P } from '../config/permissions';
import { jobVisibilityFilter } from '../services/jobAccess';

const ACTIVE = ['confirmed', 'design', 'customer_approval', 'production', 'quality_check', 'delivery', 'on_hold'];
const day = 86400000;

/** Role-shaped dashboard: every widget is computed only from data the user may see. */
export async function dashboard(req: Request, res: Response) {
  const role = req.user!.role;
  const me = new Types.ObjectId(req.user!.id);
  const today = new Date(new Date().setHours(0, 0, 0, 0));
  const tomorrow = new Date(+today + day);
  const week = new Date(+today + 7 * day);
  const vis = jobVisibilityFilter(req);
  const jobSel = 'jobNumber customer spec.jobType stage priority productionDeadline deliveryDate isBlocked';
  const pop = { path: 'customer', select: 'name company' };
  const w: Record<string, unknown> = { role };

  if (can(req, P.JOBS_VIEW_ALL) && (role === 'owner' || role === 'operations')) {
    const [byStage, active, dueToday, overdue, blocked, pendingApprovals, awaitingAssignment, awaitingPayment, approaching, upcomingDeliveries, followUps] = await Promise.all([
      Job.aggregate([{ $match: { stage: { $in: ACTIVE } } }, { $group: { _id: '$stage', count: { $sum: 1 } } }]),
      Job.countDocuments({ stage: { $in: ACTIVE } }),
      Job.find({ stage: { $in: ACTIVE }, productionDeadline: { $gte: today, $lt: tomorrow } }).select(jobSel).populate(pop).lean(),
      Job.find({ stage: { $in: ACTIVE }, productionDeadline: { $lt: today } }).select(jobSel).populate(pop).sort({ productionDeadline: 1 }).limit(20).lean(),
      Job.find({ stage: { $in: ACTIVE }, isBlocked: true }).select(jobSel + ' blockers').populate(pop).lean(),
      ArtworkVersion.countDocuments({ status: 'submitted' }),
      Job.find({ stage: 'confirmed', assignees: { $size: 0 } }).select(jobSel).populate(pop).lean(),
      Job.find({ stage: { $in: ['confirmed', 'design', 'customer_approval'] }, paymentCleared: false }).select(jobSel).populate(pop).lean(),
      Job.find({ stage: { $in: ACTIVE }, productionDeadline: { $gte: today, $lt: new Date(+today + 3 * day) } }).select(jobSel).populate(pop).sort({ productionDeadline: 1 }).lean(),
      Delivery.find({ status: { $in: ['pending', 'scheduled', 'in_transit'] }, scheduledDate: { $lt: week } }).populate('customer', 'name company').populate('team', 'name').sort({ scheduledDate: 1 }).limit(15).lean(),
      Enquiry.countDocuments({ status: { $in: ['new', 'quoted', 'following_up'] }, followUpDate: { $lt: tomorrow } }),
    ]);
    Object.assign(w, {
      activeJobs: active,
      jobsByStage: byStage.map((b) => ({ stage: b._id, count: b.count })),
      dueToday, overdue, blocked, pendingApprovals, awaitingAssignment, awaitingPayment, approaching, upcomingDeliveries, pendingFollowUps: followUps,
    });
    if (can(req, P.FINANCE_VIEW)) {
      const [out, unverified] = await Promise.all([
        Job.aggregate([{ $match: { stage: { $ne: 'cancelled' }, balance: { $gt: 0 } } }, { $group: { _id: null, total: { $sum: '$balance' }, count: { $sum: 1 } } }]),
        Payment.countDocuments({ verified: false, reversed: false }),
      ]);
      w.outstanding = { total: out[0]?.total ?? 0, jobs: out[0]?.count ?? 0 };
      w.paymentsAwaitingVerification = unverified;
    }
    const workload = await Job.aggregate([{ $match: { stage: { $in: ACTIVE } } }, { $unwind: '$assignees' }, { $group: { _id: '$assignees', count: { $sum: 1 } } }]);
    const users = await User.find({ _id: { $in: workload.map((x) => x._id) } }).select('name role').lean();
    const um = new Map(users.map((u) => [String(u._id), u]));
    w.workload = workload.map((x) => ({ name: um.get(String(x._id))?.name, role: um.get(String(x._id))?.role, jobs: x.count })).sort((a, b) => b.jobs - a.jobs);
    const actFilter: Record<string, unknown> = can(req, P.FINANCE_VIEW) ? {} : { sensitive: { $ne: true } };
    w.recentActivity = await ActivityLog.find(actFilter).sort({ createdAt: -1 }).limit(12).lean();
    w.productionDelays = (overdue as any[]).filter((j) => ['confirmed', 'design', 'customer_approval', 'production'].includes(j.stage));
  }

  if (role === 'support') {
    const [newEnq, quotedAwaiting, followToday, won, lost] = await Promise.all([
      Enquiry.find({ status: 'new' }).populate('customer', 'name company phone').sort({ createdAt: -1 }).limit(15).lean(),
      Enquiry.find({ status: { $in: ['quoted', 'following_up'] } }).populate('customer', 'name company phone').sort({ followUpDate: 1 }).limit(15).lean(),
      Enquiry.find({ status: { $in: ['new', 'quoted', 'following_up'] }, followUpDate: { $lt: tomorrow } }).populate('customer', 'name company phone').sort({ followUpDate: 1 }).lean(),
      Enquiry.countDocuments({ status: 'won', updatedAt: { $gte: new Date(+today - 30 * day) } }),
      Enquiry.countDocuments({ status: 'lost', updatedAt: { $gte: new Date(+today - 30 * day) } }),
    ]);
    const pendingApprovals = await ArtworkVersion.find({ status: 'submitted' }).populate({ path: 'job', select: 'jobNumber customer', populate: pop }).limit(15).lean();
    Object.assign(w, { newEnquiries: newEnq, quotationsAwaiting: quotedAwaiting, followUpsDue: followToday, won30: won, lost30: lost, pendingApprovals });
  }

  if (role === 'designer') {
    const jobs = await Job.find({ ...vis, stage: { $in: ['confirmed', 'design', 'customer_approval'] } }).select(jobSel).populate(pop).sort({ productionDeadline: 1 }).lean();
    const ids = jobs.map((j) => j._id);
    const [awaiting, rejected] = await Promise.all([
      ArtworkVersion.find({ job: { $in: ids }, status: 'submitted' }).populate('job', 'jobNumber').lean(),
      ArtworkVersion.find({ job: { $in: ids }, status: 'rejected' }).populate('job', 'jobNumber stage').lean(),
    ]);
    Object.assign(w, {
      assignedDesignJobs: jobs,
      pendingRevisions: rejected.filter((r: any) => r.job?.stage === 'design'),
      awaitingCustomer: awaiting,
      upcomingDeadlines: jobs.filter((j) => j.productionDeadline && j.productionDeadline < week),
    });
  }

  if (role === 'production') {
    const [jobs, deliveries] = await Promise.all([
      Job.find({ ...vis, stage: { $in: ['customer_approval', 'production', 'quality_check', 'delivery', 'on_hold'] } }).select(jobSel + ' paymentCleared approvedArtwork').populate(pop).sort({ productionDeadline: 1 }).lean(),
      Delivery.find({ team: me, status: { $in: ['pending', 'scheduled', 'in_transit'] } }).populate('customer', 'name company phone').populate('job', 'jobNumber').sort({ scheduledDate: 1 }).lean(),
    ]);
    Object.assign(w, {
      assignedJobs: jobs,
      inProgress: jobs.filter((j) => j.stage === 'production'),
      pendingQc: jobs.filter((j) => j.stage === 'quality_check'),
      upcomingInstallations: deliveries,
      blockedTasks: await JobTask.find({ assignee: me, status: 'blocked' }).populate('job', 'jobNumber').lean(),
    });
  }

  // Common to everyone
  const [myTasks, handovers] = await Promise.all([
    JobTask.find({ assignee: me, status: { $ne: 'completed' } }).populate('job', 'jobNumber').sort({ deadline: 1 }).limit(10).lean(),
    Handover.find({ toUser: me, acknowledgedAt: null }).populate('fromUser', 'name').limit(10).lean(),
  ]);
  w.myTasks = myTasks;
  w.pendingHandovers = handovers;
  ok(res, w);
}
