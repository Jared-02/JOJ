#!/bin/bash
set -euo pipefail

BACKUP_DIR="/var/backups/geek_oj"
DATE=$(date +%Y%m%d_%H%M%S)

mkdir -p "$BACKUP_DIR"

# Backup database
docker exec geek_oj_db pg_dump -U postgres geek_oj | gzip > "$BACKUP_DIR/db_$DATE.sql.gz"

# Keep only last 7 days
find "$BACKUP_DIR" -name "db_*.sql.gz" -mtime +7 -delete

echo "✅ Backup completed: db_$DATE.sql.gz"
