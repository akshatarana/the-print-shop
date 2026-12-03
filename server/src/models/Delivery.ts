import { Schema, model } from 'mongoose';
import { DELIVERY_STATUSES } from './common';

const deliverySchema = new Schema(
  {
    job: { type: Schema.Types.ObjectId, ref: 'Job', required: true, unique: true },
    jobNumber: { type: String, required: true },
    customer: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    address: { type: String, required: true, maxlength: 500 },
    scheduledDate: { type: Date, index: true },
    team: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    installationRequired: { type: Boolean, default: false },
    installationRequirements: { type: String, maxlength: 2000 },
    status: { type: String, enum: DELIVERY_STATUSES, default: 'pending', index: true },
    notes: { type: String, maxlength: 4000 },
    completionPhotos: [{ type: Schema.Types.ObjectId, ref: 'ProductionPhoto' }],
    customerConfirmation: {
      confirmed: { type: Boolean, default: false },
      name: String,
      confirmedAt: Date,
      notes: String,
    },
    completedAt: Date,
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
export const Delivery = model('Delivery', deliverySchema);
