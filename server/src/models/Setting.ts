import { Schema, model } from 'mongoose';

/** Single document of business settings (owner-only). */
const settingSchema = new Schema(
  {
    _id: { type: String, default: 'global' },
    businessName: { type: String, default: 'The Print Shop' },
    currency: { type: String, default: 'AED' },
    jobTypes: { type: [String], default: [] },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
export const Setting = model('Setting', settingSchema);
