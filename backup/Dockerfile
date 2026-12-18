# Nightly database backup for Forge (see README.md). The official Postgres image provides pg_dump;
# its major version must be the same as the database's or newer (production runs Postgres 18).
FROM postgres:18-alpine
RUN apk add --no-cache curl
COPY backup.sh /usr/local/bin/forge-backup
RUN chmod +x /usr/local/bin/forge-backup
ENTRYPOINT ["/usr/local/bin/forge-backup"]
