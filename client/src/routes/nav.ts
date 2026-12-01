import { Activity, BarChart3, Bell, Camera, CheckSquare, ClipboardList, CreditCard, FileCheck2, Inbox, KanbanSquare, LayoutDashboard, Package, Receipt, Settings, Truck, UserCog, Users } from 'lucide-react';
import { P } from '@/utils/constants';

export interface NavItem { to: string; label: string; icon: any; any?: string[]; section?: string }

/** Sidebar modules; each is shown only if the user holds one of `any` permissions (server enforces again). */
export const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, any: [P.DASHBOARD_VIEW], section: 'Overview' },
  { to: '/enquiries', label: 'Enquiries', icon: Inbox, any: [P.ENQUIRIES_VIEW], section: 'Sales' },
  { to: '/customers', label: 'Customers', icon: Users, any: [P.CUSTOMERS_VIEW], section: 'Sales' },
  { to: '/catalogue', label: 'Product Catalogue', icon: Package, any: [P.PRODUCTS_MANAGE], section: 'Sales' },
  { to: '/jobs', label: 'Jobs', icon: ClipboardList, any: [P.JOBS_VIEW_ALL, P.JOBS_VIEW_ASSIGNED], section: 'Operations' },
  { to: '/board', label: 'Workflow Board', icon: KanbanSquare, any: [P.JOBS_VIEW_ALL, P.JOBS_VIEW_ASSIGNED], section: 'Operations' },
  { to: '/tasks', label: 'Tasks & Assignments', icon: CheckSquare, any: [P.TASKS_MANAGE, P.TASKS_UPDATE_OWN], section: 'Operations' },
  { to: '/approvals', label: 'Approvals', icon: FileCheck2, any: [P.ARTWORK_UPLOAD, P.ARTWORK_RECORD_APPROVAL], section: 'Operations' },
  { to: '/photos', label: 'Production Photos', icon: Camera, any: [P.JOBS_VIEW_ALL, P.JOBS_VIEW_ASSIGNED], section: 'Operations' },
  { to: '/deliveries', label: 'Deliveries & Installations', icon: Truck, any: [P.DELIVERY_MANAGE, P.DELIVERY_UPDATE, P.JOBS_VIEW_ALL], section: 'Operations' },
  { to: '/payments', label: 'Payments', icon: CreditCard, any: [P.FINANCE_VIEW], section: 'Accounts' },
  { to: '/expenses', label: 'Expenses', icon: Receipt, any: [P.EXPENSES_MANAGE], section: 'Accounts' },
  { to: '/reports', label: 'Reports', icon: BarChart3, any: [P.REPORTS_VIEW, P.REPORTS_FINANCE], section: 'Accounts' },
  { to: '/notifications', label: 'Notifications', icon: Bell, section: 'System' },
  { to: '/activity', label: 'Activity Log', icon: Activity, any: [P.ACTIVITY_VIEW_ALL], section: 'System' },
  { to: '/staff', label: 'Staff Management', icon: UserCog, any: [P.STAFF_MANAGE], section: 'System' },
  { to: '/settings', label: 'Settings', icon: Settings, section: 'System' },
];
