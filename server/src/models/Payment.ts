import { Schema, model } from 'mongoose';
import { PAYMENT_METHODS } from './common';

/**
 * Money received from (receipt/advance) or returned to (refund) a customer.
 * Never deleted or edited after creation except verification fields; corrections
 * are made with a PaymentAdjustment of type "reversal".
 */
const paymentSchema = new Schema(
  {
    job: { type: Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
    customer: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    kind: { type: String, enum: ['advance', 'receipt', 'refund'], required: true },
    amount: { type: Number, required: true, min: 1 }, // minor units, always positive
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    paidAt: { type: Date, required: true },
    transactionRef: { type: String, maxlength: 120 },
    notes: { type: String, maxlength: 1000 },
    evidence: { type: Schema.Types.ObjectId, ref: 'FileReference' },
    verified: { type: Boolean, default: false, index: true },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: Date,
    reversed: { type: Boolean, default: false },
    reversal: { type: Schema.Types.ObjectId, ref: 'PaymentAdjustment' },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);
export const Payment = model('Payment', paymentSchema);
