import { z } from 'zod';
import { PAYMENT_METHODS } from '../models/common';
import { EXPENSE_CATEGORIES } from '../models/Expense';
import { optionalObjectId, optStr, positiveMoney, reqDate, reqStr, formBool } from './common';

export const paymentSchema = z.object({
  kind: z.enum(['advance', 'receipt', 'refund']),
  amount: positiveMoney,
  method: z.enum(PAYMENT_METHODS),
  paidAt: reqDate,
  transactionRef: optStr(120),
  notes: optStr(1000),
  verifyNow: formBool.default(false),
});

export const reverseSchema = z.object({ reason: z.string().trim().min(5, 'Explain why this payment is reversed').max(1000) });

export const adjustmentSchema = z.object({
  type: z.enum(['additional_charge', 'discount']),
  amount: positiveMoney,
  reason: reqStr(1000),
});

export const expenseSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  description: reqStr(1000),
  amount: positiveMoney,
  spentAt: reqDate,
  paidTo: optStr(160),
  method: z.enum(PAYMENT_METHODS).default('cash'),
  reference: optStr(120),
  job: optionalObjectId,
});

export const voidSchema = z.object({ reason: z.string().trim().min(5).max(1000) });
