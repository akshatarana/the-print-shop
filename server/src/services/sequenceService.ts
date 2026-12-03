import type { ClientSession } from 'mongoose';
import { Counter } from '../models';

/** Atomically increments a named yearly sequence and returns e.g. "PS-2026-0001". */
export async function nextNumber(prefix: string, session?: ClientSession, date = new Date()) {
  const year = date.getFullYear();
  const counter = await Counter.findOneAndUpdate(
    { _id: `${prefix}:${year}` },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, session },
  );
  return `${prefix}-${year}-${String(counter!.seq).padStart(4, '0')}`;
}
