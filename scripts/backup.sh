#!/bin/bash
set -e

BACKUP_DIR="/home/vhaibl/gaopulse/backups"
DB_NAME="postgres"
DB_USER="postgres"
CONTAINER="supabase_db_gaopulse"
DATE=$(date +%Y%m%d-%H%M%S)
BACKUP_FILE="$BACKUP_DIR/gaopulse-$DATE.sql"

mkdir -p "$BACKUP_DIR"

echo "[$(date)] Starting backup: $BACKUP_FILE"
docker exec "$CONTAINER" pg_dump -U "$DB_USER" -d "$DB_NAME" > "$BACKUP_FILE"
gzip -f "$BACKUP_FILE"

echo "[$(date)] Backup completed: ${BACKUP_FILE}.gz"

# Keep only last 14 backups
ls -t "$BACKUP_DIR"/gaopulse-*.sql.gz | tail -n +15 | xargs -r rm -f
