import { Schema, model } from 'mongoose';

const artworkVersionSchema = new Schema(
  {
    job: { type: Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
    version: { type: Number, required: true },
    file: { type: Schema.Types.ObjectId, ref: 'FileReference', required: true },
    notes: { type: String, maxlength: 2000 },
    status: { type: String, enum: ['draft', 'submitted', 'approved', 'rejected'], default: 'draft' },
    submittedAt: Date,
    submittedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);
artworkVersionSchema.index({ job: 1, version: 1 }, { unique: true });
export const ArtworkVersion = model('ArtworkVersion', artworkVersionSchema);
