#!/usr/bin/env bash
# Daily MongoDB dump for the whatsapp-bot database.
# Schedule with cron: 0 3 * * * /path/to/scripts/mongodump-daily.sh
# Keeps the last 14 dumps and rotates old ones automatically.

set -euo pipefail

DB="${MONGO_DB:-whatsapp-bot}"
URI="${MONGO_URI:-mongodb://localhost:27017}"
OUT_DIR="${BACKUP_DIR:-$HOME/whatsapp-bot-mongodumps}"
KEEP="${KEEP_LAST:-14}"

mkdir -p "$OUT_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
DEST="$OUT_DIR/mongodump-$STAMP"

echo "[$(date -Iseconds)] dumping $DB -> $DEST"
mongodump --uri "$URI" --db "$DB" --out "$DEST" --quiet

# Gzip the directory tree for compactness.
tar -czf "$DEST.tar.gz" -C "$OUT_DIR" "$(basename "$DEST")"
rm -rf "$DEST"

# Retention: keep last $KEEP dumps, delete older ones.
ls -1t "$OUT_DIR"/mongodump-*.tar.gz 2>/dev/null | tail -n +$((KEEP + 1)) | xargs -r rm -f --

echo "[$(date -Iseconds)] done. $(ls "$OUT_DIR"/mongodump-*.tar.gz | wc -l) dumps retained."
