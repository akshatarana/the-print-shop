import type { Request, Response } from 'express';
import ExcelJS from 'exceljs';
import { Enquiry, Expense, Job, JobTask, Payment, User } from '../models';
import { ApiError } from '../utils/ApiError';
import { ok } from '../utils/response';
import { can } from '../middleware/auth';
import { P } from '../config/permissions';
import { STAGE_LABEL } from '../services/workflowService';
import { logActivity } from '../services/activityService';
import { JOB_STAGES } from '../models/common';

type Col = { key: string; label: string; type?: 'money' | 'date' | 'number' | 'text' };
interface Report { title: string; finance?: boolean; build: (req: Request) => Promise<{ columns: Col[]; rows: Record<string, unknown>[] }> }

const ACTIVE = ['confirmed', 'design', 'customer_approval', 'production', 'quality_check', 'delivery', 'on_hold'];
const range = (req: Request, field: string) => {
  const r: Record<string, Date> = {};
  if (typeof req.query.from === 'string' && req.query.from) r.$gte = new Date(req.query.from);
  if (typeof req.query.to === 'string' && req.query.to) r.$lte = new Date(req.query.to + 'T23:59:59');
  return Object.keys(r).length ? { [field]: r } : {};
};

const REPORTS: Record<string, Report> = {
  'jobs-by-stage': {
    title: 'Jobs by stage',
    async build() {
      const agg = await Job.aggregate([{ $group: { _id: '$stage', count: { $sum: 1 } } }]);
      const map = new Map(agg.map((a) => [a._id, a.count]));
      return { columns: [{ key: 'stage', label: 'Stage' }, { key: 'count', label: 'Jobs', type: 'number' }], rows: [...JOB_STAGES, 'on_hold', 'cancelled'].map((s) => ({ stage: STAGE_LABEL[s as keyof typeof STAGE_LABEL], count: map.get(s) ?? 0 })) };
    },
  },
  'jobs-by-employee': {
    title: 'Active jobs by employee',
    async build() {
      const agg = await Job.aggregate([{ $match: { stage: { $in: ACTIVE } } }, { $unwind: '$assignees' }, { $group: { _id: '$assignees', count: { $sum: 1 }, jobs: { $push: '$jobNumber' } } }]);
      const users = await User.find({ _id: { $in: agg.map((a) => a._id) } }).select('name role').lean();
      const u = new Map(users.map((x) => [String(x._id), x]));
      return { columns: [{ key: 'employee', label: 'Employee' }, { key: 'role', label: 'Role' }, { key: 'count', label: 'Active jobs', type: 'number' }, { key: 'jobs', label: 'Job numbers' }], rows: agg.map((a) => ({ employee: u.get(String(a._id))?.name ?? '?', role: u.get(String(a._id))?.role, count: a.count, jobs: a.jobs.join(', ') })).sort((a, b) => b.count - a.count) };
    },
  },
  'completed-jobs': {
    title: 'Completed jobs',
    async build(req) {
      const jobs = await Job.find({ stage: 'completed', ...range(req, 'completedAt') }).populate('customer', 'name company').sort({ completedAt: -1 }).lean();
      const fin = can(req, P.FINANCE_VIEW);
      return {
        columns: [{ key: 'jobNumber', label: 'Job' }, { key: 'customer', label: 'Customer' }, { key: 'jobType', label: 'Job type' }, { key: 'completedAt', label: 'Completed', type: 'date' }, { key: 'deadline', label: 'Deadline', type: 'date' }, ...(fin ? [{ key: 'orderValue', label: 'Order value', type: 'money' as const }] : [])],
        rows: jobs.map((j: any) => ({ jobNumber: j.jobNumber, customer: j.customer?.company || j.customer?.name, jobType: j.spec.jobType, completedAt: j.completedAt, deadline: j.productionDeadline, ...(fin ? { orderValue: j.orderValue } : {}) })),
      };
    },
  },
  'overdue-jobs': {
    title: 'Overdue jobs',
    async build() {
      const now = new Date();
      const jobs = await Job.find({ stage: { $in: ACTIVE }, $or: [{ productionDeadline: { $lt: now } }, { deliveryDate: { $lt: now } }] }).populate('customer', 'name company').populate('assignees', 'name').lean();
      return {
        columns: [{ key: 'jobNumber', label: 'Job' }, { key: 'customer', label: 'Customer' }, { key: 'stage', label: 'Stage' }, { key: 'productionDeadline', label: 'Production deadline', type: 'date' }, { key: 'deliveryDate', label: 'Delivery date', type: 'date' }, { key: 'daysLate', label: 'Days late', type: 'number' }, { key: 'assignees', label: 'Assigned' }],
        rows: jobs.map((j: any) => ({ jobNumber: j.jobNumber, customer: j.customer?.company || j.customer?.name, stage: STAGE_LABEL[j.stage as keyof typeof STAGE_LABEL], productionDeadline: j.productionDeadline, deliveryDate: j.deliveryDate, daysLate: Math.floor((+now - +(j.productionDeadline ?? j.deliveryDate)) / 86400000), assignees: j.assignees.map((a: any) => a.name).join(', ') })),
      };
    },
  },
  'delayed-production': {
    title: 'Delayed production',
    async build() {
      const now = new Date();
      const jobs = await Job.find({ stage: { $in: ['confirmed', 'design', 'customer_approval', 'production', 'on_hold'] }, productionDeadline: { $lt: now } }).populate('customer', 'name company').lean();
      return {
        columns: [{ key: 'jobNumber', label: 'Job' }, { key: 'customer', label: 'Customer' }, { key: 'stage', label: 'Stuck in' }, { key: 'productionDeadline', label: 'Deadline', type: 'date' }, { key: 'blockers', label: 'Blockers' }],
        rows: jobs.map((j: any) => ({ jobNumber: j.jobNumber, customer: j.customer?.company || j.customer?.name, stage: STAGE_LABEL[j.stage as keyof typeof STAGE_LABEL], productionDeadline: j.productionDeadline, blockers: j.blockers ?? '' })),
      };
    },
  },
  'employee-workload': {
    title: 'Employee workload (open tasks)',
    async build() {
      const now = new Date();
      const agg = await JobTask.aggregate([
        { $match: { status: { $ne: 'completed' }, assignee: { $ne: null } } },
        { $group: { _id: '$assignee', open: { $sum: 1 }, blocked: { $sum: { $cond: [{ $eq: ['$status', 'blocked'] }, 1, 0] } }, overdue: { $sum: { $cond: [{ $lt: ['$deadline', now] }, 1, 0] } } } },
      ]);
      const users = await User.find({ active: true }).select('name role').lean();
      const m = new Map(agg.map((a) => [String(a._id), a]));
      const jobs = await Job.aggregate([{ $match: { stage: { $in: ACTIVE } } }, { $unwind: '$assignees' }, { $group: { _id: '$assignees', count: { $sum: 1 } } }]);
      const jm = new Map(jobs.map((j) => [String(j._id), j.count]));
      return {
        columns: [{ key: 'employee', label: 'Employee' }, { key: 'role', label: 'Role' }, { key: 'jobs', label: 'Active jobs', type: 'number' }, { key: 'open', label: 'Open tasks', type: 'number' }, { key: 'overdue', label: 'Overdue tasks', type: 'number' }, { key: 'blocked', label: 'Blocked tasks', type: 'number' }],
        rows: users.map((u) => ({ employee: u.name, role: u.role, jobs: jm.get(String(u._id)) ?? 0, open: m.get(String(u._id))?.open ?? 0, overdue: m.get(String(u._id))?.overdue ?? 0, blocked: m.get(String(u._id))?.blocked ?? 0 })),
      };
    },
  },
  enquiries: {
    title: 'Enquiries (won / lost)',
    async build(req) {
      const items = await Enquiry.find(range(req, 'createdAt')).populate('customer', 'name company').populate('assignedTo', 'name').populate('job', 'jobNumber').sort({ createdAt: -1 }).lean();
      return {
        columns: [{ key: 'reference', label: 'Reference' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'customer', label: 'Customer' }, { key: 'jobType', label: 'Job type' }, { key: 'status', label: 'Status' }, { key: 'assignedTo', label: 'Handled by' }, { key: 'job', label: 'Job' }, { key: 'lostReason', label: 'Lost reason' }],
        rows: items.map((e: any) => ({ reference: e.reference, date: e.createdAt, customer: e.customer?.company || e.customer?.name, jobType: e.jobType, status: e.status, assignedTo: e.assignedTo?.name, job: e.job?.jobNumber ?? '', lostReason: e.lostReason ?? '' })),
      };
    },
  },
  'customer-balances': {
    title: 'Customer balances',
    finance: true,
    async build() {
      const agg = await Job.aggregate([
        { $match: { stage: { $ne: 'cancelled' } } },
        { $group: { _id: '$customer', jobs: { $sum: 1 }, orderValue: { $sum: '$orderValue' }, balance: { $sum: '$balance' } } },
        { $match: { balance: { $ne: 0 } } },
        { $lookup: { from: 'customers', localField: '_id', foreignField: '_id', as: 'c' } },
        { $sort: { balance: -1 } },
      ]);
      return {
        columns: [{ key: 'customer', label: 'Customer' }, { key: 'phone', label: 'Phone' }, { key: 'jobs', label: 'Jobs', type: 'number' }, { key: 'orderValue', label: 'Order value', type: 'money' }, { key: 'balance', label: 'Outstanding', type: 'money' }],
        rows: agg.map((a) => ({ customer: a.c[0]?.company || a.c[0]?.name, phone: a.c[0]?.phone, jobs: a.jobs, orderValue: a.orderValue, balance: a.balance })),
      };
    },
  },
  'payment-history': {
    title: 'Payment history',
    finance: true,
    async build(req) {
      const items = await Payment.find(range(req, 'paidAt')).populate('job', 'jobNumber').populate('customer', 'name company').populate('recordedBy', 'name').populate('verifiedBy', 'name').sort({ paidAt: -1 }).lean();
      return {
        columns: [{ key: 'date', label: 'Date', type: 'date' }, { key: 'job', label: 'Job' }, { key: 'customer', label: 'Customer' }, { key: 'kind', label: 'Type' }, { key: 'method', label: 'Method' }, { key: 'ref', label: 'Transaction ref' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'status', label: 'Status' }, { key: 'recordedBy', label: 'Recorded by' }, { key: 'verifiedBy', label: 'Verified by' }],
        rows: items.map((p: any) => ({ date: p.paidAt, job: p.job?.jobNumber, customer: p.customer?.company || p.customer?.name, kind: p.kind, method: p.method, ref: p.transactionRef ?? '', amount: p.kind === 'refund' ? -p.amount : p.amount, status: p.reversed ? 'reversed' : p.verified ? 'verified' : 'pending', recordedBy: p.recordedBy?.name, verifiedBy: p.verifiedBy?.name ?? '' })),
      };
    },
  },
  expenses: {
    title: 'Expenses',
    finance: true,
    async build(req) {
      const items = await Expense.find({ voided: false, ...range(req, 'spentAt') }).populate('job', 'jobNumber').populate('recordedBy', 'name').sort({ spentAt: -1 }).lean();
      return {
        columns: [{ key: 'date', label: 'Date', type: 'date' }, { key: 'category', label: 'Category' }, { key: 'description', label: 'Description' }, { key: 'paidTo', label: 'Paid to' }, { key: 'method', label: 'Method' }, { key: 'job', label: 'Job' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'recordedBy', label: 'Recorded by' }],
        rows: items.map((e: any) => ({ date: e.spentAt, category: e.category, description: e.description, paidTo: e.paidTo ?? '', method: e.method, job: e.job?.jobNumber ?? '', amount: e.amount, recordedBy: e.recordedBy?.name })),
      };
    },
  },
};

function allowed(req: Request, r: Report) {
  return r.finance ? can(req, P.REPORTS_FINANCE) : can(req, P.REPORTS_VIEW);
}

export async function listReports(req: Request, res: Response) {
  ok(res, Object.entries(REPORTS).filter(([, r]) => allowed(req, r)).map(([key, r]) => ({ key, title: r.title, finance: !!r.finance })));
}

export async function runReport(req: Request, res: Response) {
  const key = String(req.params.key);
  const report = REPORTS[key];
  if (!report || !allowed(req, report)) throw ApiError.notFound('Report not found');
  const data = await report.build(req);
  const format = req.query.format;
  if (format !== 'csv' && format !== 'xlsx') return ok(res, { key, title: report.title, ...data });

  if (!can(req, P.DATA_EXPORT)) throw ApiError.forbidden('You cannot export data');
  await logActivity(req, { action: 'report.exported', entityType: 'Report', summary: `Exported report "${report.title}" as ${format.toUpperCase()}`, sensitive: !!report.finance });
  const cell = (c: Col, v: unknown) => (v == null ? '' : c.type === 'money' ? Number(v) / 100 : c.type === 'date' ? new Date(v as string) : v);
  const filename = `${key}-${new Date().toISOString().slice(0, 10)}`;
  if (format === 'csv') {
    const esc = (v: unknown) => {
      let s = v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // spreadsheet formula-injection guard
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [data.columns.map((c) => esc(c.label)).join(','), ...data.rows.map((r) => data.columns.map((c) => esc(cell(c, r[c.key]))).join(','))];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}.csv"`);
    return res.send('﻿' + lines.join('\n'));
  }
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(report.title.slice(0, 31));
  ws.columns = data.columns.map((c) => ({ header: c.label, key: c.key, width: Math.max(12, c.label.length + 4), style: c.type === 'money' ? { numFmt: '#,##0.00' } : c.type === 'date' ? { numFmt: 'yyyy-mm-dd' } : {} }));
  ws.getRow(1).font = { bold: true };
  for (const r of data.rows) ws.addRow(Object.fromEntries(data.columns.map((c) => {
    const v = cell(c, r[c.key]);
    return [c.key, typeof v === 'string' && /^[=+\-@]/.test(v) ? `'${v}` : v];
  })));
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
}
