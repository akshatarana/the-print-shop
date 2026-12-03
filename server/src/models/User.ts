import { Schema, model, InferSchemaType, HydratedDocument } from 'mongoose';
import { ROLE_KEYS } from '../config/permissions';

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLE_KEYS, required: true, index: true },
    title: { type: String, trim: true }, // e.g. "Accounts & Operations"
    active: { type: Boolean, default: true },
    lastLoginAt: Date,
    failedLogins: { type: Number, default: 0, select: false },
    lockedUntil: { type: Date, select: false },
    tokenVersion: { type: Number, default: 0, select: false }, // bump to revoke all sessions
  },
  { timestamps: true },
);

export type UserDoc = HydratedDocument<InferSchemaType<typeof userSchema>>;
export const User = model('User', userSchema);
