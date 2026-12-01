import type { ClientSession, Types } from 'mongoose';
import { Notification, User } from '../models';
import type { RoleKey } from '../config/permissions';

type Id = Types.ObjectId | string;

export interface NotifyInput {
  type: string;
  title: string;
  message?: string;
  link?: string;
  job?: Id;
  task?: Id;
  dedupeKey?: string;
}

/** Create in-app notifications. Duplicate dedupeKeys per user are silently skipped. */
export async function notify(userIds: (Id | null | undefined)[], input: NotifyInput, opts: { exclude?: Id; session?: ClientSession } = {}) {
  const unique = [...new Set(userIds.filter(Boolean).map(String))].filter((id) => id !== (opts.exclude ? String(opts.exclude) : ''));
  if (!unique.length) return;
  const docs = unique.map((user) => ({ user, ...input }));
  try {
    await Notification.insertMany(docs, { ordered: false, session: opts.session });
  } catch (e: any) {
    if (e?.code !== 11000 && !e?.writeErrors?.every((w: any) => w.code === 11000)) throw e;
  }
}

export async function usersWithRoles(roles: RoleKey[]) {
  const users = await User.find({ role: { $in: roles }, active: true }).select('_id').lean();
  return users.map((u) => u._id);
}

export async function notifyRoles(roles: RoleKey[], input: NotifyInput, opts: { exclude?: Id; session?: ClientSession } = {}) {
  await notify(await usersWithRoles(roles), input, opts);
}
