import { Schema, model } from 'mongoose';

/**
 * Checklist template per job type (e.g. "Acrylic LED Signage" quality checklist).
 * Items are a small bounded list, so they are embedded (the "ChecklistItems").
 */
const checklistItemSchema = new Schema({
  label: { type: String, required: true, maxlength: 200 },
  required: { type: Boolean, default: true },
});

const jobChecklistSchema = new Schema(
  {
    jobType: { type: String, required: true, trim: true },
    kind: { type: String, enum: ['quality', 'production'], default: 'quality' },
    items: { type: [checklistItemSchema], default: [] },
    active: { type: Boolean, default: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
jobChecklistSchema.index({ jobType: 1, kind: 1 }, { unique: true });
export const JobChecklist = model('JobChecklist', jobChecklistSchema);
