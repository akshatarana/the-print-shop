import { Schema, model } from 'mongoose';

const qcItemSchema = new Schema(
  { label: { type: String, required: true }, required: Boolean, checked: { type: Boolean, default: false }, note: String },
  { _id: false },
);

const qualityCheckSchema = new Schema(
  {
    job: { type: Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
    checklist: { type: Schema.Types.ObjectId, ref: 'JobChecklist' },
    items: { type: [qcItemSchema], default: [] },
    result: { type: String, enum: ['passed', 'failed'], required: true },
    notes: { type: String, maxlength: 2000 },
    photos: [{ type: Schema.Types.ObjectId, ref: 'ProductionPhoto' }],
    checkedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);
export const QualityCheck = model('QualityCheck', qualityCheckSchema);
