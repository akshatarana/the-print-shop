# Backups

## Database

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
