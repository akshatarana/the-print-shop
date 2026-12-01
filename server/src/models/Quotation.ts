import { Schema, model } from 'mongoose';

const quotationSchema = new Schema(
  {
    reference: { type: String, required: true, unique: true }, // Q-2026-0001
    enquiry: { type: Schema.Types.ObjectId, ref: 'Enquiry', required: true, index: true },
    customer: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    description: { type: String, maxlength: 4000 },
    amount: { type: Number, required: true, min: 0 }, // minor units
    validUntil: Date,
    status: { type: String, enum: ['draft', 'sent', 'accepted', 'rejected', 'superseded'], default: 'sent' },
    attachment: { type: Schema.Types.ObjectId, ref: 'FileReference' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
export const Quotation = model('Quotation', quotationSchema);
