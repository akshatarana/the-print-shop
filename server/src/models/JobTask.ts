import { Schema, model } from 'mongoose';
import { PRIORITIES, TASK_STATUSES } from './common';

const jobTaskSchema = new Schema(
  {
    job: { type: Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
    title: { type: String, required: true, maxlength: 200 },
    description: { type: String, maxlength: 4000 },
    assignee: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    startDate: Date,
    deadline: { type: Date, index: true },
    priority: { type: String, enum: PRIORITIES, default: 'normal' },
    status: { type: String, enum: TASK_STATUSES, default: 'not_started', index: true },
    blockerNote: { type: String, maxlength: 2000 },
    completionNotes: { type: String, maxlength: 4000 },
    completedAt: Date,
    attachments: [{ type: Schema.Types.ObjectId, ref: 'FileReference' }],
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    overdueNotifiedAt: Date,
  },
  { timestamps: true },
);
export const JobTask = model('JobTask', jobTaskSchema);
