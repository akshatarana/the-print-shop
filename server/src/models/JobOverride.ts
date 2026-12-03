import { Schema, model } from 'mongoose';

/** Documented, authorised bypass of a production gate. Never deleted. */
const jobOverrideSchema = new Schema(
  {
    job: { type: Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
    jobNumber: { type: String, required: true },
    type: { type: String, enum: ['artwork_approval', 'payment'], required: true },
    reason: { type: String, required: true, minlength: 10, maxlength: 2000 },
    authorisedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    revoked: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
export const JobOverride = model('JobOverride', jobOverrideSchema);
