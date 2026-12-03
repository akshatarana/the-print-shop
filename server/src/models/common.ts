export const JOB_STAGES = [
  'confirmed', 'design', 'customer_approval', 'production', 'quality_check', 'delivery', 'completed',
] as const;
export const JOB_EXTRA_STATUSES = ['on_hold', 'cancelled'] as const;
export const ALL_JOB_STAGES = [...JOB_STAGES, ...JOB_EXTRA_STATUSES] as const;
export type JobStage = (typeof ALL_JOB_STAGES)[number];

export const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export const ENQUIRY_STATUSES = ['new', 'quoted', 'following_up', 'won', 'lost'] as const;
export const TASK_STATUSES = ['not_started', 'in_progress', 'blocked', 'completed'] as const;
export const DELIVERY_STATUSES = ['pending', 'scheduled', 'in_transit', 'delivered', 'installation_completed'] as const;
export const UNITS = ['mm', 'cm', 'in', 'ft', 'm', 'pcs', 'sqft', 'sqm'] as const;
export const ENQUIRY_SOURCES = ['walk_in', 'phone', 'whatsapp', 'email', 'website', 'referral', 'social_media', 'repeat_customer', 'other'] as const;
export const PAYMENT_METHODS = ['cash', 'bank_transfer', 'card', 'cheque', 'upi', 'online', 'other'] as const;
export const FILE_CATEGORIES = [
  'artwork', 'reference', 'approval', 'production', 'quality', 'delivery', 'quotation', 'payment', 'task', 'expense',
] as const;
export type FileCategory = (typeof FILE_CATEGORIES)[number];

/** Drive sub-folder for each file category (client's requested structure). */
export const CATEGORY_FOLDER: Record<FileCategory, string> = {
  artwork: 'Artwork',
  reference: 'References',
  approval: 'Design Approvals',
  production: 'Production',
  quality: 'Quality Check',
  delivery: 'Delivery',
  quotation: 'Quotations',
  payment: 'Payments',
  task: 'Tasks',
  expense: 'Expenses',
};
