# Database backups

A small Railway service that backs up the production database every night at 01:00 UTC and
stores the file in a private Cloudflare R2 bucket, outside Railway. It only reads the database.
Each run makes one file, `forge-<date and time>.dump`, checks the bucket holds all of it, and stops.

## Setup (once)

1. **Cloudflare R2:** create a bucket (e.g. `forge-db-backups`) and an R2 API token with
   *Object Read & Write* on that bucket only. Optionally add a lifecycle rule that deletes
   objects after 30 days.
2. **Railway:** in the project, *+ Create → Empty Service*, connect it to this repository, and in
   its *Settings* (everything is set here: Railway no longer lets new services use a config file):
   - *Source → Root Directory:* `/backup` (it then builds `backup/Dockerfile`)
   - *Railway Config File:* leave empty
   - *Cron Schedule:* `0 1 * * *` (every day at 01:00 UTC)
   - *Restart Policy:* Never (it runs, finishes and stops)
   - *Watch Paths:* `/backup/**` (only changes here rebuild it)
3. **Variables** on that service:

   | Variable | Value |
   |---|---|
   | `BACKUP_DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
   | `BACKUP_S3_ENDPOINT` | `https://<account id>.r2.cloudflarestorage.com` |
   | `BACKUP_S3_BUCKET` | `forge-db-backups` |
   | `BACKUP_S3_ACCESS_KEY_ID` | the token's Access Key ID |
   | `BACKUP_S3_SECRET_ACCESS_KEY` | the token's Secret Access Key |

4. Deploy. To make a backup now, use *Run now* on the service. A run's logs end with `Backup stored: …`, or with
   `BACKUP FAILED: …` and the reason.

`pg_dump` comes from the `postgres:18-alpine` image and must be the same major version as the
database or newer. If the database is upgraded (e.g. to Postgres 19), change the `FROM` line in
the Dockerfile first.

## Restoring

Never restore over the live database to try a backup out. Restore into a new, empty database.

1. Download the file: Cloudflare → R2 → the bucket → the file → *Download*.
2. Restore it with `pg_restore` from PostgreSQL 18 or newer:

   ```sh
   pg_restore --no-owner --no-privileges --dbname "<url of an EMPTY database>" forge-<date>.dump
   ```

   `pg_restore --list forge-<date>.dump` shows what's inside without restoring anything, and
   `--table=<name>` restores single tables.
3. **If production's database is lost:** in Railway, add a new Postgres service, restore into its
   public connection URL (*Connect → Public Network*), then point the app's `DATABASE_URL` at the
   new database and redeploy the app.

Uploaded files (pictures, videos, Roblox files) are in the media bucket, not in the database, so
they are not part of these backups.
