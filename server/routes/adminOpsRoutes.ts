import crypto from "crypto";
import fs from "fs";
import path from "path";
import type express from "express";
import JSZip from "jszip";
import type { StoredAccount } from "../../serverDb.ts";
import {
  BELIKA_AUDIT_REPORT,
  generateAuditMarkdownReport,
  generateAuditPdfBytes,
} from "../../shared/belikaAuditReport.ts";
import {
  BackupOperationError,
  createEncryptedBackup,
  listBackups,
  loadBackupKey,
  resolveBackupDirectory,
  resolveSafeFileInside,
  verifyEncryptedBackup,
} from "../../serverBackup.ts";
import type { ServerRouteContext } from "./routeContext.ts";

export function registerAdminOpsRoutes(ctx: ServerRouteContext): void {
  const {
    app,
    db,
    rootDir,
    resolvedDbPath,
    checkRateLimit,
    getClientIp,
    getAuthAccount,
  } = ctx;

  type ExportTicketKind = 'project' | 'expo' | 'audit-md' | 'audit-pdf' | 'db-backup';

  const exportTickets = new Map<
    string,
    { accountId: string; kind: ExportTicketKind; expiresAt: number }
  >();

  function issueExportTicket(accountId: string, kind: ExportTicketKind): string {
    const now = Date.now();
    for (const [key, entry] of exportTickets.entries()) {
      if (entry.expiresAt <= now) {
        exportTickets.delete(key);
      }
    }
    const ticket = crypto.randomBytes(24).toString('hex');
    exportTickets.set(ticket, {
      accountId,
      kind,
      expiresAt: now + 2 * 60 * 1000,
    });
    return ticket;
  }

  function resolveExportOwner(
    req: express.Request,
    kind: ExportTicketKind,
  ): StoredAccount | null {
    const directAcc = getAuthAccount(req);
    if (directAcc && directAcc.role === 'owner') {
      return directAcc;
    }
    const rawTicket = typeof req.query.ticket === 'string' ? req.query.ticket.trim() : '';
    if (!rawTicket) return null;
    const entry = exportTickets.get(rawTicket);
    if (!entry) return null;
    exportTickets.delete(rawTicket);
    if (entry.expiresAt <= Date.now() || entry.kind !== kind) {
      return null;
    }
    const acc = db.getAllAccounts().find((a) => a.id === entry.accountId && a.active);
    return acc && acc.role === 'owner' ? acc : null;
  }

  app.post('/api/export/ticket', (req, res) => {
    const rawKind = req.body?.kind;
    const kind: ExportTicketKind =
      rawKind === 'expo' ||
      rawKind === 'audit-md' ||
      rawKind === 'audit-pdf' ||
      rawKind === 'db-backup'
        ? rawKind
        : 'project';
    if ((kind === 'project' || kind === 'expo') && process.env.ALLOW_SOURCE_EXPORT === 'false') {
      res.status(403).json({ error: 'Project source export is disabled on this server.' });
      return;
    }
    const acc = getAuthAccount(req);
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin authentication is required for this export.' });
      return;
    }
    const ticket = issueExportTicket(acc.id, kind);
    res.json({ ticket, kind, expiresInMs: 120000 });
  });

  app.get('/api/export-project.zip', async (req, res) => {
    if (process.env.ALLOW_SOURCE_EXPORT === 'false') {
      res.status(403).json({ error: 'Project source export is disabled on this server.' });
      return;
    }
    const acc = resolveExportOwner(req, 'project');
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin authentication is required to export project source.' });
      return;
    }
    try {
      db.checkpointWal();
      const zip = new JSZip();
      const EXCLUDED_DIRS = new Set([
        'node_modules',
        'dist',
        'dev-dist',
        'coverage',
        '.expo',
        '.git',
        '.gmp_cache',
        '.vite',
        '.aistudio',
        '.cache',
        'belika-backups',
        '.belika-backups',
        '.belika-keys',
        'uploads',
      ]);
      const EXCLUDED_FILES = new Set([
        '.env',
        '.env.local',
        '.env.production',
        '.DS_Store',
        'server.js',
        'bun.lock',
        '.belika_store_data.json',
        '.belika_store.sqlite',
        '.belika_store.sqlite-wal',
        '.belika_store.sqlite-shm',
        'belika.db',
        'belika.db-wal',
        'belika.db-shm',
        'backup-audit.log',
      ]);

      const addDirectoryToZip = (currentDir: string, relPrefix: string) => {
        const entries = fs.readdirSync(currentDir, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isDirectory()) {
            if (
              EXCLUDED_DIRS.has(entry.name) ||
              (relPrefix === 'public/assets' && entry.name === 'aistudio')
            ) {
              continue;
            }
            const nextRel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
            addDirectoryToZip(path.join(currentDir, entry.name), nextRel);
          } else if (entry.isFile()) {
            if (
              EXCLUDED_FILES.has(entry.name) ||
              entry.name.endsWith('.zip') ||
              entry.name.endsWith('-wal') ||
              entry.name.endsWith('-shm') ||
              entry.name.endsWith('.sqlite') ||
              entry.name.endsWith('.sqlite.enc') ||
              entry.name.endsWith('.enc') ||
              entry.name.endsWith('.key') ||
              entry.name.endsWith('.db') ||
              entry.name.endsWith('.meta.json') ||
              (entry.name.startsWith('.env.') && entry.name !== '.env.example')
            ) {
              continue;
            }
            const filePath = path.join(currentDir, entry.name);
            const zipPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
            const content = fs.readFileSync(filePath);
            const isCompressedMedia = /\.(jpe?g|png|webp|ico|woff2?|mp4)$/i.test(entry.name);
            zip.file(
              zipPath,
              content,
              isCompressedMedia
                ? { compression: 'STORE' }
                : { compression: 'DEFLATE', compressionOptions: { level: 6 } },
            );
          }
        }
      };

      addDirectoryToZip(rootDir, '');

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="belika-online-store-full-project.zip"',
      );
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      await new Promise<void>((resolve, reject) => {
        const stream = zip.generateNodeStream({
          type: 'nodebuffer',
          streamFiles: true,
          compression: 'DEFLATE',
          compressionOptions: { level: 6 },
        });
        stream.on('error', reject);
        res.on('finish', resolve);
        res.on('error', reject);
        stream.pipe(res);
      });
    } catch (error) {
      if (!res.headersSent) {
        res.status(500).json({
          error: error instanceof Error ? error.message : 'Failed to build project ZIP archive.',
        });
      } else if (!res.writableEnded) {
        res.end();
      }
    }
  });

  app.get('/api/export-expo.zip', async (req, res) => {
    if (process.env.ALLOW_SOURCE_EXPORT === 'false') {
      res.status(403).json({ error: 'Expo source export is disabled on this server.' });
      return;
    }
    const acc = resolveExportOwner(req, 'expo');
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin authentication is required to export Expo bundle.' });
      return;
    }
    try {
      const zip = new JSZip();
      const expoAppPath = path.resolve(rootDir, 'expo/App.tsx');
      const expoAssetsDir = path.resolve(rootDir, 'expo/assets');

      if (!fs.existsSync(expoAppPath)) {
        res.status(404).json({ error: 'expo/App.tsx not found.' });
        return;
      }

      zip.file('App.tsx', fs.readFileSync(expoAppPath));
      const expoPackagePath = path.resolve(rootDir, 'expo/package.json');
      const expoAppJsonPath = path.resolve(rootDir, 'expo/app.json');
      const expoEasJsonPath = path.resolve(rootDir, 'expo/eas.json');
      const expoTsconfigPath = path.resolve(rootDir, 'expo/tsconfig.json');
      if (fs.existsSync(expoPackagePath)) {
        zip.file('package.json', fs.readFileSync(expoPackagePath));
      }
      if (fs.existsSync(expoAppJsonPath)) {
        zip.file('app.json', fs.readFileSync(expoAppJsonPath));
      }
      if (fs.existsSync(expoEasJsonPath)) {
        zip.file('eas.json', fs.readFileSync(expoEasJsonPath));
      }
      if (fs.existsSync(expoTsconfigPath)) {
        const rawTsconfig = fs.readFileSync(expoTsconfigPath, 'utf8');
        zip.file(
          'tsconfig.json',
          rawTsconfig.replace('"../shared/belikaDomain.ts"', '"src/shared/belikaDomain.ts"'),
        );
      }
      const expoMetroPath = path.resolve(rootDir, 'expo/metro.config.js');
      if (fs.existsSync(expoMetroPath)) {
        zip.file('metro.config.js', fs.readFileSync(expoMetroPath));
      }
      const expoEnvExamplePath = path.resolve(rootDir, 'expo/.env.example');
      if (fs.existsSync(expoEnvExamplePath)) {
        zip.file('.env.example', fs.readFileSync(expoEnvExamplePath));
      } else {
        zip.file('.env.example', 'EXPO_PUBLIC_WEB_URL=\n');
      }
      const expoSrcDir = path.resolve(rootDir, 'expo/src');
      const addExpoSrcRecursive = (dir: string, relBase: string) => {
        if (!fs.existsSync(dir)) return;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
          if (entry.isDirectory()) {
            addExpoSrcRecursive(full, rel);
          } else if (entry.isFile()) {
            if (rel === 'domain.ts') {
              const bridged = fs
                .readFileSync(full, 'utf8')
                .replaceAll("from '../../shared/belikaDomain'", "from './shared/belikaDomain'")
                .replaceAll('from "../../shared/belikaDomain"', 'from "./shared/belikaDomain"');
              zip.file(`src/${rel}`, bridged);
            } else {
              zip.file(`src/${rel}`, fs.readFileSync(full));
            }
          }
        }
      };
      addExpoSrcRecursive(expoSrcDir, '');
      const sharedDomainPath = path.resolve(rootDir, 'shared/belikaDomain.ts');
      if (fs.existsSync(path.join(expoSrcDir, 'domain.ts')) && fs.existsSync(sharedDomainPath)) {
        zip.file('src/shared/belikaDomain.ts', fs.readFileSync(sharedDomainPath));
      }

      const addExpoAssetsRecursive = (dir: string, relBase: string) => {
        if (!fs.existsSync(dir)) return;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
          if (entry.isDirectory()) {
            addExpoAssetsRecursive(full, rel);
          } else if (entry.isFile()) {
            const isCompressedMedia = /\.(jpe?g|png|webp|ico|woff2?|mp4)$/i.test(entry.name);
            zip.file(
              `assets/${rel}`,
              fs.readFileSync(full),
              isCompressedMedia
                ? { compression: 'STORE' }
                : { compression: 'DEFLATE', compressionOptions: { level: 6 } },
            );
          }
        }
      };
      addExpoAssetsRecursive(expoAssetsDir, '');

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="belika-expo-bundle.zip"',
      );
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      await new Promise<void>((resolve, reject) => {
        const stream = zip.generateNodeStream({
          type: 'nodebuffer',
          streamFiles: true,
          compression: 'DEFLATE',
          compressionOptions: { level: 6 },
        });
        stream.on('error', reject);
        res.on('finish', resolve);
        res.on('error', reject);
        stream.pipe(res);
      });
    } catch (error) {
      if (!res.headersSent) {
        res.status(500).json({
          error: error instanceof Error ? error.message : 'Failed to build Expo bundle ZIP.',
        });
      } else if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Owner-only Project Audit & Upgrade Center API + downloadable Markdown & PDF reports
  app.get('/api/admin/audit-report', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin authentication is required to view the project audit center.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ report: BELIKA_AUDIT_REPORT });
  });

  app.get('/api/admin/audit-report.md', (req, res) => {
    const acc = resolveExportOwner(req, 'audit-md');
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin authentication is required to download the audit Markdown report.' });
      return;
    }
    try {
      const markdown = generateAuditMarkdownReport();
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="belika-project-audit-upgrade-report.md"');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(markdown);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate audit Markdown report.' });
    }
  });

  app.get('/api/admin/audit-report.pdf', (req, res) => {
    const acc = resolveExportOwner(req, 'audit-pdf');
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin authentication is required to download the audit PDF report.' });
      return;
    }
    try {
      const pdfBuffer = Buffer.from(generateAuditPdfBytes());
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="belika-project-audit-upgrade-report.pdf"');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(pdfBuffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate audit PDF report.' });
    }
  });

  // Owner-only Encrypted SQLite Backup & Verify API (AES-256-GCM via serverBackup.ts)
  const getBackupOptions = () => ({
    projectRoot: rootDir,
    dbPath: resolvedDbPath,
  });

  const isSafeBackupFileName = (raw: string): boolean => {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 180) return false;
    if (path.basename(trimmed) !== trimmed) return false;
    if (!trimmed.endsWith('.sqlite.enc')) return false;
    return /^[a-zA-Z0-9._-]+$/.test(trimmed);
  };

  app.get('/api/admin/backups', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin authentication is required to view database backups.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    let keyConfigured = false;
    let keyFingerprint: string | null = null;
    try {
      const loaded = loadBackupKey(getBackupOptions());
      keyConfigured = true;
      keyFingerprint = loaded.keyFingerprint;
      loaded.keyBuffer.fill(0);
    } catch {
      keyConfigured = false;
    }
    try {
      const entries = listBackups(getBackupOptions()).map((entry) => {
        let counts: { accounts: number; orders: number; products: number } | null = null;
        if (entry.metadataFilePath && fs.existsSync(entry.metadataFilePath)) {
          try {
            const rawMeta = JSON.parse(fs.readFileSync(entry.metadataFilePath, 'utf8')) as {
              baseline?: {
                accountStats?: { total?: number };
                orderStats?: { total?: number };
                inventoryStats?: { products?: number };
              };
            };
            if (rawMeta.baseline) {
              counts = {
                accounts: Number(rawMeta.baseline.accountStats?.total ?? 0),
                orders: Number(rawMeta.baseline.orderStats?.total ?? 0),
                products: Number(rawMeta.baseline.inventoryStats?.products ?? 0),
              };
            }
          } catch {
            counts = null;
          }
        }
        return {
          fileName: entry.fileName,
          backupId: entry.backupId ?? entry.fileName.replace(/\.sqlite\.enc$/, ''),
          createdAt: entry.createdAt,
          sizeBytes: entry.ciphertextBytes,
          keyFingerprint: entry.keyFingerprint ?? null,
          reason: entry.reason ?? 'snapshot',
          counts,
        };
      });
      res.json({ keyConfigured, keyFingerprint, backups: entries });
    } catch (err) {
      const message =
        err instanceof BackupOperationError
          ? err.message
          : 'Could not inspect backup directory.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/admin/backups/create', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin authentication is required to create database backups.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`admin-backup-create:${ip}:${acc.id}`, 6, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many backup requests. Please wait a few minutes before retrying.' });
      return;
    }
    try {
      db.checkpointWal();
      const created = createEncryptedBackup({
        ...getBackupOptions(),
        reason: 'owner-ui-snapshot',
        applyRetention: true,
        minFreeBytes: 16 * 1024 * 1024,
      });
      const verified = verifyEncryptedBackup({
        ...getBackupOptions(),
        backupFilePath: created.backupFilePath,
        runAppDryRun: false,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.status(201).json({
        ok: true,
        backup: {
          fileName: path.basename(created.backupFilePath),
          backupId: created.backupId,
          createdAt: created.createdAt,
          sizeBytes: created.ciphertextBytes,
          plaintextBytes: created.plaintextBytes,
          keyFingerprint: created.keyFingerprint,
          ciphertextSha256: created.ciphertextSha256,
          verified: verified.valid,
          counts: {
            accounts: created.baseline.accountStats.total,
            orders: created.baseline.orderStats.total,
            products: created.baseline.inventoryStats.products,
          },
        },
        prunedCount: created.prunedFiles.length,
      });
    } catch (err) {
      if (err instanceof BackupOperationError && err.code === 'KEY_NOT_FOUND') {
        res.status(400).json({
          error:
            'Backup encryption key is not set yet. Configure BELIKA_BACKUP_KEY (64-char hex) in server secrets or run "npm run backup:init-key".',
          code: err.code,
        });
        return;
      }
      const message =
        err instanceof BackupOperationError
          ? err.message
          : 'Failed to create encrypted database backup.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/admin/backups/verify', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin authentication is required to verify database backups.' });
      return;
    }
    const rawFile = typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : '';
    if (!isSafeBackupFileName(rawFile)) {
      res.status(400).json({ error: 'Invalid backup file name.' });
      return;
    }
    try {
      const backupDir = resolveBackupDirectory(getBackupOptions());
      const safePath = resolveSafeFileInside(backupDir, rawFile);
      if (!fs.existsSync(safePath)) {
        res.status(404).json({ error: 'Backup file not found.' });
        return;
      }
      const verified = verifyEncryptedBackup({
        ...getBackupOptions(),
        backupFilePath: safePath,
        runAppDryRun: false,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        valid: verified.valid,
        backupId: verified.backupId,
        createdAt: verified.createdAt,
        plaintextBytes: verified.plaintextBytes,
        ciphertextBytes: verified.ciphertextBytes,
        keyFingerprint: verified.keyFingerprint,
        counts: {
          accounts: verified.baseline.accountStats.total,
          orders: verified.baseline.orderStats.total,
          products: verified.baseline.inventoryStats.products,
        },
      });
    } catch (err) {
      if (err instanceof BackupOperationError && err.code === 'KEY_NOT_FOUND') {
        res.status(400).json({ error: 'Backup encryption key is not configured on this server.' });
        return;
      }
      const status = err instanceof BackupOperationError && err.code === 'PATH_OUTSIDE_BACKUP_DIR' ? 400 : 422;
      res.status(status).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Backup verification failed.',
      });
    }
  });

  app.get('/api/admin/backups/download/:fileName', (req, res) => {
    const acc = resolveExportOwner(req, 'db-backup');
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin authentication is required to download encrypted backups.' });
      return;
    }
    const rawFile = String(req.params.fileName || '').trim();
    if (!isSafeBackupFileName(rawFile)) {
      res.status(400).json({ error: 'Invalid backup file name.' });
      return;
    }
    try {
      const backupDir = resolveBackupDirectory(getBackupOptions());
      const safePath = resolveSafeFileInside(backupDir, rawFile);
      if (!fs.existsSync(safePath)) {
        res.status(404).json({ error: 'Backup file not found.' });
        return;
      }
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${rawFile}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.sendFile(safePath);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not download backup file.',
      });
    }
  });

  // Owner-only plain text endpoints for Expo App.tsx (requires Owner auth or one-time export ticket)
  const serveExpoAppTsx = (req: express.Request, res: express.Response) => {
    if (process.env.ALLOW_SOURCE_EXPORT === 'false') {
      res.status(403).json({ error: 'Expo source export is disabled on this server.' });
      return;
    }
    const acc = resolveExportOwner(req, 'expo');
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin authentication is required to export Expo source.' });
      return;
    }
    const expoAppPath = path.resolve(rootDir, 'expo/App.tsx');
    if (!fs.existsSync(expoAppPath)) {
      res.status(404).type('text/plain').send('expo/App.tsx not found.');
      return;
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="App.tsx.txt"');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(expoAppPath);
  };
  app.get('/App.tsx.txt', serveExpoAppTsx);
  app.get('/App.tsx', serveExpoAppTsx);
  app.get('/api/export-expo/App.tsx', serveExpoAppTsx);
  app.get('/api/export-expo/App.tsx.txt', serveExpoAppTsx);

}
