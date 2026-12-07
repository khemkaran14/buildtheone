#!/usr/bin/env bash
# Nightly backup for the Docker Compose deployment: database dump + uploads/file store, with rotation.
# Usage:   scripts/backup.sh [backup-dir]          (default: ./backups, keeps 14 days)
# Cron:    17 3 * * * cd /opt/content-studio && scripts/backup.sh /var/backups/content-studio >> /var/log/studio-backup.log 2>&1
# Env:     KEEP_DAYS=14  COMPOSE_PROJECT=content-studio  MONGODB_URI (for Atlas/external MongoDB; needs mongodump installed)
set -euo pipefail

DEST="${1:-./backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
PROJECT="${COMPOSE_PROJECT:-content-studio}"
STAMP="$(date +%F-%H%M)"
mkdir -p "$DEST"
umask 077   # backups contain user data and encrypted API keys

if docker compose ps --services --status running 2>/dev/null | grep -qx mongo; then
  echo "[backup] dumping bundled MongoDB"
  docker compose exec -T mongo mongodump --archive --gzip --db content_studio > "$DEST/mongo-$STAMP.archive.gz"
elif [ -n "${MONGODB_URI:-}" ] && command -v mongodump >/dev/null; then
  echo "[backup] dumping external MongoDB"
  mongodump --uri="$MONGODB_URI" --archive="$DEST/mongo-$STAMP.archive.gz" --gzip
else
  echo "[backup] no running mongo service and no MONGODB_URI+mongodump: skipping database dump (Atlas has its own backups)"
fi

VOLUME="${PROJECT}_app_data"
if docker volume inspect "$VOLUME" >/dev/null 2>&1; then
  echo "[backup] archiving volume $VOLUME"
  docker run --rm -v "$VOLUME":/data:ro -v "$(cd "$DEST" && pwd)":/backup alpine tar czf "/backup/data-$STAMP.tgz" -C /data .
else
  echo "[backup] volume $VOLUME not found: skipping uploads archive (with S3_BUCKET set, uploads live in object storage)"
fi

find "$DEST" -maxdepth 1 -type f \( -name 'mongo-*.archive.gz' -o -name 'data-*.tgz' \) -mtime +"$KEEP_DAYS" -print -delete
echo "[backup] done: $(ls -1 "$DEST" | wc -l) files in $DEST. Keep ENCRYPTION_KEY stored separately: API keys cannot be decrypted without it."
