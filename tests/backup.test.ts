import { DatabaseSync } from 'node:sqlite';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server.ts';
import { DEFAULT_SERVER_CATALOG } from '../serverCatalogSeed.ts';
import { BelikaStoreDatabase, scryptHashAsync } from '../serverDb.ts';
import {
  ALL_BELIKA_TABLES,
  BackupOperationError,
  createEncryptedBackup,
  createWalSafeSqliteSnapshot,
  generateBackupKeyFile,
  listBackups,
  pruneExpiredBackups,
  resolveBackupDirectory,
  resolveDatabasePaths,
  restoreEncryptedBackup,
  verifyEncryptedBackup,
} from '../serverBackup.ts';
import { DEFAULT_BRANCHES } from '../shared/belikaDomain.ts';

const DEFAULT_SERVER_BRANCHES: Record<string, Record<string, unknown>> = {
  Women: DEFAULT_BRANCHES.Women as unknown as Record<string, unknown>,
  Men: DEFAULT_BRANCHES.Men as unknown as Record<string, unknown>,
  Kids: DEFAULT_BRANCHES.Kids as unknown as Record<string, unknown>,
};

describe('BELIKA Phase 1 Group 0 — Encrypted Backup & Recovery (isolated temp DB)', () => {
  let rootTempDir: string;
  let projectDir: string;
  let dbPath: string;
  let backupDir: string;
  let keyDir: string;
  let keyFilePath: string;

  beforeEach(() => {
    rootTempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'belika-g0-test-'));
    projectDir = path.join(rootTempDir, 'project');
    backupDir = path.join(rootTempDir, 'backups');
    keyDir = path.join(rootTempDir, 'keys');
    keyFilePath = path.join(keyDir, 'backup.key');
    dbPath = path.join(projectDir, 'belika.db');
    fs.mkdirSync(projectDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(rootTempDir, { recursive: true, force: true });
  });

  async function seedRichTestDatabase(targetDbPath: string) {
    const db = new BelikaStoreDatabase(projectDir, DEFAULT_SERVER_BRANCHES, undefined, targetDbPath);
    db.saveProducts(DEFAULT_SERVER_CATALOG as unknown as Array<Record<string, unknown>>);

    const ownerCreds = await scryptHashAsync('OwnerStrongPass!2026');
    const custCreds = await scryptHashAsync('CustomerSecret!99');

    db.upsertAccount({
      id: 'acc-owner-1',
      name: 'Belika Owner',
      identifier: 'owner@belika.et',
      email: 'owner@belika.et',
      role: 'owner',
      assignedBranch: 'All',
      active: true,
      salt: ownerCreds.salt,
      passwordHash: ownerCreds.hash,
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    db.upsertAccount({
      id: 'acc-cust-1',
      name: 'Selam Tadesse',
      identifier: 'selam@example.com',
      email: 'selam@example.com',
      phone: '0911223344',
      role: 'customer',
      assignedBranch: 'All',
      active: true,
      salt: custCreds.salt,
      passwordHash: custCreds.hash,
      createdAt: '2026-01-02T00:00:00.000Z',
    });

    const sessionToken = db.createSession('acc-cust-1', 30);

    const products = db.getProducts() ?? [];
    const targetProduct = products[0] as {
      id: string;
      name: string;
      price: number;
      variants: Array<{ id: string; size: string; color: string; stock: number }>;
    };
    const targetVariant = targetProduct.variants[0];

    db.upsertOrder({
      id: 'BLK-G0-1001',
      userId: 'acc-cust-1',
      idempotencyKey: 'idem-g0-1001',
      customerName: 'Selam Tadesse',
      customerPhone: '0911223344',
      customerEmail: 'selam@example.com',
      fulfillment: 'delivery',
      paymentMethod: 'Telebirr',
      paymentReference: 'TX-G0-9988',
      paymentStatus: 'pending_merchant_review',
      deliveryZone: 'Bole',
      estimatedDeliveryFee: 150,
      items: [
        {
          id: 'item-1',
          productId: targetProduct.id,
          productName: targetProduct.name,
          variantId: targetVariant.id,
          size: targetVariant.size,
          color: targetVariant.color,
          quantity: 1,
          unitPrice: targetProduct.price,
        },
      ],
      subtotal: targetProduct.price,
      total: targetProduct.price + 150,
      status: 'requested',
      createdAt: '2026-02-01T10:00:00.000Z',
    });

    db.reserveOrUpdatePaymentVerification({
      paymentMethod: 'Telebirr',
      referenceNormalized: 'TXG09988',
      orderId: 'BLK-G0-1001',
      userId: 'acc-cust-1',
      expectedAmount: targetProduct.price + 150,
      status: 'pending_merchant_review',
    });

    db.upsertSupport({
      id: 'sup-g0-1',
      orderId: 'BLK-G0-1001',
      customerName: 'Selam Tadesse',
      contact: '0911223344',
      department: 'Women',
      topic: 'Delivery timing',
      message: 'Please deliver after 2 PM',
      status: 'open',
      createdAt: '2026-02-01T11:00:00.000Z',
    });

    db.upsertWaitlist({
      id: 'wl-g0-1',
      productId: targetProduct.id,
      productName: targetProduct.name,
      variantId: targetVariant.id,
      size: targetVariant.size,
      color: targetVariant.color,
      email: 'selam@example.com',
      status: 'pending',
      createdAt: '2026-02-01T11:30:00.000Z',
    });

    db.createNotification({
      userId: 'acc-cust-1',
      title: 'Order received',
      titleAm: 'ትዕዛዝ ደርሷል',
      body: 'Order BLK-G0-1001 received',
      bodyAm: 'ትዕዛዝ ደርሷል',
      kind: 'order',
      orderId: 'BLK-G0-1001',
    });

    db.savePendingOtp('pending@example.com', 'register', '123456', { name: 'Pending User' });

    const saleRes = db.recordShopSale({
      productId: targetProduct.id,
      variantId: targetVariant.id,
      quantity: 1,
      paymentMethod: 'cod',
      staffName: 'Staff One',
      fallbackCatalog: DEFAULT_SERVER_CATALOG as unknown as Array<Record<string, unknown>>,
    });
    expect(saleRes.ok).toBe(true);

    db.addProductReview({
      productId: targetProduct.id,
      userId: 'acc-cust-1',
      author: 'Selam',
      rating: 5,
      fit: 'true-to-size',
      comment: 'Great fabric',
      verifiedPurchase: true,
    });

    db.upsertWorkspaceTask({
      id: 'task-g0-1',
      title: 'Confirm Telebirr receipt',
      department: 'Finance',
      priority: 'high',
      status: 'todo',
      createdById: 'acc-owner-1',
      createdByName: 'Belika Owner',
      createdAt: '2026-02-01T13:30:00.000Z',
      updatedAt: '2026-02-01T13:30:00.000Z',
    });

    db.addWorkspaceAudit({
      actorId: 'acc-owner-1',
      actorName: 'Belika Owner',
      actorRole: 'owner',
      department: 'Finance',
      action: 'Created verification task',
    });

    const statsBeforeClose = db.getStorageStats();
    db.close();

    return {
      ownerCreds,
      custCreds,
      sessionToken,
      targetProductId: targetProduct.id,
      targetVariantId: targetVariant.id,
      statsBeforeClose,
    };
  }

  it('resolves BELIKA_DB_PATH, belika.db, fallback .belika_store.sqlite, and WAL/SHM files accurately', () => {
    const fallbackResolved = resolveDatabasePaths({ baseDir: projectDir, env: {} });
    expect(fallbackResolved.dbPath).toBe(path.join(projectDir, '.belika_store.sqlite'));
    expect(fallbackResolved.exists).toBe(false);

    fs.writeFileSync(dbPath, Buffer.alloc(4096, 1));
    fs.writeFileSync(`${dbPath}-wal`, Buffer.alloc(1024, 2));
    fs.writeFileSync(`${dbPath}-shm`, Buffer.alloc(512, 3));

    const belikaResolved = resolveDatabasePaths({ baseDir: projectDir, env: {} });
    expect(belikaResolved.dbPath).toBe(dbPath);
    expect(belikaResolved.walPath).toBe(`${dbPath}-wal`);
    expect(belikaResolved.shmPath).toBe(`${dbPath}-shm`);
    expect(belikaResolved.exists).toBe(true);
    expect(belikaResolved.totalBytes).toBe(4096 + 1024 + 512);

    const customOverride = path.join(rootTempDir, 'custom.sqlite');
    const envResolved = resolveDatabasePaths({
      baseDir: projectDir,
      env: { BELIKA_DB_PATH: customOverride },
    });
    expect(envResolved.dbPath).toBe(customOverride);
  });

  it('enforces key and backup directory isolation, strict permissions, and path confinement', () => {
    // Key inside backup directory is rejected
    expect(() =>
      generateBackupKeyFile({
        baseDir: projectDir,
        projectRoot: projectDir,
        backupDir,
        keyFile: path.join(backupDir, 'leak.key'),
      }),
    ).toThrowError(BackupOperationError);

    // Key inside project directory is rejected
    expect(() =>
      generateBackupKeyFile({
        baseDir: projectDir,
        projectRoot: projectDir,
        backupDir,
        keyFile: path.join(projectDir, 'public.key'),
      }),
    ).toThrowError(BackupOperationError);

    // Backup directory inside project directory is rejected
    expect(() =>
      resolveBackupDirectory({
        baseDir: projectDir,
        projectRoot: projectDir,
        backupDir: path.join(projectDir, 'backups-inside-repo'),
      }),
    ).toThrowError(BackupOperationError);

    // Valid isolated key generation creates 0600 file
    const generated = generateBackupKeyFile({
      baseDir: projectDir,
      projectRoot: projectDir,
      backupDir,
      keyFile: keyFilePath,
    });
    expect(generated.keyFilePath).toBe(keyFilePath);
    expect(fs.existsSync(keyFilePath)).toBe(true);
    if (process.platform !== 'win32') expect(fs.statSync(keyFilePath).mode & 0o077).toBe(0);

    // Overwriting without --force fails closed
    expect(() =>
      generateBackupKeyFile({
        baseDir: projectDir,
        projectRoot: projectDir,
        backupDir,
        keyFile: keyFilePath,
      }),
    ).toThrowError(BackupOperationError);

    // Overly broad key permissions fail closed on backup creation
    fs.writeFileSync(dbPath, Buffer.alloc(16, 0));
if (process.platform !== 'win32') {
    fs.chmodSync(keyFilePath, 0o644);
    expect(() =>
      createEncryptedBackup({
        baseDir: projectDir,
        projectRoot: projectDir,
        dbPath,
        backupDir,
        keyFile: keyFilePath,
        minFreeBytes: 1024 * 1024,
      }),
    ).toThrowError(/overly broad permissions/i);
}

    // Traversal outside backup directory fails closed on verify
    fs.chmodSync(keyFilePath, 0o600);
    expect(() =>
      verifyEncryptedBackup({
        baseDir: projectDir,
        projectRoot: projectDir,
        backupDir,
        keyFile: keyFilePath,
        backupFilePath: path.join(rootTempDir, 'outside.sqlite.enc'),
      }),
    ).toThrowError(BackupOperationError);
  });

  it('creates encrypted AES-256-GCM backups capturing uncheckpointed WAL frames and hides sensitive records', async () => {
    const seeded = await seedRichTestDatabase(dbPath);
    generateBackupKeyFile({
      baseDir: projectDir,
      projectRoot: projectDir,
      backupDir,
      keyFile: keyFilePath,
    });

    // Leave uncheckpointed WAL data open in an active handle while creating backup
    const liveHandle = new DatabaseSync(dbPath);
    liveHandle.exec('PRAGMA journal_mode = WAL;');
    liveHandle
      .prepare(
        `INSERT INTO support_messages (id, contact, status, created_at, data_json)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(
        'sup-wal-uncheckpointed',
        '0922334455',
        'open',
        '2026-02-02T09:00:00.000Z',
        JSON.stringify({
          id: 'sup-wal-uncheckpointed',
          customerName: 'WAL Customer',
          contact: '0922334455',
          topic: 'Uncheckpointed WAL test',
          message: 'Active WAL frame payload',
          status: 'open',
          createdAt: '2026-02-02T09:00:00.000Z',
        }),
      );

    try {
      const backup = createEncryptedBackup({
        baseDir: projectDir,
        projectRoot: projectDir,
        dbPath,
        backupDir,
        keyFile: keyFilePath,
        minFreeBytes: 1024 * 1024,
      });

      expect(fs.existsSync(backup.backupFilePath)).toBe(true);
      expect(fs.existsSync(backup.metadataFilePath)).toBe(true);
      expect(backup.baseline.missingTables).toEqual([]);
      expect(backup.baseline.tableCounts.support_messages).toBe(2);
      expect(backup.baseline.tableCounts.accounts).toBe(2);
      expect(backup.baseline.tableCounts.orders).toBe(1);
      expect(backup.baseline.tableCounts.sessions).toBe(1);

      // Encrypted archive must NOT leak SQLite header or plaintext PII/secrets
      const encryptedBytes = fs.readFileSync(backup.backupFilePath);
      const encryptedUtf8 = encryptedBytes.toString('utf8');
      expect(encryptedUtf8).not.toContain('SQLite format 3');
      expect(encryptedUtf8).not.toContain('selam@example.com');
      expect(encryptedUtf8).not.toContain(seeded.custCreds.hash);
      expect(encryptedUtf8).not.toContain(seeded.sessionToken);
      expect(encryptedUtf8).not.toContain('BLK-G0-1001');

      // Sidecar metadata must NOT contain secrets or PII either
      const metaText = fs.readFileSync(backup.metadataFilePath, 'utf8');
      const keyHex = fs.readFileSync(keyFilePath, 'utf8').trim();
      expect(metaText).not.toContain(keyHex);
      expect(metaText).not.toContain('selam@example.com');
      expect(metaText).not.toContain(seeded.custCreds.hash);
      expect(metaText).not.toContain(seeded.sessionToken);

      const verification = verifyEncryptedBackup({
        baseDir: projectDir,
        projectRoot: projectDir,
        backupDir,
        keyFile: keyFilePath,
        backupFilePath: backup.backupFilePath,
      });
      expect(verification.valid).toBe(true);
      expect(verification.dryRunPassed).toBe(true);
      expect(verification.dryRunAccountCount).toBe(2);
      expect(verification.dryRunOrderCount).toBe(1);
      expect(verification.baseline.tableCounts.support_messages).toBe(2);
    } finally {
      liveHandle.close();
    }
  });

  it('rejects wrong encryption keys, tampered ciphertext, tampered metadata, and protects live DB on dry-run failure', async () => {
    await seedRichTestDatabase(dbPath);
    generateBackupKeyFile({
      baseDir: projectDir,
      projectRoot: projectDir,
      backupDir,
      keyFile: keyFilePath,
    });

    const backup = createEncryptedBackup({
      baseDir: projectDir,
      projectRoot: projectDir,
      dbPath,
      backupDir,
      keyFile: keyFilePath,
      minFreeBytes: 1024 * 1024,
    });

    // Wrong key rejected
    const wrongKeyHex = crypto.randomBytes(32).toString('hex');
    expect(() =>
      verifyEncryptedBackup({
        baseDir: projectDir,
        projectRoot: projectDir,
        backupDir,
        keyHex: wrongKeyHex,
        backupFilePath: backup.backupFilePath,
      }),
    ).toThrowError(/fingerprint mismatch|authentication failed/i);

    // Record live DB byte hash before tamper test
    const liveBytesBefore = crypto.createHash('sha256').update(fs.readFileSync(dbPath)).digest('hex');

    // Tampered ciphertext rejected during restore dry-run BEFORE touching live DB
    const tamperedCopyPath = path.join(backupDir, 'tampered.sqlite.enc');
    const raw = fs.readFileSync(backup.backupFilePath);
    raw[raw.length - 10] ^= 0xff;
    fs.writeFileSync(tamperedCopyPath, raw, { mode: 0o600 });

    await expect(
      restoreEncryptedBackup({
        baseDir: projectDir,
        projectRoot: projectDir,
        dbPath,
        backupDir,
        keyFile: keyFilePath,
        backupFilePath: tamperedCopyPath,
        minFreeBytes: 1024 * 1024,
      }),
    ).rejects.toThrowError(/authentication failed|checksum/i);

    const liveBytesAfter = crypto.createHash('sha256').update(fs.readFileSync(dbPath)).digest('hex');
    expect(liveBytesAfter).toBe(liveBytesBefore);

    // Tampered .meta.json count rejected
    const metaTamperedEnc = path.join(backupDir, 'meta-tampered.sqlite.enc');
    fs.copyFileSync(backup.backupFilePath, metaTamperedEnc);
    const metaJson = JSON.parse(fs.readFileSync(backup.metadataFilePath, 'utf8'));
    metaJson.baseline.tableCounts.accounts = 999;
    fs.writeFileSync(`${metaTamperedEnc}.meta.json`, JSON.stringify(metaJson));

    await expect(
      restoreEncryptedBackup({
        baseDir: projectDir,
        projectRoot: projectDir,
        dbPath,
        backupDir,
        keyFile: keyFilePath,
        backupFilePath: metaTamperedEnc,
        minFreeBytes: 1024 * 1024,
      }),
    ).rejects.toThrowError(/mismatch/i);
  });

  it('safely restores all 17 tables, password hashes, sessions, orders, payments, and inventory after data loss while clearing stale WAL', async () => {
    const seeded = await seedRichTestDatabase(dbPath);
    generateBackupKeyFile({
      baseDir: projectDir,
      projectRoot: projectDir,
      backupDir,
      keyFile: keyFilePath,
    });

    const backup = createEncryptedBackup({
      baseDir: projectDir,
      projectRoot: projectDir,
      dbPath,
      backupDir,
      keyFile: keyFilePath,
      minFreeBytes: 1024 * 1024,
    });

    // Simulate disaster / unwanted mutations + stale WAL writes on live DB
    const brokenDb = new BelikaStoreDatabase(projectDir, DEFAULT_SERVER_BRANCHES, undefined, dbPath);
    const brokenHandle = new DatabaseSync(dbPath);
    brokenHandle.exec('DELETE FROM orders; DELETE FROM payment_verifications; DELETE FROM sessions;');
    brokenHandle.exec("DELETE FROM accounts WHERE id = 'acc-cust-1';");
    brokenHandle.exec('UPDATE product_variants SET stock = 0;');
    brokenHandle.close();
    brokenDb.close();

    // First verify dryRunOnly does NOT modify live DB
    const dryRunResult = await restoreEncryptedBackup({
      baseDir: projectDir,
      projectRoot: projectDir,
      dbPath,
      backupDir,
      keyFile: keyFilePath,
      backupFilePath: backup.backupFilePath,
      dryRunOnly: true,
      minFreeBytes: 1024 * 1024,
    });
    expect(dryRunResult.dryRunOnly).toBe(true);
    expect(dryRunResult.restored).toBe(false);

    const checkBroken = new BelikaStoreDatabase(projectDir, DEFAULT_SERVER_BRANCHES, undefined, dbPath);
    expect(checkBroken.getOrders().length).toBe(0);
    expect(checkBroken.getAllAccounts().length).toBe(1);
    checkBroken.close();

    // Leave active stale WAL frame to prove restore deletes stale -wal/-shm cleanly
    const staleWalHandle = new DatabaseSync(dbPath);
    staleWalHandle.exec('PRAGMA journal_mode = WAL;');
    staleWalHandle.exec("INSERT INTO workspace_audit (id, department, created_at, data_json) VALUES ('stale-wal-row', 'Ops', '2026-03-01T00:00:00.000Z', '{}');");

    // Now perform full live restore with onBeforeSwap closing the active handle
    const restoreResult = await restoreEncryptedBackup({
      baseDir: projectDir,
      projectRoot: projectDir,
      dbPath,
      backupDir,
      keyFile: keyFilePath,
      backupFilePath: backup.backupFilePath,
      minFreeBytes: 1024 * 1024,
      onBeforeSwap: () => {
        staleWalHandle.close();
      },
    });

    expect(restoreResult.restored).toBe(true);
    expect(restoreResult.dryRunOnly).toBe(false);
    expect(restoreResult.safetyBackupPath).toBeTruthy();
    expect(fs.existsSync(restoreResult.safetyBackupPath!)).toBe(true);

    // Reopen with application class and verify every protected record & all 17 tables
    const restoredAppDb = new BelikaStoreDatabase(projectDir, DEFAULT_SERVER_BRANCHES, undefined, dbPath);
    try {
      const counts = restoredAppDb.getAllTableCounts();
      expect(Object.keys(counts).length).toBe(ALL_BELIKA_TABLES.length);
      expect(counts.accounts).toBe(2);
      expect(counts.sessions).toBe(1);
      expect(counts.orders).toBe(1);
      expect(counts.paymentVerifications).toBe(1);
      expect(counts.supportMessages).toBe(1);
      expect(counts.waitlist).toBe(1);
      expect(counts.notifications).toBe(1);
      expect(counts.pendingOtps).toBe(1);
      expect(counts.shopSales).toBe(1);
      expect(counts.stockMovements).toBe(1);
      expect(counts.workspaceTasks).toBe(1);
      expect(counts.workspaceAudit).toBe(1); // Stale WAL row did NOT survive!

      const restoredCustomer = restoredAppDb.findAccountById('acc-cust-1');
      expect(restoredCustomer?.email).toBe('selam@example.com');
      expect(restoredCustomer?.salt).toBe(seeded.custCreds.salt);
      expect(restoredCustomer?.passwordHash).toBe(seeded.custCreds.hash);

      const sessionAccount = restoredAppDb.getAccountBySessionToken(seeded.sessionToken);
      expect(sessionAccount?.id).toBe('acc-cust-1');

      const restoredOrder = restoredAppDb.getOrderById('BLK-G0-1001');
      expect(restoredOrder?.total).toBeGreaterThan(0);

      const restoredProducts = (restoredAppDb.getProducts() ?? []) as Array<{
        id: string;
        variants: Array<{ id: string; stock: number }>;
      }>;
      const restoredVariant = restoredProducts
        .find((p) => p.id === seeded.targetProductId)
        ?.variants.find((v) => v.id === seeded.targetVariantId);
      expect(restoredVariant?.stock).toBeGreaterThan(0);
    } finally {
      restoredAppDb.close();
    }
  });

  it('prunes expired backups using daily/weekly retention while preserving newest archives', () => {
    fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
    const nowMs = Date.UTC(2026, 5, 1, 12, 0, 0); // 2026-06-01T12:00:00Z

    const createSyntheticEntry = (name: string, daysAgo: number) => {
      const createdAt = new Date(nowMs - daysAgo * 24 * 60 * 60 * 1000).toISOString();
      const encPath = path.join(backupDir, `${name}.sqlite.enc`);
      const metaPath = `${encPath}.meta.json`;
      fs.writeFileSync(encPath, Buffer.from(`dummy-${name}`), { mode: 0o600 });
      fs.writeFileSync(
        metaPath,
        JSON.stringify({ createdAt, backupId: name, fileName: path.basename(encPath) }),
        { mode: 0o600 },
      );
    };

    // 2 newest backups (keepMinimumLatest: 2) + multiple same-day backups + daily + weekly + expired (>45 days)
    createSyntheticEntry('bk-day0-a', 0);
    createSyntheticEntry('bk-day0-b', 0.1);
    createSyntheticEntry('bk-day3-a', 3);
    createSyntheticEntry('bk-day3-b-older-same-day', 3.2);
    createSyntheticEntry('bk-week3-a', 20);
    createSyntheticEntry('bk-week3-b-same-week', 21);
    createSyntheticEntry('bk-expired-old', 60);

    const pruneResult = pruneExpiredBackups({
      baseDir: projectDir,
      projectRoot: projectDir,
      backupDir,
      nowMs,
      retentionPolicy: {
        keepMinimumLatest: 2,
        keepDailyDays: 14,
        keepWeeklyWeeks: 4,
      },
    });

    expect(pruneResult.kept).toContain('bk-day0-a.sqlite.enc');
    expect(pruneResult.kept).toContain('bk-day0-b.sqlite.enc');
    expect(pruneResult.kept).toContain('bk-day3-a.sqlite.enc');
    expect(pruneResult.pruned).toContain('bk-day3-b-older-same-day.sqlite.enc');
    expect(pruneResult.kept).toContain('bk-week3-a.sqlite.enc');
    expect(pruneResult.pruned).toContain('bk-week3-b-same-week.sqlite.enc');
    expect(pruneResult.pruned).toContain('bk-expired-old.sqlite.enc');

    const remaining = listBackups({ baseDir: projectDir, projectRoot: projectDir, backupDir });
    expect(remaining.length).toBe(4);
    expect(fs.existsSync(path.join(backupDir, 'bk-expired-old.sqlite.enc.meta.json'))).toBe(false);
  });

  it('never leaks SQLite databases in /api/export-project.zip', async () => {
    const origPasscode = process.env.BELIKA_ADMIN_PASSCODE;
    process.env.BELIKA_ADMIN_PASSCODE = 'belika-export-check-2026';
    const appCtx = await createApp({
      dbPath,
      attachVite: false,
    });
    try {
      const claimRes = await request(appCtx.app)
        .post('/api/auth/claim-owner')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({
          name: 'Owner Export Check',
          identifier: 'owner-export@belika.et',
          password: 'owner-password-123',
          passcode: 'belika-export-check-2026',
        });
      expect(claimRes.status).toBe(201);
      const token = claimRes.body.token as string;

      const binaryParser = (
        res: request.Response,
        callback: (err: Error | null, body: Buffer) => void,
      ) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer | string) =>
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)),
        );
        res.on('end', () => callback(null, Buffer.concat(chunks)));
        res.on('error', (err: Error) => callback(err, Buffer.alloc(0)));
      };

      const zipRes = await request(appCtx.app)
        .get('/api/export-project.zip')
        .set('Authorization', `Bearer ${token}`)
        .buffer(true)
        .parse(binaryParser);
      expect(zipRes.status).toBe(200);

      const zip = await JSZip.loadAsync(zipRes.body as Buffer);
      const allZipPaths = Object.keys(zip.files);
      expect(
        allZipPaths.some(
          (name) =>
            name === 'belika.db' ||
            name.endsWith('.sqlite') ||
            name.endsWith('.sqlite.enc') ||
            name.endsWith('.key'),
        ),
      ).toBe(false);
    } finally {
      appCtx.db.close();
      if (origPasscode === undefined) delete process.env.BELIKA_ADMIN_PASSCODE;
      else process.env.BELIKA_ADMIN_PASSCODE = origPasscode;
    }
  }, 15000);

  it('creates a WAL-safe scratch snapshot via node:sqlite VACUUM INTO capturing uncheckpointed WAL frames without mutating source DB', async () => {
    await seedRichTestDatabase(dbPath);
    const scratchPath = path.join(rootTempDir, 'scratch-snap.sqlite');

    // Keep an active connection with an uncheckpointed WAL write (and WAL truncation blocked by active reader)
    const writer = new DatabaseSync(dbPath);
    writer.exec('PRAGMA journal_mode = WAL;');
    writer
      .prepare(
        `INSERT INTO support_messages (id, contact, status, created_at, data_json)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(
        'sup-wal-snap-only',
        '0933445566',
        'open',
        '2026-02-03T10:00:00.000Z',
        JSON.stringify({ id: 'sup-wal-snap-only', contact: '0933445566', status: 'open' }),
      );

    try {
      // Snapshot inside project root must be refused
      expect(() =>
        createWalSafeSqliteSnapshot({
          baseDir: projectDir,
          projectRoot: projectDir,
          dbPath,
          outputDbPath: path.join(projectDir, 'bad-inside-project.sqlite'),
        }),
      ).toThrowError(BackupOperationError);

      const snap = createWalSafeSqliteSnapshot({
        baseDir: projectDir,
        projectRoot: projectDir,
        dbPath,
        outputDbPath: scratchPath,
      });
      expect(snap.sizeBytes).toBeGreaterThan(0);

      const checkSnap = new DatabaseSync(scratchPath, { readOnly: true });
      try {
        const count = checkSnap
          .prepare("SELECT COUNT(1) AS cnt FROM support_messages WHERE id = 'sup-wal-snap-only'")
          .get() as { cnt: number };
        expect(count.cnt).toBe(1);
      } finally {
        checkSnap.close();
      }
    } finally {
      writer.close();
    }
  });

  it('creates consistent encrypted backups under concurrent child-process write and reader activity', async () => {
    await seedRichTestDatabase(dbPath);
    generateBackupKeyFile({
      baseDir: projectDir,
      projectRoot: projectDir,
      backupDir,
      keyFile: keyFilePath,
    });

    // Spawn a separate Node process performing continuous concurrent WAL writes + reads
    const workerScript = `
      const { DatabaseSync } = require('node:sqlite');
      const db = new DatabaseSync(process.argv[1]);
      db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
      const insert = db.prepare('INSERT INTO workspace_audit (id, department, created_at, data_json) VALUES (?, ?, ?, ?)');
      let count = 0;
      const timer = setInterval(() => {
        try {
          count += 1;
          insert.run('conc-' + count, 'Ops', new Date().toISOString(), JSON.stringify({ seq: count }));
        } catch {}
      }, 15);
      const shutdown = () => {
        clearInterval(timer);
        try { db.close(); } catch {}
        process.exit(0);
      };
      process.stdin.resume();
      process.stdin.on('end', shutdown);
      process.on('SIGTERM', shutdown);
    `;

    const child = spawn(process.execPath, ['-e', workerScript, dbPath], {
      stdio: ['pipe', 'ignore', 'ignore'],
    });
    try {
      // Wait briefly so concurrent writes are actively happening in WAL
      await new Promise((r) => setTimeout(r, 150));

      const backup = createEncryptedBackup({
        baseDir: projectDir,
        projectRoot: projectDir,
        dbPath,
        backupDir,
        keyFile: keyFilePath,
        minFreeBytes: 1024 * 1024,
      });

      const verified = verifyEncryptedBackup({
        baseDir: projectDir,
        projectRoot: projectDir,
        backupDir,
        keyFile: keyFilePath,
        backupFilePath: backup.backupFilePath,
      });

      expect(verified.valid).toBe(true);
      expect(verified.dryRunPassed).toBe(true);
      expect(verified.baseline.integrityCheck.toLowerCase()).toBe('ok');
      expect(verified.baseline.tableCounts.workspace_audit).toBeGreaterThanOrEqual(1);
    } finally {
      try { child.stdin?.end(); } catch {}
      await new Promise<void>((resolve) => {
        if (child.exitCode !== null) return resolve();
        const killFallback = setTimeout(() => {
          try { child.kill(); } catch {}
        }, 500);
        child.once('exit', () => {
          clearTimeout(killFallback);
          resolve();
        });
      });
    }
  }, 30000);

  it('refuses live restore with TARGET_DB_IN_USE when database is still open in another handle or process, and succeeds once closed', async () => {
    await seedRichTestDatabase(dbPath);
    generateBackupKeyFile({
      baseDir: projectDir,
      projectRoot: projectDir,
      backupDir,
      keyFile: keyFilePath,
    });

    const backup = createEncryptedBackup({
      baseDir: projectDir,
      projectRoot: projectDir,
      dbPath,
      backupDir,
      keyFile: keyFilePath,
      minFreeBytes: 1024 * 1024,
    });

    // 1. In-process active BelikaStoreDatabase holding target DB open
    const activeAppDb = new BelikaStoreDatabase(projectDir, DEFAULT_SERVER_BRANCHES, undefined, dbPath);
    const liveHashBefore = crypto.createHash('sha256').update(fs.readFileSync(dbPath)).digest('hex');

    try {
      await expect(
        restoreEncryptedBackup({
          baseDir: projectDir,
          projectRoot: projectDir,
          dbPath,
          backupDir,
          keyFile: keyFilePath,
          backupFilePath: backup.backupFilePath,
          minFreeBytes: 1024 * 1024,
        }),
      ).rejects.toMatchObject({ code: 'TARGET_DB_IN_USE' });

      expect(crypto.createHash('sha256').update(fs.readFileSync(dbPath)).digest('hex')).toBe(liveHashBefore);
      expect(fs.existsSync(`${dbPath}.restore.lock`)).toBe(false);
    } finally {
      activeAppDb.close();
    }

    // 2. External child process holding target DB open
    const holderReadyScript = `
      const { DatabaseSync } = require('node:sqlite');
      const db = new DatabaseSync(process.argv[1]);
      db.prepare('SELECT COUNT(1) FROM accounts').get();
      console.log('READY');
      const shutdown = () => { try { db.close(); } catch {} process.exit(0); };
      process.stdin.resume();
      process.stdin.on('end', shutdown);
      process.on('SIGTERM', shutdown);
      setInterval(() => {}, 1000);
    `;
    const child = spawn(process.execPath, ['-e', holderReadyScript, dbPath], {
      stdio: ['pipe', 'pipe', 'ignore'],
    });

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Holder process timed out')), 3000);
      child.stdout.on('data', (chunk: Buffer) => {
        if (chunk.toString('utf8').includes('READY')) {
          clearTimeout(timeout);
          resolve();
        }
      });
    });

    try {
      await expect(
        restoreEncryptedBackup({
          baseDir: projectDir,
          projectRoot: projectDir,
          dbPath,
          backupDir,
          keyFile: keyFilePath,
          backupFilePath: backup.backupFilePath,
          minFreeBytes: 1024 * 1024,
        }),
      ).rejects.toMatchObject({ code: 'TARGET_DB_IN_USE' });
      expect(fs.existsSync(`${dbPath}.restore.lock`)).toBe(false);
    } finally {
      try { child.stdin?.end(); } catch {}
      await new Promise<void>((resolve) => {
        if (child.exitCode !== null) return resolve();
        const killFallback = setTimeout(() => {
          try { child.kill(); } catch {}
        }, 500);
        child.once('exit', () => {
          clearTimeout(killFallback);
          resolve();
        });
      });
    }

    // 3. Once no handles or processes hold the DB, live restore succeeds cleanly
    const finalRestore = await restoreEncryptedBackup({
      baseDir: projectDir,
      projectRoot: projectDir,
      dbPath,
      backupDir,
      keyFile: keyFilePath,
      backupFilePath: backup.backupFilePath,
      minFreeBytes: 1024 * 1024,
    });
    expect(finalRestore.restored).toBe(true);
    expect(fs.existsSync(`${dbPath}.restore.lock`)).toBe(false);
  }, 30000);
});
