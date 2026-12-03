import type { Request, Response } from 'express';
import mongoose, { Types } from 'mongoose';
import { Customer, Expense, Job, Payment, PaymentAdjustment } from '../models';
import { ApiError } from '../utils/ApiError';
import { created, ok } from '../utils/response';
import { getPagination, pageMeta } from '../utils/pagination';
import { can } from '../middleware/auth';
import { P } from '../config/permissions';
import { loadJobForUser } from '../services/jobAccess';
import { computeJobFinance, refreshJobFinance } from '../services/financeService';
import { logActivity } from '../services/activityService';
import { notifyRoles } from '../services/notificationService';
import { saveUpload } from '../services/fileService';

const fmt = (minor: number) => (minor / 100).toFixed(2);

export async function jobFinance(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  const [summary, payments, adjustments] = await Promise.all([
    computeJobFinance(job._id),
    Payment.find({ job: job._id }).sort({ paidAt: 1, createdAt: 1 }).populate('recordedBy', 'name').populate('verifiedBy', 'name').populate('evidence', 'originalName').lean(),
    PaymentAdjustment.find({ job: job._id }).sort({ createdAt: 1 }).populate('createdBy', 'name').lean(),
  ]);
  ok(res, { summary, payments, adjustments, creditTerms: job.creditTerms, invoiceRef: job.invoiceRef, paymentDueDate: job.paymentDueDate });
}

export async function recordPayment(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  if (job.stage === 'cancelled' && req.body.kind !== 'refund') throw ApiError.rule('Only refunds can be recorded on a cancelled job');
  if (req.body.verifyNow && !can(req, P.PAYMENTS_VERIFY)) throw ApiError.forbidden('You cannot verify payments');
  if (req.body.kind === 'refund') {
    const s = await computeJobFinance(job._id);
    if (req.body.amount > s.payments - s.refunds) throw ApiError.rule('Refund exceeds the verified amount paid');
  }
  const session = await mongoose.startSession();
  let payment: any;
  try {
    await session.withTransaction(async () => {
      let evidence;
      if (req.file) evidence = (await saveUpload(req, req.file, { category: 'payment', job, sensitive: true }, session)).original._id;
      const { verifyNow, ...data } = req.body;
      [payment] = await Payment.create(
        [{ ...data, job: job._id, customer: job.customer, evidence, recordedBy: req.user!.id, ...(verifyNow ? { verified: true, verifiedBy: req.user!.id, verifiedAt: new Date() } : {}) }],
        { session },
      );
      const s = await refreshJobFinance(job._id, session);
      await logActivity(req, { action: 'payment.recorded', entityType: 'Payment', entityId: payment._id, job, summary: `${req.body.kind} of ${fmt(req.body.amount)} recorded on ${job.jobNumber} (${req.body.method}${req.body.transactionRef ? `, ref ${req.body.transactionRef}` : ''})${verifyNow ? ' and verified' : ''}. Balance ${fmt(s.balance)}`, data: { amount: req.body.amount, kind: req.body.kind, balance: s.balance }, sensitive: true }, session);
    });
  } finally {
    await session.endSession();
  }
  if (!payment.verified) {
    await notifyRoles(['operations', 'owner'], { type: 'payment.verification_required', title: `Payment on ${job.jobNumber} needs verification`, message: `${req.body.kind} ${fmt(req.body.amount)}`, link: `/jobs/${job._id}?tab=payments`, job: job._id }, { exclude: req.user!.id });
  }
  created(res, payment);
}

export async function verifyPayment(req: Request, res: Response) {
  const session = await mongoose.startSession();
  let payment: any;
  try {
    await session.withTransaction(async () => {
      payment = await Payment.findById(req.params.id).session(session);
      if (!payment) throw ApiError.notFound('Payment not found');
      if (payment.verified) throw ApiError.rule('Payment is already verified');
      if (payment.reversed) throw ApiError.rule('A reversed payment cannot be verified');
      const job = await Job.findById(payment.job).session(session);
      payment.verified = true;
      payment.verifiedBy = req.user!.id;
      payment.verifiedAt = new Date();
      await payment.save({ session });
      const s = await refreshJobFinance(payment.job, session);
      await logActivity(req, { action: 'payment.verified', entityType: 'Payment', entityId: payment._id, job, summary: `Verified ${payment.kind} of ${fmt(payment.amount)} on ${job!.jobNumber}. Balance ${fmt(s.balance)}`, sensitive: true }, session);
    });
  } finally {
    await session.endSession();
  }
  ok(res, payment);
}

/** Financial corrections never delete: a reversal entry voids the payment with a reason. */
export async function reversePayment(req: Request, res: Response) {
  const session = await mongoose.startSession();
  let adj: any;
  try {
    await session.withTransaction(async () => {
      const payment = await Payment.findById(req.params.id).session(session);
      if (!payment) throw ApiError.notFound('Payment not found');
      if (payment.reversed) throw ApiError.rule('Payment is already reversed');
      const job = await Job.findById(payment.job).session(session);
      [adj] = await PaymentAdjustment.create([{ job: payment.job, type: 'reversal', amount: payment.amount, payment: payment._id, reason: req.body.reason, createdBy: req.user!.id }], { session });
      payment.reversed = true;
      payment.reversal = adj._id;
      await payment.save({ session });
      const s = await refreshJobFinance(payment.job, session);
      await logActivity(req, { action: 'payment.reversed', entityType: 'Payment', entityId: payment._id, job, summary: `REVERSED ${payment.kind} of ${fmt(payment.amount)} on ${job!.jobNumber}: ${req.body.reason}. Balance ${fmt(s.balance)}`, data: { reason: req.body.reason }, sensitive: true }, session);
    });
  } finally {
    await session.endSession();
  }
  created(res, adj);
}

export async function addAdjustment(req: Request, res: Response) {
  const job = await loadJobForUser(req, String(req.params.id));
  const session = await mongoose.startSession();
  let adj: any;
  try {
    await session.withTransaction(async () => {
      [adj] = await PaymentAdjustment.create([{ ...req.body, job: job._id, createdBy: req.user!.id }], { session });
      const s = await refreshJobFinance(job._id, session);
      await logActivity(req, { action: 'finance.adjustment', entityType: 'PaymentAdjustment', entityId: adj._id, job, summary: `${req.body.type === 'discount' ? 'Discount' : 'Additional charge'} of ${fmt(req.body.amount)} on ${job.jobNumber}: ${req.body.reason}. Balance ${fmt(s.balance)}`, sensitive: true }, session);
    });
  } finally {
    await session.endSession();
  }
  created(res, adj);
}

export async function listPayments(req: Request, res: Response) {
  const { page, limit, skip } = getPagination(req, 50);
  const filter: Record<string, any> = {};
  if (req.query.unverified === 'true') Object.assign(filter, { verified: false, reversed: false });
  if (typeof req.query.customer === 'string' && req.query.customer) filter.customer = new Types.ObjectId(req.query.customer);
  if (typeof req.query.from === 'string' && req.query.from) filter.paidAt = { ...(filter.paidAt ?? {}), $gte: new Date(req.query.from) };
  if (typeof req.query.to === 'string' && req.query.to) filter.paidAt = { ...(filter.paidAt ?? {}), $lte: new Date(req.query.to + 'T23:59:59') };
  const [items, total] = await Promise.all([
    Payment.find(filter).sort({ paidAt: -1 }).skip(skip).limit(limit).populate('job', 'jobNumber').populate('customer', 'name company').populate('recordedBy', 'name').populate('verifiedBy', 'name').lean(),
    Payment.countDocuments(filter),
  ]);
  ok(res, items, pageMeta(total, page, limit));
}

export async function outstanding(req: Request, res: Response) {
  const filter: Record<string, any> = { stage: { $ne: 'cancelled' }, balance: { $gt: 0 } };
  if (req.query.overdue === 'true') filter.paymentDueDate = { $lt: new Date() };
  const jobs = await Job.find(filter).select('jobNumber customer orderValue balance paymentStatus paymentDueDate stage creditTerms').populate('customer', 'name company phone').sort({ paymentDueDate: 1 }).lean();
  ok(res, jobs);
}

/** Customer statement: every job with its charges and verified payments, running balance. */
export async function customerStatement(req: Request, res: Response) {
  const customer = await Customer.findById(req.params.id).lean();
  if (!customer) throw ApiError.notFound('Customer not found');
  const jobs = await Job.find({ customer: customer._id, stage: { $ne: 'cancelled' } }).sort({ createdAt: 1 }).lean();
  const lines: { date: Date; jobNumber: string; description: string; debit: number; credit: number; balance: number }[] = [];
  for (const job of jobs) {
    const [payments, adjustments] = await Promise.all([
      Payment.find({ job: job._id, verified: true, reversed: false }).lean(),
      PaymentAdjustment.find({ job: job._id, type: { $in: ['additional_charge', 'discount'] } }).lean(),
    ]);
    lines.push({ date: job.createdAt as Date, jobNumber: job.jobNumber, description: `Order – ${job.spec.jobType}`, debit: job.orderValue ?? 0, credit: 0, balance: 0 });
    for (const a of adjustments) lines.push({ date: a.createdAt as Date, jobNumber: job.jobNumber, description: `${a.type === 'discount' ? 'Discount' : 'Additional charge'} – ${a.reason}`, debit: a.type === 'additional_charge' ? a.amount : 0, credit: a.type === 'discount' ? a.amount : 0, balance: 0 });
    for (const p of payments) lines.push({ date: p.paidAt, jobNumber: job.jobNumber, description: `${p.kind === 'refund' ? 'Refund' : 'Payment'} (${p.method}${p.transactionRef ? ` ${p.transactionRef}` : ''})`, debit: p.kind === 'refund' ? p.amount : 0, credit: p.kind === 'refund' ? 0 : p.amount, balance: 0 });
  }
  lines.sort((a, b) => +new Date(a.date) - +new Date(b.date));
  let bal = 0;
  for (const l of lines) l.balance = bal += l.debit - l.credit;
  await logActivity(req, { action: 'finance.statement_viewed', entityType: 'Customer', entityId: customer._id, summary: `Viewed statement for ${customer.name}`, sensitive: true });
  ok(res, { customer, lines, balance: bal });
}

// ---------------- Expenses ----------------

export async function listExpenses(req: Request, res: Response) {
  const { page, limit, skip } = getPagination(req, 50);
  const filter: Record<string, any> = {};
  if (typeof req.query.category === 'string' && req.query.category) filter.category = req.query.category;
  if (req.query.includeVoided !== 'true') filter.voided = false;
  if (typeof req.query.from === 'string' && req.query.from) filter.spentAt = { ...(filter.spentAt ?? {}), $gte: new Date(req.query.from) };
  if (typeof req.query.to === 'string' && req.query.to) filter.spentAt = { ...(filter.spentAt ?? {}), $lte: new Date(req.query.to + 'T23:59:59') };
  const [items, total, sum] = await Promise.all([
    Expense.find(filter).sort({ spentAt: -1 }).skip(skip).limit(limit).populate('job', 'jobNumber').populate('recordedBy', 'name').lean(),
    Expense.countDocuments(filter),
    Expense.aggregate([{ $match: filter }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
  ]);
  ok(res, items, { ...pageMeta(total, page, limit), totalAmount: sum[0]?.total ?? 0 });
}

export async function createExpense(req: Request, res: Response) {
  let receipt;
  if (req.file) receipt = (await saveUpload(req, req.file, { category: 'expense', sensitive: true })).original._id;
  const e = await Expense.create({ ...req.body, receipt, recordedBy: req.user!.id });
  await logActivity(req, { action: 'expense.recorded', entityType: 'Expense', entityId: e._id, summary: `Expense ${fmt(e.amount)} (${e.category}) – ${e.description}`, sensitive: true });
  created(res, e);
}

export async function voidExpense(req: Request, res: Response) {
  const e = await Expense.findById(req.params.id);
  if (!e) throw ApiError.notFound('Expense not found');
  if (e.voided) throw ApiError.rule('Expense is already voided');
  Object.assign(e, { voided: true, voidReason: req.body.reason, voidedBy: req.user!.id, voidedAt: new Date() });
  await e.save();
  await logActivity(req, { action: 'expense.voided', entityType: 'Expense', entityId: e._id, summary: `VOIDED expense ${fmt(e.amount)} (${e.category}): ${req.body.reason}`, sensitive: true });
  ok(res, e);
}
