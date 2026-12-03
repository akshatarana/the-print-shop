# Administrator guide (Owner)

This is for the owner, who runs the system. Day-to-day staff instructions are in [STAFF_GUIDE.md](STAFF_GUIDE.md).

## Your first day

1. Sign in with the owner account (created with `npm run create-owner`, see the README).
2. **Settings → Business:** set the business name and currency (for example AED). Add your job types (Shop Signage, Vehicle Wrap, Flyers…).
3. **Settings → Quality checklists by job type:** add the checks production must tick before a job can be dispatched.
4. **Staff → Add employee:** create one account per person. Never share accounts: the audit log records who did what.
5. **Staff → Role permissions:** check each role does what you expect (see below).
6. **Customers → Import** and **Jobs → Import jobs:** bring in your existing customers and open jobs (see below).
7. **Product Catalogue:** check prices, photos and lead times on the public products page.

## Staff accounts

- **Add:** Staff → Add employee. Choose their role and set a first password of at least 10 characters. Ask them to change it under Settings → My account.
- **Change role:** Staff → Edit. They are signed out and get the new role's access on their next sign-in.
- **Someone leaves:** Staff → Edit → untick Active. They are signed out at once and can't sign in again. Their history stays.
- **Forgotten password:** Staff → Reset password. Their other sessions are signed out.
- **Locked out:** five wrong passwords lock an account for 15 minutes. It unlocks itself; a password reset also works.

## Role permissions

Under **Staff → Role permissions**, tick or untick what each role may do and press **Save permissions**. The change applies to everyone in that role straight away and is recorded in **Activity**.

- The **Owner** role always has full access and can't be edited, so you can never lock yourself out.
- Items marked ● expose money or admin controls. Give them only to people who need them. Anyone with "See prices, payments and balances" sees every amount on every job.
- The system stops changes that would break a role: every role must see either all jobs or its assigned jobs, and money permissions need "See prices, payments and balances".
- **Reset to default** under a role's name puts back the original permissions.

## Importing data

Both imports take a CSV or Excel (.xlsx) file. Download the template from the import window, fill it in, then press **Validate**. Nothing is saved until you press **Import**. Rows with problems are listed with their row number; fix them in your file and validate again.

- **Customers** (Customers → Import): rows whose phone number already exists are skipped.
- **Jobs** (Jobs → Import jobs, Owner and Accounts & Operations):
  - Required: `customer_phone`, `job_type`. A new customer also needs `customer_name`; existing customers are matched by phone.
  - `stage` sets where the job is now (default `confirmed`). Use it for work already in progress.
  - Dates as `2026-12-31` or `31/12/2026`. Money in normal currency, e.g. `1,250.50`.
  - `amount_paid` is recorded as one verified payment marked "Imported from previous system", so balances are right from day one.
  - Put your old job number in `legacy_ref`. The same `legacy_ref` is never imported twice, so you can safely re-run a file after fixing errors.
  - Every imported job gets a new `PS-YYYY-NNNN` number. The whole file is saved in one go, or not at all.

## Overrides

Only the owner can let a job into production without recorded artwork approval or a verified advance. Open the job, choose **Override**, and give the reason. Overrides are listed on the job and in Activity.

## Money controls

- Payments are never deleted. Mistakes are fixed with **Reverse** (with a reason), charges, discounts or a changed order value; each needs a reason and is logged.
- Only verified payments reduce the balance.
- Overdue payments: when a job's payment due date passes with money still owed, everyone whose role can see money gets a reminder on day 1, 3, 7 and then weekly.

## Audit log

**Activity** lists every sign-in (including failed ones), stage change, override, payment, approval, import, staff change, role change and settings change, with who and when. Search the text or filter by employee and type of action.

## Reports and exports

**Reports** has jobs by stage, staff workload, completed jobs, overdue jobs, stuck jobs, task performance, enquiries, customer balances, payments and expenses. Each can be exported to CSV or Excel. Financial reports are visible only to roles with "View financial reports".

## Backups

Nightly encrypted backups run on GitHub and are test-restored automatically. Set them up once and learn how to restore from [BACKUP.md](BACKUP.md). Run **Actions → Nightly database backup → Run workflow** after any big import as an extra safety copy.

## Updates and maintenance

- New versions are deployed by merging a pull request into `main`; Render rebuilds automatically. Database changes (migrations) apply themselves on startup.
- Check **Render → Logs** if the app won't load, and **Actions** on GitHub if a backup failed.
- Rotate passwords and secrets as described in [ENVIRONMENT.md](ENVIRONMENT.md).
