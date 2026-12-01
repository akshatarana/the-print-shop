import { Schema, model } from 'mongoose';
import { ENQUIRY_STATUSES, ENQUIRY_SOURCES, UNITS } from './common';

const enquirySchema = new Schema(
  {
    reference: { type: String, required: true, unique: true }, // ENQ-2026-0001
    customer: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    source: { type: String, enum: ENQUIRY_SOURCES, default: 'other' },
    jobType: { type: String, trim: true },
    requirements: { type: String, required: true, maxlength: 4000 },
    dimensions: { type: String, maxlength: 200 },
    unit: { type: String, enum: UNITS },
    quantity: { type: Number, min: 0 },
    materials: { type: String, maxlength: 500 },
    finishing: { type: String, maxlength: 500 },
    requestedDeliveryDate: Date,
    quotedAmount: { type: Number, min: 0 }, // minor units, mirrors latest quotation
    latestQuotation: { type: Schema.Types.ObjectId, ref: 'Quotation' },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    nextAction: { type: String, maxlength: 500 },
    followUpDate: { type: Date, index: true },
    internalNotes: { type: String, maxlength: 4000 },
    status: { type: String, enum: ENQUIRY_STATUSES, default: 'new', index: true },
    lostReason: String,
    job: { type: Schema.Types.ObjectId, ref: 'Job' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
export const Enquiry = model('Enquiry', enquirySchema);
