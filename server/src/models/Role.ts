import { Schema, model, InferSchemaType } from 'mongoose';
import { ROLE_KEYS } from '../config/permissions';

const roleSchema = new Schema(
  {
    key: { type: String, enum: ROLE_KEYS, required: true, unique: true },
    name: { type: String, required: true },
    description: String,
    permissions: { type: [String], default: [] },
    /** Set when the owner edits this role in the app; startup sync then leaves its permissions alone. */
    customized: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export type RoleDoc = InferSchemaType<typeof roleSchema>;
export const Role = model('Role', roleSchema);
