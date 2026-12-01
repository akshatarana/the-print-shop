#!/usr/bin/env bash
# MongoDB backup with retention. Usage:
#   MONGODB_URI="mongodb+srv://..." ./scripts/backup.sh            # writes ./backups/printshop-YYYYmmdd-HHMMSS.archive.gz
#   BACKUP_DIR=/var/backups/printshop RETENTION_DAYS=30 ./scripts/backup.sh
# Needs MongoDB Database Tools (mongodump). Schedule it daily with cron or a Render cron job.
set -euo pipefail
: "${MONGODB_URI:?Set MONGODB_URI}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
mkdir -p "$BACKUP_DIR"
file="$BACKUP_DIR/printshop-$(date -u +%Y%m%d-%H%M%S).archive.gz"
mongodump --uri="$MONGODB_URI" --archive="$file" --gzip --quiet
[ -s "$file" ] || { echo "Backup file is empty: $file" >&2; exit 1; }
echo "Backup written: $file ($(du -h "$file" | cut -f1))"
find "$BACKUP_DIR" -name 'printshop-*.archive.gz' -type f -mtime "+$RETENTION_DAYS" -print -delete | sed 's/^/Removed old backup: /'
