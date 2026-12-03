import type { ClientSession, Types } from 'mongoose';
import { Job, Payment, PaymentAdjustment } from '../models';

export interface JobFinanceSummary {
  orderValue: number;
  additionalCharges: number;
  discounts: number;
  payments: number; // verified, non-reversed receipts + advances
  refunds: number; // verified, non-reversed refunds
  pendingVerification: number; // recorded but not yet verified receipts
  totalDue: number; // orderValue + charges - discounts
  balance: number;
  paymentStatus: 'unpaid' | 'advance_pending' | 'partially_paid' | 'paid' | 'credit' | 'overpaid';
  paymentCleared: boolean;
  advanceVerified: boolean;
  creditTermsApproved: boolean;
}

/**
 * The one place money is calculated (all values in minor units):
 *
 *   Outstanding Balance = Order Value + Additional Charges − Discounts − Payments + Refunds
 *
 * Only VERIFIED, non-reversed payments count. Historical rows are never changed;
 * corrections are PaymentAdjustment rows.
 */
export async function computeJobFinance(jobId: Types.ObjectId | string, session?: ClientSession): Promise<JobFinanceSummary> {
  const job = await Job.findById(jobId).select('orderValue creditTerms').session(session ?? null).lean();
  if (!job) throw new Error('Job not found');
  const [payments, adjustments] = await Promise.all([
    Payment.find({ job: jobId, reversed: false }).session(session ?? null).lean(),
    PaymentAdjustment.find({ job: jobId, type: { $in: ['additional_charge', 'discount'] } }).session(session ?? null).lean(),
  ]);
  const sum = (arr: { amount: number }[]) => arr.reduce((s, x) => s + x.amount, 0);
  const verified = payments.filter((p) => p.verified);
  const receiptsVerified = verified.filter((p) => p.kind !== 'refund');
  const refunds = sum(verified.filter((p) => p.kind === 'refund'));
  const paid = sum(receiptsVerified);
  const pendingVerification = sum(payments.filter((p) => !p.verified && p.kind !== 'refund'));
  const additionalCharges = sum(adjustments.filter((a) => a.type === 'additional_charge'));
  const discounts = sum(adjustments.filter((a) => a.type === 'discount'));
  const orderValue = job.orderValue ?? 0;
  const totalDue = orderValue + additionalCharges - discounts;
  const balance = totalDue - paid + refunds;
  const creditTermsApproved = !!job.creditTerms?.approved;
  const advanceVerified = receiptsVerified.length > 0 && paid - refunds > 0;

  let paymentStatus: JobFinanceSummary['paymentStatus'];
  if (balance < 0) paymentStatus = 'overpaid';
  else if (totalDue > 0 && balance === 0) paymentStatus = 'paid';
  else if (paid - refunds > 0) paymentStatus = 'partially_paid';
  else if (pendingVerification > 0) paymentStatus = 'advance_pending';
  else if (creditTermsApproved) paymentStatus = 'credit';
  else paymentStatus = 'unpaid';

  return {
    orderValue, additionalCharges, discounts, payments: paid, refunds, pendingVerification, totalDue, balance,
    paymentStatus, paymentCleared: advanceVerified || creditTermsApproved, advanceVerified, creditTermsApproved,
  };
}

/** Recomputes and caches balance / status / gate flag on the job. */
export async function refreshJobFinance(jobId: Types.ObjectId | string, session?: ClientSession) {
  const s = await computeJobFinance(jobId, session);
  await Job.updateOne({ _id: jobId }, { $set: { balance: s.balance, paymentStatus: s.paymentStatus, paymentCleared: s.paymentCleared } }, { session });
  return s;
}
