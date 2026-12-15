import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  createEncryptedBackup,
  resolveBackupDirectory,
  resolveDatabasePaths,
  restoreEncryptedBackup,
} from './serverBackup.ts';

const DEFAULT_BACKUP_PREFIX = 'backups/sqlite';
const DEFAULT_REMOTE_RETAIN_COUNT = 14;
const DEFAULT_CLOUD_MIN_FREE_BYTES = 10 * 1024 * 1024; // 10 MiB

export type UploadEncryptedSupabaseBackupOptions = {
  dbPath?: string;
  baseDir?: string;
  projectRoot?: string;
  backupDir?: string;
  keyFile?: string;
  keyHex?: string;
  supabaseUrl: string;
  serviceRoleKey: string;
  bucket?: string;
  prefix?: string;
  reason?: string;
  minFreeBytes?: number;
  retainCount?: number;
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
};

export type UploadEncryptedSupabaseBackupResult = {
  objectPath: string;
  metaObjectPath: string;
  backupFileName: string;
  backupId: string;
  ciphertextBytes: number;
  ciphertextSha256: string;
  plaintextBytes: number;
  keyFingerprint: string;
  createdAt: string;
};

export type RestoreEncryptedSupabaseBackupOptions = {
  dbPath?: string;
  baseDir?: string;
  projectRoot?: string;
  backupDir?: string;
  keyFile?: string;
  keyHex?: string;
  supabaseUrl: string;
  serviceRoleKey: string;
  bucket?: string;
  prefix?: string;
  minFreeBytes?: number;
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
};

export type RestoreEncryptedSupabaseBackupResult =
  | {
      restored: true;
      backupFileName: string;
      objectPath: string;
      backupId: string;
    }
  | {
      restored: false;
      reason: 'already-exists' | 'no-cloud-backup' | 'missing-config';
    };

function normalizeSupabaseBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl
    .trim()
    .replace(/\.storage\.supabase\.co/i, '.supabase.co')
    .replace(/\/storage\/v1(?:\/s3)?\/?$/i, '')
    .replace(/\/s3\/?$/i, '')
    .replace(/\/+$/, '');
  if (!/^https:\/\//i.test(trimmed)) {
    throw new Error('Supabase URL must be an HTTPS project URL.');
  }
  return trimmed;
}

export function sanitizeSupabaseToken(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let token = raw.trim();
  if (!token) return '';
  if (
    (token.startsWith('"') && token.endsWith('"')) ||
    (token.startsWith("'") && token.endsWith("'")) ||
    (token.startsWith('`') && token.endsWith('`'))
  ) {
    token = token.slice(1, -1).trim();
  }
  if (/^bearer\s+/i.test(token)) {
    token = token.replace(/^bearer\s+/i, '').trim();
  }
  return token;
}

function normalizePrefix(rawPrefix?: string): string {
  return (rawPrefix ?? DEFAULT_BACKUP_PREFIX).trim().replace(/^\/+|\/+$/g, '') || DEFAULT_BACKUP_PREFIX;
}

function encodeStoragePath(objectPath: string): string {
  return objectPath
    .replace(/^\/+/, '')
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function resolveEffectiveBackupDir(options: {
  backupDir?: string;
  projectRoot: string;
  baseDir: string;
  env: NodeJS.ProcessEnv;
}): string {
  const explicit = options.backupDir?.trim() || options.env.BELIKA_BACKUP_DIR?.trim();
  if (explicit) {
    return path.resolve(explicit);
  }
  try {
    const candidate = resolveBackupDirectory({
      projectRoot: options.projectRoot,
      baseDir: options.baseDir,
      env: options.env,
    });
    const candidateParent = path.dirname(candidate);
    if (candidateParent !== '/' || fs.existsSync(candidate)) {
      fs.mkdirSync(candidate, { recursive: true, mode: 0o700 });
      fs.accessSync(candidate, fs.constants.W_OK);
      return candidate;
    }
  } catch {
    // Fall back to OS temp directory when parent of projectRoot (e.g. '/') is not writable in Cloud Run.
  }
  const fallback = path.resolve(os.tmpdir(), 'belika-backups');
  fs.mkdirSync(fallback, { recursive: true, mode: 0o700 });
  return fallback;
}

function resolveEffectiveKeyOptions(options: {
  keyHex?: string;
  keyFile?: string;
  env: NodeJS.ProcessEnv;
}): { keyHex?: string; keyFile?: string } {
  const inlineHex = options.keyHex?.trim();
  if (inlineHex) {
    return { keyHex: inlineHex };
  }
  const envHex = options.env.BELIKA_BACKUP_KEY?.trim();
  const explicitFile = options.keyFile?.trim() || options.env.BELIKA_BACKUP_KEY_FILE?.trim();
  if (envHex) {
    // Only use BELIKA_BACKUP_KEY if no existing keyFile is overriding it;
    // otherwise serverBackup.loadBackupKey ignores BELIKA_BACKUP_KEY when options.keyFile is defined.
    if (explicitFile && fs.existsSync(explicitFile)) {
      return { keyFile: explicitFile };
    }
    return { keyHex: envHex };
  }
  return explicitFile ? { keyFile: explicitFile } : {};
}

async function uploadStorageObject(params: {
  baseUrl: string;
  bucket: string;
  serviceRoleKey: string;
  objectPath: string;
  contentType: string;
  body: Buffer | string;
  fetchImpl?: typeof fetch;
}): Promise<void> {
  const doFetch = params.fetchImpl ?? fetch;
  const endpoint = `${params.baseUrl}/storage/v1/object/${encodeURIComponent(params.bucket)}/${encodeStoragePath(params.objectPath)}`;
  const payload = typeof params.body === 'string' ? Buffer.from(params.body, 'utf8') : new Uint8Array(params.body);
  const cleanKey = sanitizeSupabaseToken(params.serviceRoleKey);
  let res: Response;
  try {
    res = await doFetch(endpoint, {
      method: 'POST',
      signal: AbortSignal.timeout(25_000),
      headers: {
        Authorization: `Bearer ${cleanKey}`,
        apikey: cleanKey,
        'Content-Type': params.contentType,
        'x-upsert': 'true',
      },
      body: payload,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const cause = err && typeof err === 'object' && 'cause' in err ? (err as { cause?: unknown }).cause : undefined;
    const causeMsg = cause instanceof Error ? cause.message : cause ? String(cause) : '';
    throw new Error(causeMsg ? msg + ': ' + causeMsg : msg);
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Supabase Storage upload failed (${res.status}) for "${params.objectPath}": ${errText.slice(0, 300)}`);
  }
}

async function listRemoteBackupNames(params: {
  baseUrl: string;
  bucket: string;
  serviceRoleKey: string;
  prefix: string;
  fetchImpl?: typeof fetch;
}): Promise<string[]> {
  const doFetch = params.fetchImpl ?? fetch;
  const endpoint = `${params.baseUrl}/storage/v1/object/list/${encodeURIComponent(params.bucket)}`;
  const cleanKey = sanitizeSupabaseToken(params.serviceRoleKey);
  const res = await doFetch(endpoint, {
    method: 'POST',
    signal: AbortSignal.timeout(12_000),
    headers: {
      Authorization: `Bearer ${cleanKey}`,
      apikey: cleanKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prefix: params.prefix,
      limit: 100,
      offset: 0,
      sortBy: { column: 'name', order: 'desc' },
    }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Supabase Storage list failed (${res.status}): ${errText.slice(0, 300)}`);
  }
  const rows = (await res.json()) as Array<{ name?: unknown }>;
  if (!Array.isArray(rows)) return [];
  return rows
    .map((entry) => String(entry?.name ?? '').trim())
    .filter((name) => /^belika-backup-.*\.sqlite\.enc$/i.test(name))
    .sort((a, b) => b.localeCompare(a));
}

async function pruneRemoteBackupsBestEffort(params: {
  baseUrl: string;
  bucket: string;
  serviceRoleKey: string;
  prefix: string;
  retainCount: number;
  keepFileName: string;
  fetchImpl?: typeof fetch;
}): Promise<void> {
  if (params.retainCount <= 0) return;
  const doFetch = params.fetchImpl ?? fetch;
  try {
    const names = await listRemoteBackupNames({
      baseUrl: params.baseUrl,
      bucket: params.bucket,
      serviceRoleKey: params.serviceRoleKey,
      prefix: params.prefix,
      fetchImpl: doFetch,
    });
    const victims = names
      .slice(params.retainCount)
      .filter((name) => name !== params.keepFileName);
    if (victims.length === 0) return;
    const prefixes: string[] = [];
    for (const fileName of victims) {
      prefixes.push(`${params.prefix}/${fileName}`);
      prefixes.push(`${params.prefix}/${fileName}.meta.json`);
    }
    const endpoint = `${params.baseUrl}/storage/v1/object/${encodeURIComponent(params.bucket)}`;
    const cleanKey = sanitizeSupabaseToken(params.serviceRoleKey);
    await doFetch(endpoint, {
      method: 'DELETE',
      signal: AbortSignal.timeout(12_000),
      headers: {
        Authorization: `Bearer ${cleanKey}`,
        apikey: cleanKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prefixes }),
    });
  } catch {
    // Retention cleanup is strictly best-effort after primary upload succeeds.
  }
}

export async function uploadEncryptedFullDatabaseBackup(
  options: UploadEncryptedSupabaseBackupOptions,
): Promise<UploadEncryptedSupabaseBackupResult> {
  const env = options.env ?? process.env;
  const baseUrl = normalizeSupabaseBaseUrl(options.supabaseUrl);
  const serviceRoleKey = sanitizeSupabaseToken(options.serviceRoleKey);
  const bucket = (options.bucket || env.SUPABASE_BACKUP_BUCKET || 'belika-media').trim().toLowerCase();
  if (!serviceRoleKey) {
    throw new Error('Supabase serviceRoleKey is required to upload encrypted database backup.');
  }

  const projectRoot = path.resolve(options.projectRoot ?? options.baseDir ?? process.cwd());
  const baseDir = path.resolve(options.baseDir ?? projectRoot);
  const backupDir = resolveEffectiveBackupDir({
    backupDir: options.backupDir,
    projectRoot,
    baseDir,
    env,
  });
  const keyOpts = resolveEffectiveKeyOptions({
    keyHex: options.keyHex,
    keyFile: options.keyFile,
    env,
  });

  const localBackup = createEncryptedBackup({
    baseDir,
    projectRoot,
    dbPath: options.dbPath,
    backupDir,
    ...keyOpts,
    reason: options.reason ?? 'supabase-cloud-sync',
    minFreeBytes: options.minFreeBytes ?? DEFAULT_CLOUD_MIN_FREE_BYTES,
    applyRetention: true,
    env,
  });

  const prefix = normalizePrefix(options.prefix);
  const backupFileName = path.basename(localBackup.backupFilePath);
  const objectPath = `${prefix}/${backupFileName}`;
  const metaObjectPath = `${objectPath}.meta.json`;

  const encBuffer = fs.readFileSync(localBackup.backupFilePath);
  await uploadStorageObject({
    baseUrl,
    bucket,
    serviceRoleKey,
    objectPath,
    contentType: 'application/octet-stream',
    body: encBuffer,
    fetchImpl: options.fetchImpl,
  });

  if (fs.existsSync(localBackup.metadataFilePath)) {
    const metaJson = fs.readFileSync(localBackup.metadataFilePath, 'utf8');
    await uploadStorageObject({
      baseUrl,
      bucket,
      serviceRoleKey,
      objectPath: metaObjectPath,
      contentType: 'application/json',
      body: metaJson,
      fetchImpl: options.fetchImpl,
    });
  }

  await pruneRemoteBackupsBestEffort({
    baseUrl,
    bucket,
    serviceRoleKey,
    prefix,
    retainCount: options.retainCount ?? DEFAULT_REMOTE_RETAIN_COUNT,
    keepFileName: backupFileName,
    fetchImpl: options.fetchImpl,
  });

  return {
    objectPath,
    metaObjectPath,
    backupFileName,
    backupId: localBackup.backupId,
    ciphertextBytes: localBackup.ciphertextBytes,
    ciphertextSha256: localBackup.ciphertextSha256,
    plaintextBytes: localBackup.plaintextBytes,
    keyFingerprint: localBackup.keyFingerprint,
    createdAt: localBackup.createdAt,
  };
}

export async function restoreLatestEncryptedDatabaseBackupFromSupabase(
  options: RestoreEncryptedSupabaseBackupOptions,
): Promise<RestoreEncryptedSupabaseBackupResult> {
  const env = options.env ?? process.env;
  const projectRoot = path.resolve(options.projectRoot ?? options.baseDir ?? process.cwd());
  const baseDir = path.resolve(options.baseDir ?? projectRoot);

  const dbPaths = resolveDatabasePaths({
    baseDir,
    dbPath: options.dbPath,
    env,
  });
  if (dbPaths.exists && dbPaths.dbBytes > 0) {
    return { restored: false, reason: 'already-exists' };
  }

  const rawUrl = options.supabaseUrl?.trim() || '';
  const serviceRoleKey = sanitizeSupabaseToken(options.serviceRoleKey);
  if (!rawUrl || !serviceRoleKey) {
    return { restored: false, reason: 'missing-config' };
  }

  const baseUrl = normalizeSupabaseBaseUrl(rawUrl);
  const bucket = (options.bucket || env.SUPABASE_BACKUP_BUCKET || 'belika-media').trim().toLowerCase();
  const prefix = normalizePrefix(options.prefix);

  const doFetch = options.fetchImpl ?? fetch;
  const backupNames = await listRemoteBackupNames({
    baseUrl,
    bucket,
    serviceRoleKey,
    prefix,
    fetchImpl: doFetch,
  });
  if (backupNames.length === 0) {
    return { restored: false, reason: 'no-cloud-backup' };
  }

  const latestFileName = backupNames[0];
  const objectPath = `${prefix}/${latestFileName}`;
  const downloadEndpoint = `${baseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${encodeStoragePath(objectPath)}`;

  const downloadRes = await doFetch(downloadEndpoint, {
    method: 'GET',
    signal: AbortSignal.timeout(30_000),
    headers: {
      Authorization: `Bearer ${serviceRoleKey}`,
      apikey: serviceRoleKey,
    },
  });
  if (!downloadRes.ok) {
    const errText = await downloadRes.text().catch(() => '');
    throw new Error(`Failed to download cloud backup "${objectPath}" (${downloadRes.status}): ${errText.slice(0, 300)}`);
  }

  const encBuffer = Buffer.from(await downloadRes.arrayBuffer());
  if (encBuffer.length < 32) {
    throw new Error(`Downloaded cloud backup "${objectPath}" is empty or truncated (${encBuffer.length} bytes).`);
  }

  const stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), 'belika-cloud-restore-'));
  try {
    if (process.platform !== 'win32') {
      fs.chmodSync(stagingDir, 0o700);
    }
    const localEncPath = path.join(stagingDir, latestFileName);
    fs.writeFileSync(localEncPath, encBuffer, { mode: 0o600 });

    const metaEndpoint = `${baseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${encodeStoragePath(`${objectPath}.meta.json`)}`;
    const metaRes = await doFetch(metaEndpoint, {
      method: 'GET',
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Bearer ${serviceRoleKey}`,
        apikey: serviceRoleKey,
      },
    }).catch(() => null);
    if (metaRes && metaRes.ok) {
      const metaText = await metaRes.text().catch(() => '');
      if (metaText.trim()) {
        fs.writeFileSync(`${localEncPath}.meta.json`, metaText, { encoding: 'utf8', mode: 0o600 });
      }
    }

    const keyOpts = resolveEffectiveKeyOptions({
      keyHex: options.keyHex,
      keyFile: options.keyFile,
      env,
    });

    const restoreResult = await restoreEncryptedBackup({
      baseDir,
      projectRoot,
      dbPath: dbPaths.dbPath,
      backupDir: stagingDir,
      backupFilePath: localEncPath,
      ...keyOpts,
      createSafetyBackup: false,
      dryRunOnly: false,
      minFreeBytes: options.minFreeBytes ?? DEFAULT_CLOUD_MIN_FREE_BYTES,
      env,
    });

    return {
      restored: true,
      backupFileName: latestFileName,
      objectPath,
      backupId: restoreResult.backupId,
    };
  } finally {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}
