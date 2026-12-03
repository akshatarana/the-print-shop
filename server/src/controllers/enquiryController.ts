import type { Request, Response } from 'express';
import mongoose, { Types } from 'mongoose';
import { Customer, Enquiry, Interaction, Job, JobStatusHistory, Quotation } from '../models';
import { ApiError } from '../utils/ApiError';
import { created, ok } from '../utils/response';
import { escapeRegex, getPagination, pageMeta } from '../utils/pagination';
import { logActivity } from '../services/activityService';
import { notify, notifyRoles } from '../services/notificationService';
import { nextNumber } from '../services/sequenceService';
import { saveUpload } from '../services/fileService';
import { refreshJobFinance } from '../services/financeService';
import { env } from '../config/env';

const startOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export async function listEnquiries(req: Request, res: Response) {
  const { page, limit, skip } = getPagination(req);
  const { q, status, assignedTo, followUp } = req.query as Record<string, string | undefined>;
  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;
  if (assignedTo) filter.assignedTo = new Types.ObjectId(assignedTo);
  const today = startOfDay();
  const tomorrow = new Date(today.getTime() + 86400000);
  if (followUp === 'overdue') filter.followUpDate = { $lt: today };
  if (followUp === 'today') filter.followUpDate = { $gte: today, $lt: tomorrow };
  if (followUp === 'week') filter.followUpDate = { $gte: today, $lt: new Date(today.getTime() + 7 * 86400000) };
  if (followUp) filter.status = filter.status ?? { $in: ['new', 'quoted', 'following_up'] };
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    const customers = await Customer.find({ $or: [{ name: rx }, { company: rx }, { phone: rx }] }).select('_id').limit(200).lean();
    filter.$or = [{ reference: rx }, { requirements: rx }, { jobType: rx }, { customer: { $in: customers.map((c) => c._id) } }];
  }
  const [items, total] = await Promise.all([
    Enquiry.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('customer', 'name company phone').populate('assignedTo', 'name').populate('latestQuotation', 'reference').lean(),
    Enquiry.countDocuments(filter),
  ]);
  ok(res, items, pageMeta(total, page, limit));
}

export async function getEnquiry(req: Request, res: Response) {
  const enquiry = await Enquiry.findById(req.params.id).populate('customer').populate('assignedTo', 'name').populate('createdBy', 'name').populate('job', 'jobNumber stage').lean();
  if (!enquiry) throw ApiError.notFound('Enquiry not found');
  const [quotations, interactions] = await Promise.all([
    Quotation.find({ enquiry: enquiry._id }).sort({ createdAt: -1 }).populate('createdBy', 'name').populate('attachment', 'originalName mimeType size').lean(),
    Interaction.find({ enquiry: enquiry._id }).sort({ createdAt: -1 }).populate('by', 'name').lean(),
  ]);
  ok(res, { enquiry, quotations, interactions });
}

export async function createEnquiry(req: Request, res: Response) {
  const { customerId, customer: newCustomer, ...fields } = req.body;
  const session = await mongoose.startSession();
  let enquiry: any;
  try {
    await session.withTransaction(async () => {
      let customer;
      if (customerId) {
        customer = await Customer.findById(customerId).session(session);
        if (!customer) throw ApiError.badRequest('Customer not found');
      } else {
        [customer] = await Customer.create([{ ...newCustomer, source: newCustomer.source ?? fields.source, createdBy: req.user!.id }], { session });
        await logActivity(req, { action: 'customer.created', entityType: 'Customer', entityId: customer._id, summary: `Added customer ${customer.name}` }, session);
      }
      const reference = await nextNumber('ENQ', session);
      [enquiry] = await Enquiry.create(
        [{ ...fields, reference, customer: customer._id, assignedTo: fields.assignedTo ?? req.user!.id, createdBy: req.user!.id, status: 'new' }],
        { session },
      );
      await logActivity(req, { action: 'enquiry.created', entityType: 'Enquiry', entityId: enquiry._id, summary: `Registered enquiry ${reference} from ${customer.name}` }, session);
      if (enquiry.assignedTo && String(enquiry.assignedTo) !== req.user!.id) {
        await notify([enquiry.assignedTo], { type: 'enquiry.assigned', title: `Enquiry ${reference} assigned to you`, link: `/enquiries/${enquiry._id}` }, { session });
      }
    });
  } finally {
    await session.endSession();
  }
  created(res, enquiry);
}

export async function updateEnquiry(req: Request, res: Response) {
  const enquiry = await Enquiry.findById(req.params.id);
  if (!enquiry) throw ApiError.notFound('Enquiry not found');
  if (enquiry.status === 'won') throw ApiError.rule('This enquiry has been converted to a job; edit the job instead');
  const prevAssignee = String(enquiry.assignedTo ?? '');
  Object.assign(enquiry, req.body);
  await enquiry.save();
  await logActivity(req, { action: 'enquiry.updated', entityType: 'Enquiry', entityId: enquiry._id, summary: `Updated enquiry ${enquiry.reference}`, data: { fields: Object.keys(req.body) } });
  if (req.body.assignedTo && String(req.body.assignedTo) !== prevAssignee) {
    await notify([req.body.assignedTo], { type: 'enquiry.assigned', title: `Enquiry ${enquiry.reference} assigned to you`, link: `/enquiries/${enquiry._id}` }, { exclude: req.user!.id });
  }
  ok(res, enquiry);
}

export async function setEnquiryStatus(req: Request, res: Response) {
  const enquiry = await Enquiry.findById(req.params.id);
  if (!enquiry) throw ApiError.notFound('Enquiry not found');
  if (enquiry.status === 'won') throw ApiError.rule('This enquiry has already been converted to a job');
  const from = enquiry.status;
  enquiry.status = req.body.status;
  if (req.body.status === 'lost') enquiry.lostReason = req.body.lostReason;
  await enquiry.save();
  await logActivity(req, { action: 'enquiry.status_changed', entityType: 'Enquiry', entityId: enquiry._id, summary: `Enquiry ${enquiry.reference}: ${from} → ${enquiry.status}${req.body.lostReason ? ` (${req.body.lostReason})` : ''}`, data: { from, to: enquiry.status } });
  ok(res, enquiry);
}

export async function addInteraction(req: Request, res: Response) {
  const enquiry = await Enquiry.findById(req.params.id);
  if (!enquiry) throw ApiError.notFound('Enquiry not found');
  const interaction = await Interaction.create({ customer: enquiry.customer, enquiry: enquiry._id, job: enquiry.job, channel: req.body.channel, summary: req.body.summary, by: req.user!.id });
  if (req.body.nextAction !== undefined) enquiry.nextAction = req.body.nextAction;
  if (req.body.followUpDate !== undefined) enquiry.followUpDate = req.body.followUpDate;
  if (['new', 'quoted'].includes(enquiry.status) && enquiry.latestQuotation) enquiry.status = 'following_up';
  await enquiry.save();
  await logActivity(req, { action: 'enquiry.interaction', entityType: 'Enquiry', entityId: enquiry._id, summary: `Logged ${req.body.channel} with customer on ${enquiry.reference}` });
  created(res, interaction);
}

export async function createQuotation(req: Request, res: Response) {
  const enquiry = await Enquiry.findById(req.params.id);
  if (!enquiry) throw ApiError.notFound('Enquiry not found');
  if (enquiry.status === 'won' || enquiry.status === 'lost') throw ApiError.rule(`Cannot quote a ${enquiry.status} enquiry`);
  const session = await mongoose.startSession();
  let quotation: any;
  try {
    await session.withTransaction(async () => {
      const reference = await nextNumber('Q', session);
      let attachmentId;
      if (req.file) {
        const { original } = await saveUpload(req, req.file, { category: 'quotation', enquiryRef: enquiry.reference, enquiryId: enquiry._id }, session);
        attachmentId = original._id;
      }
      await Quotation.updateMany({ enquiry: enquiry._id, status: { $in: ['draft', 'sent'] } }, { status: 'superseded' }, { session });
      [quotation] = await Quotation.create(
        [{ reference, enquiry: enquiry._id, customer: enquiry.customer, amount: req.body.amount, description: req.body.description, validUntil: req.body.validUntil, attachment: attachmentId, createdBy: req.user!.id, status: 'sent' }],
        { session },
      );
      enquiry.latestQuotation = quotation._id;
      enquiry.quotedAmount = quotation.amount;
      if (enquiry.status === 'new') enquiry.status = 'quoted';
      await enquiry.save({ session });
      await logActivity(req, { action: 'quotation.created', entityType: 'Quotation', entityId: quotation._id, summary: `Created quotation ${reference} for enquiry ${enquiry.reference}` }, session);
    });
  } finally {
    await session.endSession();
  }
  created(res, quotation);
}

/**
 * Converts a confirmed enquiry into a job in ONE transaction: allocates the job number,
 * copies customer + specification, links the accepted quotation, marks the enquiry won,
 * records status history and audit log, and notifies operations.
 */
export async function convertToJob(req: Request, res: Response) {
  const session = await mongoose.startSession();
  let job: any;
  try {
    await session.withTransaction(async () => {
      const enquiry = await Enquiry.findById(req.params.id).session(session);
      if (!enquiry) throw ApiError.notFound('Enquiry not found');
      if (enquiry.status === 'won' || enquiry.job) throw ApiError.conflict('This enquiry has already been converted to a job');
      if (enquiry.status === 'lost') throw ApiError.rule('A lost enquiry cannot be converted');
      const b = req.body;
      const quotationId = b.quotationId ?? enquiry.latestQuotation;
      const quotation = quotationId ? await Quotation.findOne({ _id: quotationId, enquiry: enquiry._id }).session(session) : null;
      if (b.quotationId && !quotation) throw ApiError.badRequest('Quotation does not belong to this enquiry');

      const jobNumber = await nextNumber(env.jobNumberPrefix, session);
      [job] = await Job.create(
        [
          {
            jobNumber,
            customer: enquiry.customer,
            enquiry: enquiry._id,
            quotation: quotation?._id,
            spec: {
              jobType: b.jobType ?? enquiry.jobType,
              description: b.description ?? enquiry.requirements,
              dimensions: b.dimensions ?? enquiry.dimensions,
              unit: b.unit ?? enquiry.unit,
              quantity: b.quantity ?? enquiry.quantity,
              material: b.material ?? enquiry.materials,
              finishing: b.finishing ?? enquiry.finishing,
              specialInstructions: b.specialInstructions,
            },
            priority: b.priority,
            productionDeadline: b.productionDeadline,
            deliveryDate: b.deliveryDate ?? enquiry.requestedDeliveryDate,
            installationRequired: b.installationRequired,
            installationDetails: b.installationDetails,
            orderValue: b.orderValue ?? quotation?.amount ?? enquiry.quotedAmount ?? 0,
            nextAction: 'Assign designer',
            stage: 'confirmed',
            createdBy: req.user!.id,
          },
        ],
        { session },
      );
      if (quotation) {
        quotation.status = 'accepted';
        await quotation.save({ session });
      }
      enquiry.status = 'won';
      enquiry.job = job._id;
      await enquiry.save({ session });
      await JobStatusHistory.create([{ job: job._id, toStage: 'confirmed', changedBy: req.user!.id, reason: `Converted from enquiry ${enquiry.reference}` }], { session });
      await refreshJobFinance(job._id, session);
      await logActivity(req, { action: 'job.created', entityType: 'Job', entityId: job._id, job, summary: `Job ${jobNumber} created from enquiry ${enquiry.reference}${quotation ? ` (quotation ${quotation.reference})` : ''}`, data: { enquiry: enquiry.reference } }, session);
      await logActivity(req, { action: 'enquiry.status_changed', entityType: 'Enquiry', entityId: enquiry._id, summary: `Enquiry ${enquiry.reference} won → ${jobNumber}` }, session);
      await notifyRoles(['operations', 'owner'], { type: 'job.created', title: `New job ${jobNumber} needs assignment`, message: job.spec.jobType, link: `/jobs/${job._id}`, job: job._id }, { exclude: req.user!.id, session });
    });
  } finally {
    await session.endSession();
  }
  created(res, job);
}
