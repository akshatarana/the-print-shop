import { Schema, model } from 'mongoose';
import { ENQUIRY_SOURCES } from './common';

const customerSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    company: { type: String, trim: true, maxlength: 160 },
    phone: { type: String, required: true, trim: true, maxlength: 40 },
    email: { type: String, trim: true, lowercase: true, maxlength: 160 },
    address: { type: String, trim: true, maxlength: 500 },
    source: { type: String, enum: ENQUIRY_SOURCES, default: 'other' },
    notes: { type: String, maxlength: 2000 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    archived: { type: Boolean, default: false },
  },
  { timestamps: true },
);
customerSchema.index({ name: 'text', company: 'text', phone: 'text', email: 'text' });
customerSchema.index({ phone: 1 });
export const Customer = model('Customer', customerSchema);
