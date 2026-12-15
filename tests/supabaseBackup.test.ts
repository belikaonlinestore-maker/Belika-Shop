import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_BRANCHES } from '../shared/belikaDomain.ts';
import { BelikaStoreDatabase } from '../serverDb.ts';
import { generateBackupKeyFile } from '../serverBackup.ts';
import {
  restoreLatestEncryptedDatabaseBackupFromSupabase,
  uploadEncryptedFullDatabaseBackup,
} from '../serverSupabaseBackup.ts';

const defaultBranches = {
  Women: DEFAULT_BRANCHES.Women as unknown as Record<string, unknown>,
  Men: DEFAULT_BRANCHES.Men as unknown as Record<string, unknown>,
  Kids: DEFAULT_BRANCHES.Kids as unknown as Record<string, unknown>,
};

describe('Supabase encrypted full-database backup', () => {
  let rootDir: string;
  let projectRoot: string;
  let backupDir: string;
  let dbPath: string;
  let keyFile: string;

  beforeEach(() => {
    rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'belika-supabase-backup-'));
    projectRoot = path.join(rootDir, 'project');
    backupDir = path.join(rootDir, 'backups');
    dbPath = path.join(projectRoot, 'belika.db');
    keyFile = path.join(rootDir, 'keys', 'backup.key');
    fs.mkdirSync(projectRoot, { recursive: true });

    // Use BELIKA's real database initializer. A bare SQLite file is not a
    // valid BELIKA backup because the backup verifier requires every core table.
    const db = new BelikaStoreDatabase(projectRoot, defaultBranches, undefined, dbPath);
    db.close();

    generateBackupKeyFile({ projectRoot, backupDir, keyFile });
  });

  afterEach(() => {
    fs.rmSync(rootDir, { recursive: true, force: true });
  });

  it('uploads a locally verified encrypted SQLite archive without uploading its metadata', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => String(input).includes('/object/list/')
      ? new Response('[]', { status: 200 })
      : new Response(null, { status: 200 }));
    const result = await uploadEncryptedFullDatabaseBackup({
      dbPath,
      projectRoot,
      backupDir,
      keyFile,
      supabaseUrl: 'https://example.supabase.co/',
      serviceRoleKey: 'test-service-role-key',
      bucket: 'belika-private',
      fetchImpl: fetchMock,
    });

    expect(result.objectPath).toMatch(/^backups\/sqlite\/belika-backup-.*\.sqlite\.enc$/);
    expect(result.ciphertextBytes).toBeGreaterThan(0);
    expect(result.plaintextBytes).toBeGreaterThan(0);
    expect(result.keyFingerprint).toMatch(/^[a-f0-9]{12}$/);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const [archiveCall] = fetchMock.mock.calls;
    expect(String(archiveCall[0])).toBe(
      `https://example.supabase.co/storage/v1/object/belika-private/${result.objectPath}`,
    );
    expect(archiveCall[1]?.method).toBe('POST');
    expect(new Headers(archiveCall[1]?.headers).get('x-upsert')).toBe('true');
    expect(new Headers(archiveCall[1]?.headers).get('content-type')).toBe('application/octet-stream');
    expect(archiveCall[1]?.body instanceof Uint8Array).toBe(true);

    const uploadedCiphertext = Buffer.from(archiveCall[1]?.body as Uint8Array);
    expect(uploadedCiphertext.subarray(0, 8).toString('ascii')).toBe('BELIKAB1');
    expect(fs.existsSync(path.join(backupDir, path.basename(result.objectPath)))).toBe(true);
  });

  it('removes expired remote archives while preserving the current backup', async () => {
    const retainedMinimumCreatedAt = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
    let uploadedArchiveName = '';
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url.includes('/object/list/')) {
        return new Response(JSON.stringify([
          { name: uploadedArchiveName, created_at: new Date().toISOString() },
          { name: 'belika-backup-2026-01-02T00-00-00-000Z-retained.sqlite.enc', created_at: retainedMinimumCreatedAt },
          { name: 'belika-backup-2026-01-01T00-00-00-000Z-expired.sqlite.enc', created_at: new Date(Date.now() - 61 * 24 * 60 * 60 * 1000).toISOString() },
        ]), { status: 200 });
      }
      if (url.includes('/backups/sqlite/') && !url.endsWith('.meta.json') && init?.method === 'POST') {
        uploadedArchiveName = decodeURIComponent(url.split('/').pop() || '');
      }
      if (init?.method === 'DELETE') {
        const body = JSON.parse(String(init.body)) as { prefixes: string[] };
        expect(body.prefixes).toContain('backups/sqlite/belika-backup-2026-01-01T00-00-00-000Z-expired.sqlite.enc');
        return new Response(null, { status: 200 });
      }
      return new Response(null, { status: 200 });
    });

    await uploadEncryptedFullDatabaseBackup({
      dbPath,
      projectRoot,
      backupDir,
      keyFile,
      supabaseUrl: 'https://example.supabase.co',
      serviceRoleKey: 'test-service-role-key',
      retainCount: 2,
      fetchImpl: fetchMock,
    });

    expect(fetchMock.mock.calls.some((c) => c[1]?.method === 'DELETE')).toBe(true);
  });

  it('fails closed when Supabase rejects the encrypted archive upload', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('bucket unavailable', { status: 503 }));
    await expect(
      uploadEncryptedFullDatabaseBackup({
        dbPath,
        projectRoot,
        backupDir,
        keyFile,
        supabaseUrl: 'https://example.supabase.co',
        serviceRoleKey: 'test-service-role-key',
        fetchImpl: fetchMock,
      }),
    ).rejects.toThrow(/Supabase Storage upload failed \(503\)/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fs.readdirSync(backupDir).some((name) => name.endsWith('.sqlite.enc'))).toBe(true);
  });

  it('rejects a non-HTTPS Supabase endpoint before creating an upload', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    await expect(
      uploadEncryptedFullDatabaseBackup({
        dbPath,
        projectRoot,
        backupDir,
        keyFile,
        supabaseUrl: 'http://example.supabase.co',
        serviceRoleKey: 'test-service-role-key',
        fetchImpl: fetchMock,
      }),
    ).rejects.toThrow(/must be an HTTPS project URL/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('restores the latest encrypted cloud backup before a fresh local database is initialized', async () => {
    const sourceBackup = await uploadEncryptedFullDatabaseBackup({
      dbPath,
      projectRoot,
      backupDir,
      keyFile,
      supabaseUrl: 'https://example.supabase.co',
      serviceRoleKey: 'test-service-role-key',
      fetchImpl: vi.fn<typeof fetch>(async (input) => String(input).includes('/object/list/')
        ? new Response('[]', { status: 200 })
        : new Response(null, { status: 200 })),
    });
    const targetDbPath = path.join(rootDir, 'fresh-instance', 'belika.db');
    const encryptedArchive = fs.readFileSync(path.join(backupDir, path.basename(sourceBackup.objectPath)));
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes('/object/list/')) {
        return new Response(JSON.stringify([
          { name: path.basename(sourceBackup.objectPath), created_at: sourceBackup.createdAt },
        ]), { status: 200 });
      }
      if (url.endsWith('.meta.json')) {
        return new Response(null, { status: 404 });
      }
      if (url.includes('/object/belika-private/')) {
        return new Response(encryptedArchive, { status: 200 });
      }
      return new Response(null, { status: 404 });
    });

    const restored = await restoreLatestEncryptedDatabaseBackupFromSupabase({
      projectRoot,
      dbPath: targetDbPath,
      backupDir: path.join(rootDir, 'restore-cache'),
      keyFile,
      supabaseUrl: 'https://example.supabase.co',
      serviceRoleKey: 'test-service-role-key',
      fetchImpl: fetchMock,
    });

    expect(restored.restored).toBe(true);
    if (!restored.restored) throw new Error('Expected the cloud backup to be restored.');
    expect(restored.backupFileName).toBe(path.basename(sourceBackup.objectPath));
    expect(fs.existsSync(targetDbPath)).toBe(true);
    const reopened = new BelikaStoreDatabase(path.dirname(targetDbPath), defaultBranches, undefined, targetDbPath);
    reopened.close();
  });

  it('does not overwrite an existing local database during cold-start recovery', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const restored = await restoreLatestEncryptedDatabaseBackupFromSupabase({
      projectRoot,
      dbPath,
      backupDir,
      keyFile,
      supabaseUrl: 'https://example.supabase.co',
      serviceRoleKey: 'test-service-role-key',
      fetchImpl: fetchMock,
    });
    expect(restored.restored).toBe(false);
    if (restored.restored) throw new Error('An existing local database must not be replaced.');
    expect(restored.reason).toBe('already-exists');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('starts the HTTP app cleanly when Supabase env is set without a backup key or with a failing endpoint', async () => {
    const request = (await import('supertest')).default;
    const { createApp } = await import('../server.ts');

    const envKeys = [
      'SUPABASE_URL',
      'SUPABASE_SERVICE_ROLE_KEY',
      'BELIKA_BACKUP_KEY',
      'BELIKA_BACKUP_KEY_FILE',
      'BELIKA_STRICT_CLOUD_BACKUP_RESTORE',
      'R2_ENDPOINT',
      'R2_SECRET_ACCESS_KEY',
      'R2_PUBLIC_URL',
    ] as const;
    const prevEnv: Partial<Record<(typeof envKeys)[number], string | undefined>> = {};
    for (const k of envKeys) prevEnv[k] = process.env[k];

    try {
      process.env.SUPABASE_URL = 'https://unreachable-supabase.invalid';
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service-role-key';
      delete process.env.BELIKA_BACKUP_KEY;
      process.env.BELIKA_BACKUP_KEY_FILE = path.join(rootDir, 'missing.key');
      delete process.env.BELIKA_STRICT_CLOUD_BACKUP_RESTORE;
      delete process.env.R2_ENDPOINT;
      delete process.env.R2_SECRET_ACCESS_KEY;
      delete process.env.R2_PUBLIC_URL;

      const freshDbPath = path.join(rootDir, 'startup-no-key', 'belika.db');
      const { app, db } = await createApp({ dbPath: freshDbPath, attachVite: false });
      try {
        const healthRes = await request(app).get('/api/health');
        expect(healthRes.status).toBe(200);
        expect(healthRes.body.ok).toBe(true);
      } finally {
        db.close();
      }

      process.env.BELIKA_BACKUP_KEY = fs.readFileSync(keyFile, 'utf8').trim();
      const freshDbPathWithKey = path.join(rootDir, 'startup-failing-endpoint', 'belika.db');
      const { app: app2, db: db2 } = await createApp({ dbPath: freshDbPathWithKey, attachVite: false });
      try {
        const healthRes2 = await request(app2).get('/api/health');
        expect(healthRes2.status).toBe(200);
        expect(healthRes2.body.ok).toBe(true);
      } finally {
        db2.close();
      }
    } finally {
      for (const k of envKeys) {
        if (prevEnv[k] === undefined) delete process.env[k];
        else process.env[k] = prevEnv[k];
      }
    }
  });

  it('normalizes Supabase S3 endpoint suffixes and preserves fetch cause details on network errors', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => String(input).includes('/object/list/')
      ? new Response('[]', { status: 200 })
      : new Response(null, { status: 200 }));
    const result = await uploadEncryptedFullDatabaseBackup({
      dbPath,
      projectRoot,
      backupDir,
      keyFile,
      supabaseUrl: 'https://example.supabase.co/storage/v1/s3/',
      serviceRoleKey: 'test-service-role-key',
      fetchImpl: fetchMock,
    });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      `https://example.supabase.co/storage/v1/object/belika-private/${result.objectPath}`,
    );

    const networkErr = new TypeError('fetch failed') as TypeError & { cause?: unknown };
    networkErr.cause = Object.assign(new Error('getaddrinfo ENOTFOUND example.supabase.co'), { code: 'ENOTFOUND' });
    const failingFetch = vi.fn<typeof fetch>(async () => {
      throw networkErr;
    });
    await expect(
      uploadEncryptedFullDatabaseBackup({
        dbPath,
        projectRoot,
        backupDir,
        keyFile,
        supabaseUrl: 'https://example.supabase.co',
        serviceRoleKey: 'test-service-role-key',
        fetchImpl: failingFetch,
      }),
    ).rejects.toThrow(/ENOTFOUND/);
  });
});

