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

- **Permissions.** Each route declares the permission it needs (`authorize(P.X)`). Roles are stored in the `roles` collection, seeded from `server/src/config/permissions.ts`. In milestone 1 they are view-only in the app; changes are made in that file.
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

## Collections

`roles, users, customers, enquiries, quotations, interactions, counters, jobs, jobassignments, jobtasks, jobstatushistories, joboverrides, artworkversions, artworkapprovals, productionphotos, jobchecklists, qualitychecks, handovers, deliveries, payments, paymentadjustments, expenses, notifications, activitylogs, filereferences, settings`

The models are in `server/src/models`, one file per collection.

## Role permission matrix (defaults)

Generated from `server/src/config/permissions.ts`. The owner can view it in the app under Staff → Roles.

| Permission | Owner / Admin | Accounts & Operations | Customer Support | Designer | Production / Installation |
|---|:-:|:-:|:-:|:-:|:-:|
| `dashboard:view` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `customers:view` | ✓ | ✓ | ✓ |  |  |
| `customers:manage` | ✓ | ✓ | ✓ |  |  |
| `customers:import` | ✓ | ✓ |  |  |  |
| `enquiries:view` | ✓ | ✓ | ✓ |  |  |
| `enquiries:manage` | ✓ | ✓ | ✓ |  |  |
| `enquiries:convert` | ✓ | ✓ | ✓ |  |  |
| `quotations:manage` | ✓ | ✓ | ✓ |  |  |
| `jobs:view_all` | ✓ | ✓ | ✓ |  |  |
| `jobs:view_assigned` | ✓ |  |  | ✓ | ✓ |
| `jobs:edit` | ✓ | ✓ |  |  |  |
| `jobs:assign` | ✓ | ✓ |  |  |  |
| `jobs:stage_any` | ✓ | ✓ |  |  |  |
| `jobs:cancel` | ✓ | ✓ |  |  |  |
| `tasks:manage` | ✓ | ✓ |  |  |  |
| `tasks:update_own` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `artwork:upload` | ✓ | ✓ |  | ✓ |  |
| `artwork:record_approval` | ✓ | ✓ | ✓ |  |  |
| `override:production` | ✓ |  |  |  |  |
| `photos:upload` | ✓ | ✓ |  |  | ✓ |
| `qc:perform` | ✓ | ✓ |  |  | ✓ |
| `handover:create` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `delivery:manage` | ✓ | ✓ |  |  |  |
| `delivery:update` | ✓ | ✓ |  |  | ✓ |
| `finance:view` | ✓ | ✓ |  |  |  |
| `payments:record` | ✓ | ✓ |  |  |  |
| `payments:verify` | ✓ | ✓ |  |  |  |
| `payments:adjust` | ✓ | ✓ |  |  |  |
| `credit_terms:approve` | ✓ | ✓ |  |  |  |
| `expenses:manage` | ✓ | ✓ |  |  |  |
| `reports:view` | ✓ | ✓ | ✓ |  |  |
| `reports:finance` | ✓ | ✓ |  |  |  |
| `data:export` | ✓ | ✓ | ✓ |  |  |
| `activity:view_all` | ✓ |  |  |  |  |
| `staff:manage` | ✓ |  |  |  |  |
| `settings:manage` | ✓ |  |  |  |  |
