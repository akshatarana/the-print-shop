import { z } from 'zod';
import { DELIVERY_STATUSES, ALL_JOB_STAGES } from '../models/common';
import { objectId, optDate, optStr, reqDate, reqStr } from './common';

export const artworkDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  decisionDate: reqDate,
  customerContact: optStr(160),
  channel: z.enum(['email', 'whatsapp', 'in_person', 'phone', 'other']),
  comments: optStr(4000),
});

export const photoMetaSchema = z.object({
  stage: z.enum(ALL_JOB_STAGES).optional(),
  caption: optStr(1000),
});

export const qcSchema = z.object({
  items: z.array(z.object({ label: reqStr(200), required: z.boolean().optional(), checked: z.boolean(), note: optStr(500) })).min(1),
  notes: optStr(2000),
  photoIds: z.array(objectId).optional(),
});

export const handoverSchema = z.object({
  toUser: objectId,
  workCompleted: reqStr(4000),
  pendingWork: optStr(4000),
  issues: optStr(4000),
  nextAction: optStr(1000),
});

export const deliveryUpsertSchema = z.object({
  address: reqStr(500),
  scheduledDate: optDate,
  team: z.array(objectId).default([]),
  installationRequired: z.boolean().default(false),
  installationRequirements: optStr(2000),
  notes: optStr(4000),
});

export const deliveryStatusSchema = z.object({
  status: z.enum(DELIVERY_STATUSES),
  notes: optStr(4000),
  customerConfirmation: z
    .object({ confirmed: z.boolean(), name: optStr(160), notes: optStr(1000) })
    .optional(),
});
