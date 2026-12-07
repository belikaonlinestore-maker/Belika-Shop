import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_BRANCHES } from './shared/belikaDomain.ts';
import { BelikaStoreDatabase } from './serverDb.ts';

export const BACKUP_FORMAT_MAGIC = Buffer.from('BELIKAB1', 'ascii'); // 8 bytes
export const BACKUP_FORMAT_VERSION = 'belika-sqlite-aes-256-gcm-v1';
export const DEFAULT_MIN_FREE_BYTES = 100 * 1024 * 1024; // 100 MiB floor

export const ALL_BELIKA_TABLES = [
  'accounts',
  'sessions',
  'pending_otps',
  'orders',
  'payment_verifications',
  'waitlist',
  'support_messages',
  'notifications',
  'store_kv',
  'categories',
  'stock_movements',
  'product_reviews',
  'shop_sales',
  'products',
  'product_variants',
  'workspace_tasks',
  'workspace_audit',
  'rate_limits',
  'auth_lockouts',
  'change_journal',
  'customer_addresses',
  'customer_wishlist',
  'return_requests',
  'customer_carts',
  'customer_recently_viewed',
  'price_alerts',
  'shared_wishlists',
  'loyalty_ledger',
  'stock_transfers',
  'suppliers',
  'purchase_orders',
  'marketing_campaigns',
] as const;

export type BelikaTableName = (typeof ALL_BELIKA_TABLES)[number];

export type BackupErrorCode =
  | 'SOURCE_DB_NOT_FOUND'
  | 'BACKUP_DIR_INSIDE_PROJECT'
  | 'KEY_NOT_FOUND'
  | 'KEY_INVALID_FORMAT'
  | 'KEY_INSIDE_BACKUP_DIR'
  | 'KEY_INSIDE_PROJECT_ROOT'
  | 'KEY_FILE_INSECURE_PERMISSIONS'
  | 'KEY_FILE_EXISTS'
  | 'INSUFFICIENT_DISK_SPACE'
  | 'PATH_OUTSIDE_BACKUP_DIR'
  | 'BACKUP_FILE_NOT_FOUND'
  | 'INVALID_BACKUP_ENVELOPE'
  | 'DECRYPT_OR_AUTH_FAILED'
  | 'CHECKSUM_MISMATCH'
  | 'SQLITE_INTEGRITY_FAILED'
  | 'BASELINE_MISMATCH'
  | 'DRY_RUN_FAILED'
  | 'TARGET_DB_IN_USE'
  | 'RESTORE_LOCK_HELD'
  | 'SNAPSHOT_OUTPUT_INVALID'
  | 'BACKUP_OPERATION_FAILED';

export class BackupOperationError extends Error {
  public readonly code: BackupErrorCode;
  public readonly phase: string;
  public readonly recoveryHint: string;

  constructor(code: BackupErrorCode, phase: string, message: string, recoveryHint: string) {
    super(message);
    this.name = 'BackupOperationError';
    this.code = code;
    this.phase = phase;
    this.recoveryHint = recoveryHint;
  }
}

export type ResolvedDatabasePaths = {
  baseDir: string;
  dbPath: string;
  walPath: string;
  shmPath: string;
  exists: boolean;
  dbBytes: number;
  walBytes: number;
  shmBytes: number;
  totalBytes: number;
};

export type DatabaseBaselineReport = {
  integrityCheck: string;
  quickCheck: string;
  foreignKeyErrors: number;
  missingTables: BelikaTableName[];
  tableCounts: Record<BelikaTableName, number>;
  accountStats: {
    total: number;
    active: number;
    owners: number;
    merchants: number;
    customers: number;
    invalidCredentials: number;
  };
  orderStats: {
    total: number;
    invalidJson: number;
    totalAmountSum: number;
  };
  inventoryStats: {
    products: number;
    variants: number;
    totalVariantStock: number;
    negativeStockVariants: number;
  };
};

export type BackupEnvelopeHeader = {
  format: typeof BACKUP_FORMAT_VERSION;
  backupId: string;
  createdAt: string;
  keyFingerprint: string;
  plaintextSha256: string;
  plaintextBytes: number;
};

export type BackupMetadataSidecar = {
  format: typeof BACKUP_FORMAT_VERSION;
  backupId: string;
  createdAt: string;
  fileName: string;
  reason: string;
  keyFingerprint: string;
  plaintextBytes: number;
  plaintextSha256: string;
  ciphertextBytes: number;
  ciphertextSha256: string;
  baseline: DatabaseBaselineReport;
};

export type RetentionPolicy = {
  keepMinimumLatest?: number;
  keepDailyDays?: number;
  keepWeeklyWeeks?: number;
};

export type BackupCommonOptions = {
  baseDir?: string;
  projectRoot?: string;
  dbPath?: string;
  backupDir?: string;
  keyFile?: string;
  keyHex?: string;
  env?: NodeJS.ProcessEnv;
};

export type CreateBackupOptions = BackupCommonOptions & {
  reason?: string;
  minFreeBytes?: number;
  applyRetention?: boolean;
  retentionPolicy?: RetentionPolicy;
};

export type CreateBackupResult = {
  backupId: string;
  createdAt: string;
  backupFilePath: string;
  metadataFilePath: string;
  auditLogPath: string;
  sourceDbPath: string;
  backupDir: string;
  keyFingerprint: string;
  plaintextBytes: number;
  ciphertextBytes: number;
  plaintextSha256: string;
  ciphertextSha256: string;
  baseline: DatabaseBaselineReport;
  prunedFiles: string[];
};

export type VerifyBackupOptions = BackupCommonOptions & {
  backupFilePath: string;
  runAppDryRun?: boolean;
};

export type VerifyBackupResult = {
  valid: true;
  backupId: string;
  createdAt: string;
  backupFilePath: string;
  metadataFilePath?: string;
  keyFingerprint: string;
  plaintextBytes: number;
  ciphertextBytes: number;
  plaintextSha256: string;
  ciphertextSha256: string;
  baseline: DatabaseBaselineReport;
  dryRunPassed: boolean;
  dryRunAccountCount?: number;
  dryRunOrderCount?: number;
  dryRunProductCount?: number;
};

export type RestoreBackupOptions = BackupCommonOptions & {
  backupFilePath: string;
  dryRunOnly?: boolean;
  createSafetyBackup?: boolean;
  minFreeBytes?: number;
  applyRetention?: boolean;
  retentionPolicy?: RetentionPolicy;
  onBeforeSwap?: () => void | Promise<void>;
};

export type RestoreBackupResult = {
  restored: boolean;
  dryRunOnly: boolean;
  targetDbPath: string;
  backupFilePath: string;
  backupId: string;
  safetyBackupPath?: string;
  verification: VerifyBackupResult;
  postRestoreBaseline?: DatabaseBaselineReport;
  auditLogPath: string;
};

export type ListedBackupEntry = {
  fileName: string;
  backupFilePath: string;
  metadataFilePath?: string;
  createdAt: string;
  backupId?: string;
  ciphertextBytes: number;
  plaintextBytes?: number;
  keyFingerprint?: string;
  reason?: string;
  hasMetadata: boolean;
};

function realpathDeepest(targetPath: string): string {
  const abs = path.resolve(targetPath);
  const trailing: string[] = [];
  let cursor = abs;
  while (true) {
    if (fs.existsSync(cursor)) {
      const real = fs.realpathSync(cursor);
      return trailing.length > 0 ? path.join(real, ...trailing.reverse()) : real;
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) {
      return abs;
    }
    trailing.push(path.basename(cursor));
    cursor = parent;
  }
}

export function isPathInside(candidatePath: string, containerDir: string): boolean {
  const candidate = realpathDeepest(candidatePath);
  const container = realpathDeepest(containerDir);
  if (candidate === container) return true;
  const prefix = container.endsWith(path.sep) ? container : `${container}${path.sep}`;
  return candidate.startsWith(prefix);
}

export function resolveSafeFileInside(containerDir: string, filePath: string): string {
  const resolvedContainer = realpathDeepest(containerDir);
  const rawCandidate = path.isAbsolute(filePath)
    ? filePath
    : path.resolve(resolvedContainer, filePath);
  const resolvedCandidate = realpathDeepest(rawCandidate);
  const prefix = resolvedContainer.endsWith(path.sep)
    ? resolvedContainer
    : `${resolvedContainer}${path.sep}`;
  if (!resolvedCandidate.startsWith(prefix)) {
    throw new BackupOperationError(
      'PATH_OUTSIDE_BACKUP_DIR',
      'path-validation',
      `Backup file path "${filePath}" resolves outside the configured backup directory "${resolvedContainer}".`,
      'Pass a backup filename or path located strictly inside BELIKA_BACKUP_DIR.',
    );
  }
  return resolvedCandidate;
}

export function resolveProjectRoot(options: Pick<BackupCommonOptions, 'baseDir' | 'projectRoot'> = {}): string {
  return path.resolve(options.projectRoot ?? options.baseDir ?? process.cwd());
}

export function resolveDatabasePaths(
  options: Pick<BackupCommonOptions, 'baseDir' | 'dbPath' | 'env'> = {},
): ResolvedDatabasePaths {
  const env = options.env ?? process.env;
  const baseDir = path.resolve(options.baseDir ?? process.cwd());
  const explicit = options.dbPath?.trim() || env.BELIKA_DB_PATH?.trim() || '';
  const belikaDbPath = path.resolve(baseDir, 'belika.db');
  const dbPath = explicit
    ? path.resolve(explicit)
    : fs.existsSync(belikaDbPath)
      ? belikaDbPath
      : path.resolve(baseDir, '.belika_store.sqlite');
  const walPath = `${dbPath}-wal`;
  const shmPath = `${dbPath}-shm`;
  const exists = fs.existsSync(dbPath);
  const dbBytes = exists ? fs.statSync(dbPath).size : 0;
  const walBytes = fs.existsSync(walPath) ? fs.statSync(walPath).size : 0;
  const shmBytes = fs.existsSync(shmPath) ? fs.statSync(shmPath).size : 0;
  return {
    baseDir,
    dbPath,
    walPath,
    shmPath,
    exists,
    dbBytes,
    walBytes,
    shmBytes,
    totalBytes: dbBytes + walBytes + shmBytes,
  };
}

export function resolveBackupDirectory(options: BackupCommonOptions = {}): string {
  const env = options.env ?? process.env;
  const projectRoot = resolveProjectRoot(options);
  const configured = options.backupDir?.trim() || env.BELIKA_BACKUP_DIR?.trim() || '';
  let resolved: string;
  if (configured) {
    resolved = path.resolve(configured);
  } else {
    const parent = path.dirname(projectRoot);
    resolved =
      parent !== projectRoot
        ? path.resolve(parent, 'belika-backups')
        : path.resolve(os.homedir(), 'belika-backups');
  }

  if (isPathInside(resolved, projectRoot)) {
    throw new BackupOperationError(
      'BACKUP_DIR_INSIDE_PROJECT',
      'config-validation',
      `Backup directory "${resolved}" cannot reside inside the project directory "${projectRoot}".`,
      'Set BELIKA_BACKUP_DIR to a directory outside the application source tree (e.g., ../belika-backups or /var/backups/belika).',
    );
  }
  return resolved;
}

export function resolveDefaultKeyFilePath(
  options: Pick<BackupCommonOptions, 'keyFile' | 'env'> = {},
): string {
  const env = options.env ?? process.env;
  const configured = options.keyFile?.trim() || env.BELIKA_BACKUP_KEY_FILE?.trim() || '';
  if (configured) {
    return path.resolve(configured);
  }
  return path.resolve(os.homedir(), '.belika-keys', 'backup.key');
}

export function assertKeyFileIsolation(
  keyFilePath: string,
  backupDir: string,
  projectRoot: string,
): void {
  if (isPathInside(keyFilePath, backupDir)) {
    throw new BackupOperationError(
      'KEY_INSIDE_BACKUP_DIR',
      'key-isolation',
      `Refusing key path "${keyFilePath}" inside backup directory "${backupDir}".`,
      'Move the backup encryption key to a separate protected location outside BELIKA_BACKUP_DIR.',
    );
  }
  if (isPathInside(keyFilePath, projectRoot)) {
    throw new BackupOperationError(
      'KEY_INSIDE_PROJECT_ROOT',
      'key-isolation',
      `Refusing key path "${keyFilePath}" inside public project directory "${projectRoot}".`,
      'Move the backup encryption key outside the workspace repository (e.g., ~/.belika-keys/backup.key or BELIKA_BACKUP_KEY).',
    );
  }
}

export function computeKeyFingerprint(keyBuffer: Buffer): string {
  return crypto
    .createHash('sha256')
    .update('belika-backup-key-fp-v1:')
    .update(keyBuffer)
    .digest('hex')
    .slice(0, 12);
}

function parseHexKey(raw: string, sourceLabel: string): Buffer {
  const trimmed = raw.trim();
  if (!/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    throw new BackupOperationError(
      'KEY_INVALID_FORMAT',
      'key-load',
      `Backup encryption key from ${sourceLabel} must be exactly 64 hexadecimal characters (256 bits).`,
      'Generate a valid 256-bit key with "npm run backup:init-key" or 32 random hex bytes.',
    );
  }
  return Buffer.from(trimmed, 'hex');
}

export function generateBackupKeyFile(
  options: Pick<BackupCommonOptions, 'keyFile' | 'backupDir' | 'baseDir' | 'projectRoot' | 'env'> & {
    overwrite?: boolean;
  } = {},
): { keyFilePath: string; keyFingerprint: string } {
  const projectRoot = resolveProjectRoot(options);
  const backupDir = resolveBackupDirectory(options);
  const keyFilePath = resolveDefaultKeyFilePath(options);

  assertKeyFileIsolation(keyFilePath, backupDir, projectRoot);

  if (fs.existsSync(keyFilePath) && !options.overwrite) {
    throw new BackupOperationError(
      'KEY_FILE_EXISTS',
      'key-generation',
      `Backup key file already exists at "${keyFilePath}".`,
      'Keep using the existing key so prior backups remain readable, or pass --force only if rotating keys intentionally.',
    );
  }

  const parentDir = path.dirname(keyFilePath);
  fs.mkdirSync(parentDir, { recursive: true, mode: 0o700 });
  if (process.platform !== 'win32') {
    fs.chmodSync(parentDir, 0o700);
  }

  const keyBuf = crypto.randomBytes(32);
  try {
    const hex = `${keyBuf.toString('hex')}\n`;
    fs.writeFileSync(keyFilePath, hex, { encoding: 'utf8', mode: 0o600 });
    if (process.platform !== 'win32') {
      fs.chmodSync(keyFilePath, 0o600);
    }
    return {
      keyFilePath,
      keyFingerprint: computeKeyFingerprint(keyBuf),
    };
  } finally {
    keyBuf.fill(0);
  }
}

export function loadBackupKey(
  options: BackupCommonOptions = {},
): { keyBuffer: Buffer; keyFingerprint: string; source: 'option' | 'env' | 'file' } {
  const env = options.env ?? process.env;
  const projectRoot = resolveProjectRoot(options);
  const backupDir = resolveBackupDirectory(options);

  const inlineHex = options.keyHex?.trim() || '';
  if (inlineHex) {
    const keyBuffer = parseHexKey(inlineHex, 'options.keyHex');
    return { keyBuffer, keyFingerprint: computeKeyFingerprint(keyBuffer), source: 'option' };
  }

  const envHex = env.BELIKA_BACKUP_KEY?.trim() || '';
  if (envHex && !options.keyFile) {
    const keyBuffer = parseHexKey(envHex, 'BELIKA_BACKUP_KEY');
    return { keyBuffer, keyFingerprint: computeKeyFingerprint(keyBuffer), source: 'env' };
  }

  const keyFilePath = resolveDefaultKeyFilePath(options);
  assertKeyFileIsolation(keyFilePath, backupDir, projectRoot);

  if (!fs.existsSync(keyFilePath)) {
    throw new BackupOperationError(
      'KEY_NOT_FOUND',
      'key-load',
      `Backup encryption key was not found (checked BELIKA_BACKUP_KEY and "${keyFilePath}").`,
      'Run "npm run backup:init-key" or set BELIKA_BACKUP_KEY / BELIKA_BACKUP_KEY_FILE outside the project and backup directories.',
    );
  }

  if (process.platform !== 'win32') {
    const stat = fs.statSync(keyFilePath);
    if ((stat.mode & 0o077) !== 0) {
      throw new BackupOperationError(
        'KEY_FILE_INSECURE_PERMISSIONS',
        'key-load',
        `Key file "${keyFilePath}" has overly broad permissions (${(stat.mode & 0o777).toString(8)}).`,
        `Restrict permissions with "chmod 600 ${keyFilePath}" before creating or restoring backups.`,
      );
    }
  }

  const raw = fs.readFileSync(keyFilePath, 'utf8');
  const keyBuffer = parseHexKey(raw, `file "${keyFilePath}"`);
  return { keyBuffer, keyFingerprint: computeKeyFingerprint(keyBuffer), source: 'file' };
}

function getAvailableFreeBytes(dirPath: string): number {
  const existing = realpathDeepest(dirPath);
  let target = existing;
  while (!fs.existsSync(target)) {
    const parent = path.dirname(target);
    if (parent === target) break;
    target = parent;
  }
  const stat = fs.statfsSync(target);
  return Number(stat.bavail) * Number(stat.bsize);
}

function assertDiskSpaceAvailable(dirPath: string, requiredBytes: number, phase: string, label: string): void {
  const freeBytes = getAvailableFreeBytes(dirPath);
  if (freeBytes < requiredBytes) {
    throw new BackupOperationError(
      'INSUFFICIENT_DISK_SPACE',
      phase,
      `Insufficient free disk space on ${label} ("${dirPath}"): ${Math.floor(freeBytes / (1024 * 1024))} MiB available, ${Math.ceil(requiredBytes / (1024 * 1024))} MiB required.`,
      `Free up disk space on "${dirPath}" or move the directory to a volume with adequate space.`,
    );
  }
}

function secureWipeAndUnlink(filePath: string): void {
  if (!fs.existsSync(filePath)) return;
  try {
    const stat = fs.statSync(filePath);
    if (stat.isFile() && stat.size > 0) {
      const fd = fs.openSync(filePath, 'r+');
      try {
        const zeroChunk = Buffer.alloc(Math.min(stat.size, 65536), 0);
        let offset = 0;
        while (offset < stat.size) {
          const toWrite = Math.min(zeroChunk.length, stat.size - offset);
          fs.writeSync(fd, zeroChunk, 0, toWrite, offset);
          offset += toWrite;
        }
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }
    }
  } catch {
    // Best-effort overwrite before unlink
  }
  try {
    fs.unlinkSync(filePath);
  } catch {
    // Ignore if already deleted
  }
}

function appendAuditLog(
  backupDir: string,
  event: {
    action: 'INIT_KEY' | 'BACKUP_CREATE' | 'BACKUP_VERIFY' | 'BACKUP_RESTORE' | 'BACKUP_DRY_RUN' | 'BACKUP_PRUNE' | 'BACKUP_ERROR';
    status: 'ok' | 'error';
    backupId?: string;
    fileName?: string;
    detail: string;
  },
): string {
  const logPath = path.join(backupDir, 'backup-audit.log');
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    action: event.action,
    status: event.status,
    ...(event.backupId ? { backupId: event.backupId } : {}),
    ...(event.fileName ? { fileName: event.fileName } : {}),
    detail: event.detail,
  });
  fs.appendFileSync(logPath, `${line}\n`, { encoding: 'utf8', mode: 0o640 });
  if (process.platform !== 'win32') {
    try {
      fs.chmodSync(logPath, 0o640);
    } catch {
      // Ignore chmod errors
    }
  }
  return logPath;
}

function escapeSqliteStringLiteral(value: string): string {
  return value.replace(/'/g, "''");
}

export function collectDatabaseBaseline(sqliteDb: DatabaseSync): DatabaseBaselineReport {
  const integrityRow = sqliteDb.prepare('PRAGMA integrity_check;').get() as
    | { integrity_check?: string }
    | undefined;
  const quickRow = sqliteDb.prepare('PRAGMA quick_check;').get() as
    | { quick_check?: string }
    | undefined;
  const fkRows = sqliteDb.prepare('PRAGMA foreign_key_check;').all() as Array<Record<string, unknown>>;

  const tableRows = sqliteDb
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table';")
    .all() as Array<{ name: string }>;
  const existingTables = new Set(tableRows.map((row) => row.name));

  const missingTables: BelikaTableName[] = [];
  const tableCounts = {} as Record<BelikaTableName, number>;
  for (const table of ALL_BELIKA_TABLES) {
    if (!existingTables.has(table)) {
      missingTables.push(table);
      tableCounts[table] = 0;
      continue;
    }
    const row = sqliteDb.prepare(`SELECT COUNT(1) AS cnt FROM ${table}`).get() as
      | { cnt?: number }
      | undefined;
    tableCounts[table] = Number(row?.cnt ?? 0);
  }

  let accountStats = {
    total: tableCounts.accounts,
    active: 0,
    owners: 0,
    merchants: 0,
    customers: 0,
    invalidCredentials: 0,
  };
  if (existingTables.has('accounts')) {
    const rows = sqliteDb
      .prepare('SELECT role, active, salt, password_hash FROM accounts')
      .all() as Array<{
        role: string;
        active: number;
        salt: string | null;
        password_hash: string | null;
      }>;
    for (const acc of rows) {
      if (Number(acc.active) === 1) accountStats.active += 1;
      if (acc.role === 'owner') accountStats.owners += 1;
      else if (acc.role === 'merchant') accountStats.merchants += 1;
      else accountStats.customers += 1;
      if (!acc.salt || !acc.salt.trim() || !acc.password_hash || !acc.password_hash.trim()) {
        accountStats.invalidCredentials += 1;
      }
    }
  }

  const orderStats = {
    total: tableCounts.orders,
    invalidJson: 0,
    totalAmountSum: 0,
  };
  if (existingTables.has('orders')) {
    const rows = sqliteDb.prepare('SELECT data_json FROM orders').all() as Array<{ data_json: string }>;
    for (const row of rows) {
      try {
        const parsed = JSON.parse(row.data_json) as { total?: unknown };
        const total = Number(parsed?.total ?? 0);
        if (Number.isFinite(total)) {
          orderStats.totalAmountSum += total;
        } else {
          orderStats.invalidJson += 1;
        }
      } catch {
        orderStats.invalidJson += 1;
      }
    }
    orderStats.totalAmountSum = Math.round(orderStats.totalAmountSum * 100) / 100;
  }

  const inventoryStats = {
    products: tableCounts.products,
    variants: tableCounts.product_variants,
    totalVariantStock: 0,
    negativeStockVariants: 0,
  };
  if (existingTables.has('product_variants')) {
    const agg = sqliteDb
      .prepare(
        `SELECT COALESCE(SUM(stock), 0) AS total_stock,
                COALESCE(SUM(CASE WHEN stock < 0 THEN 1 ELSE 0 END), 0) AS neg_count
         FROM product_variants`,
      )
      .get() as { total_stock?: number; neg_count?: number } | undefined;
    inventoryStats.totalVariantStock = Number(agg?.total_stock ?? 0);
    inventoryStats.negativeStockVariants = Number(agg?.neg_count ?? 0);
  }

  return {
    integrityCheck: String(integrityRow?.integrity_check ?? 'unknown'),
    quickCheck: String(quickRow?.quick_check ?? 'unknown'),
    foreignKeyErrors: fkRows.length,
    missingTables,
    tableCounts,
    accountStats,
    orderStats,
    inventoryStats,
  };
}

function assertBaselineHealthy(baseline: DatabaseBaselineReport, phase: string): void {
  if (baseline.integrityCheck.toLowerCase() !== 'ok') {
    throw new BackupOperationError(
      'SQLITE_INTEGRITY_FAILED',
      phase,
      `SQLite PRAGMA integrity_check failed: ${baseline.integrityCheck}`,
      'Do not overwrite the live database with a corrupt snapshot. Choose an earlier verified backup.',
    );
  }
  if (baseline.quickCheck.toLowerCase() !== 'ok') {
    throw new BackupOperationError(
      'SQLITE_INTEGRITY_FAILED',
      phase,
      `SQLite PRAGMA quick_check failed: ${baseline.quickCheck}`,
      'Choose an earlier verified backup snapshot.',
    );
  }
  if (baseline.foreignKeyErrors > 0) {
    throw new BackupOperationError(
      'SQLITE_INTEGRITY_FAILED',
      phase,
      `SQLite PRAGMA foreign_key_check reported ${baseline.foreignKeyErrors} foreign key violations.`,
      'Inspect database integrity or restore an earlier clean backup.',
    );
  }
  if (baseline.missingTables.length > 0) {
    throw new BackupOperationError(
      'SQLITE_INTEGRITY_FAILED',
      phase,
      `Snapshot is missing required BELIKA tables: ${baseline.missingTables.join(', ')}.`,
      'Ensure you are backing up/restoring a valid BELIKA SQLite database.',
    );
  }
  if (baseline.accountStats.invalidCredentials > 0) {
    throw new BackupOperationError(
      'SQLITE_INTEGRITY_FAILED',
      phase,
      `Snapshot contains ${baseline.accountStats.invalidCredentials} account record(s) missing salt/password_hash.`,
      'Do not restore a corrupted accounts table. Select an earlier clean backup.',
    );
  }
  if (baseline.orderStats.invalidJson > 0) {
    throw new BackupOperationError(
      'SQLITE_INTEGRITY_FAILED',
      phase,
      `Snapshot contains ${baseline.orderStats.invalidJson} order record(s) with invalid JSON payloads.`,
      'Select an earlier verified backup snapshot.',
    );
  }
  if (baseline.inventoryStats.negativeStockVariants > 0) {
    throw new BackupOperationError(
      'SQLITE_INTEGRITY_FAILED',
      phase,
      `Snapshot contains ${baseline.inventoryStats.negativeStockVariants} product variant(s) with negative stock.`,
      'Select an earlier verified backup snapshot.',
    );
  }
}

function assertBaselineMatchesMetadata(
  actual: DatabaseBaselineReport,
  expected: DatabaseBaselineReport,
  phase: string,
): void {
  for (const table of ALL_BELIKA_TABLES) {
    if (actual.tableCounts[table] !== expected.tableCounts[table]) {
      throw new BackupOperationError(
        'BASELINE_MISMATCH',
        phase,
        `Table "${table}" row count mismatch (expected ${expected.tableCounts[table]}, got ${actual.tableCounts[table]}).`,
        'Rejecting snapshot because row counts do not match recorded backup metadata.',
      );
    }
  }
  if (actual.orderStats.totalAmountSum !== expected.orderStats.totalAmountSum) {
    throw new BackupOperationError(
      'BASELINE_MISMATCH',
      phase,
      `Order total sum mismatch (expected ${expected.orderStats.totalAmountSum}, got ${actual.orderStats.totalAmountSum}).`,
      'Rejecting snapshot because financial order totals do not match backup metadata.',
    );
  }
  if (actual.inventoryStats.totalVariantStock !== expected.inventoryStats.totalVariantStock) {
    throw new BackupOperationError(
      'BASELINE_MISMATCH',
      phase,
      `Inventory stock sum mismatch (expected ${expected.inventoryStats.totalVariantStock}, got ${actual.inventoryStats.totalVariantStock}).`,
      'Rejecting snapshot because inventory stock sum does not match backup metadata.',
    );
  }
}

function encryptSqliteSnapshot(
  plaintextBuffer: Buffer,
  keyBuffer: Buffer,
  header: BackupEnvelopeHeader,
): Buffer {
  const iv = crypto.randomBytes(12);
  const headerBuffer = Buffer.from(JSON.stringify(header), 'utf8');
  const headerLenBuffer = Buffer.alloc(4);
  headerLenBuffer.writeUInt32BE(headerBuffer.length, 0);

  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuffer, iv);
  cipher.setAAD(headerBuffer);
  const encrypted = Buffer.concat([cipher.update(plaintextBuffer), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return Buffer.concat([BACKUP_FORMAT_MAGIC, iv, authTag, headerLenBuffer, headerBuffer, encrypted]);
}

function decryptSqliteSnapshot(
  envelopeBuffer: Buffer,
  keyBuffer: Buffer,
  expectedFingerprint: string,
): { header: BackupEnvelopeHeader; plaintextBuffer: Buffer } {
  const minSize = BACKUP_FORMAT_MAGIC.length + 12 + 16 + 4 + 2 + 1;
  if (envelopeBuffer.length < minSize) {
    throw new BackupOperationError(
      'INVALID_BACKUP_ENVELOPE',
      'envelope-parse',
      'Encrypted backup file is too small or truncated.',
      'Choose a complete .sqlite.enc backup file.',
    );
  }

  const magic = envelopeBuffer.subarray(0, 8);
  if (!crypto.timingSafeEqual(magic, BACKUP_FORMAT_MAGIC)) {
    throw new BackupOperationError(
      'INVALID_BACKUP_ENVELOPE',
      'envelope-parse',
      'Backup file does not carry the valid BELIKAB1 encrypted format signature.',
      'Ensure you selected a valid BELIKA encrypted backup (.sqlite.enc).',
    );
  }

  let offset = 8;
  const iv = envelopeBuffer.subarray(offset, offset + 12);
  offset += 12;
  const authTag = envelopeBuffer.subarray(offset, offset + 16);
  offset += 16;
  const headerLen = envelopeBuffer.readUInt32BE(offset);
  offset += 4;

  if (headerLen <= 0 || headerLen > 64 * 1024 || offset + headerLen >= envelopeBuffer.length) {
    throw new BackupOperationError(
      'INVALID_BACKUP_ENVELOPE',
      'envelope-parse',
      'Backup file header length is invalid or corrupted.',
      'Select another verified backup archive.',
    );
  }

  const headerBuffer = envelopeBuffer.subarray(offset, offset + headerLen);
  offset += headerLen;
  const ciphertext = envelopeBuffer.subarray(offset);

  let header: BackupEnvelopeHeader;
  try {
    header = JSON.parse(headerBuffer.toString('utf8')) as BackupEnvelopeHeader;
  } catch {
    throw new BackupOperationError(
      'INVALID_BACKUP_ENVELOPE',
      'envelope-parse',
      'Backup file header JSON is unreadable.',
      'Select another verified backup archive.',
    );
  }

  if (header.format !== BACKUP_FORMAT_VERSION || !header.plaintextSha256 || !header.backupId) {
    throw new BackupOperationError(
      'INVALID_BACKUP_ENVELOPE',
      'envelope-parse',
      'Backup file header metadata is incomplete or unsupported.',
      'Select a backup produced by BELIKA Group 0 backup tooling.',
    );
  }

  const keyMismatchLikely =
    Boolean(header.keyFingerprint) && header.keyFingerprint !== expectedFingerprint;

  let plaintextBuffer: Buffer;
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuffer, iv);
    decipher.setAAD(headerBuffer);
    decipher.setAuthTag(authTag);
    plaintextBuffer = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch {
    throw new BackupOperationError(
      'DECRYPT_OR_AUTH_FAILED',
      'decrypt',
      keyMismatchLikely
        ? `Backup decryption failed (key fingerprint mismatch: backup expects ${header.keyFingerprint}, current key is ${expectedFingerprint}).`
        : 'Backup AES-256-GCM authentication failed (wrong key or tampered/corrupted backup file).',
      keyMismatchLikely
        ? 'Provide the exact encryption key used when this backup was created.'
        : 'Verify you are using the correct key and try an earlier uncorrupted backup snapshot.',
    );
  }

  const actualSha256 = crypto.createHash('sha256').update(plaintextBuffer).digest('hex');
  if (actualSha256 !== header.plaintextSha256 || plaintextBuffer.length !== header.plaintextBytes) {
    plaintextBuffer.fill(0);
    throw new BackupOperationError(
      'CHECKSUM_MISMATCH',
      'checksum-verify',
      'Decrypted SQLite payload SHA-256 or byte length does not match envelope header.',
      'Rejecting backup; select an earlier clean snapshot.',
    );
  }

  return { header, plaintextBuffer };
}

function getUtcDayKey(isoOrMs: string | number): string {
  const d = new Date(isoOrMs);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function getIsoWeekKey(isoOrMs: string | number): string {
  const date = new Date(isoOrMs);
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function listBackups(options: BackupCommonOptions = {}): ListedBackupEntry[] {
  const backupDir = resolveBackupDirectory(options);
  if (!fs.existsSync(backupDir)) return [];

  const files = fs
    .readdirSync(backupDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sqlite.enc'));

  const entries: ListedBackupEntry[] = files.map((entry) => {
    const backupFilePath = path.join(backupDir, entry.name);
    const stat = fs.statSync(backupFilePath);
    const metaPath = `${backupFilePath}.meta.json`;
    let meta: Partial<BackupMetadataSidecar> | null = null;
    if (fs.existsSync(metaPath)) {
      try {
        meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as Partial<BackupMetadataSidecar>;
      } catch {
        meta = null;
      }
    }
    return {
      fileName: entry.name,
      backupFilePath,
      ...(fs.existsSync(metaPath) ? { metadataFilePath: metaPath } : {}),
      createdAt: meta?.createdAt || stat.mtime.toISOString(),
      backupId: meta?.backupId,
      ciphertextBytes: stat.size,
      plaintextBytes: meta?.plaintextBytes,
      keyFingerprint: meta?.keyFingerprint,
      reason: meta?.reason,
      hasMetadata: Boolean(meta),
    };
  });

  entries.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return entries;
}

export function pruneExpiredBackups(
  options: BackupCommonOptions & {
    retentionPolicy?: RetentionPolicy;
    nowMs?: number;
  } = {},
): { kept: string[]; pruned: string[] } {
  const backupDir = resolveBackupDirectory(options);
  const entries = listBackups(options);
  const keepMinimumLatest = Math.max(1, options.retentionPolicy?.keepMinimumLatest ?? 7);
  const keepDailyDays = Math.max(0, options.retentionPolicy?.keepDailyDays ?? 14);
  const keepWeeklyWeeks = Math.max(0, options.retentionPolicy?.keepWeeklyWeeks ?? 4);
  const nowMs = options.nowMs ?? Date.now();

  const dailyCutoffMs = nowMs - keepDailyDays * 24 * 60 * 60 * 1000;
  const weeklyCutoffMs = nowMs - (keepDailyDays + keepWeeklyWeeks * 7) * 24 * 60 * 60 * 1000;

  const seenDays = new Set<string>();
  const seenWeeks = new Set<string>();
  const kept: string[] = [];
  const pruned: string[] = [];

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const createdMs = Date.parse(entry.createdAt) || 0;
    let keep = false;

    if (i < keepMinimumLatest) {
      keep = true;
    } else if (createdMs >= dailyCutoffMs) {
      const dayKey = getUtcDayKey(createdMs);
      if (!seenDays.has(dayKey)) {
        seenDays.add(dayKey);
        keep = true;
      }
    } else if (createdMs >= weeklyCutoffMs) {
      const weekKey = getIsoWeekKey(createdMs);
      if (!seenWeeks.has(weekKey)) {
        seenWeeks.add(weekKey);
        keep = true;
      }
    }

    if (keep) {
      kept.push(entry.fileName);
    } else {
      secureWipeAndUnlink(entry.backupFilePath);
      if (entry.metadataFilePath) {
        secureWipeAndUnlink(entry.metadataFilePath);
      }
      pruned.push(entry.fileName);
    }
  }

  if (pruned.length > 0 && fs.existsSync(backupDir)) {
    appendAuditLog(backupDir, {
      action: 'BACKUP_PRUNE',
      status: 'ok',
      detail: `Retention pruned ${pruned.length} expired backup(s); kept ${kept.length} backup(s).`,
    });
  }

  return { kept, pruned };
}

function runDryRunAppBootstrap(
  decryptedSqlitePath: string,
  expectedBaseline: DatabaseBaselineReport,
): { accountCount: number; orderCount: number; productCount: number } {
  const dryRunDir = fs.mkdtempSync(path.join(os.tmpdir(), 'belika-dryrun-'));
  if (process.platform !== 'win32') {
    fs.chmodSync(dryRunDir, 0o700);
  }
  const dryRunDbPath = path.join(dryRunDir, 'dryrun.sqlite');
  let appDb: BelikaStoreDatabase | null = null;
  try {
    fs.copyFileSync(decryptedSqlitePath, dryRunDbPath);
    if (process.platform !== 'win32') {
      fs.chmodSync(dryRunDbPath, 0o600);
    }

    const defaultBranches: Record<string, Record<string, unknown>> = {
      Women: DEFAULT_BRANCHES.Women as unknown as Record<string, unknown>,
      Men: DEFAULT_BRANCHES.Men as unknown as Record<string, unknown>,
      Kids: DEFAULT_BRANCHES.Kids as unknown as Record<string, unknown>,
    };

    appDb = new BelikaStoreDatabase(dryRunDir, defaultBranches, undefined, dryRunDbPath);
    const accounts = appDb.getAllAccounts();
    const orders = appDb.getOrders(10000);
    const products = appDb.getProducts() ?? [];
    const categories = appDb.getCategories();
    const counts = appDb.getAllTableCounts();

    if (accounts.length !== expectedBaseline.tableCounts.accounts || counts.accounts !== expectedBaseline.tableCounts.accounts) {
      throw new BackupOperationError(
        'DRY_RUN_FAILED',
        'dry-run-verify',
        `Dry-run accounts count mismatch (expected ${expectedBaseline.tableCounts.accounts}, got ${accounts.length}).`,
        'Dry-run restore failed validation; live database was not modified.',
      );
    }
    if (orders.length !== expectedBaseline.tableCounts.orders || counts.orders !== expectedBaseline.tableCounts.orders) {
      throw new BackupOperationError(
        'DRY_RUN_FAILED',
        'dry-run-verify',
        `Dry-run orders count mismatch (expected ${expectedBaseline.tableCounts.orders}, got ${orders.length}).`,
        'Dry-run restore failed validation; live database was not modified.',
      );
    }
    if (products.length < expectedBaseline.tableCounts.products || counts.products < expectedBaseline.tableCounts.products) {
      throw new BackupOperationError(
        'DRY_RUN_FAILED',
        'dry-run-verify',
        `Dry-run products count mismatch (expected at least ${expectedBaseline.tableCounts.products}, got ${products.length}).`,
        'Dry-run restore failed validation; live database was not modified.',
      );
    }
    if (categories.length < expectedBaseline.tableCounts.categories || counts.categories < expectedBaseline.tableCounts.categories) {
      throw new BackupOperationError(
        'DRY_RUN_FAILED',
        'dry-run-verify',
        `Dry-run categories count mismatch (expected at least ${expectedBaseline.tableCounts.categories}, got ${categories.length}).`,
        'Dry-run restore failed validation; live database was not modified.',
      );
    }

    appDb.close();
    appDb = null;

    // Verify dry-run database passes SQLite integrity after BelikaStoreDatabase lifecycle
    const verifyHandle = new DatabaseSync(dryRunDbPath, { readOnly: true });
    try {
      const check = verifyHandle.prepare('PRAGMA integrity_check;').get() as
        | { integrity_check?: string }
        | undefined;
      if (String(check?.integrity_check ?? '').toLowerCase() !== 'ok') {
        throw new BackupOperationError(
          'DRY_RUN_FAILED',
          'dry-run-verify',
          `Dry-run post-bootstrap SQLite integrity_check failed: ${check?.integrity_check}`,
          'Dry-run restore failed validation; live database was not modified.',
        );
      }
    } finally {
      verifyHandle.close();
    }

    return {
      accountCount: accounts.length,
      orderCount: orders.length,
      productCount: products.length,
    };
  } catch (err) {
    if (err instanceof BackupOperationError) throw err;
    throw new BackupOperationError(
      'DRY_RUN_FAILED',
      'dry-run-verify',
      `Dry-run BelikaStoreDatabase bootstrap failed: ${err instanceof Error ? err.message : String(err)}`,
      'Live database was not touched. Inspect the backup or select an earlier snapshot.',
    );
  } finally {
    if (appDb) {
      try {
        appDb.close();
      } catch {
        // Ignore close errors
      }
    }
    for (const suffix of ['', '-wal', '-shm']) {
      secureWipeAndUnlink(`${dryRunDbPath}${suffix}`);
    }
    try {
      fs.rmSync(dryRunDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  }
}

function decryptAndValidateToTemp(
  options: VerifyBackupOptions,
): {
  verification: VerifyBackupResult;
  tempDir: string;
  decryptedDbPath: string;
  cleanup: () => void;
} {
  const backupDir = resolveBackupDirectory(options);
  const backupFilePath = resolveSafeFileInside(backupDir, options.backupFilePath);
  if (!fs.existsSync(backupFilePath)) {
    throw new BackupOperationError(
      'BACKUP_FILE_NOT_FOUND',
      'file-lookup',
      `Backup file not found: "${backupFilePath}".`,
      'Run "npm run backup:list" to view available encrypted backups.',
    );
  }

  const { keyBuffer, keyFingerprint } = loadBackupKey(options);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'belika-verify-'));
  if (process.platform !== 'win32') {
    fs.chmodSync(tempDir, 0o700);
  }
  const decryptedDbPath = path.join(tempDir, 'verified.sqlite');

  const cleanup = () => {
    for (const suffix of ['', '-wal', '-shm']) {
      secureWipeAndUnlink(`${decryptedDbPath}${suffix}`);
    }
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  };

  let plaintextBuffer: Buffer | null = null;
  try {
    const envelopeBuffer = fs.readFileSync(backupFilePath);
    const ciphertextSha256 = crypto.createHash('sha256').update(envelopeBuffer).digest('hex');

    const metaPath = `${backupFilePath}.meta.json`;
    let meta: BackupMetadataSidecar | null = null;
    if (fs.existsSync(metaPath)) {
      meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as BackupMetadataSidecar;
      if (meta.ciphertextSha256 && meta.ciphertextSha256 !== ciphertextSha256) {
        throw new BackupOperationError(
          'CHECKSUM_MISMATCH',
          'metadata-verify',
          'Encrypted backup file SHA-256 differs from its .meta.json sidecar checksum.',
          'The encrypted archive may have been modified on disk. Use an earlier clean snapshot.',
        );
      }
    }

    const decrypted = decryptSqliteSnapshot(envelopeBuffer, keyBuffer, keyFingerprint);
    plaintextBuffer = decrypted.plaintextBuffer;

    if (meta) {
      if (meta.backupId !== decrypted.header.backupId || meta.plaintextSha256 !== decrypted.header.plaintextSha256) {
        throw new BackupOperationError(
          'CHECKSUM_MISMATCH',
          'metadata-verify',
          'Backup sidecar metadata ID/checksum disagrees with authenticated envelope header.',
          'Use a matching .sqlite.enc and .meta.json pair or verify backup integrity.',
        );
      }
    }

    fs.writeFileSync(decryptedDbPath, plaintextBuffer, { mode: 0o600 });
    if (process.platform !== 'win32') {
      fs.chmodSync(decryptedDbPath, 0o600);
    }

    const sqliteDb = new DatabaseSync(decryptedDbPath, { readOnly: true });
    let baseline: DatabaseBaselineReport;
    try {
      baseline = collectDatabaseBaseline(sqliteDb);
    } finally {
      sqliteDb.close();
    }

    assertBaselineHealthy(baseline, 'sqlite-verify');
    if (meta?.baseline) {
      assertBaselineMatchesMetadata(baseline, meta.baseline, 'baseline-verify');
    }

    let dryRunStats: { accountCount: number; orderCount: number; productCount: number } | undefined;
    const runAppDryRun = options.runAppDryRun !== false;
    if (runAppDryRun) {
      dryRunStats = runDryRunAppBootstrap(decryptedDbPath, baseline);
    }

    return {
      verification: {
        valid: true,
        backupId: decrypted.header.backupId,
        createdAt: decrypted.header.createdAt,
        backupFilePath,
        ...(fs.existsSync(metaPath) ? { metadataFilePath: metaPath } : {}),
        keyFingerprint: decrypted.header.keyFingerprint,
        plaintextBytes: decrypted.header.plaintextBytes,
        ciphertextBytes: envelopeBuffer.length,
        plaintextSha256: decrypted.header.plaintextSha256,
        ciphertextSha256,
        baseline,
        dryRunPassed: runAppDryRun,
        ...(dryRunStats
          ? {
              dryRunAccountCount: dryRunStats.accountCount,
              dryRunOrderCount: dryRunStats.orderCount,
              dryRunProductCount: dryRunStats.productCount,
            }
          : {}),
      },
      tempDir,
      decryptedDbPath,
      cleanup,
    };
  } catch (err) {
    cleanup();
    if (err instanceof BackupOperationError) throw err;
    throw new BackupOperationError(
      'BACKUP_OPERATION_FAILED',
      'verify',
      `Backup verification failed: ${err instanceof Error ? err.message : String(err)}`,
      'Live database was not modified. Check key and backup file permissions.',
    );
  } finally {
    keyBuffer.fill(0);
    if (plaintextBuffer) plaintextBuffer.fill(0);
  }
}

export function createEncryptedBackup(options: CreateBackupOptions = {}): CreateBackupResult {
  const dbPaths = resolveDatabasePaths(options);
  if (!dbPaths.exists) {
    throw new BackupOperationError(
      'SOURCE_DB_NOT_FOUND',
      'source-check',
      `Database file does not exist at "${dbPaths.dbPath}".`,
      'Set BELIKA_DB_PATH or verify the workspace contains belika.db / .belika_store.sqlite.',
    );
  }

  const backupDir = resolveBackupDirectory(options);
  fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
  if (process.platform !== 'win32') {
    fs.chmodSync(backupDir, 0o700);
  }

  const { keyBuffer, keyFingerprint } = loadBackupKey(options);
  const minFloor = Math.max(0, options.minFreeBytes ?? DEFAULT_MIN_FREE_BYTES);
  const requiredBytes = Math.max(minFloor, 3 * Math.max(dbPaths.totalBytes, 4096));

  const stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), 'belika-bk-stage-'));
  if (process.platform !== 'win32') {
    fs.chmodSync(stagingDir, 0o700);
  }
  const stagingSqlitePath = path.join(stagingDir, 'snapshot.sqlite');
  let sourceDb: DatabaseSync | null = null;
  let plaintextBuffer: Buffer | null = null;
  let tempEncPath: string | null = null;

  try {
    assertDiskSpaceAvailable(path.dirname(dbPaths.dbPath), requiredBytes, 'disk-check', 'source database volume');
    assertDiskSpaceAvailable(backupDir, requiredBytes, 'disk-check', 'backup destination volume');

    sourceDb = new DatabaseSync(dbPaths.dbPath);
    sourceDb.exec('PRAGMA busy_timeout = 10000;');
    try {
      sourceDb.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch {
      // Non-fatal if another connection prevents truncation; VACUUM INTO still reads committed WAL frames.
    }
    vacuumIntoWithBusyRetry(sourceDb, stagingSqlitePath);
    sourceDb.close();
    sourceDb = null;

    if (process.platform !== 'win32') {
      fs.chmodSync(stagingSqlitePath, 0o600);
    }

    const stagingDb = new DatabaseSync(stagingSqlitePath, { readOnly: true });
    let baseline: DatabaseBaselineReport;
    try {
      baseline = collectDatabaseBaseline(stagingDb);
    } finally {
      stagingDb.close();
    }
    assertBaselineHealthy(baseline, 'snapshot-verify');

    plaintextBuffer = fs.readFileSync(stagingSqlitePath);
    const plaintextBytes = plaintextBuffer.length;
    const plaintextSha256 = crypto.createHash('sha256').update(plaintextBuffer).digest('hex');
    const createdAt = new Date().toISOString();
    const safeTimestamp = createdAt.replace(/[:.]/g, '-');
    const backupId = crypto.randomBytes(6).toString('hex');
    const fileName = `belika-backup-${safeTimestamp}-${backupId}.sqlite.enc`;
    const backupFilePath = path.join(backupDir, fileName);
    const metadataFilePath = `${backupFilePath}.meta.json`;
    tempEncPath = `${backupFilePath}.tmp`;

    const header: BackupEnvelopeHeader = {
      format: BACKUP_FORMAT_VERSION,
      backupId,
      createdAt,
      keyFingerprint,
      plaintextSha256,
      plaintextBytes,
    };

    const envelopeBuffer = encryptSqliteSnapshot(plaintextBuffer, keyBuffer, header);
    const ciphertextSha256 = crypto.createHash('sha256').update(envelopeBuffer).digest('hex');

    fs.writeFileSync(tempEncPath, envelopeBuffer, { mode: 0o600 });
    const encFd = fs.openSync(tempEncPath, 'r+');
    try {
      fs.fsyncSync(encFd);
    } finally {
      fs.closeSync(encFd);
    }
    fs.renameSync(tempEncPath, backupFilePath);
    tempEncPath = null;
    if (process.platform !== 'win32') {
      fs.chmodSync(backupFilePath, 0o600);
    }

    const metadata: BackupMetadataSidecar = {
      format: BACKUP_FORMAT_VERSION,
      backupId,
      createdAt,
      fileName,
      reason: options.reason?.trim() || 'scheduled-or-manual',
      keyFingerprint,
      plaintextBytes,
      plaintextSha256,
      ciphertextBytes: envelopeBuffer.length,
      ciphertextSha256,
      baseline,
    };
    fs.writeFileSync(metadataFilePath, `${JSON.stringify(metadata, null, 2)}\n`, {
      encoding: 'utf8',
      mode: 0o600,
    });
    if (process.platform !== 'win32') {
      fs.chmodSync(metadataFilePath, 0o600);
    }

    // Immediate post-write verification (header + auth + baseline + dry-run)
    const dryRunCheck = verifyEncryptedBackup({
      ...options,
      backupDir,
      backupFilePath,
      runAppDryRun: true,
    });

    const auditLogPath = appendAuditLog(backupDir, {
      action: 'BACKUP_CREATE',
      status: 'ok',
      backupId,
      fileName,
      detail: `Encrypted backup verified (${plaintextBytes} bytes plaintext, ${baseline.tableCounts.accounts} accounts, ${baseline.tableCounts.orders} orders, ${baseline.tableCounts.products} products).`,
    });

    let prunedFiles: string[] = [];
    if (options.applyRetention !== false) {
      prunedFiles = pruneExpiredBackups({
        ...options,
        backupDir,
        retentionPolicy: options.retentionPolicy,
      }).pruned;
    }

    return {
      backupId,
      createdAt,
      backupFilePath,
      metadataFilePath,
      auditLogPath,
      sourceDbPath: dbPaths.dbPath,
      backupDir,
      keyFingerprint: dryRunCheck.keyFingerprint,
      plaintextBytes,
      ciphertextBytes: envelopeBuffer.length,
      plaintextSha256,
      ciphertextSha256,
      baseline,
      prunedFiles,
    };
  } catch (err) {
    try {
      if (fs.existsSync(backupDir)) {
        appendAuditLog(backupDir, {
          action: 'BACKUP_ERROR',
          status: 'error',
          detail: `Create backup failed: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    } catch {
      // Ignore audit log failure during error handling
    }
    if (err instanceof BackupOperationError) throw err;
    throw new BackupOperationError(
      'BACKUP_OPERATION_FAILED',
      'backup-create',
      `Failed to create encrypted backup: ${err instanceof Error ? err.message : String(err)}`,
      'Ensure SQLite DB is readable, key is valid, and sufficient disk space exists.',
    );
  } finally {
    keyBuffer.fill(0);
    if (plaintextBuffer) plaintextBuffer.fill(0);
    if (sourceDb) {
      try {
        sourceDb.close();
      } catch {
        // Ignore close errors
      }
    }
    if (tempEncPath) secureWipeAndUnlink(tempEncPath);
    secureWipeAndUnlink(stagingSqlitePath);
    try {
      fs.rmSync(stagingDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  }
}

export function verifyEncryptedBackup(options: VerifyBackupOptions): VerifyBackupResult {
  const backupDir = resolveBackupDirectory(options);
  try {
    const result = decryptAndValidateToTemp(options);
    try {
      if (fs.existsSync(backupDir)) {
        appendAuditLog(backupDir, {
          action: 'BACKUP_VERIFY',
          status: 'ok',
          backupId: result.verification.backupId,
          fileName: path.basename(result.verification.backupFilePath),
          detail: `Verified encrypted archive & dry-run restore (${result.verification.baseline.tableCounts.accounts} accounts, ${result.verification.baseline.tableCounts.orders} orders).`,
        });
      }
      return result.verification;
    } finally {
      result.cleanup();
    }
  } catch (err) {
    try {
      if (fs.existsSync(backupDir)) {
        appendAuditLog(backupDir, {
          action: 'BACKUP_VERIFY',
          status: 'error',
          fileName: path.basename(options.backupFilePath),
          detail: `Verification failed: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    } catch {
      // Ignore audit log errors
    }
    throw err;
  }
}

export async function restoreEncryptedBackup(
  options: RestoreBackupOptions,
): Promise<RestoreBackupResult> {
  const dbPaths = resolveDatabasePaths(options);
  const backupDir = resolveBackupDirectory(options);
  fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });

  // 1. Always decrypt, verify integrity, verify baseline, and execute isolated dry-run BEFORE touching live DB.
  const validated = decryptAndValidateToTemp({
    ...options,
    backupDir,
    runAppDryRun: true,
  });

  let releaseExclusiveLock: (() => void) | null = null;
  try {
    if (options.dryRunOnly) {
      const auditLogPath = appendAuditLog(backupDir, {
        action: 'BACKUP_DRY_RUN',
        status: 'ok',
        backupId: validated.verification.backupId,
        fileName: path.basename(validated.verification.backupFilePath),
        detail: `Dry-run restore passed without modifying "${dbPaths.dbPath}".`,
      });
      return {
        restored: false,
        dryRunOnly: true,
        targetDbPath: dbPaths.dbPath,
        backupFilePath: validated.verification.backupFilePath,
        backupId: validated.verification.backupId,
        verification: validated.verification,
        auditLogPath,
      };
    }

    const targetDir = path.dirname(dbPaths.dbPath);
    fs.mkdirSync(targetDir, { recursive: true });
    const minFloor = Math.max(0, options.minFreeBytes ?? DEFAULT_MIN_FREE_BYTES);
    const requiredBytes = Math.max(minFloor, 2 * Math.max(validated.verification.plaintextBytes, 4096));
    assertDiskSpaceAvailable(targetDir, requiredBytes, 'restore-disk-check', 'target database volume');

    const allowCorruptTarget = options.createSafetyBackup === false;

    // 2. If no onBeforeSwap hook is closing an active in-process handle, verify exclusive access
    //    BEFORE even creating a pre-restore safety backup so running servers fail fast cleanly.
    if (!options.onBeforeSwap) {
      releaseExclusiveLock = acquireRestoreExclusiveLock(dbPaths.dbPath, allowCorruptTarget);
    }

    // 3. Create pre-restore encrypted safety backup if live DB already exists and is non-empty
    let safetyBackupPath: string | undefined;
    if (
      options.createSafetyBackup !== false &&
      dbPaths.exists &&
      dbPaths.dbBytes > 0
    ) {
      try {
        const safety = createEncryptedBackup({
          ...options,
          backupDir,
          reason: `pre-restore-safety-for-${validated.verification.backupId}`,
          minFreeBytes: options.minFreeBytes,
          applyRetention: false,
        });
        safetyBackupPath = safety.backupFilePath;
      } catch (safetyErr) {
        throw new BackupOperationError(
          'BACKUP_OPERATION_FAILED',
          'pre-restore-safety-backup',
          `Pre-restore safety backup failed, aborting live swap: ${safetyErr instanceof Error ? safetyErr.message : String(safetyErr)}`,
          'Live database was left completely untouched. Ensure the live DB is valid or pass createSafetyBackup: false only when replacing an unrecoverable corrupt DB.',
        );
      }
    }

    // 4. Allow caller (server/runtime) to close open database handles cleanly, then verify exclusive access
    if (options.onBeforeSwap) {
      await options.onBeforeSwap();
      releaseExclusiveLock = acquireRestoreExclusiveLock(dbPaths.dbPath, allowCorruptTarget);
    }

    // 5. Stage verified file next to target DB, clear stale -wal/-shm, and swap atomically
    const stagingSwapPath = `${dbPaths.dbPath}.restore-tmp-${crypto.randomBytes(4).toString('hex')}`;
    try {
      fs.copyFileSync(validated.decryptedDbPath, stagingSwapPath);
      if (process.platform !== 'win32') {
        fs.chmodSync(stagingSwapPath, 0o600);
      }
      const fd = fs.openSync(stagingSwapPath, 'r+');
      try {
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }

      // Remove stale WAL & SHM before swapping so old WAL frames cannot replay on restored DB
      if (fs.existsSync(dbPaths.walPath)) secureWipeAndUnlink(dbPaths.walPath);
      if (fs.existsSync(dbPaths.shmPath)) secureWipeAndUnlink(dbPaths.shmPath);

      fs.renameSync(stagingSwapPath, dbPaths.dbPath);
      if (process.platform !== 'win32') {
        fs.chmodSync(dbPaths.dbPath, 0o600);
      }
    } catch (swapErr) {
      secureWipeAndUnlink(stagingSwapPath);
      throw swapErr;
    }

    // 6. Post-restore verification on live DB handle (WAL re-enabled + integrity + baseline match)
    const restoredHandle = new DatabaseSync(dbPaths.dbPath);
    let postRestoreBaseline: DatabaseBaselineReport;
    try {
      restoredHandle.exec('PRAGMA journal_mode = WAL;');
      restoredHandle.exec('PRAGMA synchronous = NORMAL;');
      restoredHandle.exec('PRAGMA foreign_keys = ON;');
      restoredHandle.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      postRestoreBaseline = collectDatabaseBaseline(restoredHandle);
    } finally {
      restoredHandle.close();
    }

    assertBaselineHealthy(postRestoreBaseline, 'post-restore-verify');
    assertBaselineMatchesMetadata(
      postRestoreBaseline,
      validated.verification.baseline,
      'post-restore-verify',
    );

    const auditLogPath = appendAuditLog(backupDir, {
      action: 'BACKUP_RESTORE',
      status: 'ok',
      backupId: validated.verification.backupId,
      fileName: path.basename(validated.verification.backupFilePath),
      detail: `Restored "${dbPaths.dbPath}" successfully (${postRestoreBaseline.tableCounts.accounts} accounts, ${postRestoreBaseline.tableCounts.orders} orders, ${postRestoreBaseline.tableCounts.products} products).${safetyBackupPath ? ` Safety backup: ${path.basename(safetyBackupPath)}.` : ''}`,
    });

    if (options.applyRetention) {
      pruneExpiredBackups({
        ...options,
        backupDir,
        retentionPolicy: options.retentionPolicy,
      });
    }

    return {
      restored: true,
      dryRunOnly: false,
      targetDbPath: dbPaths.dbPath,
      backupFilePath: validated.verification.backupFilePath,
      backupId: validated.verification.backupId,
      ...(safetyBackupPath ? { safetyBackupPath } : {}),
      verification: validated.verification,
      postRestoreBaseline,
      auditLogPath,
    };
  } catch (err) {
    try {
      if (fs.existsSync(backupDir)) {
        appendAuditLog(backupDir, {
          action: 'BACKUP_ERROR',
          status: 'error',
          backupId: validated.verification.backupId,
          fileName: path.basename(validated.verification.backupFilePath),
          detail: `Restore failed: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    } catch {
      // Ignore audit log failure
    }
    if (err instanceof BackupOperationError) throw err;
    throw new BackupOperationError(
      'BACKUP_OPERATION_FAILED',
      'restore',
      `Restore failed: ${err instanceof Error ? err.message : String(err)}`,
      safetyHintMessage(dbPaths.dbPath),
    );
  } finally {
    if (releaseExclusiveLock) {
      try {
        releaseExclusiveLock();
      } catch {
        // Ignore lock cleanup errors
      }
    }
    validated.cleanup();
  }
}

function sleepSyncMs(ms: number): void {
  const buf = new SharedArrayBuffer(4);
  const view = new Int32Array(buf);
  Atomics.wait(view, 0, 0, ms);
}

function vacuumIntoWithBusyRetry(sqliteDb: DatabaseSync, destinationPath: string, maxAttempts = 6): void {
  const stmt = `VACUUM INTO '${escapeSqliteStringLiteral(destinationPath)}';`;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      sqliteDb.exec(stmt);
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isBusy = /database is locked|sqlite_busy|busy/i.test(msg);
      if (!isBusy || attempt === maxAttempts) {
        throw err;
      }
      if (fs.existsSync(destinationPath)) {
        secureWipeAndUnlink(destinationPath);
      }
      sleepSyncMs(50 * attempt);
    }
  }
}

function findOtherProcessesHoldingDbFiles(targetDbPath: string): number[] {
  if (process.platform !== 'linux' || !fs.existsSync('/proc')) return [];
  const watchedTargets = new Set([
    realpathDeepest(targetDbPath),
    realpathDeepest(`${targetDbPath}-wal`),
    realpathDeepest(`${targetDbPath}-shm`),
  ]);
  const pids: number[] = [];
  let procEntries: fs.Dirent[];
  try {
    procEntries = fs.readdirSync('/proc', { withFileTypes: true });
  } catch {
    return [];
  }
  for (const entry of procEntries) {
    if (!entry.isDirectory() || !/^\d+$/.test(entry.name)) continue;
    const pid = Number(entry.name);
    if (!pid || pid === process.pid) continue;
    const fdDir = `/proc/${entry.name}/fd`;
    try {
      const fds = fs.readdirSync(fdDir);
      for (const fdName of fds) {
        try {
          const linkTarget = fs.readlinkSync(path.join(fdDir, fdName));
          if (watchedTargets.has(linkTarget) || watchedTargets.has(linkTarget.replace(/ \(deleted\)$/, ''))) {
            pids.push(pid);
            break;
          }
        } catch {
          // Ignore unreadable/vanished fd
        }
      }
    } catch {
      // Ignore permission errors on other users' processes
    }
  }
  return pids;
}

function acquireRestoreExclusiveLock(targetDbPath: string, allowCorruptTarget: boolean): () => void {
  const lockFilePath = `${targetDbPath}.restore.lock`;
  let lockFd: number | null = null;
  try {
    lockFd = fs.openSync(
      lockFilePath,
      fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_RDWR,
      0o600,
    );
    fs.writeFileSync(
      lockFd,
      JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }),
      'utf8',
    );
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EEXIST') {
      throw new BackupOperationError(
        'RESTORE_LOCK_HELD',
        'exclusive-lock',
        `Another restore operation holds the lockfile "${lockFilePath}".`,
        'Wait for the other restore to finish or verify no restore process is running before removing a stale lockfile.',
      );
    }
    throw err;
  }

  const release = () => {
    if (lockFd !== null) {
      try {
        fs.closeSync(lockFd);
      } catch {
        // Ignore close error
      }
      lockFd = null;
    }
    if (fs.existsSync(lockFilePath)) {
      try {
        fs.unlinkSync(lockFilePath);
      } catch {
        // Ignore unlink error
      }
    }
  };

  try {
    const externalPids = findOtherProcessesHoldingDbFiles(targetDbPath);
    if (externalPids.length > 0) {
      throw new BackupOperationError(
        'TARGET_DB_IN_USE',
        'exclusive-lock',
        `Refusing live restore: external process PID(s) [${externalPids.join(', ')}] still have "${targetDbPath}" or its WAL/SHM files open.`,
        'Stop the running BELIKA server or worker process before restoring the live database.',
      );
    }

    if (fs.existsSync(targetDbPath) && fs.statSync(targetDbPath).size > 0) {
      let probe: DatabaseSync | null = null;
      try {
        probe = new DatabaseSync(targetDbPath);
        probe.exec('PRAGMA busy_timeout = 0;');
        probe.exec('PRAGMA locking_mode = EXCLUSIVE;');
        probe.exec('BEGIN EXCLUSIVE;');
        probe.exec('ROLLBACK;');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const isLocked = /database is locked|sqlite_busy|busy/i.test(msg);
        const isCorrupt = /not a database|malformed|corrupt/i.test(msg);
        if (isLocked || !(isCorrupt && allowCorruptTarget)) {
          throw new BackupOperationError(
            'TARGET_DB_IN_USE',
            'exclusive-lock',
            `Refusing live restore because "${targetDbPath}" is currently in use or locked (${msg}).`,
            'Stop all running BELIKA server instances and close open database connections before restoring.',
          );
        }
      } finally {
        if (probe) {
          try {
            probe.close();
          } catch {
            // Ignore close error
          }
        }
      }
    }

    return release;
  } catch (err) {
    release();
    throw err;
  }
}

export function createWalSafeSqliteSnapshot(
  options: Pick<BackupCommonOptions, 'baseDir' | 'projectRoot' | 'dbPath' | 'env'> & {
    outputDbPath: string;
    overwrite?: boolean;
  },
): { sourceDbPath: string; outputDbPath: string; sizeBytes: number } {
  const projectRoot = resolveProjectRoot(options);
  const dbPaths = resolveDatabasePaths(options);
  if (!dbPaths.exists) {
    throw new BackupOperationError(
      'SOURCE_DB_NOT_FOUND',
      'snapshot',
      `Source database not found at "${dbPaths.dbPath}".`,
      'Set BELIKA_DB_PATH or ensure the workspace contains a valid BELIKA database.',
    );
  }

  const outputDbPath = path.resolve(options.outputDbPath);
  if (isPathInside(outputDbPath, projectRoot)) {
    throw new BackupOperationError(
      'SNAPSHOT_OUTPUT_INVALID',
      'snapshot',
      `Scratch snapshot path "${outputDbPath}" cannot reside inside the project directory "${projectRoot}".`,
      'Write scratch snapshots into a temporary directory outside the project (e.g., /tmp).',
    );
  }
  if (realpathDeepest(outputDbPath) === realpathDeepest(dbPaths.dbPath)) {
    throw new BackupOperationError(
      'SNAPSHOT_OUTPUT_INVALID',
      'snapshot',
      'Scratch snapshot output path cannot equal the live database path.',
      'Provide a separate temporary file path for the scratch snapshot.',
    );
  }
  if (fs.existsSync(outputDbPath)) {
    if (!options.overwrite) {
      throw new BackupOperationError(
        'SNAPSHOT_OUTPUT_INVALID',
        'snapshot',
        `Snapshot destination "${outputDbPath}" already exists.`,
        'Choose a new empty path or pass overwrite: true.',
      );
    }
    secureWipeAndUnlink(outputDbPath);
  }

  fs.mkdirSync(path.dirname(outputDbPath), { recursive: true });
  const sourceHandle = new DatabaseSync(dbPaths.dbPath, { readOnly: true });
  try {
    sourceHandle.exec('PRAGMA busy_timeout = 10000;');
    vacuumIntoWithBusyRetry(sourceHandle, outputDbPath);
  } finally {
    sourceHandle.close();
  }

  if (process.platform !== 'win32') {
    fs.chmodSync(outputDbPath, 0o600);
  }

  const verifyHandle = new DatabaseSync(outputDbPath, { readOnly: true });
  try {
    const check = verifyHandle.prepare('PRAGMA integrity_check;').get() as
      | { integrity_check?: string }
      | undefined;
    if (String(check?.integrity_check ?? '').toLowerCase() !== 'ok') {
      secureWipeAndUnlink(outputDbPath);
      throw new BackupOperationError(
        'SQLITE_INTEGRITY_FAILED',
        'snapshot-verify',
        `Snapshot PRAGMA integrity_check failed: ${check?.integrity_check}`,
        'Retry snapshot after verifying source database health.',
      );
    }
  } finally {
    verifyHandle.close();
  }

  return {
    sourceDbPath: dbPaths.dbPath,
    outputDbPath,
    sizeBytes: fs.statSync(outputDbPath).size,
  };
}

function safetyHintMessage(dbPath: string): string {
  return `Inspect "${dbPath}" and check backup-audit.log. Any pre-restore safety snapshot remains encrypted in BELIKA_BACKUP_DIR.`;
}
