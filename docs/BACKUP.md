# Backups

## Nightly automatic backups (GitHub Actions)

`.github/workflows/backup.yml` runs every night at 01:30 Gulf time. It:

1. dumps the production database with `mongodump`,
2. **restores the dump into a throwaway MongoDB and checks the data is readable** (the run fails if the backup has no staff accounts in it),
3. encrypts the dump with AES-256 using a passphrase only the business knows,
4. keeps it as a downloadable file on the workflow run for 30 days.

A failed run sends the repository owner GitHub's usual failure email.

### One-time setup (owner)

1. On GitHub, open the repository → **Settings → Secrets and variables → Actions → New repository secret**.
2. Add `MONGODB_URI` with the same connection string Render uses.
3. Add `BACKUP_PASSPHRASE`: a long random passphrase (at least 16 characters). **Save it in the owner's password manager.** Without it no backup can be opened.
4. Open **Actions → Nightly database backup → Run workflow** once to check it goes green.

Atlas must allow connections from GitHub's servers. The `0.0.0.0/0` access rule used for Render already covers this.

### Restoring a nightly backup

1. Open **Actions → Nightly database backup**, pick the run from the date you want, and download the file under **Artifacts**. GitHub gives it to you as a .zip; unzip it to get `printshop-<date>.archive.gz.gpg`.
2. Decrypt it (you will be asked for the passphrase):
   ```bash
   gpg -o printshop.archive.gz -d printshop-20261203-213000.archive.gz.gpg
   ```
3. Restore it with `scripts/restore.sh` as below. To look at old data without touching the live system, restore into a separate database first by pointing `MONGODB_URI` at `.../printshop_restore_test`.

## Database (manual or self-hosted)

`scripts/backup.sh` makes a compressed `mongodump` archive and deletes archives older than `RETENTION_DAYS` (default 14). `scripts/restore.sh` restores one, and asks you to type RESTORE first. Both need the MongoDB Database Tools installed.

```bash
MONGODB_URI="mongodb+srv://..." BACKUP_DIR=/var/backups/printshop ./scripts/backup.sh
MONGODB_URI="mongodb+srv://..." ./scripts/restore.sh /var/backups/printshop/printshop-20261201-020000.archive.gz
```

- Schedule it daily, for example with cron: `0 2 * * * MONGODB_URI=... BACKUP_DIR=... /path/to/scripts/backup.sh`.
- Keep a copy off the server, in the business's own cloud storage.
- Paid Atlas tiers (M10 and up) also offer continuous cloud backup with point-in-time restore. That is the simplest option once the app is in real use.
- Test a restore into a separate database every few months: set `MONGODB_URI` to `.../printshop_restore_test`.

I tested this on 2026-12-01: backup, then deleting all jobs, then restore brought every job back, and retention removed a 30-day-old archive.

## Files

- **Google Drive:** files live in the business's Drive, which has its own version history and trash. Optionally, export the folder with Google Takeout.
- **Local storage:** back up the `LOCAL_STORAGE_DIR` folder alongside the database. The two together make a complete backup.
