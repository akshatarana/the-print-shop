import { Schema, model } from 'mongoose';

const jobAssignmentSchema = new Schema(
  {
    job: { type: Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    responsibility: { type: String, enum: ['design', 'production', 'installation', 'delivery', 'support', 'coordination'], required: true },
    assignedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    active: { type: Boolean, default: true },
    removedAt: Date,
    removedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
export const JobAssignment = model('JobAssignment', jobAssignmentSchema);
