import { Schema, model } from 'mongoose';

/** One row per database migration that has been applied (see src/migrations). */
const migrationSchema = new Schema({
  _id: { type: String },
  description: String,
  appliedAt: { type: Date, default: Date.now },
  durationMs: Number,
});
export const Migration = model('Migration', migrationSchema);
