import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createEncryptedBackup, pruneExpiredBackups } from './serverBackup.ts';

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
    body: body as unknown as BodyInit,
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

async function pruneSupabaseBackupHistory(
  fetchImpl: typeof fetch,
  supabaseUrl: string,
  bucket: string,
  serviceRoleKey: string,
): Promise<void> {
  try {
    const listResponse = await fetchImpl(
      `${supabaseUrl}/storage/v1/object/list/${encodeURIComponent(bucket)}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${serviceRoleKey}`,
          apikey: serviceRoleKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prefix: 'state/backups',
          limit: 1000,
          offset: 0,
          sortBy: { column: 'created_at', order: 'desc' },
        }),
      },
    );
    if (!listResponse.ok) {
      console.warn('[cloud-backup] Could not list Supabase backup history for retention:', listResponse.status);
      return;
    }

    const listed = (await listResponse.json()) as Array<{ name?: string; created_at?: string }>;
    const archives = listed
      .filter((item) => typeof item.name === 'string' && item.name.endsWith('.sqlite.enc'))
      .map((item) => ({
        name: item.name as string,
        createdAt: Date.parse(String(item.created_at || '')),
      }))
      .filter((item) => Number.isFinite(item.createdAt))
      .sort((a, b) => b.createdAt - a.createdAt);

    const keep = new Set<string>();
    const dailyKeys = new Set<string>();
    const weeklyKeys = new Set<string>();
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    const isoWeekKey = (date: Date) => {
      const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
      const day = utc.getUTCDay() || 7;
      utc.setUTCDate(utc.getUTCDate() + 4 - day);
      const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
      const week = Math.ceil((((utc.getTime() - yearStart.getTime()) / dayMs) + 1) / 7);
      return `${utc.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
    };

    for (const [index, archive] of archives.entries()) {
      const ageDays = Math.max(0, Math.floor((now - archive.createdAt) / dayMs));
      const date = new Date(archive.createdAt);
      const dayKey = date.toISOString().slice(0, 10);
      const weekKey = isoWeekKey(date);
      if (index < 2) {
        keep.add(archive.name);
      } else if (ageDays < 14 && !dailyKeys.has(dayKey)) {
        dailyKeys.add(dayKey);
        keep.add(archive.name);
      } else if (ageDays >= 14 && ageDays < 42 && !weeklyKeys.has(weekKey)) {
        weeklyKeys.add(weekKey);
        keep.add(archive.name);
      }
    }

    const remove = archives
      .filter((archive) => !keep.has(archive.name))
      .flatMap((archive) => [
        `state/backups/${archive.name}`,
        `state/backups/${archive.name}.meta.json`,
      ]);
    for (let offset = 0; offset < remove.length; offset += 100) {
      const prefixes = remove.slice(offset, offset + 100);
      const deleteResponse = await fetchImpl(
        `${supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${serviceRoleKey}`,
            apikey: serviceRoleKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ prefixes }),
        },
      );
      if (!deleteResponse.ok) {
        console.warn('[cloud-backup] Supabase backup retention delete failed:', deleteResponse.status);
        return;
      }
    }
  } catch (err) {
    // Retention failure must never turn a successfully uploaded backup into a failed backup.
    console.warn('[cloud-backup] Supabase backup retention check failed:', err instanceof Error ? err.message : String(err));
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
    await pruneSupabaseBackupHistory(fetchImpl, supabaseUrl, bucket, serviceRoleKey);
    try {
      pruneExpiredBackups({
        baseDir: options.projectRoot,
        projectRoot: options.projectRoot,
        backupDir,
        retentionPolicy: { keepMinimumLatest: 2, keepDailyDays: 14, keepWeeklyWeeks: 4 },
      });
    } catch (err) {
      console.warn('[cloud-backup] Local encrypted backup retention failed:', err instanceof Error ? err.message : String(err));
    }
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
