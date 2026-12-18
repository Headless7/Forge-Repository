#!/bin/sh
# Backs up the Forge database to an S3-compatible bucket (Cloudflare R2), then exits.
# Railway runs it on a schedule (the service's Cron Schedule setting). It only reads the database.
#
# Settings (Railway service variables):
#   BACKUP_DATABASE_URL          the database to back up, e.g. ${{Postgres.DATABASE_URL}}
#   BACKUP_S3_ENDPOINT           e.g. https://<account id>.r2.cloudflarestorage.com
#   BACKUP_S3_BUCKET             e.g. forge-db-backups
#   BACKUP_S3_ACCESS_KEY_ID      key allowed to write to that bucket
#   BACKUP_S3_SECRET_ACCESS_KEY
#   BACKUP_S3_REGION             optional, default "auto" (right for R2)
#   BACKUP_PREFIX                optional, start of the file name, default "forge"
set -eu

log() { printf '%s %s\n' "$(date -u +%H:%M:%S)" "$*"; }
fail() { log "BACKUP FAILED: $*"; exit 1; }

for name in BACKUP_DATABASE_URL BACKUP_S3_ENDPOINT BACKUP_S3_BUCKET BACKUP_S3_ACCESS_KEY_ID BACKUP_S3_SECRET_ACCESS_KEY; do
  eval "value=\${$name:-}"
  [ -n "$value" ] || fail "the variable $name is not set."
done

endpoint="${BACKUP_S3_ENDPOINT%/}"
stamp="$(date -u +%Y-%m-%dT%H-%M-%SZ)"
file_name="${BACKUP_PREFIX:-forge}-$stamp.dump"
file="${TMPDIR:-/tmp}/$file_name"
trap 'rm -f "$file"' EXIT

# Railway's private network can take a few seconds to answer after the container starts.
tries=0
until pg_isready --quiet --dbname="$BACKUP_DATABASE_URL"; do
  tries=$((tries + 1))
  [ "$tries" -lt 30 ] || fail "the database didn't answer within a minute."
  sleep 2
done

log "Backing up the database..."
# Custom format: compressed, and pg_restore can restore all of it or single tables.
pg_dump --format=custom --no-password --file="$file" "$BACKUP_DATABASE_URL" || fail "pg_dump stopped with an error (see above)."
size=$(wc -c < "$file" | tr -d ' ')
[ "$size" -gt 0 ] || fail "the backup file is empty."
log "Backup made ($size bytes). Uploading $file_name to $BACKUP_S3_BUCKET..."

url="$endpoint/$BACKUP_S3_BUCKET/$file_name"
s3() {
  curl --fail --silent --show-error --retry 3 --retry-all-errors \
    --aws-sigv4 "aws:amz:${BACKUP_S3_REGION:-auto}:s3" \
    --user "$BACKUP_S3_ACCESS_KEY_ID:$BACKUP_S3_SECRET_ACCESS_KEY" "$@"
}
s3 -H "x-amz-content-sha256: UNSIGNED-PAYLOAD" --upload-file "$file" "$url" > /dev/null || fail "the upload was refused (check the bucket name, endpoint and key)."

# Check the bucket really has the whole file.
stored=$(s3 --head "$url" | tr -d '\r' | awk 'tolower($1) == "content-length:" { print $2 }')
[ "$stored" = "$size" ] || fail "the bucket has ${stored:-no} bytes for $file_name, expected $size."
log "Backup stored: $BACKUP_S3_BUCKET/$file_name ($size bytes)."
