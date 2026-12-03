import { Schema, model } from 'mongoose';

/**
 * Traceable financial corrections:
 *  - additional_charge: increases what the customer owes (amount > 0)
 *  - discount: reduces what the customer owes (amount > 0)
 *  - reversal: voids a specific Payment (that payment then stops counting)
 *  - order_value_change: records a change to the agreed order value (from -> to)
 */
const paymentAdjustmentSchema = new Schema(
  {
    job: { type: Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
    type: { type: String, enum: ['additional_charge', 'discount', 'reversal', 'order_value_change'], required: true },
    amount: { type: Number, default: 0, min: 0 },
    payment: { type: Schema.Types.ObjectId, ref: 'Payment' },
    fromValue: Number,
    toValue: Number,
    reason: { type: String, required: true, minlength: 3, maxlength: 1000 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
export const PaymentAdjustment = model('PaymentAdjustment', paymentAdjustmentSchema);
