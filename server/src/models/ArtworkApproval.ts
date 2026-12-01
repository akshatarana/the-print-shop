import { Schema, model } from 'mongoose';

/** The customer's decision on a submitted artwork version, recorded by staff. */
const artworkApprovalSchema = new Schema(
  {
    job: { type: Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
    artworkVersion: { type: Schema.Types.ObjectId, ref: 'ArtworkVersion', required: true },
    decision: { type: String, enum: ['approved', 'rejected'], required: true },
    decisionDate: { type: Date, required: true },
    customerContact: { type: String, maxlength: 160 }, // who approved on the customer side
    channel: { type: String, enum: ['email', 'whatsapp', 'in_person', 'phone', 'other'], default: 'whatsapp' },
    comments: { type: String, maxlength: 4000 }, // revision comments
    evidence: { type: Schema.Types.ObjectId, ref: 'FileReference' },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);
export const ArtworkApproval = model('ArtworkApproval', artworkApprovalSchema);
