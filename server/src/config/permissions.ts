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
      P.JOBS_VIEW_ALL, P.JOBS_EDIT, P.JOBS_ASSIGN, P.JOBS_STAGE_ANY, P.JOBS_CANCEL,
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
