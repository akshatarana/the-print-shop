# The Print Shop – Office Workflow Management System

A private web app for a printing and signage business. It tracks every job from enquiry to quotation, design, customer approval, production, quality check, delivery and installation, through to payment and completion. Each role gets its own dashboard and sees only what it is allowed to see.

**Stack (MERN):** MongoDB + Mongoose · Express (TypeScript) · React 19 + Vite + Tailwind · Node.js 22.

## Features

- Five roles enforced on the server: Owner/Admin, Accounts & Operations, Customer Support, Designer, Production/Installation. Roles are stored as data, and the owner can change each role's permissions in the app.
- Enquiries, customers, quotations, and convert-to-job with a unique job number (`PS-YYYY-NNNN`, generated inside a transaction).
- The job card, a 7-stage workflow plus On Hold and Cancelled, and a Kanban board with drag and drop.
- Production gates: artwork approval recorded (or an owner override with a reason), AND advance verified (or credit terms). Dispatch requires a passed QC. Completion requires delivery done and a zero balance (or credit terms).
- Tasks, artwork versions, customer approvals with evidence, production photos (compressed, filed by job number), QC checklists, handovers, deliveries and installations.
- Payments, adjustments, reversals and refunds, all append-only. Balance = Order + Charges − Discounts − Verified payments + Refunds. Expenses can be voided but never deleted.
- In-app notifications and reminders (overdue tasks, jobs, payments; deadlines; follow-ups), global search, 10 reports with CSV/Excel export.
- Customer and job import from CSV/Excel with a validated dry run first. Imported jobs get new job numbers, keep their old reference, and carry over amounts paid.
- Nightly encrypted database backups with an automatic test restore (GitHub Actions), and database migrations that apply on startup.
- Audit log, rate limiting, CSRF protection, account lockout, and an httpOnly session cookie.
- **Public product catalogue** at `/products`, with no sign-in. It has categories, search, product pages and a quote form. Each quote request creates a website enquiry and notifies Support and Accounts & Operations. Staff with `products:manage` (Owner, Accounts & Operations, Support) edit products and photos under **Product Catalogue**. Archived products are hidden, never deleted.

## Run it locally

Prerequisites: Node 22+ and Docker (for MongoDB).

```bash
npm run db:up                      # MongoDB 7 as a single-node replica set
cp server/.env.example server/.env # then set JWT_SECRET to a long random string
npm run install:all
npm run seed                       # wipes the dev database and loads demo data
npm run dev:server                 # API on http://localhost:4000
npm run dev:client                 # app on http://localhost:5173
```

### Demo logins (password `Demo@12345`)

| Role | Email |
|---|---|
| Owner / Admin | owner@printshop.demo |
| Accounts & Operations | alisha@printshop.demo |
| Customer Support | support@printshop.demo |
| Designer | designer@printshop.demo, designer2@printshop.demo |
| Production / Installation | production@printshop.demo, installer@printshop.demo |

These accounts exist only in seeded demo databases. The seed script refuses to run with `NODE_ENV=production`.

## First owner account on a real deployment

On an empty production database (no demo data), create the owner, then add staff from **Staff Management**:

```bash
OWNER_NAME="Full Name" OWNER_EMAIL="owner@yourbusiness.com" OWNER_PASSWORD="a-long-password" npm run create-owner --prefix server
```

## Database migrations

Data changes ship as migrations in `server/src/migrations/index.ts`. The server applies pending ones on startup. To check: `npm run migrate --prefix server -- --status`.

## Tests

```bash
npm test          # API end-to-end: the full 15-step demo, gates, finance, permissions, security
npm run test:ui   # browser end-to-end through the real UI (needs the dev servers running and a fresh seed)
```

## Deploy

- [docs/DEPLOY_RENDER.md](docs/DEPLOY_RENDER.md): hosted preview on Render with MongoDB Atlas
- [docs/GOOGLE_DRIVE.md](docs/GOOGLE_DRIVE.md): connecting the business's Google Drive
- [docs/BACKUP.md](docs/BACKUP.md): database backups and restore (`scripts/backup.sh`, `scripts/restore.sh`)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): architecture, business rules, collections, permission matrix
- [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md): every environment variable and secret
- [docs/ADMIN_GUIDE.md](docs/ADMIN_GUIDE.md): for the owner: staff, roles, imports, overrides, backups
- [docs/STAFF_GUIDE.md](docs/STAFF_GUIDE.md): a short guide for each role
- [docs/TESTING.md](docs/TESTING.md): automated tests and the go-live acceptance checklist
- [docs/HANDOVER.md](docs/HANDOVER.md): ownership, go-live checklist and staff training plan

## File storage

Uploads go through a storage interface (`server/src/services/storage`). Two drivers are available:
- `local`: a private folder on the server. This is the default.
- `gdrive`: the business's own Google Drive, with folders per job number. This driver needs OAuth credentials from the business's Google account. Until they are added, the app uses local storage, and Settings shows which driver is active.

Files are never public. Every download goes through the API's permission check.

## Repository layout

```
client/   React app (src/{components,layouts,pages,features,hooks,services,context,routes,utils})
server/   Express API (src/{config,controllers,middleware,models,routes,services,validators,utils}, server.ts)
docs/     Deployment, admin, staff, testing and handover guides
scripts/  Manual backup and restore
.github/  Nightly backup workflow
```
