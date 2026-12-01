import { z } from 'zod';
import { ALL_JOB_STAGES, PRIORITIES, UNITS } from '../models/common';
import { money, objectId, optDate, optStr, reqStr } from './common';

export const updateJobSchema = z
  .object({
    spec: z
      .object({
        jobType: reqStr(120),
        description: optStr(4000),
        dimensions: optStr(200),
        unit: z.enum(UNITS).optional().or(z.literal('').transform(() => undefined)),
        quantity: z.coerce.number().min(0).optional(),
        material: optStr(500),
        finishing: optStr(500),
        specialInstructions: optStr(4000),
      })
      .partial(),
    priority: z.enum(PRIORITIES),
    startDate: optDate,
    productionDeadline: optDate,
    deliveryDate: optDate,
    installationRequired: z.boolean(),
    installationDetails: optStr(2000),
    blockers: optStr(2000),
    isBlocked: z.boolean(),
    nextAction: optStr(500),
    invoiceRef: optStr(80),
    paymentDueDate: optDate,
  })
  .partial();

export const stageSchema = z.object({ stage: z.enum(ALL_JOB_STAGES), reason: optStr(1000) });

export const assignmentSchema = z.object({
  userId: objectId,
  responsibility: z.enum(['design', 'production', 'installation', 'delivery', 'support', 'coordination']),
});

export const overrideSchema = z.object({
  type: z.enum(['artwork_approval', 'payment']),
  reason: z.string().trim().min(10, 'Explain the reason (at least 10 characters)').max(2000),
});

export const creditTermsSchema = z.object({
  approved: z.boolean(),
  days: z.coerce.number().int().min(0).max(365).optional(),
  notes: optStr(1000),
});

export const orderValueSchema = z.object({ orderValue: money, reason: reqStr(1000) });

export const jobListQuery = z
  .object({
    q: optStr(100),
    stage: z.union([z.enum(ALL_JOB_STAGES), z.literal('active'), z.literal('')]).optional(),
    priority: z.union([z.enum(PRIORITIES), z.literal('')]).optional(),
    assignee: z.union([objectId, z.literal('')]).optional(),
    customer: z.union([objectId, z.literal('')]).optional(),
    deadline: z.enum(['overdue', 'today', 'week', '']).optional(),
    paymentStatus: z.string().max(40).optional(),
    page: z.coerce.number().optional(),
    limit: z.coerce.number().optional(),
  })
  .passthrough();
