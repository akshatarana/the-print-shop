import { Schema, model } from 'mongoose';
import { PAYMENT_METHODS } from './common';

export const EXPENSE_CATEGORIES = [
  'materials', 'printing_consumables', 'transport', 'installation', 'outsourcing', 'utilities', 'rent', 'equipment', 'maintenance', 'office', 'other',
] as const;

const expenseSchema = new Schema(
  {
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true, index: true },
    description: { type: String, required: true, maxlength: 1000 },
    amount: { type: Number, required: true, min: 1 }, // minor units
    spentAt: { type: Date, required: true, index: true },
    paidTo: { type: String, maxlength: 160 },
    method: { type: String, enum: PAYMENT_METHODS, default: 'cash' },
    reference: { type: String, maxlength: 120 },
    job: { type: Schema.Types.ObjectId, ref: 'Job' },
    receipt: { type: Schema.Types.ObjectId, ref: 'FileReference' },
    // Expenses are voided, never deleted.
    voided: { type: Boolean, default: false },
    voidReason: String,
    voidedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    voidedAt: Date,
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);
export const Expense = model('Expense', expenseSchema);
