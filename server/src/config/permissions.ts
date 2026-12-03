/**
 * Role / permission matrix. This is the single source of truth used to seed the
 * Role collection and enforced on every API route by `authorize()`.
 */
export const P = {
  DASHBOARD_VIEW: 'dashboard:view',

  CUSTOMERS_VIEW: 'customers:view',
  CUSTOMERS_MANAGE: 'customers:manage',
  CUSTOMERS_IMPORT: 'customers:import',

  ENQUIRIES_VIEW: 'enquiries:view',
  ENQUIRIES_MANAGE: 'enquiries:manage',
  ENQUIRIES_CONVERT: 'enquiries:convert',
  QUOTATIONS_MANAGE: 'quotations:manage',
  PRODUCTS_MANAGE: 'products:manage',

  JOBS_VIEW_ALL: 'jobs:view_all',
  JOBS_VIEW_ASSIGNED: 'jobs:view_assigned',
  JOBS_EDIT: 'jobs:edit',
  JOBS_ASSIGN: 'jobs:assign',
  JOBS_STAGE_ANY: 'jobs:stage_any',
  JOBS_CANCEL: 'jobs:cancel',
  JOBS_IMPORT: 'jobs:import',

  TASKS_MANAGE: 'tasks:manage',
  TASKS_UPDATE_OWN: 'tasks:update_own',

  ARTWORK_UPLOAD: 'artwork:upload',
  ARTWORK_RECORD_APPROVAL: 'artwork:record_approval',
  OVERRIDE_PRODUCTION: 'override:production',

  PHOTOS_UPLOAD: 'photos:upload',
  QC_PERFORM: 'qc:perform',
  HANDOVER_CREATE: 'handover:create',

  DELIVERY_MANAGE: 'delivery:manage',
  DELIVERY_UPDATE: 'delivery:update',

  FINANCE_VIEW: 'finance:view',
  PAYMENTS_RECORD: 'payments:record',
  PAYMENTS_VERIFY: 'payments:verify',
  PAYMENTS_ADJUST: 'payments:adjust',
  CREDIT_TERMS_APPROVE: 'credit_terms:approve',
  EXPENSES_MANAGE: 'expenses:manage',

  REPORTS_VIEW: 'reports:view',
  REPORTS_FINANCE: 'reports:finance',
  DATA_EXPORT: 'data:export',

  ACTIVITY_VIEW_ALL: 'activity:view_all',
  STAFF_MANAGE: 'staff:manage',
  SETTINGS_MANAGE: 'settings:manage',
} as const;

export type Permission = (typeof P)[keyof typeof P];
export const ALL_PERMISSIONS = Object.values(P) as Permission[];

export const ROLE_KEYS = ['owner', 'operations', 'support', 'designer', 'production'] as const;
export type RoleKey = (typeof ROLE_KEYS)[number];

export const DEFAULT_ROLES: Record<RoleKey, { name: string; description: string; permissions: Permission[] }> = {
  owner: {
    name: 'Owner / Admin',
    description: 'Full system access, staff and settings, overrides, complete activity history.',
    permissions: ALL_PERMISSIONS,
  },
  operations: {
    name: 'Accounts & Operations',
    description: 'Coordinates jobs, assigns staff, verifies payments, records receipts and expenses, manages handovers.',
    permissions: [
      P.DASHBOARD_VIEW,
      P.CUSTOMERS_VIEW, P.CUSTOMERS_MANAGE, P.CUSTOMERS_IMPORT,
      P.ENQUIRIES_VIEW, P.ENQUIRIES_MANAGE, P.ENQUIRIES_CONVERT, P.QUOTATIONS_MANAGE, P.PRODUCTS_MANAGE,
      P.JOBS_VIEW_ALL, P.JOBS_EDIT, P.JOBS_ASSIGN, P.JOBS_STAGE_ANY, P.JOBS_CANCEL, P.JOBS_IMPORT,
      P.TASKS_MANAGE, P.TASKS_UPDATE_OWN,
      P.ARTWORK_UPLOAD, P.ARTWORK_RECORD_APPROVAL,
      P.PHOTOS_UPLOAD, P.QC_PERFORM, P.HANDOVER_CREATE,
      P.DELIVERY_MANAGE, P.DELIVERY_UPDATE,
      P.FINANCE_VIEW, P.PAYMENTS_RECORD, P.PAYMENTS_VERIFY, P.PAYMENTS_ADJUST, P.CREDIT_TERMS_APPROVE, P.EXPENSES_MANAGE,
      P.REPORTS_VIEW, P.REPORTS_FINANCE, P.DATA_EXPORT,
    ],
  },
  support: {
    name: 'Customer Support',
    description: 'Enquiries, quotations, follow-ups, customer communication, converts won enquiries to jobs. No financial records.',
    permissions: [
      P.DASHBOARD_VIEW,
      P.CUSTOMERS_VIEW, P.CUSTOMERS_MANAGE,
      P.ENQUIRIES_VIEW, P.ENQUIRIES_MANAGE, P.ENQUIRIES_CONVERT, P.QUOTATIONS_MANAGE, P.PRODUCTS_MANAGE,
      P.JOBS_VIEW_ALL,
      P.TASKS_UPDATE_OWN,
      P.ARTWORK_RECORD_APPROVAL,
      P.HANDOVER_CREATE,
      P.REPORTS_VIEW, P.DATA_EXPORT,
    ],
  },
  designer: {
    name: 'Designer',
    description: 'Assigned jobs only. Uploads artwork versions and submits them for customer approval. No financial records.',
    permissions: [P.DASHBOARD_VIEW, P.JOBS_VIEW_ASSIGNED, P.TASKS_UPDATE_OWN, P.ARTWORK_UPLOAD, P.HANDOVER_CREATE],
  },
  production: {
    name: 'Production / Installation',
    description: 'Assigned jobs only. Updates production stages, uploads photos, quality checks, delivery progress. No financial records.',
    permissions: [
      P.DASHBOARD_VIEW, P.JOBS_VIEW_ASSIGNED, P.TASKS_UPDATE_OWN,
      P.PHOTOS_UPLOAD, P.QC_PERFORM, P.HANDOVER_CREATE, P.DELIVERY_UPDATE,
    ],
  },
};

/** Plain-language labels for the role editor, grouped the way the business thinks about them. */
export const PERMISSION_INFO: Record<Permission, { group: string; label: string; sensitive?: boolean }> = {
  'dashboard:view': { group: 'General', label: 'See the dashboard' },
  'customers:view': { group: 'Customers & sales', label: 'View customers' },
  'customers:manage': { group: 'Customers & sales', label: 'Add and edit customers' },
  'customers:import': { group: 'Customers & sales', label: 'Import customers from Excel/CSV' },
  'enquiries:view': { group: 'Customers & sales', label: 'View enquiries' },
  'enquiries:manage': { group: 'Customers & sales', label: 'Register and update enquiries' },
  'enquiries:convert': { group: 'Customers & sales', label: 'Convert won enquiries into jobs' },
  'quotations:manage': { group: 'Customers & sales', label: 'Create quotations' },
  'products:manage': { group: 'Customers & sales', label: 'Manage the website product catalogue' },
  'jobs:view_all': { group: 'Jobs', label: 'See all jobs' },
  'jobs:view_assigned': { group: 'Jobs', label: 'See jobs they are assigned to' },
  'jobs:edit': { group: 'Jobs', label: 'Edit job details' },
  'jobs:assign': { group: 'Jobs', label: 'Assign staff to jobs' },
  'jobs:stage_any': { group: 'Jobs', label: 'Move jobs to any stage, hold and resume' },
  'jobs:cancel': { group: 'Jobs', label: 'Cancel jobs' },
  'jobs:import': { group: 'Jobs', label: 'Import jobs from Excel/CSV', sensitive: true },
  'tasks:manage': { group: 'Jobs', label: 'Create and reassign tasks' },
  'tasks:update_own': { group: 'Jobs', label: 'Update their own tasks' },
  'artwork:upload': { group: 'Design & production', label: 'Upload artwork and submit for approval' },
  'artwork:record_approval': { group: 'Design & production', label: 'Record customer artwork approval' },
  'override:production': { group: 'Design & production', label: 'Override production gates (approval / payment)', sensitive: true },
  'photos:upload': { group: 'Design & production', label: 'Upload production photos' },
  'qc:perform': { group: 'Design & production', label: 'Perform quality checks' },
  'handover:create': { group: 'Design & production', label: 'Write shift / job handovers' },
  'delivery:manage': { group: 'Delivery', label: 'Schedule deliveries and installations' },
  'delivery:update': { group: 'Delivery', label: 'Update delivery progress' },
  'finance:view': { group: 'Money', label: 'See prices, payments and balances', sensitive: true },
  'payments:record': { group: 'Money', label: 'Record payments', sensitive: true },
  'payments:verify': { group: 'Money', label: 'Verify payments', sensitive: true },
  'payments:adjust': { group: 'Money', label: 'Change order values, add charges, discounts, reversals', sensitive: true },
  'credit_terms:approve': { group: 'Money', label: 'Approve credit terms', sensitive: true },
  'expenses:manage': { group: 'Money', label: 'Record expenses', sensitive: true },
  'reports:view': { group: 'Reports', label: 'View operational reports' },
  'reports:finance': { group: 'Reports', label: 'View financial reports', sensitive: true },
  'data:export': { group: 'Reports', label: 'Export data to CSV/Excel', sensitive: true },
  'activity:view_all': { group: 'Administration', label: 'See the complete activity history', sensitive: true },
  'staff:manage': { group: 'Administration', label: 'Manage staff accounts and roles', sensitive: true },
  'settings:manage': { group: 'Administration', label: 'Change business settings', sensitive: true },
};
