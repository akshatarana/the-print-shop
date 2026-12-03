import { Schema, model } from 'mongoose';

/** Atomic sequences for job numbers etc. _id like "job:2026". */
const counterSchema = new Schema({ _id: { type: String, required: true }, seq: { type: Number, default: 0 } });
export const Counter = model('Counter', counterSchema);
