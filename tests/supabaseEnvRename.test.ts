import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { BelikaMediaStore } from '../serverMedia.ts';

const ENV_KEYS = [
  'MEDIA_STORAGE_PROVIDER',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_STORAGE_BUCKET',
  'SUPABASE_BACKUP_BUCKET',
  'SUPABASE_PUBLIC_URL',
  'SUPABASE_S3_ACCESS_KEY_ID',
  'SUPABASE_S3_SECRET_ACCESS_KEY',
  'SUPABASE_S3_ENDPOINT',
  'SUPABASE_STORAGE_REGION',
  'SUPABASE_PROJECT_REF',
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET',
  'R2_BUCKET_NAME',
  'R2_PUBLIC_URL',
  'R2_ENDPOINT',
  'R2_REGION',
];

const savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
const TEST_PROJECT_URL = ['https://', 'exampleproj', '.supabase.co'].join('');
const TEST_PUBLIC_URL = `${TEST_PROJECT_URL}/storage/v1/object/public/belika-media`;

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
});

describe('Supabase Storage rename & backward compatibility', () => {
  it('preserves local disk storage when no remote env vars are configured', () => {
    for (const k of ENV_KEYS) delete process.env[k];
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'belika-media-disk-'));
    const store = new BelikaMediaStore(tmpDir);
    expect(store.getStorageProvider()).toBe('disk');
    expect(store.isSupabaseMediaEnabled()).toBe(false);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('uses clean SUPABASE_* variables with belika-media default for product images', () => {
    for (const k of ENV_KEYS) delete process.env[k];
    process.env.SUPABASE_URL = TEST_PROJECT_URL;
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sig';
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'belika-media-supa-'));
    const store = new BelikaMediaStore(tmpDir);
    expect(store.getStorageProvider()).toBe('supabase');
    expect(store.isSupabaseMediaEnabled()).toBe(true);
    expect(store.getSupabasePublicUrl()).toBe(TEST_PUBLIC_URL);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('keeps legacy R2_* Supabase S3 aliases working temporarily', () => {
    for (const k of ENV_KEYS) delete process.env[k];
    process.env.R2_ACCOUNT_ID = 'exampleproj';
    process.env.R2_ACCESS_KEY_ID = 'test-s3-access-key';
    process.env.R2_SECRET_ACCESS_KEY = 'test-s3-secret-key';
    process.env.R2_BUCKET = 'belika-media';
    process.env.R2_PUBLIC_URL = TEST_PUBLIC_URL;
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'belika-media-legacy-'));
    const store = new BelikaMediaStore(tmpDir);
    expect(store.getStorageProvider()).toBe('supabase');
    expect(store.getSupabasePublicUrl()).toBe(TEST_PUBLIC_URL);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('defaults server.ts backups to belika-private', () => {
    const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    expect(serverSrc).toContain("(process.env.SUPABASE_BACKUP_BUCKET || 'belika-private')");
  });

  it('checkEnvSecrets.mjs prints only AVAILABLE or MISSING without exposing secret values', () => {
    const sentinel = 'DO_NOT_EXPOSE_SECRET_12345';
    const checkerPath = path.resolve(process.cwd(), 'scripts/checkEnvSecrets.mjs');
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'belika-env-check-'));
    try {
      const out = execFileSync(process.execPath, [checkerPath], {
        cwd: emptyDir,
        env: { ...process.env, GEMINI_API_KEY: sentinel, CHAPA_SECRET_KEY: '' },
        encoding: 'utf8',
      });
      expect(out).not.toContain(sentinel);
      expect(out).toMatch(/GEMINI_API_KEY\s+:\s+AVAILABLE/);
      expect(out).toMatch(/CHAPA_SECRET_KEY\s+:\s+MISSING/);
    } finally {
      fs.rmSync(emptyDir, { recursive: true, force: true });
    }
  });
});
