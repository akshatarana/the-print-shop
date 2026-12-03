# Training and handover

This is the checklist for handing the system over to the business, and a training plan for staff.

## 1. What the business owns

Every account below must be in the business's name, with the owner's email and two-factor sign-in turned on. Nothing should depend on the developer's personal accounts.

| What | Where | Who should own it |
|---|---|---|
| Source code | GitHub repository `the-print-shop` | Business GitHub account (transfer the repo if it was created elsewhere: Settings → Transfer ownership) |
| App hosting | Render web service | Business Render account |
| Database | MongoDB Atlas project "The Print Shop" | Business Atlas account |
| Files | Google Drive folder "The Print Shop" | Business Google account |
| Domain | Registrar of the business's domain | Business |
| Backups | GitHub Actions artifacts + `BACKUP_PASSPHRASE` | Business; passphrase in the owner's password manager |

## 2. Go-live checklist

- [ ] Repository is **private** (GitHub → Settings → General → Danger Zone → Change visibility). Backups are encrypted either way, but the code and configuration should not be public.
- [ ] Atlas database user password rotated, and `MONGODB_URI` updated on Render and in GitHub secrets.
- [ ] Render: `DEMO_SEED_IF_EMPTY` and `VITE_SHOW_DEMO_LOGINS` removed; deploy branch is `main`.
- [ ] Fresh production database (or demo data cleared), then `npm run create-owner`.
- [ ] Paid Render plan (no sleeping, persistent service) and the custom domain added under Render → Settings → Custom Domains; `CLIENT_ORIGIN` set to that domain.
- [ ] Google Drive connected (`STORAGE_DRIVER=gdrive`, see [GOOGLE_DRIVE.md](GOOGLE_DRIVE.md)) so uploads survive redeploys.
- [ ] Backup secrets added and one manual backup run is green ([BACKUP.md](BACKUP.md)).
- [ ] Settings filled in: business name, currency, job types, QC checklists.
- [ ] Staff accounts created, one per person; role permissions reviewed.
- [ ] Existing customers and open jobs imported and spot-checked.
- [ ] The manual acceptance checklist in [TESTING.md](TESTING.md) completed.

## 3. Training plan

Train each group with the demo preview first (demo logins in the README), then on the real system with real jobs. Allow about 45 minutes per group. Each person should do every step themselves on their own phone or computer.

**Everyone (10 minutes)**
- Sign in, change your password, find your dashboard, notifications and tasks.
- Search for a job by number or customer.
- Write a handover note.

**Customer Support**
- Register a walk-in enquiry and a WhatsApp enquiry; add a quotation; log a follow-up.
- Convert a won enquiry into a job.
- Record a customer's artwork approval with the WhatsApp screenshot as evidence, and a rejection with comments.
- Pick up a website quote request.

**Designer**
- Find assigned jobs and tasks; upload artwork; submit for approval; upload a revision.

**Production / Installation**
- On a phone: open a job, take progress photos, tick the QC checklist, update delivery, mark installation complete.
- See why a job is blocked (the job card lists the missing controls).

**Accounts & Operations**
- Assign designer and production staff; move a job through the stages on the board.
- Record an advance with evidence, verify it, reverse a wrong entry, add a discount.
- Approve credit terms; record an expense; run and export the payments report.
- Import jobs from the template.

**Owner**
- Everything in [ADMIN_GUIDE.md](ADMIN_GUIDE.md): staff, role permissions, overrides, settings, activity log, reports, backups.

## 4. First two weeks

- Run both the old method and the system side by side for the first week if possible; compare balances on Friday.
- Owner checks **Activity** and the **Stuck jobs** report daily.
- Collect questions and missing job types / checklist items; add them in Settings.

## 5. Support and changes

- Bugs and change requests: open an issue on the GitHub repository with the job number, what you did, and a screenshot.
- Every change goes through a pull request, the automated tests, and a merge into `main`; Render deploys it automatically, and any database migration applies itself.
- Technical reference: [ARCHITECTURE.md](ARCHITECTURE.md), [ENVIRONMENT.md](ENVIRONMENT.md), [TESTING.md](TESTING.md).
