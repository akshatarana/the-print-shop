import { Schema, model } from 'mongoose';

/** A logged customer communication (call, WhatsApp, visit...). */
const interactionSchema = new Schema(
  {
    customer: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    enquiry: { type: Schema.Types.ObjectId, ref: 'Enquiry', index: true },
    job: { type: Schema.Types.ObjectId, ref: 'Job', index: true },
    channel: { type: String, enum: ['call', 'whatsapp', 'email', 'visit', 'sms', 'other'], default: 'call' },
    summary: { type: String, required: true, maxlength: 2000 },
    by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);
export const Interaction = model('Interaction', interactionSchema);
