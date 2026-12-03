# Architecture

## Overview

```
Browser (React 19 + Vite, TanStack Query)
   │  same-origin HTTPS, httpOnly session cookie, X-Requested-With header
   ▼
Express API (TypeScript)  ── routes → validators (zod) → controllers → services → Mongoose models
   │                         middleware: helmet, rate limit, CSRF guard, auth, authorize(permission)
   ├── MongoDB (replica set; transactions for job numbers, conversions and stage changes)
   └── StorageProvider ── local private disk  |  Google Drive (business account, OAuth refresh token)
```

In production one Node process serves the API under `/api` and the built React app for every other path.

## Key rules, all enforced on the server

- **Permissions.** Each route declares the permission it needs (`authorize(P.X)`). Roles are stored in the `roles` collection, seeded from `server/src/config/permissions.ts`. The owner can change any role except Owner under **Staff → Role permissions**; the change applies on the next request, is written to the audit log, and marks the role `customized` so startup no longer resets it. **Reset to default** restores the built-in set. The Owner role always has every permission.
- **Job visibility.** Designers and production staff only see jobs they are assigned to, through the `assignees` array. Any other job returns 404, so its existence is not revealed.
- **Financial data.** Amounts are stripped from job responses for roles without `finance:view`. Activity entries marked sensitive are hidden from those roles too.
- **Workflow.** `confirmed → design → customer_approval → production → quality_check → delivery → completed`, plus `on_hold` and `cancelled`. Jobs move one stage at a time. Moves are role-limited unless the user holds `jobs:stage_any`. Each move writes the status history, the activity log and notifications in a single transaction.
- **Gates.**
  - **Production** needs the latest artwork approved, or an owner override with a reason. It also needs the advance verified, or credit terms approved, or an override.
  - **Delivery** needs the latest QC passed.
  - **Completed** needs the delivery or installation done, and a balance of 0 or less (or credit terms).
- **Money.** All amounts are stored as integers in minor units. Balance = order value + additional charges − discounts − verified payments + refunds. Payments, adjustments and expenses are never deleted. Corrections are reversal entries that carry a reason.
- **Job numbers.** Format `PS-YYYY-NNNN`, taken from an atomic counter inside a transaction, plus a unique index.
- **Files.** Images are compressed to 1600px JPEG and the original is kept. Files are filed under `The Print Shop/Jobs/<job number>/<category>`. Every download is permission-checked by the API, and nothing is publicly shared.
- **Audit.** Logins (including failures), stage changes, overrides, payments, approvals, staff and settings changes are all written to `activitylogs`.
- **Sessions.** JWT in an httpOnly, SameSite=Strict cookie. `tokenVersion` revokes sessions on password change or deactivation. Five failed logins lock the account for 15 minutes.

- **Reminders.** A sweep every 15 minutes notifies people about overdue tasks, overdue jobs, deadlines within 24 hours, enquiry follow-ups and overdue payments. Overdue payment reminders go only to roles with `finance:view`, on day 1, 3, 7 and then weekly. A `dedupeKey` stops repeats on the same day.
- **Next action.** Each stage has a default next action (`NEXT_ACTION_BY_STAGE` in `workflowService.ts`). A stage change replaces it unless staff typed their own.
- **Imports.** Customers and jobs can be imported from CSV or Excel. Every import is a dry run first, with row-level errors, and only saves on confirmation. Job imports run in one transaction, so a file is either fully saved or not at all.
- **Migrations.** `server/src/migrations/index.ts` holds data migrations. The server applies any pending ones on startup and records them in the `migrations` collection; `npm run migrate -- --status` lists them.

## Collections

`roles, users, customers, enquiries, quotations, interactions, counters, jobs, jobassignments, jobtasks, jobstatushistories, joboverrides, artworkversions, artworkapprovals, productionphotos, jobchecklists, qualitychecks, handovers, deliveries, payments, paymentadjustments, expenses, notifications, activitylogs, filereferences, settings, products, migrations`

The models are in `server/src/models`, one file per collection.

## Role permission matrix (defaults)

Generated from `server/src/config/permissions.ts`. These are the defaults; the owner can change them in the app under Staff → Role permissions.

| Permission | Owner / Admin | Accounts & Operations | Customer Support | Designer | Production / Installation |
|---|:-:|:-:|:-:|:-:|:-:|
| `dashboard:view` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `customers:view` | ✓ | ✓ | ✓ |   |   |
| `customers:manage` | ✓ | ✓ | ✓ |   |   |
| `customers:import` | ✓ | ✓ |   |   |   |
| `enquiries:view` | ✓ | ✓ | ✓ |   |   |
| `enquiries:manage` | ✓ | ✓ | ✓ |   |   |
| `enquiries:convert` | ✓ | ✓ | ✓ |   |   |
| `quotations:manage` | ✓ | ✓ | ✓ |   |   |
| `products:manage` | ✓ | ✓ | ✓ |   |   |
| `jobs:view_all` | ✓ | ✓ | ✓ |   |   |
| `jobs:view_assigned` | ✓ |   |   | ✓ | ✓ |
| `jobs:edit` | ✓ | ✓ |   |   |   |
| `jobs:assign` | ✓ | ✓ |   |   |   |
| `jobs:stage_any` | ✓ | ✓ |   |   |   |
| `jobs:cancel` | ✓ | ✓ |   |   |   |
| `jobs:import` | ✓ | ✓ |   |   |   |
| `tasks:manage` | ✓ | ✓ |   |   |   |
| `tasks:update_own` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `artwork:upload` | ✓ | ✓ |   | ✓ |   |
| `artwork:record_approval` | ✓ | ✓ | ✓ |   |   |
| `override:production` | ✓ |   |   |   |   |
| `photos:upload` | ✓ | ✓ |   |   | ✓ |
| `qc:perform` | ✓ | ✓ |   |   | ✓ |
| `handover:create` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `delivery:manage` | ✓ | ✓ |   |   |   |
| `delivery:update` | ✓ | ✓ |   |   | ✓ |
| `finance:view` | ✓ | ✓ |   |   |   |
| `payments:record` | ✓ | ✓ |   |   |   |
| `payments:verify` | ✓ | ✓ |   |   |   |
| `payments:adjust` | ✓ | ✓ |   |   |   |
| `credit_terms:approve` | ✓ | ✓ |   |   |   |
| `expenses:manage` | ✓ | ✓ |   |   |   |
| `reports:view` | ✓ | ✓ | ✓ |   |   |
| `reports:finance` | ✓ | ✓ |   |   |   |
| `data:export` | ✓ | ✓ | ✓ |   |   |
| `activity:view_all` | ✓ |   |   |   |   |
| `staff:manage` | ✓ |   |   |   |   |
| `settings:manage` | ✓ |   |   |   |   |
