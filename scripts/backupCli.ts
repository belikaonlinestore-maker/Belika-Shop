import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BackupOperationError,
  createEncryptedBackup,
  createWalSafeSqliteSnapshot,
  generateBackupKeyFile,
  listBackups,
  pruneExpiredBackups,
  resolveBackupDirectory,
  resolveDatabasePaths,
  resolveDefaultKeyFilePath,
  restoreEncryptedBackup,
  verifyEncryptedBackup,
} from '../serverBackup.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

function parseArgs(argv: string[]) {
  const [command = 'help', ...rest] = argv;
  const flags = new Map<string, string | boolean>();
  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    if (!token.startsWith('--')) continue;
    const eqIndex = token.indexOf('=');
    if (eqIndex !== -1) {
      flags.set(token.slice(2, eqIndex), token.slice(eqIndex + 1));
      continue;
    }
    const key = token.slice(2);
    const next = rest[i + 1];
    if (next && !next.startsWith('--')) {
      flags.set(key, next);
      i += 1;
    } else {
      flags.set(key, true);
    }
  }
  return { command, flags };
}

function getStringFlag(flags: Map<string, string | boolean>, name: string): string | undefined {
  const value = flags.get(name);
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function getNumberFlag(flags: Map<string, string | boolean>, name: string): number | undefined {
  const raw = getStringFlag(flags, name);
  if (!raw) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function printHelp() {
  console.log(`BELIKA Database Backup & Recovery CLI (Phase 1 Group 0)

Commands:
  init-key                         Generate a 256-bit backup key file outside project & backup dirs
    [--key-file <path>] [--force]

  status                           Show resolved SQLite DB, WAL/SHM files, backup dir, and key path
    [--db <path>] [--backup-dir <dir>] [--key-file <path>]

  backup                           Checkpoint WAL, snapshot with VACUUM INTO, verify, encrypt, & prune
    [--db <path>] [--backup-dir <dir>] [--key-file <path>] [--reason <label>] [--no-prune]

  snapshot                         Create a WAL-safe read-only SQLite scratch copy via VACUUM INTO
    --out <scratch-path> [--db <path>] [--force]

  verify                           Decrypt, authenticate, check integrity/counts, and run app dry-run
    --file <filename-or-path> [--backup-dir <dir>] [--key-file <path>]

  restore                          Verify + dry-run first; requires --confirm-live-restore to swap live DB
    --file <filename-or-path> [--dry-run | --confirm-live-restore] [--skip-safety-backup]
    [--db <path>] [--backup-dir <dir>] [--key-file <path>]

  list                             List encrypted backups in BELIKA_BACKUP_DIR
    [--backup-dir <dir>]

  prune                            Apply retention policy to expired backups
    [--backup-dir <dir>] [--keep-min <n>] [--keep-daily <n>] [--keep-weekly <n>]
`);
}

async function main() {
  const { command, flags } = parseArgs(process.argv.slice(2));
  const common = {
    baseDir: PROJECT_ROOT,
    projectRoot: PROJECT_ROOT,
    dbPath: getStringFlag(flags, 'db'),
    backupDir: getStringFlag(flags, 'backup-dir'),
    keyFile: getStringFlag(flags, 'key-file'),
  };

  if (command === 'help' || command === '--help' || command === '-h') {
    printHelp();
    return;
  }

  if (command === 'init-key') {
    const result = generateBackupKeyFile({
      ...common,
      overwrite: flags.get('force') === true,
    });
    console.log(
      JSON.stringify(
        {
          ok: true,
          keyFilePath: result.keyFilePath,
          keyFingerprint: result.keyFingerprint,
          note: 'Key generated with 0600 permissions outside both project and backup directories. Back up this key separately (e.g., offline USB / password manager).',
        },
        null,
        2,
      ),
    );
    return;
  }

  if (command === 'status') {
    const dbPaths = resolveDatabasePaths(common);
    const backupDir = resolveBackupDirectory(common);
    const keyFile = resolveDefaultKeyFilePath(common);
    const backups = listBackups(common);
    console.log(
      JSON.stringify(
        {
          db: dbPaths,
          backupDir,
          keySourceHint: process.env.BELIKA_BACKUP_KEY
            ? 'BELIKA_BACKUP_KEY env var (set)'
            : keyFile,
          backupCount: backups.length,
          latestBackup: backups[0] ?? null,
        },
        null,
        2,
      ),
    );
    return;
  }

  if (command === 'backup') {
    const result = createEncryptedBackup({
      ...common,
      reason: getStringFlag(flags, 'reason') ?? 'manual-cli',
      applyRetention: flags.get('no-prune') !== true,
    });
    console.log(JSON.stringify({ ok: true, ...result }, null, 2));
    return;
  }

  if (command === 'snapshot') {
    const out = getStringFlag(flags, 'out');
    if (!out) {
      throw new BackupOperationError(
        'SNAPSHOT_OUTPUT_INVALID',
        'cli-args',
        'Missing required --out <scratch.sqlite> argument.',
        'Pass --out /tmp/belika-scratch/scratch.sqlite outside the project directory.',
      );
    }
    const result = createWalSafeSqliteSnapshot({
      baseDir: PROJECT_ROOT,
      projectRoot: PROJECT_ROOT,
      dbPath: common.dbPath,
      outputDbPath: out,
      overwrite: flags.get('force') === true,
    });
    console.log(JSON.stringify({ ok: true, ...result }, null, 2));
    return;
  }

  if (command === 'list') {
    const entries = listBackups(common);
    console.log(JSON.stringify({ backupDir: resolveBackupDirectory(common), count: entries.length, backups: entries }, null, 2));
    return;
  }

  if (command === 'verify') {
    const file = getStringFlag(flags, 'file');
    if (!file) {
      throw new BackupOperationError(
        'BACKUP_FILE_NOT_FOUND',
        'cli-args',
        'Missing required --file <backup.sqlite.enc> argument.',
        'Run "npm run backup:list" and pass --file <filename>.',
      );
    }
    const result = verifyEncryptedBackup({
      ...common,
      backupFilePath: file,
      runAppDryRun: true,
    });
    console.log(JSON.stringify({ ok: true, verification: result }, null, 2));
    return;
  }

  if (command === 'prune') {
    const result = pruneExpiredBackups({
      ...common,
      retentionPolicy: {
        keepMinimumLatest: getNumberFlag(flags, 'keep-min'),
        keepDailyDays: getNumberFlag(flags, 'keep-daily'),
        keepWeeklyWeeks: getNumberFlag(flags, 'keep-weekly'),
      },
    });
    console.log(JSON.stringify({ ok: true, ...result }, null, 2));
    return;
  }

  if (command === 'restore') {
    const file = getStringFlag(flags, 'file');
    if (!file) {
      throw new BackupOperationError(
        'BACKUP_FILE_NOT_FOUND',
        'cli-args',
        'Missing required --file <backup.sqlite.enc> argument.',
        'Run "npm run backup:list" and pass --file <filename>.',
      );
    }
    const confirmLive = flags.get('confirm-live-restore') === true;
    const forceDryRun = flags.get('dry-run') === true || !confirmLive;
    const result = await restoreEncryptedBackup({
      ...common,
      backupFilePath: file,
      dryRunOnly: forceDryRun,
      createSafetyBackup: flags.get('skip-safety-backup') !== true,
    });

    if (forceDryRun && !flags.get('dry-run')) {
      console.log(
        'Dry-run verification PASSED. Live database was NOT changed.\n' +
          'Stop the BELIKA server, then re-run with --confirm-live-restore to perform the live database swap.\n',
      );
    }
    console.log(JSON.stringify({ ok: true, ...result }, null, 2));
    return;
  }

  printHelp();
  process.exitCode = 1;
}

main().catch((err) => {
  if (err instanceof BackupOperationError) {
    console.error(
      JSON.stringify(
        {
          ok: false,
          code: err.code,
          phase: err.phase,
          error: err.message,
          recoveryHint: err.recoveryHint,
        },
        null,
        2,
      ),
    );
  } else {
    console.error(
      JSON.stringify(
        {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        },
        null,
        2,
      ),
    );
  }
  process.exitCode = 1;
});
