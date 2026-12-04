# BELIKA Encrypted Backup & Recovery Guide (Phase 1 — Group 0)

This guide covers zero-cost (`ETB 0`), Node.js native encrypted SQLite backups, verification, dry-run checks, retention pruning, and live recovery for BELIKA.

---

## 1. Database & Secret Isolation Architecture

### Live SQLite Database Resolution
BELIKA resolves the active SQLite database in this order (`serverDb.ts` & `serverBackup.ts`):
1. `BELIKA_DB_PATH` environment variable (if set)
2. `<project-root>/belika.db` (if present — active in this workspace alongside `belika.db-wal` and `belika.db-shm`)
3. `<project-root>/.belika_store.sqlite` (fallback)

### Strict Key & Backup Isolation Rules
- **Encrypted backups** live outside the project repository by default (`../belika-backups` or `BELIKA_BACKUP_DIR`) with directory mode `0700` and file mode `0600`.
- **Encryption key** (`AES-256-GCM`, 256-bit / 64 hex chars) lives **separately** from both the project directory and the backup directory (`~/.belika-keys/backup.key` with mode `0600`, or `BELIKA_BACKUP_KEY` / `BELIKA_BACKUP_KEY_FILE`).
- Storing a key inside the backup folder or inside the project directory is **rejected automatically**.
- Keep an offline copy of your key (e.g., password manager or encrypted USB drive). Without the key, encrypted `.sqlite.enc` backups cannot be decrypted.

---

## 2. Initial Setup (One-Time)

1. Generate the 256-bit encryption key outside the project and backup directories:
   ```bash
   npm run backup:init-key
   ```
   Or inspect paths & current status:
   ```bash
   npm run backup:status
   ```
2. Optionally configure custom paths in `.env` (never commit `.env`):
   ```env
   BELIKA_DB_PATH=
   BELIKA_BACKUP_DIR=/var/backups/belika
   BELIKA_BACKUP_KEY_FILE=/etc/belika/backup.key
   ```

---

## 3. Creating & Verifying Encrypted Backups

- **Create an encrypted backup:**
  ```bash
  npm run backup:create
  ```
  What this does safely:
  1. Checks disk free space on both the database volume and backup volume.
  2. Runs `PRAGMA busy_timeout = 5000; PRAGMA wal_checkpoint(TRUNCATE);` to flush WAL frames cleanly.
  3. Uses SQLite `VACUUM INTO` to write a consistent single-file snapshot in an isolated temporary directory (`0700`).
  4. Runs `PRAGMA integrity_check`, `PRAGMA quick_check`, `PRAGMA foreign_key_check`, checks all 17 BELIKA tables, verifies account credential integrity, order JSON validity, and variant stock invariants.
  5. Encrypts the snapshot using `AES-256-GCM` with a random 12-byte IV, authenticated header (`AAD`), and 16-byte authentication tag (`BELIKAB1` envelope).
  6. Writes a non-secret `.meta.json` sidecar (counts, checksums, timestamps — zero PII/passwords/keys).
  7. Immediately decrypts and executes a **dry-run `BelikaStoreDatabase` bootstrap test** in an isolated temporary directory before reporting success.
  8. Logs to `backup-audit.log`, securely overwrites & removes temporary plaintext files, and runs retention pruning.

- **List stored backups:**
  ```bash
  npm run backup:list
  ```

- **Verify any existing backup archive + dry-run:**
  ```bash
  npm run backup:verify -- --file belika-backup-<timestamp>-<id>.sqlite.enc
  ```

---

## 4. Retention Policy

Default retention (runs automatically after `backup:create`, or manually via `npx tsx scripts/backupCli.ts prune`):
- Keeps the newest **7** backups unconditionally.
- Keeps the newest backup per UTC day for **14** days.
- Keeps the newest backup per ISO week for **4** additional weeks.
- Securely overwrites and deletes expired `.sqlite.enc` + `.meta.json` files.

---

## 5. Safe Live Recovery Procedure

Always run a **dry-run first**, then stop the server before replacing the live database:

1. **Dry-run restore test (does NOT touch the live DB):**
   ```bash
   npx tsx scripts/backupCli.ts restore --file belika-backup-<timestamp>-<id>.sqlite.enc --dry-run
   ```
2. **Stop the BELIKA server** so no writes occur during swap (`Ctrl+C`, `systemctl stop belika`, or `pm2 stop belika`). Live restore acquires an exclusive restore lock and checks active SQLite / file descriptors—if the database is still open in another process, restore refuses with `TARGET_DB_IN_USE` before modifying anything.
3. **Execute live restore:**
   ```bash
   npx tsx scripts/backupCli.ts restore --file belika-backup-<timestamp>-<id>.sqlite.enc --confirm-live-restore
   ```
   What happens during live restore:
   - Decrypts and validates checksums, integrity, all 17 tables, and runs an isolated dry-run bootstrap **before** touching the live database.
   - Verifies exclusive database access (`TARGET_DB_IN_USE` / `.restore.lock` guard) so an active running server can never be silently swapped underneath open handles.
   - Automatically takes an encrypted **pre-restore safety backup** of the current live database first (unless `--skip-safety-backup` is passed for a corrupt DB).
   - Removes stale `-wal` and `-shm` files so old WAL frames cannot replay onto the restored file.
   - Atomically swaps the verified SQLite file into place (`0600`), enables WAL mode, re-runs `PRAGMA integrity_check` and baseline count verification, and wipes temporary plaintext files.
4. **Restart the BELIKA server** (`npm run dev` or `npm start`) and confirm `/api/health` and Owner Console counts.

---

## 6. Safe Testing Without Touching Live Data

Never test restore commands directly against `belika.db` and **never copy a live WAL database with `cp`** (`cp belika.db` can omit committed transactions still held in `belika.db-wal`).

To run the automated test suite safely against isolated temporary databases in `/tmp`:
```bash
npm test
```

To test backup, verification, dry-run, and restore manually against an isolated WAL-safe scratch database:
```bash
TMP_DIR=$(mktemp -d)

# 1. Create a WAL-safe read-only snapshot using Node.js native node:sqlite VACUUM INTO
#    (captures committed belika.db + belika.db-wal transactions without writing to belika.db)
npx tsx scripts/backupCli.ts snapshot --out "$TMP_DIR/scratch.sqlite"

# 2. Generate an isolated scratch encryption key outside project and backup directories
npx tsx scripts/backupCli.ts init-key \
  --backup-dir "$TMP_DIR/backups" \
  --key-file "$TMP_DIR/keys/test.key"

# 3. Create an encrypted backup strictly from the scratch database
npx tsx scripts/backupCli.ts backup \
  --db "$TMP_DIR/scratch.sqlite" \
  --backup-dir "$TMP_DIR/backups" \
  --key-file "$TMP_DIR/keys/test.key"

# 4. Inspect backup filename and test verify + dry-run + scratch restore (--db targets ONLY scratch.sqlite)
BK_FILE=$(node -e "const fs=require('fs'),p=require('path');const f=fs.readdirSync('$TMP_DIR/backups').find(x=>x.endsWith('.sqlite.enc'));console.log(f);")

npx tsx scripts/backupCli.ts verify \
  --file "$BK_FILE" \
  --backup-dir "$TMP_DIR/backups" \
  --key-file "$TMP_DIR/keys/test.key"

npx tsx scripts/backupCli.ts restore \
  --file "$BK_FILE" \
  --db "$TMP_DIR/scratch.sqlite" \
  --backup-dir "$TMP_DIR/backups" \
  --key-file "$TMP_DIR/keys/test.key" \
  --dry-run

npx tsx scripts/backupCli.ts restore \
  --file "$BK_FILE" \
  --db "$TMP_DIR/scratch.sqlite" \
  --backup-dir "$TMP_DIR/backups" \
  --key-file "$TMP_DIR/keys/test.key" \
  --confirm-live-restore

# 5. Clean up scratch files
rm -rf "$TMP_DIR"
```

