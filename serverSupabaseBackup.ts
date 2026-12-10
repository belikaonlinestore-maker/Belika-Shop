import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createEncryptedBackup } from './serverBackup.ts';

export type SupabaseFullBackupOptions = {
  dbPath: string;
  projectRoot: string;
  supabaseUrl: string;
  serviceRoleKey: string;
  bucket?: string;
  backupDir?: string;
  keyFile?: string;
  reason?: string;
  fetchImpl?: typeof fetch;
};

export type SupabaseFullBackupResult = {
  backupId: string;
  objectPath: string;
  metadataObjectPath: string;
  ciphertextBytes: number;
  plaintextBytes: number;
  keyFingerprint: string;
  createdAt: string;
};

function normalizeSupabaseUrl(value: string): string {
  const url = value.trim().replace(/\/+$/, '');
  if (!/^https:\/\//i.test(url)) {
    throw new Error('SUPABASE_URL must be an HTTPS project URL.');
  }
  return url;
}

async function uploadObject(
  fetchImpl: typeof fetch,
  url: string,
  serviceRoleKey: string,
  body: Buffer,
  contentType: string,
): Promise<void> {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${serviceRoleKey}`,
      apikey: serviceRoleKey,
      'Content-Type': contentType,
      'x-upsert': 'true',
      'Cache-Control': 'no-store',
    },
    body,
  });
  if (!response.ok) {
    let detail = '';
    try {
      detail = (await response.text()).slice(0, 500);
    } catch {
      // The HTTP status remains sufficient to report the upload failure.
    }
    throw new Error(`Supabase Storage upload failed (${response.status})${detail ? `: ${detail}` : ''}.`);
  }
}

/**
 * Creates a WAL-consistent SQLite snapshot, encrypts and locally verifies it,
 * then uploads only the encrypted archive and its non-sensitive verification
 * sidecar to a private Supabase Storage bucket. The encryption key is never
 * uploaded and is supplied by BELIKA_BACKUP_KEY or BELIKA_BACKUP_KEY_FILE.
 */
export async function uploadEncryptedFullDatabaseBackup(
  options: SupabaseFullBackupOptions,
): Promise<SupabaseFullBackupResult> {
  const supabaseUrl = normalizeSupabaseUrl(options.supabaseUrl);
  const serviceRoleKey = options.serviceRoleKey.trim();
  const bucket = (options.bucket || 'belika-media').trim();
  if (!serviceRoleKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY is required.');
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(bucket)) throw new Error('Invalid Supabase Storage bucket name.');

  const backupDir = path.resolve(
    options.backupDir || process.env.BELIKA_BACKUP_DIR || path.join(os.tmpdir(), 'belika-backups'),
  );
  const backup = createEncryptedBackup({
    baseDir: options.projectRoot,
    projectRoot: options.projectRoot,
    dbPath: options.dbPath,
    backupDir,
    ...(options.keyFile ? { keyFile: options.keyFile } : {}),
    reason: options.reason || 'automated-supabase-full-database-backup',
    applyRetention: false,
  });

  const fileName = path.basename(backup.backupFilePath);
  const objectPath = `state/backups/${fileName}`;
  const metadataObjectPath = `${objectPath}.meta.json`;
  const encodedObjectPath = objectPath.split('/').map(encodeURIComponent).join('/');
  const encodedMetadataPath = metadataObjectPath.split('/').map(encodeURIComponent).join('/');
  const fetchImpl = options.fetchImpl || fetch;

  try {
    const encryptedBytes = fs.readFileSync(backup.backupFilePath);
    const metadataBytes = fs.readFileSync(backup.metadataFilePath);
    await uploadObject(
      fetchImpl,
      `${supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedObjectPath}`,
      serviceRoleKey,
      encryptedBytes,
      'application/octet-stream',
    );
    await uploadObject(
      fetchImpl,
      `${supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedMetadataPath}`,
      serviceRoleKey,
      metadataBytes,
      'application/json',
    );
    return {
      backupId: backup.backupId,
      objectPath,
      metadataObjectPath,
      ciphertextBytes: backup.ciphertextBytes,
      plaintextBytes: backup.plaintextBytes,
      keyFingerprint: backup.keyFingerprint,
      createdAt: backup.createdAt,
    };
  } finally {
    // Keep the encrypted local archive as a second recovery copy. Never delete
    // or overwrite it merely because the remote upload succeeded or failed.
  }
}
