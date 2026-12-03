import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { P } from '../config/permissions';
import { authorize, authorizeAny, requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { uploadDocs, uploadImages, uploadSpreadsheet } from '../middleware/upload';
import { asyncHandler as h } from '../utils/asyncHandler';
import { env } from '../config/env';
import { idParam } from '../validators/common';
import * as v from '../validators';
import * as auth from '../controllers/authController';
import * as users from '../controllers/userController';
import * as customers from '../controllers/customerController';
import * as enquiries from '../controllers/enquiryController';
import * as jobs from '../controllers/jobController';
import * as tasks from '../controllers/taskController';
import * as artwork from '../controllers/artworkController';
import * as prod from '../controllers/productionController';
import * as fin from '../controllers/financeController';
import * as reports from '../controllers/reportController';
import * as dash from '../controllers/dashboardController';
import * as misc from '../controllers/miscController';
import * as products from '../controllers/productController';
import * as jobImport from '../controllers/jobImportController';

const r = Router();
const id = validate(idParam, 'params');

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: env.isProd ? 20 : 1000, standardHeaders: 'draft-7', legacyHeaders: false, message: { success: false, error: { code: 'RATE_LIMIT', message: 'Too many sign-in attempts. Try again in 15 minutes.' } } });

// ---- Auth ----
r.post('/auth/login', loginLimiter, validate(v.loginSchema), h(auth.login));
r.post('/auth/logout', requireAuth, h(auth.logout));
r.get('/auth/me', requireAuth, h(auth.me));
r.post('/auth/change-password', requireAuth, validate(v.changePasswordSchema), h(auth.changePassword));

// ---- Public website catalogue (no sign-in) ----
const publicEnquiryLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: env.isTest ? 1000 : 5, standardHeaders: 'draft-7', legacyHeaders: false, message: { success: false, error: { code: 'RATE_LIMIT', message: 'Too many enquiries from this connection. Please call or WhatsApp us instead.' } } });
r.get('/public/products', validate(v.productListQuery, 'query'), h(products.listPublicProducts));
r.get('/public/products/:id/image', id, h(products.publicProductImage));
r.get('/public/products/by-slug/:slug', h(products.getPublicProduct));
r.post('/public/enquiries', publicEnquiryLimiter, validate(v.publicEnquirySchema), h(products.createPublicEnquiry));

// Everything below requires a session.
r.use(requireAuth);

// ---- Product catalogue management ----
r.get('/products', authorize(P.PRODUCTS_MANAGE), validate(v.productListQuery, 'query'), h(products.listProducts));
r.post('/products', authorize(P.PRODUCTS_MANAGE), validate(v.productSchema), h(products.createProduct));
r.get('/products/:id', authorize(P.PRODUCTS_MANAGE), id, h(products.getProduct));
r.patch('/products/:id', authorize(P.PRODUCTS_MANAGE), id, validate(v.productUpdateSchema), h(products.updateProduct));
r.get('/products/:id/image', authorize(P.PRODUCTS_MANAGE), id, h(products.staffProductImage));
r.post('/products/:id/image', authorize(P.PRODUCTS_MANAGE), id, uploadImages.single('image'), h(products.uploadProductImage));

// ---- Staff ----
r.get('/users', h(users.listUsers));
r.post('/users', authorize(P.STAFF_MANAGE), validate(v.createUserSchema), h(users.createUser));
r.patch('/users/:id', authorize(P.STAFF_MANAGE), id, validate(v.updateUserSchema), h(users.updateUser));
r.post('/users/:id/reset-password', authorize(P.STAFF_MANAGE), id, validate(v.resetPasswordSchema), h(users.resetPassword));
r.get('/roles', authorize(P.STAFF_MANAGE), h(users.listRoles));
r.put('/roles/:key/permissions', authorize(P.SETTINGS_MANAGE), validate(v.roleKeyParam, 'params'), validate(v.rolePermissionsSchema), h(users.updateRolePermissions));
r.post('/roles/:key/reset', authorize(P.SETTINGS_MANAGE), validate(v.roleKeyParam, 'params'), h(users.resetRolePermissions));

// ---- Dashboard / search / notifications ----
r.get('/dashboard', authorize(P.DASHBOARD_VIEW), h(dash.dashboard));
r.get('/search', h(misc.search));
r.get('/notifications', h(misc.listNotifications));
r.get('/notifications/unread-count', h(misc.unreadCount));
r.post('/notifications/read-all', h(misc.markAllRead));
r.post('/notifications/:id/read', id, h(misc.markRead));

// ---- Customers ----
r.get('/customers', authorize(P.CUSTOMERS_VIEW), h(customers.listCustomers));
r.get('/customers/import/template', authorize(P.CUSTOMERS_IMPORT), h(customers.importTemplate));
r.post('/customers/import', authorize(P.CUSTOMERS_IMPORT), uploadSpreadsheet.single('file'), h(customers.importCustomers));
r.post('/customers', authorize(P.CUSTOMERS_MANAGE), validate(v.customerSchema), h(customers.createCustomer));
r.get('/customers/:id', authorize(P.CUSTOMERS_VIEW), id, h(customers.getCustomer));
r.patch('/customers/:id', authorize(P.CUSTOMERS_MANAGE), id, validate(v.customerUpdateSchema), h(customers.updateCustomer));
r.get('/customers/:id/statement', authorize(P.FINANCE_VIEW), id, h(fin.customerStatement));

// ---- Enquiries & quotations ----
r.get('/enquiries', authorize(P.ENQUIRIES_VIEW), validate(v.enquiryListQuery, 'query'), h(enquiries.listEnquiries));
r.post('/enquiries', authorize(P.ENQUIRIES_MANAGE), validate(v.createEnquirySchema), h(enquiries.createEnquiry));
r.get('/enquiries/:id', authorize(P.ENQUIRIES_VIEW), id, h(enquiries.getEnquiry));
r.patch('/enquiries/:id', authorize(P.ENQUIRIES_MANAGE), id, validate(v.updateEnquirySchema), h(enquiries.updateEnquiry));
r.post('/enquiries/:id/status', authorize(P.ENQUIRIES_MANAGE), id, validate(v.enquiryStatusSchema), h(enquiries.setEnquiryStatus));
r.post('/enquiries/:id/interactions', authorize(P.ENQUIRIES_MANAGE), id, validate(v.interactionSchema), h(enquiries.addInteraction));
r.post('/enquiries/:id/quotations', authorize(P.QUOTATIONS_MANAGE), id, uploadDocs.single('attachment'), validate(v.quotationSchema), h(enquiries.createQuotation));
r.post('/enquiries/:id/convert', authorize(P.ENQUIRIES_CONVERT), id, validate(v.convertSchema), h(enquiries.convertToJob));

// ---- Jobs ----
const viewJobs = authorizeAny(P.JOBS_VIEW_ALL, P.JOBS_VIEW_ASSIGNED);
r.get('/jobs/import/template', authorize(P.JOBS_IMPORT), h(jobImport.jobImportTemplate));
r.post('/jobs/import', authorize(P.JOBS_IMPORT), uploadSpreadsheet.single('file'), h(jobImport.importJobs));
r.get('/jobs', viewJobs, validate(v.jobListQuery, 'query'), h(jobs.listJobs));
r.get('/jobs/board', viewJobs, h(jobs.board));
r.get('/jobs/:id', viewJobs, id, h(jobs.getJob));
r.patch('/jobs/:id', authorize(P.JOBS_EDIT), id, validate(v.updateJobSchema), h(jobs.updateJob));
r.post('/jobs/:id/stage', viewJobs, id, validate(v.stageSchema), h(jobs.moveStage));
r.get('/jobs/:id/history', viewJobs, id, h(jobs.statusHistory));
r.get('/jobs/:id/activity', viewJobs, id, h(jobs.jobActivity));
r.post('/jobs/:id/assignments', authorize(P.JOBS_ASSIGN), id, validate(v.assignmentSchema), h(jobs.addAssignment));
r.delete('/jobs/:id/assignments/:assignmentId', authorize(P.JOBS_ASSIGN), id, h(jobs.removeAssignment));
r.post('/jobs/:id/overrides', authorize(P.OVERRIDE_PRODUCTION), id, validate(v.overrideSchema), h(jobs.createOverride));
r.post('/jobs/:id/credit-terms', authorize(P.CREDIT_TERMS_APPROVE), id, validate(v.creditTermsSchema), h(jobs.setCreditTerms));
r.post('/jobs/:id/order-value', authorize(P.PAYMENTS_ADJUST), id, validate(v.orderValueSchema), h(jobs.changeOrderValue));
r.post('/jobs/:id/references', viewJobs, id, uploadDocs.array('files', 10), h(jobs.uploadReferences));
r.get('/jobs/:id/delivery', viewJobs, id, h(jobs.getDeliveryForJob));

// ---- Tasks ----
r.get('/tasks', authorizeAny(P.TASKS_MANAGE, P.TASKS_UPDATE_OWN), h(tasks.listTasks));
r.post('/jobs/:id/tasks', authorize(P.TASKS_MANAGE), id, validate(v.createTaskSchema), h(tasks.createTask));
r.patch('/tasks/:id', authorizeAny(P.TASKS_MANAGE, P.TASKS_UPDATE_OWN), id, validate(v.updateTaskSchema), h(tasks.updateTask));
r.post('/tasks/:id/attachments', authorizeAny(P.TASKS_MANAGE, P.TASKS_UPDATE_OWN), id, uploadDocs.array('files', 5), h(tasks.uploadTaskAttachment));

// ---- Artwork & approvals ----
r.get('/approvals', viewJobs, h(artwork.pendingApprovals));
r.get('/jobs/:id/artwork', viewJobs, id, h(artwork.listArtwork));
r.post('/jobs/:id/artwork', authorize(P.ARTWORK_UPLOAD), id, uploadDocs.single('file'), h(artwork.uploadArtwork));
r.post('/artwork/:id/submit', authorize(P.ARTWORK_UPLOAD), id, h(artwork.submitArtwork));
r.post('/artwork/:id/decision', authorize(P.ARTWORK_RECORD_APPROVAL), id, uploadDocs.single('evidence'), validate(v.artworkDecisionSchema), h(artwork.recordDecision));

// ---- Production photos ----
r.get('/photos', viewJobs, h(prod.listPhotos));
r.post('/jobs/:id/photos', authorize(P.PHOTOS_UPLOAD), id, uploadImages.array('photos', 10), validate(v.photoMetaSchema), h(prod.uploadPhotos));

// ---- Quality checks ----
r.get('/jobs/:id/qc', viewJobs, id, h(prod.getQc));
r.post('/jobs/:id/qc', authorize(P.QC_PERFORM), id, validate(v.qcSchema), h(prod.submitQc));

// ---- Handovers ----
r.get('/handovers', h(prod.listHandovers));
r.post('/jobs/:id/handovers', authorize(P.HANDOVER_CREATE), id, validate(v.handoverSchema), h(prod.createHandover));
r.post('/handovers/:id/acknowledge', id, h(prod.acknowledgeHandover));

// ---- Deliveries ----
r.get('/deliveries', authorizeAny(P.DELIVERY_MANAGE, P.DELIVERY_UPDATE, P.JOBS_VIEW_ALL), h(prod.listDeliveries));
r.put('/jobs/:id/delivery', authorize(P.DELIVERY_MANAGE), id, validate(v.deliveryUpsertSchema), h(prod.upsertDelivery));
r.post('/deliveries/:id/status', authorizeAny(P.DELIVERY_MANAGE, P.DELIVERY_UPDATE), id, validate(v.deliveryStatusSchema), h(prod.updateDeliveryStatus));

// ---- Payments & expenses (finance only) ----
r.get('/payments', authorize(P.FINANCE_VIEW), h(fin.listPayments));
r.get('/payments/outstanding', authorize(P.FINANCE_VIEW), h(fin.outstanding));
r.get('/jobs/:id/finance', authorize(P.FINANCE_VIEW), id, h(fin.jobFinance));
r.post('/jobs/:id/payments', authorize(P.PAYMENTS_RECORD), id, uploadDocs.single('evidence'), validate(v.paymentSchema), h(fin.recordPayment));
r.post('/payments/:id/verify', authorize(P.PAYMENTS_VERIFY), id, h(fin.verifyPayment));
r.post('/payments/:id/reverse', authorize(P.PAYMENTS_ADJUST), id, validate(v.reverseSchema), h(fin.reversePayment));
r.post('/jobs/:id/adjustments', authorize(P.PAYMENTS_ADJUST), id, validate(v.adjustmentSchema), h(fin.addAdjustment));
r.get('/expenses', authorize(P.EXPENSES_MANAGE), h(fin.listExpenses));
r.post('/expenses', authorize(P.EXPENSES_MANAGE), uploadDocs.single('receipt'), validate(v.expenseSchema), h(fin.createExpense));
r.post('/expenses/:id/void', authorize(P.EXPENSES_MANAGE), id, validate(v.voidSchema), h(fin.voidExpense));

// ---- Reports ----
r.get('/reports', authorizeAny(P.REPORTS_VIEW, P.REPORTS_FINANCE), h(reports.listReports));
r.get('/reports/:key', authorizeAny(P.REPORTS_VIEW, P.REPORTS_FINANCE), h(reports.runReport));

// ---- Activity / settings ----
r.get('/activity', authorize(P.ACTIVITY_VIEW_ALL), h(misc.listActivity));
r.get('/settings', h(misc.getSettings));
r.put('/settings', authorize(P.SETTINGS_MANAGE), validate(v.settingsSchema), h(misc.updateSettings));
r.get('/settings/checklists', h(misc.listChecklists));
r.put('/settings/checklists', authorize(P.SETTINGS_MANAGE), validate(v.checklistSchema), h(misc.upsertChecklist));

// ---- Files ----
r.get('/files/:id', h(misc.downloadFile));

export default r;
