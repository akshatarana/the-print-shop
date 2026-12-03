import { Schema, model } from 'mongoose';
import { ALL_JOB_STAGES, PRIORITIES, UNITS } from './common';

const specSchema = new Schema(
  {
    jobType: { type: String, required: true, trim: true },
    description: { type: String, maxlength: 4000 },
    dimensions: { type: String, maxlength: 200 },
    unit: { type: String, enum: UNITS },
    quantity: { type: Number, min: 0 },
    material: { type: String, maxlength: 500 },
    finishing: { type: String, maxlength: 500 },
    specialInstructions: { type: String, maxlength: 4000 },
  },
  { _id: false },
);

const jobSchema = new Schema(
  {
    jobNumber: { type: String, required: true, unique: true }, // PS-2026-0001
    customer: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    enquiry: { type: Schema.Types.ObjectId, ref: 'Enquiry' },
    quotation: { type: Schema.Types.ObjectId, ref: 'Quotation' },
    spec: { type: specSchema, required: true },
    stage: { type: String, enum: ALL_JOB_STAGES, default: 'confirmed', index: true },
    stageBeforeHold: { type: String, enum: ALL_JOB_STAGES },
    priority: { type: String, enum: PRIORITIES, default: 'normal', index: true },
    startDate: Date,
    productionDeadline: { type: Date, index: true },
    deliveryDate: { type: Date, index: true },
    installationRequired: { type: Boolean, default: false },
    installationDetails: { type: String, maxlength: 2000 },
    blockers: { type: String, maxlength: 2000 },
    isBlocked: { type: Boolean, default: false, index: true },
    nextAction: { type: String, maxlength: 500 },

    /** Denormalised list of everyone assigned (assignments, tasks, delivery team) for fast access checks. */
    assignees: [{ type: Schema.Types.ObjectId, ref: 'User', index: true }],

    approvedArtwork: { type: Schema.Types.ObjectId, ref: 'ArtworkVersion' },
    artworkApprovedAt: Date,

    // ---- Financial (stripped from responses for roles without finance:view) ----
    orderValue: { type: Number, default: 0, min: 0 }, // minor units
    invoiceRef: { type: String, maxlength: 80 },
    legacyRef: { type: String, maxlength: 80, index: true, sparse: true },
    paymentDueDate: Date,
    creditTerms: {
      approved: { type: Boolean, default: false },
      days: Number,
      notes: String,
      approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      approvedAt: Date,
    },
    // Cached results of the finance service; recomputed on every financial change.
    balance: { type: Number, default: 0 },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'advance_pending', 'partially_paid', 'paid', 'credit', 'overpaid'],
      default: 'unpaid',
      index: true,
    },
    // Non-sensitive gate flag visible to every role that can see the job.
    paymentCleared: { type: Boolean, default: false },

    completedAt: Date,
    cancelledAt: Date,
    cancelReason: String,
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
jobSchema.index({ stage: 1, productionDeadline: 1 });
export const Job = model('Job', jobSchema);
