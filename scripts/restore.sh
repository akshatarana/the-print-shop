#!/usr/bin/env bash
# Restore a backup made by backup.sh. This REPLACES the collections in the target database.
#   MONGODB_URI="mongodb+srv://.../printshop" ./scripts/restore.sh backups/printshop-20261201-020000.archive.gz
# Add --yes to skip the confirmation prompt (for scripted restore tests).
set -euo pipefail
: "${MONGODB_URI:?Set MONGODB_URI}"
file="${1:?Usage: restore.sh <backup.archive.gz> [--yes]}"
[ -f "$file" ] || { echo "No such file: $file" >&2; exit 1; }
if [ "${2:-}" != "--yes" ]; then
  read -r -p "Restore $file over the database in MONGODB_URI? Existing data in restored collections is replaced. Type RESTORE: " ok
  [ "$ok" = "RESTORE" ] || { echo "Cancelled."; exit 1; }
fi
mongorestore --uri="$MONGODB_URI" --archive="$file" --gzip --drop --quiet
echo "Restored $file"
