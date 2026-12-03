export const STAGES = ['confirmed', 'design', 'customer_approval', 'production', 'quality_check', 'delivery', 'completed'] as const;
export type Stage = (typeof STAGES)[number] | 'on_hold' | 'cancelled';

export const STAGE_LABEL: Record<Stage, string> = {
  confirmed: 'Confirmed',
  design: 'Design',
  customer_approval: 'Customer Approval',
  production: 'Production',
  quality_check: 'Quality Check',
  delivery: 'Delivery / Installation',
  completed: 'Completed',
  on_hold: 'On Hold',
  cancelled: 'Cancelled',
};

/** Consistent status colours across the app. */
export const STAGE_STYLE: Record<Stage, string> = {
  confirmed: 'bg-slate-100 text-slate-700 border-slate-200',
  design: 'bg-violet-50 text-violet-700 border-violet-200',
  customer_approval: 'bg-amber-50 text-amber-800 border-amber-200',
  production: 'bg-blue-50 text-blue-700 border-blue-200',
  quality_check: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  delivery: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  on_hold: 'bg-orange-50 text-orange-700 border-orange-200',
  cancelled: 'bg-red-50 text-red-700 border-red-200',
};
export const STAGE_DOT: Record<Stage, string> = {
  confirmed: 'bg-slate-400', design: 'bg-violet-500', customer_approval: 'bg-amber-500', production: 'bg-blue-500',
  quality_check: 'bg-cyan-500', delivery: 'bg-indigo-500', completed: 'bg-emerald-500', on_hold: 'bg-orange-500', cancelled: 'bg-red-500',
};

export const PRIORITY_STYLE: Record<string, string> = {
  low: 'bg-slate-50 text-slate-600 border-slate-200',
  normal: 'bg-sky-50 text-sky-700 border-sky-200',
  high: 'bg-orange-50 text-orange-700 border-orange-200',
  urgent: 'bg-red-50 text-red-700 border-red-200',
};

export const ENQUIRY_STATUS: Record<string, { label: string; style: string }> = {
  new: { label: 'New', style: 'bg-sky-50 text-sky-700 border-sky-200' },
  quoted: { label: 'Quoted', style: 'bg-violet-50 text-violet-700 border-violet-200' },
  following_up: { label: 'Following Up', style: 'bg-amber-50 text-amber-800 border-amber-200' },
  won: { label: 'Won', style: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  lost: { label: 'Lost', style: 'bg-red-50 text-red-700 border-red-200' },
};

export const TASK_STATUS: Record<string, { label: string; style: string }> = {
  not_started: { label: 'Not Started', style: 'bg-slate-100 text-slate-700 border-slate-200' },
  in_progress: { label: 'In Progress', style: 'bg-blue-50 text-blue-700 border-blue-200' },
  blocked: { label: 'Blocked', style: 'bg-red-50 text-red-700 border-red-200' },
  completed: { label: 'Completed', style: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

export const DELIVERY_STATUS: Record<string, { label: string; style: string }> = {
  pending: { label: 'Pending', style: 'bg-slate-100 text-slate-700 border-slate-200' },
  scheduled: { label: 'Scheduled', style: 'bg-sky-50 text-sky-700 border-sky-200' },
  in_transit: { label: 'In Transit', style: 'bg-amber-50 text-amber-800 border-amber-200' },
  delivered: { label: 'Delivered', style: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  installation_completed: { label: 'Installation Completed', style: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

export const PAYMENT_STATUS: Record<string, { label: string; style: string }> = {
  unpaid: { label: 'Unpaid', style: 'bg-red-50 text-red-700 border-red-200' },
  advance_pending: { label: 'Awaiting verification', style: 'bg-amber-50 text-amber-800 border-amber-200' },
  partially_paid: { label: 'Partially paid', style: 'bg-sky-50 text-sky-700 border-sky-200' },
  paid: { label: 'Paid', style: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  credit: { label: 'Credit terms', style: 'bg-violet-50 text-violet-700 border-violet-200' },
  overpaid: { label: 'Overpaid', style: 'bg-orange-50 text-orange-700 border-orange-200' },
};

export const UNITS = ['mm', 'cm', 'in', 'ft', 'm', 'pcs', 'sqft', 'sqm'];
export const SOURCES: Record<string, string> = { walk_in: 'Walk-in', phone: 'Phone', whatsapp: 'WhatsApp', email: 'Email', website: 'Website', referral: 'Referral', social_media: 'Social media', repeat_customer: 'Repeat customer', other: 'Other' };
export const PAYMENT_METHODS: Record<string, string> = { cash: 'Cash', bank_transfer: 'Bank transfer', card: 'Card', cheque: 'Cheque', upi: 'UPI', online: 'Online', other: 'Other' };
export const EXPENSE_CATEGORIES: Record<string, string> = { materials: 'Materials', printing_consumables: 'Printing consumables', transport: 'Transport', installation: 'Installation', outsourcing: 'Outsourcing', utilities: 'Utilities', rent: 'Rent', equipment: 'Equipment', maintenance: 'Maintenance', office: 'Office', other: 'Other' };
export const RESPONSIBILITIES: Record<string, string> = { design: 'Design', production: 'Production', installation: 'Installation', delivery: 'Delivery', support: 'Customer support', coordination: 'Coordination' };
export const ROLE_LABEL: Record<string, string> = { owner: 'Owner / Admin', operations: 'Accounts & Operations', support: 'Customer Support', designer: 'Designer', production: 'Production / Installation' };

/** Permission keys mirrored from the server (server is the authority). */
export const P = {
  DASHBOARD_VIEW: 'dashboard:view', CUSTOMERS_VIEW: 'customers:view', CUSTOMERS_MANAGE: 'customers:manage', CUSTOMERS_IMPORT: 'customers:import',
  ENQUIRIES_VIEW: 'enquiries:view', ENQUIRIES_MANAGE: 'enquiries:manage', ENQUIRIES_CONVERT: 'enquiries:convert', QUOTATIONS_MANAGE: 'quotations:manage', PRODUCTS_MANAGE: 'products:manage',
  JOBS_VIEW_ALL: 'jobs:view_all', JOBS_VIEW_ASSIGNED: 'jobs:view_assigned', JOBS_EDIT: 'jobs:edit', JOBS_ASSIGN: 'jobs:assign', JOBS_STAGE_ANY: 'jobs:stage_any', JOBS_CANCEL: 'jobs:cancel',
  JOBS_IMPORT: 'jobs:import',
  TASKS_MANAGE: 'tasks:manage', TASKS_UPDATE_OWN: 'tasks:update_own', ARTWORK_UPLOAD: 'artwork:upload', ARTWORK_RECORD_APPROVAL: 'artwork:record_approval', OVERRIDE_PRODUCTION: 'override:production',
  PHOTOS_UPLOAD: 'photos:upload', QC_PERFORM: 'qc:perform', HANDOVER_CREATE: 'handover:create', DELIVERY_MANAGE: 'delivery:manage', DELIVERY_UPDATE: 'delivery:update',
  FINANCE_VIEW: 'finance:view', PAYMENTS_RECORD: 'payments:record', PAYMENTS_VERIFY: 'payments:verify', PAYMENTS_ADJUST: 'payments:adjust', CREDIT_TERMS_APPROVE: 'credit_terms:approve', EXPENSES_MANAGE: 'expenses:manage',
  REPORTS_VIEW: 'reports:view', REPORTS_FINANCE: 'reports:finance', DATA_EXPORT: 'data:export', ACTIVITY_VIEW_ALL: 'activity:view_all', STAFF_MANAGE: 'staff:manage', SETTINGS_MANAGE: 'settings:manage',
} as const;
