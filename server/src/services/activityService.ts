import type { Request } from 'express';
import type { ClientSession, Types } from 'mongoose';
import { ActivityLog } from '../models';

export interface ActivityInput {
  action: string;
  entityType: string;
  entityId?: Types.ObjectId | string;
  job?: { _id: Types.ObjectId | string; jobNumber?: string } | null;
  summary: string;
  data?: Record<string, unknown>;
  sensitive?: boolean;
}

export async function logActivity(req: Request | { user?: Express.AuthUser; ip?: string } | null, input: ActivityInput, session?: ClientSession) {
  const actor = req?.user;
  await ActivityLog.create(
    [
      {
        actor: actor?.id,
        actorName: actor?.name ?? 'System',
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        job: input.job?._id,
        jobNumber: input.job?.jobNumber,
        summary: input.summary,
        data: input.data,
        sensitive: !!input.sensitive,
        ip: req && 'ip' in req ? req.ip : undefined,
      },
    ],
    { session },
  );
}
