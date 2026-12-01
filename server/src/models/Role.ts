import { Schema, model, InferSchemaType } from 'mongoose';
import { ROLE_KEYS } from '../config/permissions';

const roleSchema = new Schema(
  {
    key: { type: String, enum: ROLE_KEYS, required: true, unique: true },
    name: { type: String, required: true },
    description: String,
    permissions: { type: [String], default: [] },
  },
  { timestamps: true },
);

export type RoleDoc = InferSchemaType<typeof roleSchema>;
export const Role = model('Role', roleSchema);
