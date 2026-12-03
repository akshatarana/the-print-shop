import { Schema, model } from 'mongoose';

const notificationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, required: true },
    title: { type: String, required: true, maxlength: 200 },
    message: { type: String, maxlength: 1000 },
    link: String, // client route e.g. /jobs/<id>
    job: { type: Schema.Types.ObjectId, ref: 'Job' },
    task: { type: Schema.Types.ObjectId, ref: 'JobTask' },
    read: { type: Boolean, default: false, index: true },
    readAt: Date,
    dedupeKey: { type: String }, // prevents repeat reminders (e.g. overdue:task:<id>)
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
notificationSchema.index({ user: 1, read: 1, createdAt: -1 });
notificationSchema.index({ user: 1, dedupeKey: 1 }, { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } });
export const Notification = model('Notification', notificationSchema);
