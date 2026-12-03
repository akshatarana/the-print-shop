import { z } from 'zod';
import { ENQUIRY_SOURCES, ENQUIRY_STATUSES, UNITS, PRIORITIES } from '../models/common';
import { money, objectId, optDate, optionalObjectId, optStr, reqStr } from './common';
import { customerSchema } from './customers';

const enquiryFields = {
  source: z.enum(ENQUIRY_SOURCES).optional(),
  jobType: optStr(120),
  requirements: reqStr(4000),
  dimensions: optStr(200),
  unit: z.enum(UNITS).optional().or(z.literal('').transform(() => undefined)),
  quantity: z.coerce.number().min(0).optional(),
  materials: optStr(500),
  finishing: optStr(500),
  requestedDeliveryDate: optDate,
  assignedTo: optionalObjectId,
  nextAction: optStr(500),
  followUpDate: optDate,
  internalNotes: optStr(4000),
};

export const createEnquirySchema = z
  .object({ customerId: optionalObjectId, customer: customerSchema.optional(), ...enquiryFields })
  .refine((v) => v.customerId || v.customer, { message: 'Choose an existing customer or enter new customer details', path: ['customer'] });

export const updateEnquirySchema = z.object({ ...enquiryFields, requirements: reqStr(4000).optional() }).partial();

export const enquiryStatusSchema = z
  .object({ status: z.enum(ENQUIRY_STATUSES), lostReason: optStr(500) })
  .refine((v) => v.status !== 'won', { message: 'Use "Convert to job" to mark an enquiry as won', path: ['status'] })
  .refine((v) => v.status !== 'lost' || !!v.lostReason, { message: 'Give a reason for losing the enquiry', path: ['lostReason'] });

export const interactionSchema = z.object({
  channel: z.enum(['call', 'whatsapp', 'email', 'visit', 'sms', 'other']),
  summary: reqStr(2000),
  nextAction: optStr(500),
  followUpDate: optDate,
});

export const quotationSchema = z.object({
  amount: money,
  description: optStr(4000),
  validUntil: optDate,
});

export const convertSchema = z.object({
  jobType: reqStr(120),
  description: optStr(4000),
  dimensions: optStr(200),
  unit: z.enum(UNITS).optional().or(z.literal('').transform(() => undefined)),
  quantity: z.coerce.number().min(0).optional(),
  material: optStr(500),
  finishing: optStr(500),
  specialInstructions: optStr(4000),
  priority: z.enum(PRIORITIES).default('normal'),
  productionDeadline: optDate,
  deliveryDate: optDate,
  installationRequired: z.boolean().default(false),
  installationDetails: optStr(2000),
  orderValue: money.optional(),
  quotationId: optionalObjectId,
});

export const enquiryListQuery = z
  .object({
    q: optStr(100),
    status: z.enum(ENQUIRY_STATUSES).optional().or(z.literal('').transform(() => undefined)),
    assignedTo: optionalObjectId,
    followUp: z.enum(['overdue', 'today', 'week', '']).optional(),
    page: z.coerce.number().optional(),
    limit: z.coerce.number().optional(),
  })
  .passthrough();

export { objectId };
