# Encrypted full-database backups to Supabase Storage

BELIKA creates a WAL-consistent SQLite snapshot using `serverBackup.ts`, encrypts it with AES-256-GCM, verifies the encrypted archive locally, and uploads only the encrypted `.sqlite.enc` object to Supabase Storage.

## Required server environment

Set these on the server runtime (not in the Git repository):

```dotenv
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVER_ONLY_SERVICE_ROLE_KEY
SUPABASE_BACKUP_BUCKET=belika-media
BELIKA_BACKUP_KEY=YOUR_64_CHARACTER_HEX_ENCRYPTION_KEY
```

- The backup key must be exactly 64 hexadecimal characters (256 bits). Keep it separate from Supabase credentials and never commit it.
- Instead of `BELIKA_BACKUP_KEY`, you may set `BELIKA_BACKUP_KEY_FILE` to a protected key file. The default key-file location is `~/.belika-keys/backup.key`.
- Set `BELIKA_BACKUP_DIR` to a durable directory outside the application/repository when the host provides persistent disk. The default is a temporary directory and may be lost when an ephemeral host is replaced.
- The Supabase service-role key is server-only. Never expose it to browser or Expo client variables.

Create the target bucket in Supabase Storage before enabling the feature. A private bucket is recommended. The uploaded database object is encrypted before it leaves the server; the encryption key is never uploaded. The local metadata sidecar, which contains database counts and integrity details, is not uploaded.

## Schedule and retention

When both Supabase credentials and a backup encryption key are configured, BELIKA:

1. Creates and uploads a verified encrypted full-database backup at server startup.
2. Schedules another backup every 24 hours.
3. Coalesces catalog and store-state changes into a backup 10 minutes after the latest change.
4. Before opening SQLite on startup, checks whether the local SQLite database and its WAL/SHM files are absent or empty. If so, it downloads the newest encrypted archive from `state/backups/`, verifies/decrypts it, runs the existing isolated restore validation, and restores it before BELIKA initializes the database. Existing non-empty local databases are never replaced by this automatic path.
5. If a configured cloud restore fails (or no backup key is configured), the error/warning is logged and startup continues with fallback/fresh SQLite so health checks pass unless `BELIKA_STRICT_CLOUD_BACKUP_RESTORE=true` is set.
6. Keeps a minimum of the newest two remote archives, up to 14 daily restore points, and up to four weekly restore points. The same retention policy is applied to local encrypted archives.

Objects are stored under `state/backups/` in the configured bucket. Existing `state/catalog.json` and `state/store-state.json` behavior remains separate.

## Important operational notes

- The feature is opt-in: without `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and a valid backup key, no full-database cloud backup is attempted.
- Uploads check HTTP success. Failures are logged and do not overwrite or delete the local encrypted archive.
- The encryption key must be preserved securely. A backup cannot be restored without the exact key used to encrypt it.
- Verify that the bucket's upload-size limit can accept the encrypted database. If the database exceeds that limit, Supabase will reject the upload and BELIKA will log the failure.
- A successful upload is not a substitute for periodically downloading a backup and running the existing restore dry-run against an isolated database.
