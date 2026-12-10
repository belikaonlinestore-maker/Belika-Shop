import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateBackupKeyFile } from '../serverBackup.ts';
import { uploadEncryptedFullDatabaseBackup } from '../serverSupabaseBackup.ts';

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
    const db = new DatabaseSync(dbPath);
    db.exec('CREATE TABLE backup_probe (id TEXT PRIMARY KEY, value TEXT NOT NULL);');
    db.prepare('INSERT INTO backup_probe (id, value) VALUES (?, ?)').run('probe-1', 'encrypted-backup-test');
    db.close();
    generateBackupKeyFile({ projectRoot, backupDir, keyFile });
  });

  afterEach(() => {
    fs.rmSync(rootDir, { recursive: true, force: true });
  });

  it('uploads a locally verified encrypted SQLite archive without uploading its metadata', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => String(input).includes('/object/list/') ? new Response('[]', { status: 200 }) : new Response(null, { status: 200 }));
    const result = await uploadEncryptedFullDatabaseBackup({
      dbPath,
      projectRoot,
      backupDir,
      keyFile,
      supabaseUrl: 'https://example.supabase.co/',
      serviceRoleKey: 'test-service-role-key',
      bucket: 'belika-media',
      fetchImpl: fetchMock,
    });

    expect(result.objectPath).toMatch(/^state\/backups\/belika-backup-.*\.sqlite\.enc$/);
    expect(result.ciphertextBytes).toBeGreaterThan(0);
    expect(result.plaintextBytes).toBeGreaterThan(0);
    expect(result.keyFingerprint).toMatch(/^[a-f0-9]{12}$/);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const [archiveCall] = fetchMock.mock.calls;
    expect(String(archiveCall[0])).toBe(
      `https://example.supabase.co/storage/v1/object/belika-media/${result.objectPath}`,
    );
    expect(archiveCall[1]?.method).toBe('POST');
    expect(new Headers(archiveCall[1]?.headers).get('x-upsert')).toBe('true');
    expect(new Headers(archiveCall[1]?.headers).get('content-type')).toBe('application/octet-stream');
    expect(Buffer.isBuffer(archiveCall[1]?.body)).toBe(true);

    const uploadedCiphertext = archiveCall[1]?.body as Buffer;
    expect(uploadedCiphertext.subarray(0, 8).toString('ascii')).toBe('BELIKAB1');
    expect(uploadedCiphertext.includes(Buffer.from('encrypted-backup-test'))).toBe(false);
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
          { name: 'retained-minimum.sqlite.enc', created_at: retainedMinimumCreatedAt },
          { name: 'expired.sqlite.enc', created_at: new Date(Date.now() - 61 * 24 * 60 * 60 * 1000).toISOString() },
        ]), { status: 200 });
      }
      if (url.includes('/state/backups/') && init?.method === 'POST') {
        uploadedArchiveName = decodeURIComponent(url.split('/').pop() || '');
      }
      if (init?.method === 'DELETE') {
        const body = JSON.parse(String(init.body)) as { prefixes: string[] };
        expect(body.prefixes).toContain('state/backups/expired.sqlite.enc');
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
      fetchImpl: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2]?.[1]?.method).toBe('DELETE');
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
});
