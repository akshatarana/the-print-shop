# Testing

There are two automated suites. Both run against a real MongoDB (a replica set, because the app uses transactions).

## 1. API end-to-end tests (`npm test`)

Vitest + Supertest drive the real Express app through HTTP, signed in as each demo role. Each file starts from an empty `printshop_test` database; the setup refuses to run against any database whose name doesn't contain `_test`.

| File | What it proves |
|---|---|
| `server/tests/lifecycle.e2e.test.ts` | The full 15-step journey: enquiry → quotation → job → assignment → artwork → approval → payment → production → QC → delivery → installation → handover → completion, with notifications and the audit trail at each step. |
| `server/tests/rules.e2e.test.ts` | Production gates (approval / payment / override), dispatch needs QC, completion needs zero balance, finance maths and append-only corrections, job visibility (other people's jobs return 404), financial fields hidden from non-finance roles, CSRF header, login lockout, permission checks on every role. |
| `server/tests/products.e2e.test.ts` | Public catalogue, website enquiries (customer matching, notifications, rate limits), archived products hidden, catalogue permissions. |
| `server/tests/admin.e2e.test.ts` | Job import (dry run, row errors, commit, re-run safety, Excel), customer CSV upload, editable roles (takes effect at once, survives restart, reset, unsafe edits refused, only the owner), overdue payment reminders (finance roles only, once a day), next-action updates, migrations run once. |

```bash
npm run db:up         # MongoDB in Docker, once
npm test              # from the repository root
```

Server tests use `MONGODB_URI` from `server/.env` with the database name swapped to `printshop_test`.

## 2. Browser end-to-end test (`npm run test:ui`)

`client/e2e/ui-smoke.cjs` uses Playwright (Chromium) to click through the real React app at desktop and phone sizes:

1. Support registers an enquiry, quotes it and converts it to a job.
2. Accounts records an advance with evidence and verifies it.
3. Support records the customer's artwork approval.
4. Operations moves the job into production.
5. Access checks: a designer can't see unassigned jobs or money.
6. Production uploads a photo from a phone-sized screen.
7. A visitor sends a quote request from the public catalogue.
8. Support sees the website enquiry; the owner archives a product.
9. The Kanban board loads with every stage.
10. Operations validates and imports a jobs CSV.
11. The owner changes a role permission and resets it.

It needs a freshly seeded database and both dev servers running:

```bash
npm run seed && npm run dev:server   # terminal 1
npm run dev:client                   # terminal 2
npm run test:ui                      # terminal 3
```

## 3. Backup restore test

The nightly backup workflow restores every backup into a throwaway MongoDB and fails if it has no staff accounts in it. `scripts/backup.sh` and `scripts/restore.sh` were also tested by deleting all jobs and restoring them (see [BACKUP.md](BACKUP.md)).

## 4. Manual acceptance checklist (before go-live)

Use the demo logins on the preview, one role at a time:

- [ ] Each role's dashboard shows only its own work; designers and production see no prices anywhere.
- [ ] A job can't go to production without approval and a verified advance (or credit terms / an owner override).
- [ ] A job can't be dispatched without a passed QC, or completed with money owed.
- [ ] Photos taken on a phone appear on the job, filed under the job number.
- [ ] A payment entered with a typo can be reversed with a reason, and both entries stay visible.
- [ ] Every action above shows in **Activity** with the right person.
- [ ] Exports open correctly in Excel.
- [ ] A quote request from `/products` reaches Support.
- [ ] The nightly backup run is green and its file can be decrypted with the passphrase.

## Adding a test

Put new API tests in `server/tests/*.e2e.test.ts`, start each file with `freshEnv()` from `tests/setup.ts`, and use the signed-in `s.<role>` sessions it returns. Re-run only the file you changed while working: `npx vitest run tests/admin.e2e.test.ts` from `server/`.
