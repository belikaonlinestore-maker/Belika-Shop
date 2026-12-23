import dotenv from 'dotenv';
if (!process.env.VITEST && process.env.NODE_ENV !== 'test') {
  dotenv.config();
}

process.on('unhandledRejection', (reason) => {
  console.warn('[belika:process] Unhandled Promise Rejection caught safely:', reason instanceof Error ? reason.message : String(reason));
});
process.on('uncaughtException', (err) => {
  console.warn('[belika:process] Uncaught Exception caught safely:', err instanceof Error ? err.message : String(err));
});

import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { getConfiguredAiSources } from './serverAiRouter.ts';
import { DEFAULT_SERVER_CATALOG } from './serverCatalogSeed.ts';
import {
  BelikaStoreDatabase,
  extractEthiopianPhoneVariants,
  normalizeUsername,
  scryptHashAsync,
  scryptVerifyAsync,
  type PaymentVerificationStatus,
  type StoredAccount,
  type StoredOrder,
  type StoredOrderItem,
  type StoredPromo,
  type StoredSupport,
  type StoredWaitlist,
} from './serverDb.ts';
import { BelikaMediaStore } from './serverMedia.ts';
import { loadBackupKey, resolveDefaultKeyFilePath } from './serverBackup.ts';
import {
  restoreLatestEncryptedDatabaseBackupFromSupabase,
  sanitizeSupabaseToken,
  uploadEncryptedFullDatabaseBackup,
} from './serverSupabaseBackup.ts';
import {
  buildBoutiqueEmailHtml,
  buildOtpEmailHtml,
  hasFreeEmailProviderConfigured,
  sendFreeExpoPushNotification,
  sendFreeTelegramAlert,
  sendFreeTelegramAlertWithResult,
  sendFreeTransactionalEmail,
} from './serverNotify.ts';
import {
  escapeTgHtml,
  getTelegramStaffChatId,
  getTelegramWebhookSecret,
  isTelegramBotConfigured,
  pollTelegramUpdatesOnce,
  publishProductToTelegramChannel,
  processTelegramUpdate,
  startTelegramPollingLoop,
  telegramApiCall,
  verifyTelegramWebhookSecret,
  type TelegramRuntimeDeps,
} from './serverTelegram.ts';
import {
  BELIKA_TELEGRAM_BOT_URL,
  BELIKA_TELEGRAM_BOT_USERNAME,
  calculateDeliveryFee,
  createDefaultBankAccounts,
  DEFAULT_BRANCHES,
  DEFAULT_DEPARTMENT_PERMISSIONS,
  DEFAULT_LOW_STOCK_LIMIT,
  formatPaymentMethodLabel,
  isPaymentMethodActive,
  isProductPubliclyApproved,
  isPromoExpired,
  isValidPaymentMethod,
  normalizeHeroPromoCards,
  normalizeStorefrontAnnouncement,
  normalizeStoreLocations,
  sanitizePaymentAccountNamesMap,
  sanitizePaymentAccountsMap,
  sanitizePaymentActiveMap,
  STAFF_DEPARTMENTS,
  VALID_PAYMENT_METHODS as DOMAIN_VALID_PAYMENT_METHODS,
  type AppNotification,
  type ApprovalStatus,
  type BranchDepartment,
  type BranchInfo,
  type Department,
  type PaymentMethod,
  type ProductReview,
  type ReturnRequest,
  type ReturnRequestItem,
  type StaffDepartment,
  type StaffPermissionKey,
  type StaffPermissionMatrix,
  type StockMovement,
  type StoreCategory,
  type UserPreferences,
  type WorkspaceTask,
  type WorkspaceTaskPriority,
  type WorkspaceTaskStatus,
  isMockupProduct,
  estimateOrderLoyaltyPoints,
} from './shared/belikaDomain.ts';

import { registerCustomerAccountRoutes } from './server/routes/customerAccountRoutes.ts';
import { registerStaffWorkspaceRoutes } from './server/routes/staffWorkspaceRoutes.ts';
import { registerSupportWaitlistRoutes } from './server/routes/supportWaitlistRoutes.ts';
import { registerCatalogRoutes } from './server/routes/catalogRoutes.ts';
import { registerPosAndCatalogExtrasRoutes } from './server/routes/posAndCatalogExtrasRoutes.ts';
import { registerReturnsRoutes } from './server/routes/returnsRoutes.ts';
import { registerAdminOpsRoutes } from './server/routes/adminOpsRoutes.ts';
import { registerMapsAndAiRoutes } from './server/routes/mapsAndAiRoutes.ts';
import { registerV25CommerceRoutes } from './server/routes/v25CommerceRoutes.ts';
import { registerV25AdminIntelligenceRoutes } from './server/routes/v25AdminIntelligenceRoutes.ts';
import type { ServerRouteContext } from './server/routes/routeContext.ts';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const SESSION_COOKIE_NAME = 'belika_session';

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const MAX_BASE64_LENGTH = 9_500_000; // ~7MB binary image cap

function getUsableMapsApiKey(): string {
  const candidate =
    process.env.GOOGLE_MAPS_API_KEY?.trim() ||
    process.env.VITE_GOOGLE_MAPS_API_KEY?.trim();
  if (
    candidate &&
    candidate.length >= 25 &&
    !/\s/.test(candidate) &&
    !/^(MY_GOOGLE|YOUR_|REPLACE_|PLACEHOLDER|EXAMPLE)/i.test(candidate)
  ) {
    return candidate;
  }
  return '';
}

function parseImagePayload(
  imageBase64: unknown,
  explicitMimeType?: unknown,
): { ok: true; data: string; mimeType: string } | { ok: false; error: string } {
  if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
    return { ok: false, error: 'Image data is required.' };
  }

  let mimeType =
    typeof explicitMimeType === 'string' && explicitMimeType.trim()
      ? explicitMimeType.trim().toLowerCase()
      : 'image/jpeg';
  let rawData = imageBase64.trim();

  const dataUrlMatch = rawData.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (dataUrlMatch) {
    mimeType = dataUrlMatch[1].toLowerCase();
    rawData = dataUrlMatch[2];
  }

  if (mimeType === 'image/jpg') {
    mimeType = 'image/jpeg';
  }

  if (!ALLOWED_IMAGE_MIME.has(mimeType)) {
    return {
      ok: false,
      error: 'Unsupported image format. Please upload a JPEG, PNG, or WebP photo.',
    };
  }

  if (rawData.length > MAX_BASE64_LENGTH) {
    return {
      ok: false,
      error: 'Image file is too large. Please use a photo smaller than 7 MB.',
    };
  }

  return { ok: true, data: rawData, mimeType };
}

function normalizeColors(colors: unknown): Array<{ name: string; nameAm: string; hex: string }> {
  if (!Array.isArray(colors)) return [];
  return colors
    .map((c: Record<string, unknown>) => {
      const rawHex = String(c?.hex ?? '').trim();
      const cleaned = rawHex.startsWith('#') ? rawHex : `#${rawHex.replace(/^#+/, '')}`;
      return {
        name: String(c?.name ?? '').trim(),
        nameAm: String(c?.nameAm ?? '').trim(),
        hex: /^#[0-9a-fA-F]{6}$/.test(cleaned) ? cleaned.toUpperCase() : '',
      };
    })
    .filter((color) => color.name.length > 0 && color.hex.length > 0);
}

export type CreateAppOptions = {
  dbPath?: string;
  attachVite?: boolean;
  httpServer?: http.Server;
};

export async function createApp(options: CreateAppOptions = {}) {
  const app = express();
  app.disable('x-powered-by');
  const rawTrustProxy = (process.env.TRUST_PROXY_HOPS ?? '1').trim().toLowerCase();
  if (rawTrustProxy === 'false' || rawTrustProxy === '0' || rawTrustProxy === 'off') {
    app.set('trust proxy', false);
  } else {
    const parsedHops = Number.parseInt(rawTrustProxy, 10);
    app.set('trust proxy', Number.isFinite(parsedHops) && parsedHops >= 1 && parsedHops <= 10 ? parsedHops : 1);
  }
  const STORE_DATA_FILE = path.resolve(__dirname, '.belika_store_data.json');

  const DEFAULT_BANK_ACCOUNTS: Record<string, string> = createDefaultBankAccounts();

  const VALID_PAYMENT_METHODS = new Set<string>(DOMAIN_VALID_PAYMENT_METHODS);

  const DEFAULT_SERVER_BRANCHES: Record<string, Record<string, unknown>> = {
    Women: DEFAULT_BRANCHES.Women as unknown as Record<string, unknown>,
    Men: DEFAULT_BRANCHES.Men as unknown as Record<string, unknown>,
    Kids: DEFAULT_BRANCHES.Kids as unknown as Record<string, unknown>,
  };

  const resolvedDbPath = options.dbPath ?? (process.env.BELIKA_DB_PATH?.trim() || undefined);
  const deriveSupabaseRestUrl = () => {
    const explicit = (process.env.SUPABASE_URL || '').trim();
    if (explicit && !/^https:\/\/supabase\.co\/?$/i.test(explicit)) {
      const normalized = explicit
        .replace(/\.storage\.supabase\.co/i, '.supabase.co')
        .replace(/\/storage\/v1(?:\/s3)?\/?$/i, '')
        .replace(/\/s3\/?$/i, '')
        .replace(/\/+$/, '');
      if (/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(normalized)) {
        return normalized;
      }
      return '';
    }
    const r2Endpoint = (process.env.R2_ENDPOINT || '').trim();
    const endpointMatch = r2Endpoint.match(/^https:\/\/([a-z0-9-]+)(?:\.storage)?\.supabase\.co/i);
    if (endpointMatch && endpointMatch[1]) {
      return `https://${endpointMatch[1]}.supabase.co`;
    }
    const pubUrl = (process.env.R2_PUBLIC_URL || '').trim();
    const pubMatch = pubUrl.match(/^https:\/\/([a-z0-9-]+)(?:\.storage)?\.supabase\.co/i);
    if (pubMatch && pubMatch[1]) {
      return `https://${pubMatch[1]}.supabase.co`;
    }
    const rawKey = sanitizeSupabaseToken(process.env.SUPABASE_SERVICE_ROLE_KEY);
    const jwtParts = rawKey.split('.');
    if (jwtParts.length === 3 && jwtParts[1]) {
      try {
        const jwtPayload = JSON.parse(Buffer.from(jwtParts[1], 'base64url').toString('utf8')) as {
          iss?: unknown;
          ref?: unknown;
        };
        if (
          String(jwtPayload?.iss || '').toLowerCase() === 'supabase' &&
          typeof jwtPayload?.ref === 'string' &&
          /^[a-z0-9-]{6,}$/i.test(jwtPayload.ref.trim())
        ) {
          return `https://${jwtPayload.ref.trim()}.supabase.co`;
        }
      } catch {
        // Ignore non-JWT service keys
      }
    }
    return '';
  };
  const deriveSupabaseBackupKey = (resolvedUrl: string) => {
    if (!resolvedUrl) return '';
    const rawKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const explicitServiceKey = sanitizeSupabaseToken(rawKey);
    if (explicitServiceKey) {
      const isTest = Boolean(process.env.VITEST || process.env.NODE_ENV === 'test');
      if (
        isTest ||
        (/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(explicitServiceKey) &&
          !/^(YOUR_|REPLACE_|PLACEHOLDER|EXAMPLE)/i.test(explicitServiceKey))
      ) {
        return explicitServiceKey;
      }
      console.warn(
        '[cloud-backup] SUPABASE_SERVICE_ROLE_KEY is not a valid Supabase JWT (Compact JWS starting with eyJ). Cloud database backup is deferred; local encrypted backup is active.',
      );
      return '';
    }
    // Only allow R2_SECRET_ACCESS_KEY as a legacy Supabase backup key when SUPABASE_URL is unset,
    // R2_PUBLIC_URL or R2_ENDPOINT explicitly points to Supabase, and the secret is a Supabase JWT (not an S3 key).
    const explicitSupabaseUrl = (process.env.SUPABASE_URL || '').trim();
    const pubOrEndpoint = `${process.env.R2_PUBLIC_URL || ''} ${process.env.R2_ENDPOINT || ''}`;
    const r2Secret = sanitizeSupabaseToken(process.env.R2_SECRET_ACCESS_KEY);
    if (
      !explicitSupabaseUrl &&
      /\.supabase\.co/i.test(pubOrEndpoint) &&
      /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(r2Secret)
    ) {
      return r2Secret;
    }
    return '';
  };
  const supabaseBackupUrl = deriveSupabaseRestUrl();
  const supabaseBackupKey = deriveSupabaseBackupKey(supabaseBackupUrl);
  const supabaseBackupBucket = (process.env.SUPABASE_BACKUP_BUCKET || 'belika-private').trim().toLowerCase();
  let fullDbBackupKeyWarningShown = false;
  const hasBackupEncryptionKey = Boolean(
    process.env.BELIKA_BACKUP_KEY?.trim() ||
    fs.existsSync(resolveDefaultKeyFilePath()),
  );
  if (supabaseBackupUrl && supabaseBackupKey) {
    if (!hasBackupEncryptionKey) {
      console.warn('[cloud-backup] Cold-start encrypted database restore skipped: configure BELIKA_BACKUP_KEY or BELIKA_BACKUP_KEY_FILE. The encryption key is never uploaded.');
      fullDbBackupKeyWarningShown = true;
    } else {
      try {
        const recovery = await restoreLatestEncryptedDatabaseBackupFromSupabase({
          projectRoot: __dirname,
          dbPath: resolvedDbPath,
          supabaseUrl: supabaseBackupUrl,
          serviceRoleKey: supabaseBackupKey,
          bucket: supabaseBackupBucket,
          keyFile: resolveDefaultKeyFilePath(),
        });
        if (recovery.restored) {
          console.info('[cloud-backup] Restored fresh local SQLite from Supabase:', recovery.backupFileName);
        } else if (recovery.reason === 'no-cloud-backup') {
          console.info('[cloud-backup] No remote database snapshot exists yet; starting with a fresh BELIKA database.');
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (process.env.BELIKA_STRICT_CLOUD_BACKUP_RESTORE === 'true') {
          console.error('[cloud-backup] Cold-start database restore failed; refusing to start with an empty database:', message);
          throw err;
        }
        console.warn('[cloud-backup] Cold-start encrypted database restore failed; continuing startup with fallback/fresh SQLite:', message);
      }
    }
  }
  const db = new BelikaStoreDatabase(__dirname, DEFAULT_SERVER_BRANCHES, STORE_DATA_FILE, resolvedDbPath);
  const mediaStore = new BelikaMediaStore(__dirname);

  function checkRateLimit(bucketKey: string, maxRequests: number, windowMs: number): boolean {
    return db.checkRateLimit(bucketKey, maxRequests, windowMs);
  }

  function getClientIp(req: express.Request): string {
    return req.ip || req.socket?.remoteAddress || 'unknown';
  }

  // Strict opt-in demo OTP: never active in production, never active by default
  const allowDemoOtp = () =>
    !IS_PRODUCTION && !hasFreeEmailProviderConfigured() && process.env.ALLOW_DEMO_OTP === 'true';

  const getAdminPasscode = () => (process.env.BELIKA_ADMIN_PASSCODE || '').trim();

  function verifyPasscodeMatch(provided: string, expected: string): boolean {
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    if (a.length !== b.length || a.length === 0) return false;
    return crypto.timingSafeEqual(a, b);
  }

  function normalizeIdentifier(raw: unknown): string {
    return String(raw ?? '').trim().toLowerCase().replace(/\s+/g, '');
  }

  function parseOptionalUsername(
    raw: unknown,
  ): { ok: true; username?: string } | { ok: false; error: string } {
    if (raw === undefined || raw === null) return { ok: true, username: undefined };
    const trimmed = normalizeUsername(raw);
    if (!trimmed) return { ok: true, username: undefined };
    if (trimmed.length < 3 || trimmed.length > 30) {
      return { ok: false, error: 'Username must be 3 to 30 characters.' };
    }
    if (!/^[a-zA-Z0-9._-]+$/.test(trimmed) || !/[a-zA-Z]/.test(trimmed)) {
      return {
        ok: false,
        error:
          'Username may only use letters, numbers, dots, underscores, or hyphens, and must include at least one letter.',
      };
    }
    return { ok: true, username: trimmed };
  }

  function parseRememberMe(body: unknown): boolean {
    if (!body || typeof body !== 'object') return true;
    const b = body as Record<string, unknown>;
    if (
      b.rememberMe === false ||
      b.rememberMe === 'false' ||
      b.keepSignedIn === false ||
      b.keepSignedIn === 'false'
    ) {
      return false;
    }
    return true;
  }

  function normalizePhoneDigits(raw: unknown): string {
    const digits = String(raw ?? '').replace(/\D/g, '');
    if (digits.length >= 9) {
      return digits.slice(-9);
    }
    return digits;
  }

  function hashSecret(secret: string, salt?: string): Promise<{ salt: string; hash: string }> {
    return scryptHashAsync(secret, salt, 64);
  }

  function verifySecret(secret: string, salt: string, expectedHex: string): Promise<boolean> {
    return scryptVerifyAsync(secret, salt, expectedHex, 64);
  }

  // Bootstrap initial Owner account ONLY when no active Owner exists.
  // Never overwrite an existing active Owner's password on server restart (v2.2 credential preservation).
  const envOwnerPassword = (process.env.BELIKA_OWNER_PASSWORD || '').trim();
  const envOwnerEmail = normalizeIdentifier(process.env.BELIKA_OWNER_EMAIL || '');
  if (envOwnerPassword.length >= 6 && !db.hasActiveOwner()) {
    const { salt, hash } = await hashSecret(envOwnerPassword);
    const created: StoredAccount = {
      id: `usr-${Date.now()}`,
      name: 'Belika Owner',
      identifier: envOwnerEmail || 'owner@belika.et',
      email: envOwnerEmail.includes('@') ? envOwnerEmail : 'owner@belika.et',
      role: 'owner',
      assignedBranch: 'All',
      active: true,
      salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    };
    db.upsertAccount(created);
  }

  function normalizeStaffDepartment(raw: unknown): StaffDepartment {
    const val = String(raw ?? '').trim();
    if (
      val === 'Operations' ||
      val === 'Support' ||
      val === 'Inventory' ||
      val === 'Finance' ||
      val === 'Marketing'
    ) {
      return val;
    }
    return 'Operations';
  }

  function sanitizePermissionsPatch(raw: unknown): Partial<StaffPermissionMatrix> | undefined {
    if (!raw || typeof raw !== 'object') return undefined;
    const keys: StaffPermissionKey[] = [
      'approve_products',
      'verify_payments',
      'manage_orders',
      'adjust_stock',
      'manage_promos',
      'reply_support',
      'manage_staff',
    ];
    const out: Partial<StaffPermissionMatrix> = {};
    for (const k of keys) {
      if (typeof (raw as Record<string, unknown>)[k] === 'boolean') {
        out[k] = Boolean((raw as Record<string, unknown>)[k]);
      }
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }

  function requireStaffPermission(acc: StoredAccount, permission: StaffPermissionKey): boolean {
    if (acc.role === 'owner') return true;
    if (acc.role !== 'merchant') return false;
    const explicit = acc.permissions?.[permission];
    if (explicit !== undefined) return explicit;
    const dept = acc.department || 'Operations';
    try {
      const dbPerms = db.getDepartmentPermissions();
      if (dbPerms?.[dept]?.[permission] !== undefined) {
        return dbPerms[dept][permission];
      }
    } catch {
      // fallback
    }
    return DEFAULT_DEPARTMENT_PERMISSIONS[dept]?.[permission] ?? false;
  }

  function requireAnyStaffPermission(acc: StoredAccount, permissions: StaffPermissionKey[]): boolean {
    if (acc.role === 'owner') return true;
    if (acc.role !== 'merchant') return false;
    return permissions.some((p) => requireStaffPermission(acc, p));
  }

  function toPublicUser(acc: StoredAccount) {
    return {
      id: acc.id,
      name: acc.name,
      identifier: acc.identifier,
      username: acc.username,
      phone: acc.phone,
      email: acc.email,
      role: acc.role,
      assignedBranch: acc.assignedBranch,
      department: acc.department ?? (acc.role === 'owner' ? 'Operations' : 'Operations'),
      jobTitle:
        acc.jobTitle ??
        (acc.role === 'owner'
          ? 'Store Owner'
          : acc.role === 'merchant'
            ? 'Branch Merchant'
            : 'Customer'),
      avatarUrl: acc.avatarUrl,
      emailVerified: Boolean(acc.emailVerified),
      telegramChatId: acc.telegramChatId,
      telegramUsername: acc.telegramUsername,
      mustChangePin: Boolean(acc.mustChangePin),
      permissions: acc.permissions,
      preferences: acc.preferences,
      lastLoginAt: acc.lastLoginAt,
      lastSeenAt: acc.lastSeenAt,
      active: acc.active,
      createdAt: acc.createdAt,
    };
  }

  function summarizeDeviceLabel(req: express.Request): string {
    const customClient = String(req.headers['x-belika-client'] ?? '').trim().toLowerCase();
    const ua = String(req.headers['user-agent'] ?? '');
    const uaLower = ua.toLowerCase();
    if (customClient.includes('expo') || uaLower.includes('expo') || uaLower.includes('okhttp')) {
      if (uaLower.includes('iphone') || uaLower.includes('ipad') || uaLower.includes('ios')) {
        return 'Belika Mobile App (iOS)';
      }
      if (uaLower.includes('android') || uaLower.includes('okhttp')) {
        return 'Belika Mobile App (Android)';
      }
      return 'Belika Mobile App';
    }
    const browser = uaLower.includes('edg/')
      ? 'Edge'
      : uaLower.includes('opr/') || uaLower.includes('opera')
        ? 'Opera'
        : uaLower.includes('chrome/') && !uaLower.includes('chromium')
          ? 'Chrome'
          : uaLower.includes('firefox/')
            ? 'Firefox'
            : uaLower.includes('safari/') && !uaLower.includes('chrome/')
              ? 'Safari'
              : uaLower.includes('node') || uaLower.includes('superagent')
                ? 'API Client'
                : 'Web Browser';
    const os = uaLower.includes('android')
      ? 'Android'
      : uaLower.includes('iphone')
        ? 'iPhone'
        : uaLower.includes('ipad')
          ? 'iPad'
          : uaLower.includes('windows')
            ? 'Windows'
            : uaLower.includes('mac os') || uaLower.includes('macintosh')
              ? 'macOS'
              : uaLower.includes('linux')
                ? 'Linux'
                : '';
    return os ? `${browser} on ${os}` : browser;
  }

  function getRequestSessionToken(req: express.Request): string {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) return token;
    }
    const cookies = parseCookies(req);
    return cookies[SESSION_COOKIE_NAME] || '';
  }

  function sanitizeOrderForViewer(order: StoredOrder, viewer: StoredAccount): StoredOrder {
    // Keep 4-digit Proof-of-Delivery PIN visible to the customer & Owner; hide from branch staff until verified/completed
    if (
      viewer.role === 'merchant' &&
      order.deliveryPinRequired &&
      order.status !== 'completed'
    ) {
      const { deliveryPin: _hiddenPin, ...rest } = order;
      return rest;
    }
    return order;
  }

  function computePromoUsageCounts(orders: StoredOrder[]): Map<string, number> {
    const counts = new Map<string, number>();
    for (const ord of orders) {
      if (ord.status === 'cancelled' || !ord.promoCode) continue;
      const key = ord.promoCode.trim().toUpperCase();
      if (!key) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }

  function sanitizeReturnProofImage(raw: unknown): string | undefined {
    if (raw === undefined || raw === null) return undefined;
    const val = String(raw).trim();
    if (!val) return undefined;
    if (
      /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(val) &&
      val.length <= 450_000
    ) {
      return val;
    }
    if (val.startsWith('/uploads/') && !val.includes('..') && val.length <= 260) {
      return val;
    }
    try {
      const parsed = new URL(val);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString().slice(0, 500);
      }
    } catch {
      // ignore invalid url
    }
    return undefined;
  }

  function sanitizeAvatarUrl(raw: unknown): string | undefined {
    if (raw === undefined) return undefined;
    const val = String(raw ?? '').trim();
    if (!val) return '';
    if (
      /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(val) &&
      val.length <= 450_000
    ) {
      return val;
    }
    try {
      const parsed = new URL(val);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch {
      // ignore invalid
    }
    return undefined;
  }

  function sanitizeHttpUrl(raw: unknown, fallback: string): string {
    const val = String(raw ?? '').trim();
    if (!val) return fallback;
    try {
      const parsed = new URL(val);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch {
      // ignore invalid url
    }
    return fallback;
  }

  function sanitizeOptionalHttpUrl(raw: unknown, fallback: string): string {
    if (raw === undefined || raw === null) return fallback;
    const val = String(raw).trim();
    if (!val) return '';
    return sanitizeHttpUrl(val, fallback);
  }

  function parseCookies(req: express.Request): Record<string, string> {
    const header = req.headers.cookie;
    if (!header) return {};
    const out: Record<string, string> = {};
    for (const part of header.split(';')) {
      const eq = part.indexOf('=');
      if (eq <= 0) continue;
      const key = part.slice(0, eq).trim();
      const val = part.slice(eq + 1).trim();
      if (key) {
        try {
          out[key] = decodeURIComponent(val);
        } catch {
          out[key] = val;
        }
      }
    }
    return out;
  }

  function isHttpsRequest(req: express.Request): boolean {
    if (req.secure) return true;
    const proto = String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim().toLowerCase();
    return proto === 'https';
  }

  const THIRTY_DAYS_SECONDS = 30 * 24 * 60 * 60;

  function setSessionCookie(
    req: express.Request,
    res: express.Response,
    token: string,
    persistent = true,
  ) {
    const isHttps = isHttpsRequest(req);
    const parts = [
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
      'Path=/',
      'HttpOnly',
    ];
    if (persistent) {
      parts.push(`Max-Age=${THIRTY_DAYS_SECONDS}`);
    }
    if (isHttps) {
      parts.push('Secure', 'SameSite=None', 'Partitioned');
    } else {
      parts.push('SameSite=Lax');
    }
    res.setHeader('Set-Cookie', parts.join('; '));
  }

  function clearSessionCookie(req: express.Request, res: express.Response) {
    const isHttps = isHttpsRequest(req);
    const parts = [
      `${SESSION_COOKIE_NAME}=`,
      'Path=/',
      'HttpOnly',
      'Max-Age=0',
    ];
    if (isHttps) {
      parts.push('Secure', 'SameSite=None', 'Partitioned');
    } else {
      parts.push('SameSite=Lax');
    }
    res.setHeader('Set-Cookie', parts.join('; '));
  }

  function getAuthAccount(req: express.Request): StoredAccount | null {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) {
        const acc = db.getAccountBySessionToken(token);
        if (acc && (acc.role === 'owner' || acc.role === 'merchant')) {
          db.touchAccountLastSeen(acc.id);
        }
        return acc;
      }
    }
    const cookies = parseCookies(req);
    const cookieToken = cookies[SESSION_COOKIE_NAME];
    if (!cookieToken) return null;

    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      const origin = String(req.headers.origin ?? '').trim();
      const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
      const hasCustomHeader = Boolean(req.headers['x-requested-with']);
      let hasMatchingOrigin = false;
      if (origin && expectedHost) {
        try {
          hasMatchingOrigin = new URL(origin).host === expectedHost;
        } catch {
          return null;
        }
      }
      if (!hasMatchingOrigin && !hasCustomHeader) {
        return null;
      }
    }
    const acc = db.getAccountBySessionToken(cookieToken);
    if (acc && (acc.role === 'owner' || acc.role === 'merchant')) {
      db.touchAccountLastSeen(acc.id);
    }
    return acc;
  }

  function normalizeApprovalStatus(raw: unknown): ApprovalStatus {
    if (raw === 'pending_approval' || raw === 'rejected') return raw;
    return 'approved';
  }

  let fullDbBackupInFlight = false;
  let fullDbBackupPending = false;

  let fullBackupDebounceTimer: NodeJS.Timeout | null = null;
  const queueEncryptedFullDatabaseBackup = async (reason: string) => {
    if (!supabaseBackupUrl || !supabaseBackupKey) return;
    const isImmediateBackupReason =
      reason === 'server-startup' ||
      reason.startsWith('scheduled-') ||
      reason === 'coalesced-data-change' ||
      reason === 'debounced-data-change';
    if (!isImmediateBackupReason) {
      if (fullBackupDebounceTimer) clearTimeout(fullBackupDebounceTimer);
      fullBackupDebounceTimer = setTimeout(() => {
        fullBackupDebounceTimer = null;
        void queueEncryptedFullDatabaseBackup('debounced-data-change');
      }, 2 * 60 * 1000);
      fullBackupDebounceTimer.unref?.();
      return;
    }
    if (!hasBackupEncryptionKey) {
      if (!fullDbBackupKeyWarningShown) {
        console.warn('[cloud-backup] Full database backup is disabled: configure BELIKA_BACKUP_KEY or BELIKA_BACKUP_KEY_FILE. The encryption key is never uploaded.');
        fullDbBackupKeyWarningShown = true;
      }
      return;
    }
    if (fullDbBackupInFlight) {
      fullDbBackupPending = true;
      return;
    }
    fullDbBackupInFlight = true;
    try {
      const result = await uploadEncryptedFullDatabaseBackup({
        dbPath: db.dbFilePath,
        projectRoot: __dirname,
        supabaseUrl: supabaseBackupUrl,
        serviceRoleKey: supabaseBackupKey,
        bucket: supabaseBackupBucket,
        reason,
      });
      console.info('[cloud-backup] Encrypted full database backup uploaded:', result.objectPath, result.ciphertextBytes, 'bytes');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      if (errMsg.includes('Invalid Compact JWS')) {
        console.warn('[cloud-backup] Encrypted full database backup deferred (local encrypted snapshot saved): Supabase Storage key was rejected as an Invalid Compact JWS. Verify that SUPABASE_SERVICE_ROLE_KEY is the unquoted service_role secret JWT.');
      } else {
        console.warn('[cloud-backup] Encrypted full database backup deferred (local encrypted snapshot saved):', errMsg);
      }
    } finally {
      fullDbBackupInFlight = false;
      if (fullDbBackupPending) {
        fullDbBackupPending = false;
        void queueEncryptedFullDatabaseBackup('coalesced-data-change');
      }
    }
  };

  let cachedCatalogVersion = -1;
  let cachedCatalogRows: Array<Record<string, unknown>> | null = null;

  let catalogSyncInFlight = false;
  let catalogSyncPending = false;
  let latestCatalogBackupItems: Array<Record<string, unknown>> | null = null;
  let storeSyncInFlight = false;
  let storeSyncPending = false;

  const CATALOG_CLOUD_CHECK_TTL_MS = 5_000;
  let lastSyncedCloudCatalogMs = 0;
  let lastKnownCloudCatalogHash = '';
  let lastCloudCatalogCheckMs = 0;
  let catalogRefreshInFlight: Promise<boolean> | null = null;

  const computeCatalogHash = (items: Array<Record<string, unknown>>): string =>
    crypto.createHash('sha1').update(JSON.stringify(items)).digest('hex');

  const isValidCloudCatalogArray = (
    items: unknown,
  ): items is Array<Record<string, unknown>> =>
    Array.isArray(items) &&
    items.length > 0 &&
    items.every(
      (p) =>
        Boolean(p) &&
        typeof p === 'object' &&
        typeof (p as Record<string, unknown>).id === 'string' &&
        String((p as Record<string, unknown>).id).trim().length > 0,
    );

  const hasNonSampleProduct = (items: Array<Record<string, unknown>>): boolean =>
    items.some((p) => !Boolean(p?.isSample) && !isMockupProduct(String(p?.id ?? '')));

  type CatalogCloudSyncResult = { ok: true; synced: boolean } | { ok: false; error: string };

  const uploadCatalogToCloudStrict = async (
    items: Array<Record<string, unknown>>,
  ): Promise<CatalogCloudSyncResult> => {
    const baseUrl = deriveSupabaseRestUrl();
    const secretKey = deriveSupabaseBackupKey(baseUrl);
    const bucket = (process.env.SUPABASE_BACKUP_BUCKET || 'belika-private').trim().toLowerCase();
    if (!baseUrl || !secretKey || !bucket) {
      return { ok: true, synced: false };
    }
    const serialized = JSON.stringify(items);
    const hash = crypto.createHash('sha1').update(serialized).digest('hex');
    const updatedAtMs = Date.now();
    const updatedAt = new Date(updatedAtMs).toISOString();
    try {
      const catalogResp = await fetch(
        `${baseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/state/catalog.json`,
        {
          method: 'POST',
          signal: AbortSignal.timeout(12_000),
          headers: {
            Authorization: `Bearer ${secretKey}`,
            apikey: secretKey,
            'Content-Type': 'application/json',
            'x-upsert': 'true',
          },
          body: serialized,
        },
      );
      if (!catalogResp.ok) {
        const errBody = await catalogResp.text().catch(() => '');
        throw new Error(
          `Catalog backup upload failed with HTTP ${catalogResp.status}.${errBody ? ` ${errBody.slice(0, 140)}` : ''}`,
        );
      }

      const metaResp = await fetch(
        `${baseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/state/catalog-meta.json`,
        {
          method: 'POST',
          signal: AbortSignal.timeout(8_000),
          headers: {
            Authorization: `Bearer ${secretKey}`,
            apikey: secretKey,
            'Content-Type': 'application/json',
            'x-upsert': 'true',
          },
          body: JSON.stringify({
            updatedAt,
            updatedAtMs,
            hash,
            count: items.length,
          }),
        },
      );
      if (!metaResp.ok) {
        console.warn('[cloud-backup] catalog-meta.json upload failed:', metaResp.status);
      }

      lastKnownCloudCatalogHash = hash;
      lastSyncedCloudCatalogMs = updatedAtMs;
      lastCloudCatalogCheckMs = updatedAtMs;
      return { ok: true, synced: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  };

  const syncCatalogBackupToCloud = async (items: Array<Record<string, unknown>>) => {
    latestCatalogBackupItems = items;
    void queueEncryptedFullDatabaseBackup('catalog-change');
    if (catalogSyncInFlight) {
      catalogSyncPending = true;
      return;
    }
    catalogSyncInFlight = true;
    try {
      const payloadItems = latestCatalogBackupItems ?? items;
      const result = await uploadCatalogToCloudStrict(payloadItems);
      if (!result.ok) {
        console.warn('[cloud-backup] Catalog JSON backup failed:', result.error);
      }
    } finally {
      catalogSyncInFlight = false;
      if (catalogSyncPending) {
        catalogSyncPending = false;
        const queuedItems = latestCatalogBackupItems;
        if (queuedItems) {
          void syncCatalogBackupToCloud(queuedItems);
        }
      }
    }
  };

  const syncStoreStateBackupToCloud = async () => {
    const baseUrl = deriveSupabaseRestUrl();
    const secretKey = deriveSupabaseBackupKey(baseUrl);
    const bucket = (process.env.SUPABASE_BACKUP_BUCKET || 'belika-private').trim().toLowerCase();
    if (!baseUrl || !secretKey || !bucket) return;
    if (storeSyncInFlight) {
      storeSyncPending = true;
      return;
    }
    storeSyncInFlight = true;
    try {
      const statePayload = {
        orders: db.getOrders(10000),
        branches: db.getBranches(),
        accounts: typeof (db as any).getAllAccounts === 'function' ? (db as any).getAllAccounts() : [],
      };
      const stateResp = await fetch(`${baseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/state/store-state.json`, {
        method: 'POST',
        signal: AbortSignal.timeout(10_000),
        headers: {
          Authorization: `Bearer ${secretKey}`,
          apikey: secretKey,
          'Content-Type': 'application/json',
          'x-upsert': 'true',
        },
        body: JSON.stringify(statePayload),
      });
      if (!stateResp.ok) console.warn('[cloud-backup] store-state upload failed:', stateResp.status);
    } catch (err) {
      console.warn('[cloud-backup] Store-state JSON backup failed:', err instanceof Error ? err.message : String(err));
    } finally {
      storeSyncInFlight = false;
      void queueEncryptedFullDatabaseBackup('store-state-change');
      if (storeSyncPending) {
        storeSyncPending = false;
        void syncStoreStateBackupToCloud();
      }
    }
  };

  const origUpsertOrder = db.upsertOrder.bind(db);
  db.upsertOrder = (order: any) => {
    origUpsertOrder(order);
    void syncStoreStateBackupToCloud();
  };

  const origSaveBranches = db.saveBranches.bind(db);
  db.saveBranches = (b: Record<string, Record<string, unknown>>) => {
    origSaveBranches(b);
    void syncStoreStateBackupToCloud();
  };

  const origUpsertAccount =
    typeof (db as any).upsertAccount === 'function'
      ? (db as any).upsertAccount.bind(db)
      : null;
  if (origUpsertAccount) {
    (db as any).upsertAccount = (acc: any) => {
      origUpsertAccount(acc);
      void syncStoreStateBackupToCloud();
    };
  }

  // Restore Orders, Accounts & Branches from Supabase if local DB has missing state on cold start
  const hasNoLocalOrders = db.getOrders(1).length === 0;
  const hasMinimalLocalAccounts =
    typeof (db as any).getAllAccounts === 'function' && (db as any).getAllAccounts().length <= 1;
  if (hasNoLocalOrders || hasMinimalLocalAccounts) {
    const baseUrl = deriveSupabaseRestUrl();
    const secretKey = deriveSupabaseBackupKey(baseUrl);
    const bucket = (process.env.SUPABASE_BACKUP_BUCKET || 'belika-private').trim().toLowerCase();
    if (baseUrl && secretKey && bucket) {
      try {
        const sr = await fetch(`${baseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/state/store-state.json?t=${Date.now()}`, {
          signal: AbortSignal.timeout(5_000),
          headers: { Authorization: `Bearer ${secretKey}`, apikey: secretKey },
        });
        if (sr.ok) {
          const st = await sr.json();
          if (hasNoLocalOrders && st?.branches && typeof st.branches === 'object') {
            const restoredBranches = st.branches as Record<string, Record<string, unknown>>;
            const cleanBranches: Record<string, Record<string, unknown>> = {};
            for (const [deptKey, branchVal] of Object.entries(restoredBranches)) {
              const b = { ...(branchVal || {}) };
              if (typeof b.heroFeaturedProductId === 'string' && isMockupProduct(b.heroFeaturedProductId)) {
                b.heroFeaturedProductId = '';
              }
              if (Array.isArray(b.heroTrendingIds)) {
                b.heroTrendingIds = b.heroTrendingIds.filter((id) => !isMockupProduct(String(id ?? '')));
              }
              if (Array.isArray(b.heroPairingIds)) {
                b.heroPairingIds = b.heroPairingIds.filter((id) => !isMockupProduct(String(id ?? '')));
              }
              cleanBranches[deptKey] = b;
            }
            origSaveBranches(cleanBranches);
          }
          if (Array.isArray(st?.accounts) && origUpsertAccount) {
            let restoredAccounts = 0;
            for (const a of st.accounts) {
              if (!a?.id) continue;
              try {
                if (!db.findAccountById(String(a.id))) {
                  origUpsertAccount(a);
                  restoredAccounts += 1;
                }
              } catch (accErr) {
                console.warn(
                  `[cloud-backup] Could not restore account ${a.id} (${a.identifier}):`,
                  accErr instanceof Error ? accErr.message : String(accErr)
                );
              }
            }
            if (restoredAccounts > 0) {
              console.log(`Restored ${restoredAccounts} accounts from Supabase backup`);
            }
          }
          if (Array.isArray(st?.orders)) {
            let restoredOrders = 0;
            for (const o of st.orders) {
              if (!o?.id) continue;
              try {
                if (!db.getOrderById(String(o.id))) {
                  origUpsertOrder(o);
                  restoredOrders += 1;
                }
              } catch (ordErr) {
                console.warn(
                  `[cloud-backup] Could not restore order ${o.id}:`,
                  ordErr instanceof Error ? ordErr.message : String(ordErr)
                );
              }
            }
            if (restoredOrders > 0) console.log(`Restored ${restoredOrders} orders from Supabase backup`);
          }
        }
      } catch (err) {
        console.warn('[cloud-backup] Cold-start store-state restore failed:', err instanceof Error ? err.message : String(err));
      }
    }
  }

  const origSaveProducts = db.saveProducts.bind(db);
  db.saveProducts = (items: Array<Record<string, unknown>>) => {
    origSaveProducts(items);
    cachedCatalogRows = null;
    void syncCatalogBackupToCloud(items);
  };

  const fetchCloudCatalogMeta = async (
    baseUrl: string,
    secretKey: string,
    bucket: string,
    timeoutMs = 3_000,
  ): Promise<{ updatedAtMs: number; hash: string } | null> => {
    try {
      const metaRes = await fetch(
        `${baseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/state/catalog-meta.json?t=${Date.now()}`,
        {
          signal: AbortSignal.timeout(timeoutMs),
          headers: { Authorization: `Bearer ${secretKey}`, apikey: secretKey },
        },
      );
      if (!metaRes.ok) return null;
      const raw = (await metaRes.json()) as { updatedAtMs?: unknown; hash?: unknown };
      const updatedAtMs = Number(raw?.updatedAtMs ?? 0);
      const hash = typeof raw?.hash === 'string' ? raw.hash.trim() : '';
      return {
        updatedAtMs: Number.isFinite(updatedAtMs) && updatedAtMs > 0 ? updatedAtMs : 0,
        hash,
      };
    } catch {
      return null;
    }
  };

  const restoreCatalogFromCloud = async (opts?: { force?: boolean }): Promise<boolean> => {
    const baseUrl = deriveSupabaseRestUrl();
    const secretKey = deriveSupabaseBackupKey(baseUrl);
    const bucket = (process.env.SUPABASE_BACKUP_BUCKET || 'belika-private').trim().toLowerCase();
    const publicBase = (process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '');
    const existingLocal = db.getProducts();
    const localHasReal = Array.isArray(existingLocal) && hasNonSampleProduct(existingLocal);

    let meta: { updatedAtMs: number; hash: string } | null = null;
    if (baseUrl && secretKey && bucket) {
      meta = await fetchCloudCatalogMeta(baseUrl, secretKey, bucket, opts?.force ? 4_000 : 3_000);
      if (meta) {
        if (meta.hash && meta.hash === lastKnownCloudCatalogHash) {
          lastCloudCatalogCheckMs = Date.now();
          return false;
        }
        if (
          !opts?.force &&
          meta.updatedAtMs > 0 &&
          lastSyncedCloudCatalogMs > 0 &&
          meta.updatedAtMs < lastSyncedCloudCatalogMs
        ) {
          lastCloudCatalogCheckMs = Date.now();
          return false;
        }
      } else if (
        !opts?.force &&
        lastSyncedCloudCatalogMs > 0 &&
        lastKnownCloudCatalogHash
      ) {
        lastCloudCatalogCheckMs = Date.now();
        return false;
      }
    }

    const shouldApply = (items: unknown): items is Array<Record<string, unknown>> => {
      if (!isValidCloudCatalogArray(items)) return false;
      // When companion metadata confirms a newer cloud write, always trust it (including clearing uploaded items)
      if (meta && meta.updatedAtMs > lastSyncedCloudCatalogMs) return true;
      // On cold start without metadata, never let a demo-only cloud catalog overwrite real local products
      if (localHasReal && !hasNonSampleProduct(items)) return false;
      return true;
    };

    const applyCloudItems = (items: Array<Record<string, unknown>>, label: string): boolean => {
      const cloudHash = computeCatalogHash(items);
      lastCloudCatalogCheckMs = Date.now();
      if (cloudHash === lastKnownCloudCatalogHash) {
        if (meta?.updatedAtMs && meta.updatedAtMs > lastSyncedCloudCatalogMs) {
          lastSyncedCloudCatalogMs = meta.updatedAtMs;
        }
        return false;
      }
      origSaveProducts(items);
      cachedCatalogRows = null;
      lastKnownCloudCatalogHash = cloudHash;
      if (meta?.updatedAtMs && meta.updatedAtMs > 0) {
        lastSyncedCloudCatalogMs = meta.updatedAtMs;
      }
      console.log(`Synced ${items.length} products from ${label}`);
      return true;
    };

    if (baseUrl && secretKey && bucket) {
      try {
        const r = await fetch(
          `${baseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/state/catalog.json?t=${Date.now()}`,
          {
            signal: AbortSignal.timeout(5_000),
            headers: { Authorization: `Bearer ${secretKey}`, apikey: secretKey },
          },
        );
        if (r.ok) {
          const cloudItems = await r.json();
          if (shouldApply(cloudItems)) {
            return applyCloudItems(cloudItems, 'authenticated Supabase catalog');
          }
          lastCloudCatalogCheckMs = Date.now();
          return false;
        }
      } catch (err) {
        console.warn('[cloud-backup] Authenticated Supabase catalog restore failed:', err instanceof Error ? err.message : String(err));
      }
    }

    if (publicBase && /^https:\/\/[a-z0-9-]+\.supabase\.co/i.test(publicBase)) {
      try {
        const r = await fetch(`${publicBase}/state/catalog.json?t=${Date.now()}`, {
          signal: AbortSignal.timeout(5_000),
        });
        if (r.ok) {
          const cloudItems = await r.json();
          if (shouldApply(cloudItems)) {
            return applyCloudItems(cloudItems, 'public Supabase catalog');
          }
        }
      } catch (err) {
        console.warn('[cloud-backup] Public Supabase catalog restore failed:', err instanceof Error ? err.message : String(err));
      }
    }

    lastCloudCatalogCheckMs = Date.now();
    return false;
  };

  const ensureCatalogFreshFromCloud = async (force = false): Promise<boolean> => {
    if (process.env.VITEST || process.env.NODE_ENV === 'test') return false;
    const baseUrl = deriveSupabaseRestUrl();
    const secretKey = deriveSupabaseBackupKey(baseUrl);
    if (!baseUrl || !secretKey) return false;
    if (!force && Date.now() - lastCloudCatalogCheckMs < CATALOG_CLOUD_CHECK_TTL_MS) {
      return false;
    }
    if (catalogRefreshInFlight) {
      return catalogRefreshInFlight;
    }
    catalogRefreshInFlight = restoreCatalogFromCloud({ force }).finally(() => {
      catalogRefreshInFlight = null;
    });
    return catalogRefreshInFlight;
  };

  const saveProductsAndSyncCloud = async (
    nextProducts: Array<Record<string, unknown>>,
    previousProducts?: Array<Record<string, unknown>>,
  ): Promise<CatalogCloudSyncResult> => {
    origSaveProducts(nextProducts);
    cachedCatalogRows = null;
    latestCatalogBackupItems = nextProducts;
    void queueEncryptedFullDatabaseBackup('catalog-change');
    const result = await uploadCatalogToCloudStrict(nextProducts);
    if (!result.ok) {
      console.warn('[cloud-backup] Catalog save sync failed; rolling back local catalog:', result.error);
      if (Array.isArray(previousProducts)) {
        origSaveProducts(previousProducts);
        cachedCatalogRows = null;
      }
      return {
        ok: false,
        error: 'Could not save product changes to cloud storage. Please check connection and retry.',
      };
    }
    return result;
  };

  // Always check Supabase state/catalog.json on cold start (do NOT skip when an older
  // SQLite snapshot already contains a real product).
  await restoreCatalogFromCloud({ force: true });

  const LEGACY_DEMO_TITLES = new Set([
    'Handwoven Tibeb Kemis Dress',
    'Belted Terracotta Linen Jumpsuit',
    'Buckle Leather Comfort Flats',
    'Boutique Knit Polo T-shirt',
    'Modern Charcoal Two-Piece Suit',
    'Structured Diplomat Jacket',
    'Heavyweight Combed Cotton Tee',
    'Utility Ripstop Cargo Trousers',
    'Washed Denim Shirt Jacket',
    'Kids Everyday Court Sneakers',
    'Ribbed Knit Crop & Wide-Leg Set',
    'Satin Knife-Pleat Midi Skirt',
    'Kids Colorblock Hoodie & Jogger Set',
  ]);
  const LEGACY_DEMO_REVIEW_IDS = new Set([
    'rev-kemis-1',
    'rev-kemis-2',
    'rev-jump-1',
    'rev-flats-1',
    'rev-polo-1',
    'rev-suit-1',
    'rev-cargo-1',
    'rev-kids-1',
    'rev-coord-1',
    'rev-skirt-1',
    'rev-kidset-1',
  ]);

  function getCatalogForServer(): Array<Record<string, unknown>> {
    if (cachedCatalogRows && cachedCatalogVersion === db.catalogVersion) {
      return cachedCatalogRows;
    }
    let saved = db.getProducts();
    let didMigrateLegacyRows = false;
    if (!Array.isArray(saved)) {
      saved = DEFAULT_SERVER_CATALOG as unknown as Array<Record<string, unknown>>;
      // Seed local SQLite only; NEVER overwrite state/catalog.json in Supabase with demo defaults
      origSaveProducts(saved);
    } else if (
      saved.some(
        (prod) =>
          Boolean(prod?.isSample) ||
          isMockupProduct(String(prod?.id ?? '')) ||
          LEGACY_DEMO_TITLES.has(String(prod?.name ?? '')),
      )
    ) {
      const existingIds = new Set(saved.map((prod) => String(prod?.id ?? '')));
      const missingSeeds = DEFAULT_SERVER_CATALOG.filter((seed) => !existingIds.has(seed.id));
      if (missingSeeds.length > 0) {
        saved = [
          ...saved,
          ...(missingSeeds as unknown as Array<Record<string, unknown>>),
        ];
        didMigrateLegacyRows = true;
      }
    }
    const groupedReviews = db.getAllReviewsGrouped();
    const assembled = saved.map((prod) => {
      const pid = String(prod.id ?? '');
      const seedMatch = DEFAULT_SERVER_CATALOG.find((s) => s.id === pid);
      const existingReviews = Array.isArray(prod.reviews)
        ? (prod.reviews as ProductReview[])
        : [];
      const hasLegacyReview = existingReviews.some((r) =>
        LEGACY_DEMO_REVIEW_IDS.has(String(r?.id ?? '')),
      );
      const isSeedDemo = Boolean(seedMatch) || isMockupProduct(pid);
      const isLegacyDemoRow =
        Boolean(seedMatch) &&
        (LEGACY_DEMO_TITLES.has(String(prod.name ?? '')) ||
          hasLegacyReview ||
          (isSeedDemo && prod.isSample !== true));
      let baseProd: Record<string, unknown>;
      if (isLegacyDemoRow && seedMatch) {
        didMigrateLegacyRows = true;
        const preservedVariants =
          Array.isArray(prod.variants) && prod.variants.length > 0
            ? prod.variants
            : seedMatch.variants;
        baseProd = {
          ...seedMatch,
          ...(typeof prod.soldCount === 'number' ? { soldCount: prod.soldCount } : {}),
          ...(typeof prod.status === 'string' ? { status: prod.status } : {}),
          ...(typeof prod.approvalStatus === 'string' ? { approvalStatus: prod.approvalStatus } : {}),
          ...(typeof prod.createdAt === 'string' ? { createdAt: prod.createdAt } : {}),
          variants: preservedVariants,
          reviews: existingReviews.filter((r) => !LEGACY_DEMO_REVIEW_IDS.has(String(r?.id ?? ''))),
          isSample: true,
        };
      } else {
        baseProd = seedMatch ? { ...seedMatch, ...prod } : { ...prod };
        if (hasLegacyReview) {
          didMigrateLegacyRows = true;
          baseProd.reviews = existingReviews.filter(
            (r) => !LEGACY_DEMO_REVIEW_IDS.has(String(r?.id ?? '')),
          );
        }
        if (isSeedDemo && baseProd.isSample !== true) {
          didMigrateLegacyRows = true;
          baseProd.isSample = true;
        }
      }
      if (
        pid === 'kids-tracksuit-set' &&
        seedMatch &&
        String(baseProd.sizes ?? '').trim() === 'M–XXL'
      ) {
        baseProd.sizes = seedMatch.sizes;
        baseProd.sizeGuidance = seedMatch.sizeGuidance;
        baseProd.measurements = seedMatch.measurements;
        baseProd.variants = seedMatch.variants;
      }
      if (
        pid === 'jeans-shirt' &&
        seedMatch &&
        Array.isArray(baseProd.images) &&
        baseProd.images.length === 1 &&
        String(baseProd.images[0] ?? '').includes('belika_mens_jacket_1795607163902')
      ) {
        baseProd.images = seedMatch.images;
      }
      const LEGACY_MISMATCHED_SECONDARY: Record<string, string> = {
        kemis: 'product_womens_jumpsuit_1795708830374',
        'womens-linen-jumpsuit': 'belika_womens_kemis_1795607165539',
        polo: 'product_cotton_tee_1795708828630',
        'mens-tailored-suit': 'belika_mens_jacket_1795607163902',
        'diplomat-jacket': 'product_mens_suit_1795708831098',
        'cotton-tee': 'belika_polo_trio_1795607162911',
        'womens-ribbed-coord': 'product_womens_jumpsuit_1795708830374',
        'womens-pleated-skirt': 'belika_womens_kemis_1795607165539',
        'kids-tracksuit-set': 'belika_kids_sneakers_1795607164963',
      };
      const mismatchedNeedle = LEGACY_MISMATCHED_SECONDARY[pid];
      const seedPrimarySlug =
        Array.isArray(seedMatch?.images) && seedMatch.images.length > 0
          ? String(seedMatch.images[0] ?? '').split('/').pop()?.replace(/\.\w+$/, '') ?? ''
          : '';
      if (
        seedMatch &&
        Array.isArray(seedMatch.images) &&
        seedMatch.images.length > 0 &&
        Array.isArray(baseProd.images) &&
        seedPrimarySlug &&
        String(baseProd.images[0] ?? '').includes(seedPrimarySlug)
      ) {
        if (
          seedMatch.images.length === 1 &&
          mismatchedNeedle &&
          baseProd.images.length === 2 &&
          String(baseProd.images[1] ?? '').includes(mismatchedNeedle)
        ) {
          baseProd.images = seedMatch.images;
        } else if (
          seedMatch.images.length >= 2 &&
          (baseProd.images.length === 1 ||
            (mismatchedNeedle &&
              baseProd.images.length === 2 &&
              String(baseProd.images[1] ?? '').includes(mismatchedNeedle)))
        ) {
          baseProd.images = seedMatch.images;
        }
      }
      baseProd.approvalStatus = normalizeApprovalStatus(baseProd.approvalStatus);
      const seedOrExistingReviews = (
        Array.isArray(baseProd.reviews) ? (baseProd.reviews as ProductReview[]) : []
      ).filter((r) => !LEGACY_DEMO_REVIEW_IDS.has(String(r?.id ?? '')));
      const dbReviews = groupedReviews[pid] ?? [];
      if (dbReviews.length === 0) {
        if (hasLegacyReview || isLegacyDemoRow) {
          const avgOnlyExisting =
            seedOrExistingReviews.length > 0
              ? Math.round(
                  (seedOrExistingReviews.reduce((acc, r) => acc + r.rating, 0) /
                    seedOrExistingReviews.length) *
                    10,
                ) / 10
              : Number(seedMatch?.rating ?? baseProd.rating ?? 5);
          return {
            ...baseProd,
            reviews: seedOrExistingReviews,
            reviewCount: seedOrExistingReviews.length,
            rating: avgOnlyExisting,
          };
        }
        return baseProd;
      }
      const seenIds = new Set(dbReviews.map((r) => r.id));
      const mergedReviews = [
        ...dbReviews,
        ...seedOrExistingReviews.filter((r) => !seenIds.has(r.id)),
      ];
      const avgRating =
        mergedReviews.length > 0
          ? Math.round(
              (mergedReviews.reduce((acc, r) => acc + r.rating, 0) / mergedReviews.length) * 10,
            ) / 10
          : Number(baseProd.rating ?? 5);
      return {
        ...baseProd,
        reviews: mergedReviews,
        reviewCount: mergedReviews.length,
        rating: avgRating,
      };
    });
    if (didMigrateLegacyRows) {
      origSaveProducts(assembled);
    }
    cachedCatalogVersion = db.catalogVersion;
    cachedCatalogRows = assembled;
    return assembled;
  }

  const publicJsonCache = new Map<string, { versionTag: string; etag: string; body: string }>();

  function sendCachedPublicJson(
    req: express.Request,
    res: express.Response,
    cacheKey: string,
    versionTag: string,
    buildPayload: () => unknown,
    options?: {
      cacheControl?: string;
      vary?: string;
      skipMemoryCache?: boolean;
    },
  ): void {
    const cacheControl =
      options?.cacheControl ?? 'public, max-age=30, stale-while-revalidate=120';
    let entry = !options?.skipMemoryCache ? publicJsonCache.get(cacheKey) : undefined;
    if (!entry || entry.versionTag !== versionTag) {
      const body = JSON.stringify(buildPayload());
      const digest = crypto.createHash('sha1').update(body).digest('hex').slice(0, 16);
      const etag = `W/"belika-${versionTag}-${digest}"`;
      entry = { versionTag, etag, body };
      if (!options?.skipMemoryCache) {
        if (publicJsonCache.size >= 200) {
          const oldestKey = publicJsonCache.keys().next().value;
          if (oldestKey !== undefined) publicJsonCache.delete(oldestKey);
        }
        publicJsonCache.set(cacheKey, entry);
      }
    }

    res.setHeader('Cache-Control', cacheControl);
    res.setHeader('ETag', entry.etag);
    if (options?.vary) {
      res.setHeader('Vary', options.vary);
    }

    const ifNoneMatch = String(req.headers['if-none-match'] ?? '').trim();
    if (
      ifNoneMatch &&
      ifNoneMatch
        .split(',')
        .map((tag) => tag.trim())
        .includes(entry.etag)
    ) {
      res.status(304).end();
      return;
    }

    res.type('application/json; charset=utf-8').send(entry.body);
  }

  function buildItemSummaryFromProduct(
    prod: Record<string, unknown> | undefined,
    opts?: { color?: string; size?: string; quantity?: number; price?: number; productName?: string },
  ): AppNotification['itemSummary'] {
    if (!prod && !opts?.productName) return undefined;
    const images = Array.isArray(prod?.images) ? (prod.images as unknown[]) : [];
    const thumbnail = typeof images[0] === 'string' ? images[0] : undefined;
    return {
      productName: opts?.productName ?? (prod ? String(prod.name ?? '') : undefined),
      thumbnail,
      color: opts?.color,
      size: opts?.size,
      quantity: opts?.quantity,
      price: opts?.price ?? (prod ? Number(prod.price ?? 0) : undefined),
    };
  }

  function resolveOrderDepartments(order: StoredOrder, catalog = getCatalogForServer()): Set<Department> {
    const depts = new Set<Department>();
    for (const line of order.items) {
      const prod = catalog.find((p) => p.id === line.productId);
      if (prod && (prod.department === 'Men' || prod.department === 'Women' || prod.department === 'Kids')) {
        depts.add(prod.department);
      }
    }
    return depts;
  }

  function accountOwnsOrManagesOrder(acc: StoredAccount, order: StoredOrder): boolean {
    if (acc.role === 'owner' || acc.role === 'merchant') {
      return merchantCanAccessOrder(acc, order);
    }
    const accPhone = normalizePhoneDigits(acc.phone || acc.identifier);
    return (
      order.userId === acc.id ||
      (accPhone.length >= 9 && normalizePhoneDigits(order.customerPhone) === accPhone)
    );
  }

  function merchantCanAccessOrder(acc: StoredAccount, order: StoredOrder): boolean {
    if (acc.role === 'owner' || acc.assignedBranch === 'All') return true;
    const orderDepartments = resolveOrderDepartments(order);
    if (orderDepartments.size === 0) return false;
    return orderDepartments.has(acc.assignedBranch);
  }

  function merchantCanAccessProduct(acc: StoredAccount, prod: Record<string, unknown> | undefined): boolean {
    if (acc.role === 'owner' || acc.assignedBranch === 'All') return true;
    if (!prod) return false;
    return prod.department === acc.assignedBranch;
  }

  function merchantCanAccessSupport(acc: StoredAccount, msg: StoredSupport): boolean {
    if (acc.role === 'owner' || acc.assignedBranch === 'All') return true;
    if (msg.department === 'Men' || msg.department === 'Women' || msg.department === 'Kids') {
      return msg.department === acc.assignedBranch;
    }
    if (!msg.department && msg.orderId) {
      const linkedOrder = db.getOrderById(msg.orderId);
      if (linkedOrder) return merchantCanAccessOrder(acc, linkedOrder);
    }
    return false;
  }

  const allowedOriginsSet = new Set(
    (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

  const isAllowedDevOrigin = (rawOrigin: string): boolean => {
    try {
      const parsed = new URL(rawOrigin);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
      if (host.endsWith('.run.app') || host.endsWith('.ai.studio')) return true;
      // Allow private LAN hosts for Expo Go / phone testing during local development
      if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
      if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
      if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
      return false;
    } catch {
      return false;
    }
  };

  // CORS handling: supports Expo Go (no Origin header) and credentialed Web requests without wildcard+credentials mismatch
  app.use('/api', (req, res, next) => {
    const origin = String(req.headers.origin ?? '').trim();
    if (origin) {
      const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
      let sameHost = false;
      try {
        sameHost = new URL(origin).host === expectedHost;
      } catch {
        sameHost = false;
      }
      if (sameHost || allowedOriginsSet.has(origin) || (!IS_PRODUCTION && isAllowedDevOrigin(origin))) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
      }
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Idempotency-Key');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Standard helmet-style security headers (iframe-compatible: no X-Frame-Options or frame-ancestors 'none')
  const CSP_HEADER_VALUE = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self' https://checkout.chapa.co",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https://fonts.gstatic.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "script-src 'self' 'unsafe-inline' https://maps.googleapis.com https://maps.gstatic.com https://storage.googleapis.com",
    "connect-src 'self' data: blob: https://fonts.googleapis.com https://fonts.gstatic.com https://maps.googleapis.com https://maps.gstatic.com https://storage.googleapis.com https://api.chapa.co",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
  ].join('; ');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('X-Download-Options', 'noopen');
    res.setHeader('Origin-Agent-Cluster', '?1');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(self), geolocation=(self), microphone=(), payment=(), usb=()',
    );
    const isHttps =
      req.secure ||
      String(req.headers['x-forwarded-proto'] ?? '')
        .split(',')[0]
        .trim()
        .toLowerCase() === 'https';
    if (IS_PRODUCTION && isHttps) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    res.setHeader('Content-Security-Policy', CSP_HEADER_VALUE);
    if (req.path.startsWith('/api/auth/') || req.path.startsWith('/api/admin/')) {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  // Server-side guard: staff accounts with a temporary PIN must change it before accessing admin/staff APIs
  app.use('/api', (req, res, next) => {
    if (req.method === 'OPTIONS') {
      next();
      return;
    }
    const p = req.path;
    if (
      p.startsWith('/auth/') ||
      p === '/profile' ||
      p === '/health' ||
      p === '/maps/config' ||
      p === '/store/branches'
    ) {
      next();
      return;
    }
    const isStaffEndpoint =
      p.startsWith('/admin/') ||
      p.startsWith('/workspace/') ||
      p === '/stock-movements' ||
      p === '/ai/analyze-garment' ||
      p === '/waitlist/notify-batch' ||
      (p.startsWith('/waitlist') && p !== '/waitlist/mine' && req.method !== 'POST') ||
      (p.startsWith('/categories') && req.method !== 'GET') ||
      (p.startsWith('/support') && (req.method === 'PATCH' || req.method === 'GET')) ||
      (p === '/orders' && req.method === 'GET') ||
      (p.startsWith('/orders/') && (p.endsWith('/payment-decision') || p.endsWith('/status')));
    if (isStaffEndpoint) {
      const acc = getAuthAccount(req);
      if (acc && acc.role === 'merchant' && acc.mustChangePin) {
        res.status(403).json({
          error: 'Please change your temporary PIN before accessing the staff studio.',
          code: 'PIN_CHANGE_REQUIRED',
        });
        return;
      }
    }
    next();
  });

  // Response compression (Brotli preferred, Gzip fallback) using Node built-in zlib
  const COMPRESSIBLE_CONTENT_TYPE =
    /^(text\/|application\/(json|javascript|x-javascript|xml|manifest\+json|wasm))|\+(json|xml)\b|image\/svg\+xml\b/i;
  const MIN_COMPRESS_BYTES = 1024;
  app.use((req, res, next) => {
    if (req.method === 'HEAD') {
      next();
      return;
    }
    const acceptEncoding = String(req.headers['accept-encoding'] ?? '');
    const encoding: 'br' | 'gzip' | null = /\bbr\b/i.test(acceptEncoding)
      ? 'br'
      : /\bgzip\b/i.test(acceptEncoding)
        ? 'gzip'
        : null;
    if (!encoding) {
      next();
      return;
    }

    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    const origWriteHead = res.writeHead.bind(res);
    let decided = false;
    let compressor: zlib.BrotliCompress | zlib.Gzip | null = null;

    const shouldCompress = (firstChunkSize?: number): boolean => {
      if (res.headersSent) return false;
      if (res.statusCode === 204 || res.statusCode === 304 || res.statusCode === 206) return false;
      if (res.getHeader('Content-Encoding')) return false;
      const cacheControl = String(res.getHeader('Cache-Control') ?? '');
      if (/\bno-transform\b/i.test(cacheControl)) return false;
      const contentType = String(res.getHeader('Content-Type') ?? '');
      if (!contentType || /text\/event-stream/i.test(contentType)) return false;
      if (!COMPRESSIBLE_CONTENT_TYPE.test(contentType)) return false;
      const contentLengthHeader = res.getHeader('Content-Length');
      if (contentLengthHeader !== undefined) {
        const numericLen = Number(contentLengthHeader);
        if (Number.isFinite(numericLen) && numericLen < MIN_COMPRESS_BYTES) return false;
      } else if (typeof firstChunkSize === 'number' && firstChunkSize < MIN_COMPRESS_BYTES) {
        return false;
      }
      return true;
    };

    const startCompressor = () => {
      const existingVary = String(res.getHeader('Vary') ?? '');
      if (!/\baccept-encoding\b/i.test(existingVary)) {
        res.setHeader('Vary', existingVary ? `${existingVary}, Accept-Encoding` : 'Accept-Encoding');
      }
      res.setHeader('Content-Encoding', encoding);
      res.removeHeader('Content-Length');
      const stream =
        encoding === 'br'
          ? zlib.createBrotliCompress({
              params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
            })
          : zlib.createGzip({ level: 6 });
      compressor = stream;
      stream.on('data', (chunk: Buffer) => {
        if (!res.writableEnded) {
          if (origWrite(chunk) === false) {
            stream.pause();
          }
        }
      });
      res.on('drain', () => {
        if (stream.isPaused()) {
          stream.resume();
        }
      });
      stream.on('drain', () => {
        if (!res.writableEnded) {
          res.emit('drain');
        }
      });
      stream.on('end', () => {
        if (!res.writableEnded) {
          origEnd();
        }
      });
      stream.on('error', () => {
        if (!res.writableEnded) {
          origEnd();
        }
      });
      res.on('close', () => {
        if (!stream.destroyed) {
          stream.destroy();
        }
      });
    };

    res.writeHead = ((statusCode: number, reasonOrHeaders?: unknown, maybeHeaders?: unknown) => {
      if (reasonOrHeaders && typeof reasonOrHeaders === 'object' && !Array.isArray(reasonOrHeaders)) {
        for (const [k, v] of Object.entries(reasonOrHeaders as Record<string, unknown>)) {
          if (v !== undefined) res.setHeader(k, v as string | number | readonly string[]);
        }
      } else if (maybeHeaders && typeof maybeHeaders === 'object' && !Array.isArray(maybeHeaders)) {
        for (const [k, v] of Object.entries(maybeHeaders as Record<string, unknown>)) {
          if (v !== undefined) res.setHeader(k, v as string | number | readonly string[]);
        }
      }
      res.statusCode = statusCode;
      if (!decided) {
        decided = true;
        if (shouldCompress()) {
          startCompressor();
        }
      }
      if (typeof reasonOrHeaders === 'string') {
        return origWriteHead(statusCode, reasonOrHeaders);
      }
      return origWriteHead(statusCode);
    }) as typeof res.writeHead;

    res.write = ((chunk: unknown, encodingOrCb?: BufferEncoding | ((error: Error | null | undefined) => void), cb?: (error: Error | null | undefined) => void) => {
      if (!decided) {
        decided = true;
        if (shouldCompress()) {
          startCompressor();
        }
      }
      if (compressor) {
        const buf = Buffer.isBuffer(chunk)
          ? chunk
          : typeof chunk === 'string'
            ? Buffer.from(chunk, typeof encodingOrCb === 'string' ? encodingOrCb : 'utf8')
            : Buffer.from(chunk as Uint8Array);
        const callback = typeof encodingOrCb === 'function' ? encodingOrCb : cb;
        return compressor.write(buf, callback);
      }
      return origWrite(chunk as never, encodingOrCb as never, cb as never);
    }) as typeof res.write;

    res.end = ((chunk?: unknown, encodingOrCb?: BufferEncoding | (() => void), cb?: () => void) => {
      const hasChunk = chunk !== undefined && chunk !== null && typeof chunk !== 'function';
      if (!decided) {
        decided = true;
        const buf = hasChunk
          ? Buffer.isBuffer(chunk)
            ? chunk
            : typeof chunk === 'string'
              ? Buffer.from(chunk, typeof encodingOrCb === 'string' ? encodingOrCb : 'utf8')
              : Buffer.from(chunk as Uint8Array)
          : undefined;
        if (buf && shouldCompress(buf.length)) {
          startCompressor();
          const callback = typeof encodingOrCb === 'function' ? encodingOrCb : cb;
          if (callback) res.once('finish', callback);
          compressor!.end(buf);
          return res;
        }
      }
      if (compressor) {
        const callback =
          typeof chunk === 'function'
            ? (chunk as () => void)
            : typeof encodingOrCb === 'function'
              ? encodingOrCb
              : cb;
        if (callback) res.once('finish', callback);
        if (hasChunk) {
          const buf = Buffer.isBuffer(chunk)
            ? chunk
            : typeof chunk === 'string'
              ? Buffer.from(chunk, typeof encodingOrCb === 'string' ? encodingOrCb : 'utf8')
              : Buffer.from(chunk as Uint8Array);
          compressor.end(buf);
        } else {
          compressor.end();
        }
        return res;
      }
      return origEnd(chunk as never, encodingOrCb as never, cb as never);
    }) as typeof res.end;

    next();
  });

  const parsePagination = (req: express.Request, defaultLimit = 50, maxLimit = 200) => {
    const rawPage = Number.parseInt(String(req.query.page ?? '1'), 10);
    const rawLimit = Number.parseInt(String(req.query.limit ?? String(defaultLimit)), 10);
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
    const limit = Number.isFinite(rawLimit)
      ? Math.max(1, Math.min(maxLimit, rawLimit))
      : defaultLimit;
    return { page, limit, offset: (page - 1) * limit };
  };

  const buildPaginationMeta = (page: number, limit: number, total: number, returnedCount: number) => ({
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    hasMore: (page - 1) * limit + returnedCount < total,
  });

  const isSafeProductImageRef = (val: unknown): val is string => {
    if (typeof val !== 'string') return false;
    const trimmed = val.trim();
    if (!trimmed || trimmed.length > 4_000_000) return false;
    return (
      trimmed.startsWith('https://') ||
      trimmed.startsWith('http://') ||
      (trimmed.startsWith('/') && !trimmed.startsWith('//')) ||
      /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)
    );
  };

  const captureRawBody = (req: express.Request, _res: express.Response, buf: Buffer) => {
    (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
  };
  const jsonParser15mb = express.json({ limit: '15mb', verify: captureRawBody });
  const jsonParser12mb = express.json({ limit: '12mb', verify: captureRawBody });
  const jsonParserDefault = express.json({ limit: '1mb', verify: captureRawBody });

  // Reserve elevated body limits strictly for media uploads, AI photo analysis, bulk catalog sync, backup verification, and receipt/avatar uploads
  app.use(
    [
      '/api/admin/media/upload',
      '/api/admin/products',
      '/api/admin/backups/verify',
    ],
    jsonParser15mb,
  );
  app.use(
    [
      '/api/admin/branches',
      '/api/ai/analyze-garment',
      '/api/ai/visual-search',
      '/api/orders',
      '/api/payments/manual-verify',
      '/api/profile',
    ],
    jsonParser12mb,
  );
  app.use(jsonParserDefault);

  app.get('/api/health', (_req, res) => {
    const aiSources = getConfiguredAiSources();
    let backupKeyConfigured = false;
    try {
      const loaded = loadBackupKey({ projectRoot: __dirname, dbPath: resolvedDbPath });
      backupKeyConfigured = true;
      loaded.keyBuffer.fill(0);
    } catch {
      backupKeyConfigured = false;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      version: '2.5.0',
      aiConfigured: aiSources.length > 0,
      aiSources,
      mapsConfigured: Boolean(getUsableMapsApiKey()),
      emailConfigured: hasFreeEmailProviderConfigured(),
      telegramConfigured: Boolean(
        process.env.TELEGRAM_BOT_TOKEN?.trim() && process.env.TELEGRAM_CHAT_ID?.trim(),
      ),
      chapaConfigured: Boolean(process.env.CHAPA_SECRET_KEY?.trim()),
      chapaWebhookConfigured: Boolean(process.env.CHAPA_WEBHOOK_SECRET?.trim()),
      supabaseMediaConfigured: mediaStore.isSupabaseMediaEnabled(), r2MediaConfigured: false,
      backupKeyConfigured,
      ownerConfigured: db.hasActiveOwner(),
      ownerEnvBootstrapConfigured: Boolean(
        (process.env.BELIKA_OWNER_PASSWORD || '').trim().length >= 6,
      ),
      adminPasscodeConfigured: Boolean(getAdminPasscode()),
      database: 'sqlite',
    });
  });

  app.get('/api/maps/config', (_req, res) => {
    res.json({ apiKey: getUsableMapsApiKey() });
  });

  // Storefront Branch Directory & Auth Endpoints
  app.get('/api/store/branches', (_req, res) => {
    res.json({ branches: db.getBranches() });
  });

  app.get('/api/auth/status', (req, res) => {
    const hasOwner = db.hasActiveOwner();
    const caller = getAuthAccount(req);
    const ownerAcc =
      hasOwner && caller?.role === 'owner'
        ? db.getAllAccounts().find((a) => a.role === 'owner' && a.active)
        : null;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      hasOwner,
      // Never expose Owner email/identifier to unauthenticated callers
      ownerIdentifier: ownerAcc ? (ownerAcc.email || ownerAcc.identifier) : null,
      passcodeRequired: Boolean(getAdminPasscode()),
      emailConfigured: hasFreeEmailProviderConfigured(),
      chapaConfigured: Boolean(process.env.CHAPA_SECRET_KEY?.trim()),
    });
  });

  app.post('/api/auth/reset-owner-admin', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`reset-owner:${ip}`, 6, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many owner reset attempts. Please wait 15 minutes.' });
      return;
    }
    const adminPasscode = getAdminPasscode();
    if (!adminPasscode) {
      res.status(403).json({ error: 'Admin setup passcode is not configured on this server.' });
      return;
    }
    const provided = String(req.body?.passcode ?? req.body?.ownerPin ?? '').trim();
    if (!verifyPasscodeMatch(provided, adminPasscode)) {
      res.status(403).json({ error: 'Valid admin setup passcode is required to reset owner admin.' });
      return;
    }
    db.runInTransaction(() => {
      const allAccs = db.getAllAccounts();
      for (const acc of allAccs) {
        if (acc.role === 'owner') {
          db.deleteAccount(acc.id);
        }
      }
    });
    res.json({ ok: true, message: 'Owner admin accounts cleared. You can now claim owner.' });
  });

  app.post('/api/auth/recover-owner-password', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`recover-owner:${ip}`, 8, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many recovery attempts. Please wait 15 minutes.' });
      return;
    }
    const adminPasscode = getAdminPasscode();
    if (!adminPasscode) {
      res.status(403).json({ error: 'Admin setup passcode is not configured on this server.' });
      return;
    }
    const providedPasscode = String(req.body?.passcode ?? req.body?.ownerPin ?? '').trim();
    if (!verifyPasscodeMatch(providedPasscode, adminPasscode)) {
      res.status(403).json({ error: 'Invalid admin setup passcode.' });
      return;
    }
    const newPassword = String(req.body?.newPassword ?? '');
    if (newPassword.length < 10) {
      res.status(400).json({ error: 'New password must be at least 10 characters.' });
      return;
    }
    const cleanIdent = normalizeIdentifier(req.body?.identifier ?? req.body?.email ?? '');
    const ownerAcc = cleanIdent
      ? db.findAccountByIdentifierOrEmail(cleanIdent)
      : db.getAllAccounts().find((a) => a.role === 'owner' && a.active) ?? null;
    if (!ownerAcc || ownerAcc.role !== 'owner' || !ownerAcc.active) {
      res.status(404).json({ error: 'Active Owner Admin account not found for that email/login.' });
      return;
    }

    const { salt, hash } = await hashSecret(newPassword);
    ownerAcc.salt = salt;
    ownerAcc.passwordHash = hash;
    const token = db.runInTransaction(() => {
      db.upsertAccount(ownerAcc);
      db.deleteAllSessionsForAccount(ownerAcc.id);
      return db.createSession(ownerAcc.id, 30, summarizeDeviceLabel(req));
    });
    db.clearAuthLockout(ownerAcc.identifier);
    db.clearAuthLockout(`acct:${ownerAcc.identifier}`);
    if (ownerAcc.email) {
      db.clearAuthLockout(ownerAcc.email);
      db.clearAuthLockout(`acct:${ownerAcc.email}`);
    }
    setSessionCookie(req, res, token);
    res.json({ ok: true, token, user: toPublicUser(ownerAcc) });
  });

  app.post('/api/auth/claim-owner', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`claim-owner:${ip}`, 12, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many activation attempts. Please wait a few minutes.' });
      return;
    }
    const adminPasscode = getAdminPasscode();
    if (!adminPasscode) {
      res.status(403).json({ error: 'Admin setup passcode is not configured on this server.' });
      return;
    }
    const provided = String(req.body?.passcode ?? req.body?.ownerPin ?? '').trim();
    if (!verifyPasscodeMatch(provided, adminPasscode)) {
      res.status(403).json({ error: 'Valid admin setup passcode is required to activate Owner Admin.' });
      return;
    }
    const name = String(req.body?.name ?? '').trim();
    const identifier = normalizeIdentifier(req.body?.identifier);
    const password = String(req.body?.password ?? '');
    if (!identifier || password.length < 10) {
      res.status(400).json({ error: 'Email/phone login and password (10+ characters) are required.' });
      return;
    }

    const existingActiveOwner = db.getAllAccounts().find((a) => a.role === 'owner' && a.active);
    const existing = db.findAccountByIdentifierOrEmail(identifier);
    if (existingActiveOwner && (!existing || existing.id !== existingActiveOwner.id)) {
      res.status(409).json({ error: 'An Owner Admin account already exists. Please sign in.' });
      return;
    }

    const { salt, hash } = await hashSecret(password);
    const token = db.runInTransaction(() => {
      let account = existing;
      if (account) {
        account.role = 'owner';
        account.assignedBranch = 'All';
        if (name) account.name = name;
        account.salt = salt;
        account.passwordHash = hash;
        account.active = true;
      } else {
        account = {
          id: `usr-${Date.now()}`,
          name: name || 'Belika Owner',
          identifier,
          phone: identifier.includes('@') ? undefined : identifier,
          email: identifier.includes('@') ? identifier : undefined,
          role: 'owner',
          assignedBranch: 'All',
          active: true,
          salt,
          passwordHash: hash,
          createdAt: new Date().toISOString(),
        };
      }
      db.upsertAccount(account);
      db.deleteAllSessionsForAccount(account.id);
      return db.createSession(account.id, 30, summarizeDeviceLabel(req));
    });

    if (!token) {
      res.status(409).json({ error: 'Could not create or update Owner Admin account.' });
      return;
    }
    const ownerAcc = db.getAllAccounts().find((a) => a.identifier === identifier || a.email === identifier);
    const rememberMe = parseRememberMe(req.body);
    setSessionCookie(req, res, token, rememberMe);
    res.status(201).json({ token, user: ownerAcc ? toPublicUser(ownerAcc) : null });
  });

  app.post('/api/auth/register', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`reg:${ip}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many sign-up attempts. Please wait a few minutes.' });
      return;
    }
    const name = String(req.body?.name ?? '').trim();
    const identifier = normalizeIdentifier(req.body?.identifier);
    const password = String(req.body?.password ?? '');
    const parsedUsername = parseOptionalUsername(req.body?.username);
    if (!parsedUsername.ok) {
      res.status(400).json({ error: parsedUsername.error });
      return;
    }
    if (!name || !identifier || password.length < 10) {
      res.status(400).json({ error: 'Full name, phone or email, and a password (10+ characters) are required.' });
      return;
    }
    if (db.findAccountByIdentifierOrEmail(identifier)) {
      res.status(409).json({ error: 'This phone number or email is already registered. Please sign in.' });
      return;
    }
    if (
      parsedUsername.username &&
      (db.findAccountByUsername(parsedUsername.username) ||
        db.findAccountByIdentifierOrEmail(parsedUsername.username))
    ) {
      res.status(409).json({ error: 'This username is already taken. Please choose another.' });
      return;
    }
    const rememberMe = parseRememberMe(req.body);
    const ttlDays = rememberMe ? 30 : 1;
    const { salt, hash } = await hashSecret(password);
    const nowIso = new Date().toISOString();
    const phoneVariants = extractEthiopianPhoneVariants(identifier);
    const account: StoredAccount = {
      id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      identifier,
      username: parsedUsername.username,
      phone: identifier.includes('@')
        ? String(req.body?.phone ?? '').trim() || undefined
        : phoneVariants.length > 0
          ? identifier
          : String(req.body?.phone ?? '').trim() || identifier,
      email: identifier.includes('@') ? identifier : undefined,
      emailVerified: false,
      role: 'customer',
      assignedBranch: 'All',
      lastLoginAt: nowIso,
      lastSeenAt: nowIso,
      active: true,
      salt,
      passwordHash: hash,
      createdAt: nowIso,
    };
    db.upsertAccount(account);
    const token = db.createSession(account.id, ttlDays, summarizeDeviceLabel(req));
    setSessionCookie(req, res, token, rememberMe);
    res.status(201).json({ token, user: toPublicUser(account) });
  });

  const handleRegistrationSendOtp = async (req: express.Request, res: express.Response) => {
    const email = String(req.body?.email ?? req.body?.identifier ?? '').trim().toLowerCase();
    const ip = getClientIp(req);
    if (!checkRateLimit(`otp:${ip}:${email}`, 5, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many verification code requests. Please wait 15 minutes.' });
      return;
    }
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid email address is required for OTP verification.' });
      return;
    }
    const parsedUsername = parseOptionalUsername(req.body?.username);
    if (!parsedUsername.ok) {
      res.status(400).json({ error: parsedUsername.error });
      return;
    }
    const existing = db.findAccountByIdentifierOrEmail(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }
    if (
      parsedUsername.username &&
      (db.findAccountByUsername(parsedUsername.username) ||
        db.findAccountByIdentifierOrEmail(parsedUsername.username))
    ) {
      res.status(409).json({ error: 'This username is already taken. Please choose another.' });
      return;
    }
    const wantsOwner = Boolean(req.body?.isOwner);
    const adminPasscode = getAdminPasscode();
    if (wantsOwner) {
      if (!adminPasscode) {
        res.status(403).json({ error: 'Admin setup passcode is not configured on this server.' });
        return;
      }
      const provided = String(req.body?.passcode ?? req.body?.ownerPin ?? '').trim();
      if (!verifyPasscodeMatch(provided, adminPasscode)) {
        res.status(403).json({ error: 'Valid admin setup passcode is required to register as Owner Admin.' });
        return;
      }
    }

    const code = crypto.randomInt(100000, 999999).toString();
    const rawPassword = String(req.body?.password ?? '');
    if (rawPassword.length < 10) {
      res.status(400).json({ error: 'Password must be at least 10 characters.' });
      return;
    }
    const rememberMe = parseRememberMe(req.body);
    const { salt, hash } = await hashSecret(rawPassword);
    db.savePendingOtp(email, 'register', code, {
      name: String(req.body?.name ?? '').trim(),
      identifier: normalizeIdentifier(req.body?.identifier || email),
      username: parsedUsername.username,
      rememberMe,
      passwordSalt: salt,
      passwordHash: hash,
      isOwner: wantsOwner,
    });

    const emailRes = await sendFreeTransactionalEmail({
      to: email,
      subject: 'Your Belika Store Verification Code',
      html: buildOtpEmailHtml({ code, purpose: 'register' }),
    });

    const responseBody: Record<string, unknown> = {
      ok: true,
      emailSent: emailRes.sent,
      demoMode: allowDemoOtp(),
      message: emailRes.sent
        ? 'Verification code sent to your email inbox.'
        : 'Verification code ready (demo mode — add GMAIL_SMTP_USER and GMAIL_SMTP_APP_PASSWORD for inbox delivery).',
    };
    if (!IS_PRODUCTION && allowDemoOtp() && !emailRes.sent) {
      responseBody.devCode = code;
      console.log(`[BELIKA OTP for ${email}]: ${code}`);
    }
    res.json(responseBody);
  };

  app.post('/api/auth/send-otp', handleRegistrationSendOtp);

  app.post('/api/auth/verify-and-register', async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const code = String(req.body?.code ?? '').trim();
    const ip = getClientIp(req);
    if (!checkRateLimit(`verify-otp:${ip}`, 12, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many verification attempts. Please wait a few minutes.' });
      return;
    }
    if (!email || !code) {
      res.status(400).json({ error: 'Email and verification code are required.' });
      return;
    }
    const otpResult = db.verifyAndConsumeOtp(email, 'register', code);
    if (!otpResult.ok) {
      res.status(400).json({ error: otpResult.error });
      return;
    }

    const data = otpResult.payload || {};
    const name = String(data?.name ?? '').trim() || 'Belika Customer';
    const identifier = normalizeIdentifier(data?.identifier || email);
    const parsedUsername = parseOptionalUsername(data?.username ?? req.body?.username);
    if (!parsedUsername.ok) {
      res.status(400).json({ error: parsedUsername.error });
      return;
    }
    const wantsOwner = Boolean(data?.isOwner);
    const isOwner = wantsOwner && Boolean(getAdminPasscode()) && !db.hasActiveOwner();

    if (db.findAccountByIdentifierOrEmail(identifier)) {
      res.status(409).json({ error: 'An account with this phone or email already exists.' });
      return;
    }
    if (
      parsedUsername.username &&
      (db.findAccountByUsername(parsedUsername.username) ||
        db.findAccountByIdentifierOrEmail(parsedUsername.username))
    ) {
      res.status(409).json({ error: 'This username is already taken. Please choose another.' });
      return;
    }

    let salt = String(data?.passwordSalt ?? '');
    let hash = String(data?.passwordHash ?? '');
    if (!salt || !hash) {
      const fallbackPass = String(req.body?.password ?? '');
      if (fallbackPass.length < 10) {
        res.status(400).json({ error: 'Password must be at least 10 characters.' });
        return;
      }
      const hashed = await hashSecret(fallbackPass);
      salt = hashed.salt;
      hash = hashed.hash;
    }

    const rememberMe =
      req.body?.rememberMe !== undefined || req.body?.keepSignedIn !== undefined
        ? parseRememberMe(req.body)
        : data?.rememberMe !== false;
    const ttlDays = rememberMe ? 30 : 1;

    const nowIso = new Date().toISOString();
    const account: StoredAccount = {
      id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      identifier,
      username: parsedUsername.username,
      phone: identifier.includes('@') ? undefined : identifier,
      email,
      emailVerified: true,
      role: isOwner ? 'owner' : 'customer',
      assignedBranch: 'All',
      lastLoginAt: nowIso,
      lastSeenAt: nowIso,
      active: true,
      salt,
      passwordHash: hash,
      createdAt: nowIso,
    };
    db.upsertAccount(account);
    const token = db.createSession(account.id, ttlDays, summarizeDeviceLabel(req));
    setSessionCookie(req, res, token, rememberMe);
    res.status(201).json({ token, user: toPublicUser(account) });
  });

  // Free Telegram OTP Sign-Up, Account Linking & Password Reset via @Belikastore_bot
  app.post('/api/auth/telegram/start', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`tg-auth-start:${ip}`, 12, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many Telegram verification requests. Please wait 15 minutes.' });
      return;
    }
    const rawPurpose = String(req.body?.purpose ?? 'register').trim().toLowerCase();
    const purpose: 'register' | 'link' | 'reset-password' =
      rawPurpose === 'link'
        ? 'link'
        : rawPurpose === 'reset-password' || rawPurpose === 'reset'
          ? 'reset-password'
          : 'register';

    const challengeId = crypto.randomBytes(16).toString('hex');
    const initialPlaceholderCode = crypto.randomInt(100000, 1000000).toString();

    if (purpose === 'link') {
      const caller = getAuthAccount(req);
      if (!caller) {
        res.status(401).json({ error: 'Sign in first before linking your Telegram account.' });
        return;
      }
      db.saveTelegramAuthSession({
        token: challengeId,
        purpose: 'link',
        code: initialPlaceholderCode,
        payload: { accountId: caller.id },
      });
      res.json({
        ok: true,
        challengeId,
        purpose: 'link',
        botUsername: BELIKA_TELEGRAM_BOT_USERNAME,
        botUrl: `${BELIKA_TELEGRAM_BOT_URL}?start=link_${challengeId}`,
        directSent: false,
        expiresInSec: 600,
      });
      return;
    }

    if (purpose === 'reset-password') {
      const rawIdent = String(
        req.body?.identifier ?? req.body?.username ?? req.body?.phone ?? req.body?.email ?? '',
      ).trim();
      const account = rawIdent
        ? db.findAccountByIdentifierOrEmail(rawIdent) ||
          db.findAccountByTelegramUsername(rawIdent)
        : null;

      db.saveTelegramAuthSession({
        token: challengeId,
        purpose: 'reset-password',
        code: initialPlaceholderCode,
        payload: account ? { accountId: account.id } : {},
      });

      let directSent = false;
      if (account?.telegramChatId) {
        const otpCode = String(crypto.randomInt(100000, 1000000));
        db.attachTelegramUserToAuthSession(challengeId, {
          chatId: account.telegramChatId,
          telegramUsername: account.telegramUsername,
          telegramName: account.name,
          code: otpCode,
        });
        const sendRes = await telegramApiCall('sendMessage', {
          chat_id: account.telegramChatId,
          parse_mode: 'HTML',
          text: [
            `<b>🔐 Belika Boutique · Password Reset Code</b>`,
            ``,
            `Use this 6-digit code to reset your Belika Store password:`,
            ``,
            `<code>${otpCode}</code>`,
            ``,
            `<i>Expires in 10 minutes. Ignore if you did not request a reset.</i>`,
          ].join('\n'),
        });
        directSent = sendRes.ok;
      }

      res.json({
        ok: true,
        challengeId,
        purpose: 'reset-password',
        botUsername: BELIKA_TELEGRAM_BOT_USERNAME,
        botUrl: `${BELIKA_TELEGRAM_BOT_URL}?start=reset_${challengeId}`,
        directSent,
        expiresInSec: 600,
      });
      return;
    }

    // purpose === 'register'
    const name = String(req.body?.name ?? '').trim().slice(0, 80);
    if (!name) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }
    const rawPassword = String(req.body?.password ?? '');
    if (rawPassword.length < 10) {
      res.status(400).json({ error: 'Password must be at least 10 characters.' });
      return;
    }
    const parsedUsername = parseOptionalUsername(req.body?.username);
    if (!parsedUsername.ok) {
      res.status(400).json({ error: parsedUsername.error });
      return;
    }
    if (
      parsedUsername.username &&
      (db.findAccountByUsername(parsedUsername.username) ||
        db.findAccountByIdentifierOrEmail(parsedUsername.username))
    ) {
      res.status(409).json({ error: 'This username is already taken. Please choose another.' });
      return;
    }
    const rawPhone = String(req.body?.phone ?? '').trim().slice(0, 32);
    if (rawPhone && db.findAccountByIdentifierOrEmail(rawPhone)) {
      res.status(409).json({ error: 'An account with this phone number already exists. Please sign in.' });
      return;
    }
    const rawEmail = String(req.body?.email ?? '').trim().toLowerCase().slice(0, 120);
    if (rawEmail) {
      if (!rawEmail.includes('@')) {
        res.status(400).json({ error: 'Enter a valid email address or leave email blank.' });
        return;
      }
      if (db.findAccountByIdentifierOrEmail(rawEmail)) {
        res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
        return;
      }
    }

    const wantsOwner = Boolean(req.body?.isOwner);
    const adminPasscode = getAdminPasscode();
    if (wantsOwner) {
      if (!adminPasscode) {
        res.status(403).json({ error: 'Admin setup passcode is not configured on this server.' });
        return;
      }
      const provided = String(req.body?.passcode ?? req.body?.ownerPin ?? '').trim();
      if (!verifyPasscodeMatch(provided, adminPasscode)) {
        res.status(403).json({ error: 'Valid admin setup passcode is required to register as Owner Admin.' });
        return;
      }
    }

    const rememberMe = parseRememberMe(req.body);
    const { salt, hash } = await hashSecret(rawPassword);

    db.saveTelegramAuthSession({
      token: challengeId,
      purpose: 'register',
      code: initialPlaceholderCode,
      payload: {
        name,
        username: parsedUsername.username,
        phone: rawPhone || undefined,
        email: rawEmail || undefined,
        rememberMe,
        passwordSalt: salt,
        passwordHash: hash,
        isOwner: wantsOwner,
      },
    });

    res.json({
      ok: true,
      challengeId,
      purpose: 'register',
      botUsername: BELIKA_TELEGRAM_BOT_USERNAME,
      botUrl: `${BELIKA_TELEGRAM_BOT_URL}?start=reg_${challengeId}`,
      directSent: false,
      expiresInSec: 600,
    });
  });

  app.get('/api/auth/telegram/status/:challengeId', (req, res) => {
    const sess = db.getTelegramAuthSession(req.params.challengeId);
    if (!sess) {
      res.status(404).json({ error: 'Verification link expired or not found.' });
      return;
    }
    res.json({
      ok: true,
      purpose: sess.purpose,
      status: sess.status,
      botStarted: Boolean(sess.chatId),
      telegramUsername: sess.telegramUsername,
      hasPhone: Boolean(sess.phone),
      expiresAt: sess.expiresAt,
    });
  });

  app.post('/api/auth/telegram/verify', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`tg-auth-verify:${ip}`, 15, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many Telegram verification attempts. Please wait 15 minutes.' });
      return;
    }
    const challengeId = String(req.body?.challengeId ?? '').trim();
    const code = String(req.body?.code ?? '').trim();
    if (!challengeId || !code) {
      res.status(400).json({ error: 'Verification challenge ID and 6-digit Telegram code are required.' });
      return;
    }

    const verified = db.verifyAndConsumeTelegramAuthSession(challengeId, code);
    if (!verified.ok) {
      res.status(400).json({ error: verified.error });
      return;
    }

    const chatId = String(verified.chatId ?? '').trim();
    const tgUsername = verified.telegramUsername
      ? normalizeUsername(verified.telegramUsername) || undefined
      : undefined;

    if (verified.purpose === 'link') {
      const accountId = String(verified.payload?.accountId ?? '');
      const account = accountId ? db.findAccountById(accountId) : null;
      if (!account) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      const existingOwner = chatId ? db.findAccountByTelegramChatId(chatId) : null;
      if (existingOwner && existingOwner.id !== account.id) {
        res.status(409).json({
          error: 'This Telegram account is already linked to a different Belika Store account.',
        });
        return;
      }
      account.telegramChatId = chatId || account.telegramChatId;
      account.telegramUsername = tgUsername || account.telegramUsername;
      if (!account.phone && verified.phone) {
        account.phone = verified.phone;
      }
      db.upsertAccount(account);
      res.json({ ok: true, user: toPublicUser(account) });
      return;
    }

    if (verified.purpose === 'reset-password') {
      const newPassword = String(req.body?.newPassword ?? '');
      if (newPassword.length < 10) {
        res.status(400).json({ error: 'New password must be at least 10 characters.' });
        return;
      }
      const payloadAccId = String(verified.payload?.accountId ?? '');
      const account =
        (payloadAccId ? db.findAccountById(payloadAccId) : null) ||
        (chatId ? db.findAccountByTelegramChatId(chatId) : null);
      if (!account) {
        res.status(404).json({
          error: 'No Belika Store account is linked to this Telegram account yet. Please sign up first.',
        });
        return;
      }
      if (!account.telegramChatId && chatId) {
        account.telegramChatId = chatId;
      }
      if (!account.telegramUsername && tgUsername) {
        account.telegramUsername = tgUsername;
      }
      const { salt, hash } = await hashSecret(newPassword);
      account.salt = salt;
      account.passwordHash = hash;
      account.mustChangePin = false;
      db.upsertAccount(account);
      db.deleteAllSessionsForAccount(account.id);
      db.clearAuthLockout(account.identifier);
      db.clearAuthLockout(`acct:${account.identifier}`);
      const rememberMe = parseRememberMe(req.body);
      const token = db.createSession(account.id, rememberMe ? 30 : 1, summarizeDeviceLabel(req));
      setSessionCookie(req, res, token, rememberMe);
      res.json({ ok: true, token, user: toPublicUser(account) });
      return;
    }

    // verified.purpose === 'register'
    const existingByTg = chatId ? db.findAccountByTelegramChatId(chatId) : null;
    if (existingByTg) {
      res.status(409).json({
        error: 'This Telegram account is already registered on Belika Store. Please sign in instead.',
      });
      return;
    }

    const data = verified.payload || {};
    const name = String(data.name ?? verified.telegramName ?? 'Belika Customer').trim() || 'Belika Customer';
    const payloadPhone = typeof data.phone === 'string' && data.phone.trim() ? data.phone.trim() : undefined;
    const finalPhone = payloadPhone || verified.phone;
    const payloadEmail = typeof data.email === 'string' && data.email.includes('@') ? data.email.trim().toLowerCase() : undefined;

    const requestedUsername = parseOptionalUsername(data.username);
    const chosenUsername = requestedUsername.ok ? requestedUsername.username : undefined;
    const baseTgUsername = !chosenUsername && tgUsername
      ? parseOptionalUsername(tgUsername)
      : { ok: true as const, username: undefined };
    const candidateUsername =
      chosenUsername ||
      (baseTgUsername.ok &&
      baseTgUsername.username &&
      !db.findAccountByUsername(baseTgUsername.username) &&
      !db.findAccountByIdentifierOrEmail(baseTgUsername.username)
        ? baseTgUsername.username
        : undefined);

    if (
      candidateUsername &&
      (db.findAccountByUsername(candidateUsername) ||
        db.findAccountByIdentifierOrEmail(candidateUsername))
    ) {
      res.status(409).json({ error: 'This username is already taken. Please sign in or choose another.' });
      return;
    }

    const identifier = normalizeIdentifier(
      finalPhone || payloadEmail || candidateUsername || `tg:${chatId}`,
    );
    if (db.findAccountByIdentifierOrEmail(identifier)) {
      res.status(409).json({ error: 'An account with this phone number, email, or username already exists.' });
      return;
    }

    const wantsOwner = Boolean(data.isOwner);
    const isOwner = wantsOwner && Boolean(getAdminPasscode()) && !db.hasActiveOwner();
    const salt = String(data.passwordSalt ?? '');
    const hash = String(data.passwordHash ?? '');
    if (!salt || !hash) {
      res.status(400).json({ error: 'Registration credentials expired. Please start again.' });
      return;
    }

    const rememberMe =
      req.body?.rememberMe !== undefined || req.body?.keepSignedIn !== undefined
        ? parseRememberMe(req.body)
        : data.rememberMe !== false;
    const ttlDays = rememberMe ? 30 : 1;
    const nowIso = new Date().toISOString();

    const account: StoredAccount = {
      id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      identifier,
      username: candidateUsername,
      phone: finalPhone,
      email: payloadEmail,
      emailVerified: Boolean(payloadEmail),
      telegramChatId: chatId || undefined,
      telegramUsername: tgUsername,
      role: isOwner ? 'owner' : 'customer',
      assignedBranch: 'All',
      lastLoginAt: nowIso,
      lastSeenAt: nowIso,
      active: true,
      salt,
      passwordHash: hash,
      createdAt: nowIso,
    };
    db.upsertAccount(account);
    const token = db.createSession(account.id, ttlDays, summarizeDeviceLabel(req));
    setSessionCookie(req, res, token, rememberMe);
    const pub = toPublicUser(account);
    res.status(201).json({ ok: true, token, user: pub, account: pub });
  });

  const handleAccountOtpRequest = async (req: express.Request, res: express.Response) => {
    const rawIdent = String(
      req.body?.identifier ?? req.body?.email ?? req.body?.phone ?? req.body?.username ?? '',
    ).trim();
    const ip = getClientIp(req);
    if (!checkRateLimit(`forgot:${ip}`, 6, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many verification code requests. Please wait 15 minutes.' });
      return;
    }
    const cleanIdent = normalizeIdentifier(rawIdent);
    if (!cleanIdent) {
      res.status(400).json({
        error: 'Enter your username, phone number (+251 / 09 / 07), or email address.',
      });
      return;
    }

    const neutralMessage =
      'If an account with a verified email or linked Telegram matches that login, a 6-digit verification code has been dispatched.';

    const account =
      db.findAccountByIdentifierOrEmail(rawIdent) ||
      db.findAccountByTelegramUsername(rawIdent);
    const targetEmail =
      account ? account.email || (account.identifier.includes('@') ? account.identifier : '') : '';
    const preferTelegram = String(req.body?.channel ?? '').trim().toLowerCase() === 'telegram';

    if (
      account?.telegramChatId &&
      (preferTelegram || !targetEmail || !hasFreeEmailProviderConfigured())
    ) {
      const code = crypto.randomInt(100000, 999999).toString();
      db.savePendingOtp(`tg:${account.telegramChatId}`, 'reset-password', code, {
        accountId: account.id,
      });
      const tgSend = await telegramApiCall('sendMessage', {
        chat_id: account.telegramChatId,
        parse_mode: 'HTML',
        text: [
          `<b>🔐 Belika Boutique · Password Reset Code</b>`,
          ``,
          `Use this 6-digit verification code to reset your Belika Store password:`,
          ``,
          `<code>${code}</code>`,
          ``,
          `<i>Expires in 10 minutes. Ignore if you did not request this.</i>`,
        ].join('\n'),
      });
      if (tgSend.ok) {
        res.json({
          ok: true,
          deliveryMethod: 'telegram',
          telegramSent: true,
          emailSent: false,
          demoMode: false,
          message: 'A 6-digit reset code was sent to your linked Telegram via @Belikastore_bot.',
        });
        return;
      }
    }

    if (!account || !targetEmail) {
      res.json({
        ok: true,
        emailSent: false,
        telegramSent: false,
        demoMode: allowDemoOtp(),
        message: neutralMessage,
      });
      return;
    }

    const code = crypto.randomInt(100000, 999999).toString();
    db.savePendingOtp(targetEmail, 'reset-password', code, { accountId: account.id });

    const emailRes = await sendFreeTransactionalEmail({
      to: targetEmail,
      subject: 'Belika Store Verification Code',
      html: buildOtpEmailHtml({ code, purpose: 'reset-password' }),
    });

    if (hasFreeEmailProviderConfigured() && !emailRes.sent && !allowDemoOtp()) {
      res.status(502).json({
        error:
          'Could not deliver the verification email right now. Please verify your email provider settings or reset using your Admin Setup Passcode.',
      });
      return;
    }

    const responseBody: Record<string, unknown> = {
      ok: true,
      deliveryMethod: 'email',
      emailSent: emailRes.sent,
      demoMode: allowDemoOtp(),
      message: neutralMessage,
    };
    if (!IS_PRODUCTION && allowDemoOtp() && !emailRes.sent) {
      responseBody.devCode = code;
      console.log(`[BELIKA RESET OTP (dev demo mode) for ${targetEmail}]: ${code}`);
    }
    res.json(responseBody);
  };

  app.post('/api/auth/forgot-password', handleAccountOtpRequest);

  app.post('/api/auth/otp/request', async (req, res) => {
    if (String(req.body?.purpose ?? '').trim().toLowerCase() === 'register') {
      await handleRegistrationSendOtp(req, res);
      return;
    }
    await handleAccountOtpRequest(req, res);
  });

  app.post('/api/auth/reset-password', async (req, res) => {
    const rawIdent = String(req.body?.identifier ?? req.body?.email ?? '').trim();
    const code = String(req.body?.code ?? '').trim();
    const newPassword = String(req.body?.newPassword ?? '');
    const ip = getClientIp(req);
    if (!checkRateLimit(`reset:${ip}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many reset attempts. Please wait a few minutes.' });
      return;
    }
    if (!rawIdent || !code || newPassword.length < 10) {
      res.status(400).json({ error: 'Login identifier, 6-digit code, and new password (10+ characters) are required.' });
      return;
    }
    const matchedAccount =
      db.findAccountByIdentifierOrEmail(rawIdent) ||
      db.findAccountByTelegramUsername(rawIdent);
    const otpEmailKey = matchedAccount
      ? matchedAccount.email ||
        (matchedAccount.identifier.includes('@') ? matchedAccount.identifier : rawIdent.toLowerCase())
      : rawIdent.toLowerCase();

    let otpResult = matchedAccount?.telegramChatId
      ? db.verifyAndConsumeOtp(`tg:${matchedAccount.telegramChatId}`, 'reset-password', code)
      : { ok: false as const, error: 'Not matched by Telegram key.' };
    if (!otpResult.ok) {
      otpResult = db.verifyAndConsumeOtp(otpEmailKey, 'reset-password', code);
    }
    if (!otpResult.ok) {
      res.status(400).json({ error: otpResult.error });
      return;
    }
    const account = matchedAccount ?? db.findAccountByIdentifierOrEmail(otpEmailKey);
    if (!account) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const { salt, hash } = await hashSecret(newPassword);
    account.salt = salt;
    account.passwordHash = hash;
    account.mustChangePin = false;
    db.upsertAccount(account);
    db.deleteAllSessionsForAccount(account.id);
    db.clearAuthLockout(account.identifier);
    db.clearAuthLockout(`acct:${account.identifier}`);
    if (account.username) {
      db.clearAuthLockout(account.username.toLowerCase());
      db.clearAuthLockout(`acct:${account.username.toLowerCase()}`);
    }
    if (account.email) {
      db.clearAuthLockout(account.email);
      db.clearAuthLockout(`acct:${account.email}`);
    }
    const rememberMe = parseRememberMe(req.body);
    const token = db.createSession(account.id, rememberMe ? 30 : 1, summarizeDeviceLabel(req));
    setSessionCookie(req, res, token, rememberMe);
    res.json({ ok: true, token, user: toPublicUser(account) });
  });

  const LOGIN_LOCKOUT_MAX_FAILURES = 5;
  const LOGIN_LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

  app.post('/api/auth/login', async (req, res) => {
    const rawIdentifier = String(
      req.body?.identifier ?? req.body?.username ?? req.body?.email ?? req.body?.phone ?? '',
    ).trim();
    const identifier = normalizeIdentifier(rawIdentifier);
    const password = String(req.body?.password ?? '');
    const ip = getClientIp(req);
    const ipLockKey = `ip:${ip}`;

    // Rate limits (per-IP overall and per-IP+account)
    if (
      !checkRateLimit(`login-ip:${ip}`, 30, LOGIN_LOCKOUT_WINDOW_MS) ||
      !checkRateLimit(`login:${ip}:${identifier || 'blank'}`, 15, LOGIN_LOCKOUT_WINDOW_MS)
    ) {
      res.setHeader('Retry-After', String(Math.ceil(LOGIN_LOCKOUT_WINDOW_MS / 1000)));
      res.status(429).json({
        error: 'Too many login requests. Please wait 15 minutes and try again.',
      });
      return;
    }
    if (!identifier || !password) {
      res.status(400).json({
        error: 'Username, phone (+251 / 09 / 07), or email and password/PIN are required.',
      });
      return;
    }

    // Check IP lockout first, then account lockout (supports username/phone/email aliases on same account)
    const ipLockout = db.getAuthLockout(ipLockKey);
    const account = db.findAccountByIdentifierOrEmail(rawIdentifier);
    const acctKeys = Array.from(
      new Set(
        [
          `acct:${identifier}`,
          account?.identifier ? `acct:${account.identifier}` : '',
          account?.username ? `acct:${account.username.toLowerCase()}` : '',
          account?.phone ? `acct:${normalizeIdentifier(account.phone)}` : '',
          account?.email ? `acct:${account.email.toLowerCase()}` : '',
        ].filter(Boolean),
      ),
    );
    let maxAcctRetryMs = 0;
    for (const k of acctKeys) {
      const state = db.getAuthLockout(k);
      if (state.locked && state.retryAfterMs > maxAcctRetryMs) {
        maxAcctRetryMs = state.retryAfterMs;
      }
    }
    // Also respect any pre-existing unprefixed lockout row
    const legacyLock = db.getAuthLockout(identifier);
    if (legacyLock.locked && legacyLock.retryAfterMs > maxAcctRetryMs) {
      maxAcctRetryMs = legacyLock.retryAfterMs;
    }

    if (maxAcctRetryMs > 0 || ipLockout.locked) {
      const retryMs = Math.max(maxAcctRetryMs, ipLockout.retryAfterMs);
      const waitMins = Math.max(1, Math.ceil(retryMs / 60000));
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil(retryMs / 1000))));
      res.status(429).json({
        error:
          maxAcctRetryMs >= ipLockout.retryAfterMs && maxAcctRetryMs > 0
            ? `Too many failed login attempts for this account. Blocked for 15 minutes — try again in ${waitMins} minute(s).`
            : `Too many failed login attempts from your IP address. Blocked for 15 minutes — try again in ${waitMins} minute(s).`,
      });
      return;
    }

    // Existing passwords/PINs of any length continue working until changed
    if (!account || !(await verifySecret(password, account.salt, account.passwordHash))) {
      let triggeredLock = false;
      for (const k of acctKeys) {
        const resAcct = db.recordAuthFailure(k, LOGIN_LOCKOUT_MAX_FAILURES, LOGIN_LOCKOUT_WINDOW_MS);
        if (resAcct.locked) triggeredLock = true;
      }
      const resIp = db.recordAuthFailure(ipLockKey, LOGIN_LOCKOUT_MAX_FAILURES, LOGIN_LOCKOUT_WINDOW_MS);
      if (resIp.locked) triggeredLock = true;

      if (triggeredLock) {
        res.setHeader('Retry-After', String(Math.ceil(LOGIN_LOCKOUT_WINDOW_MS / 1000)));
        res.status(429).json({
          error: 'Too many failed login attempts (5/5). Login is blocked for 15 minutes. Please try again later.',
        });
        return;
      }
      res.status(401).json({ error: 'Invalid login credentials.' });
      return;
    }
    if (!account.active) {
      res.status(403).json({ error: 'This account is currently deactivated. Contact store admin.' });
      return;
    }
    // Clear lockout counters on successful sign-in
    for (const k of acctKeys) db.clearAuthLockout(k);
    db.clearAuthLockout(identifier);
    if (account.identifier !== identifier) db.clearAuthLockout(account.identifier);
    if (account.username) db.clearAuthLockout(account.username.toLowerCase());
    if (account.email) db.clearAuthLockout(account.email);
    db.clearAuthLockout(ipLockKey);

    const rememberMe = parseRememberMe(req.body);
    const ttlDays = rememberMe ? 30 : 1;
    const loginAt = db.recordAccountLogin(account.id);
    account.lastLoginAt = loginAt;
    account.lastSeenAt = loginAt;
    const token = db.createSession(account.id, ttlDays, summarizeDeviceLabel(req));
    setSessionCookie(req, res, token, rememberMe);
    res.json({ token, user: toPublicUser(account), rememberMe });
  });

  // Staff first-login (or self-service) PIN change endpoint
  app.post('/api/auth/change-pin', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`change-pin:${ip}:${acc.id}`, 10, 15 * 60 * 1000)) {
      res.setHeader('Retry-After', '900');
      res.status(429).json({ error: 'Too many PIN change attempts. Please wait 15 minutes.' });
      return;
    }
    const currentPin = String(req.body?.currentPin ?? req.body?.currentPassword ?? '');
    const newPin = String(req.body?.newPin ?? req.body?.newPassword ?? '');
    const minLen = acc.role === 'merchant' ? 6 : 10;
    if (!currentPin) {
      res.status(400).json({ error: 'Current temporary PIN is required.' });
      return;
    }
    if (newPin.length < minLen) {
      res.status(400).json({
        error:
          acc.role === 'merchant'
            ? 'New PIN must be at least 6 characters.'
            : 'New password must be at least 10 characters.',
      });
      return;
    }
    if (newPin === currentPin) {
      res.status(400).json({ error: 'New PIN must be different from your current temporary PIN.' });
      return;
    }
    if (!(await verifySecret(currentPin, acc.salt, acc.passwordHash))) {
      res.status(403).json({ error: 'Current PIN is incorrect.' });
      return;
    }
    const { salt, hash } = await hashSecret(newPin);
    acc.salt = salt;
    acc.passwordHash = hash;
    acc.mustChangePin = false;
    db.upsertAccount(acc);
    if (acc.role === 'owner' || acc.role === 'merchant') {
      db.addWorkspaceAudit({
        actorId: acc.id,
        actorName: acc.name,
        actorRole: acc.role,
        department: acc.department ?? 'Operations',
        action: `Changed account PIN (${acc.name})`,
        targetId: acc.id,
      });
    }
    res.json({ ok: true, user: toPublicUser(acc) });
  });

  // Owner email verification (non-blocking: owner login always works even if unverified)
  app.post('/api/auth/owner-email/send-verification', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin access required.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`owner-verify-send:${ip}:${acc.id}`, 5, 15 * 60 * 1000)) {
      res.setHeader('Retry-After', '900');
      res.status(429).json({ error: 'Too many verification email requests. Please wait 15 minutes.' });
      return;
    }
    const requestedEmail =
      typeof req.body?.email === 'string' && req.body.email.trim()
        ? req.body.email.trim().toLowerCase()
        : '';
    const targetEmail =
      requestedEmail || (acc.email || (acc.identifier.includes('@') ? acc.identifier : '')).trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@') || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      res.status(400).json({ error: 'Please add a valid email address to your Owner profile first.' });
      return;
    }
    const collision = db.findAccountByIdentifierOrEmail(targetEmail);
    if (collision && collision.id !== acc.id) {
      res.status(409).json({ error: 'Another account already uses that email address.' });
      return;
    }
    if ((acc.email || '').toLowerCase() !== targetEmail) {
      acc.email = targetEmail;
      acc.emailVerified = false;
      db.upsertAccount(acc);
    }
    if (acc.emailVerified === true) {
      res.json({
        ok: true,
        alreadyVerified: true,
        email: targetEmail,
        user: toPublicUser(acc),
        message: 'Your Owner email address is already verified.',
      });
      return;
    }

    const code = crypto.randomInt(100000, 999999).toString();
    db.savePendingOtp(targetEmail, 'owner-verify-email', code, { accountId: acc.id, email: targetEmail }, 15 * 60 * 1000);

    const emailRes = await sendFreeTransactionalEmail({
      to: targetEmail,
      subject: 'Verify Your Belika Store Owner Email',
      html: buildOtpEmailHtml({ code, purpose: 'owner-verify-email' }),
    });

    const configured = hasFreeEmailProviderConfigured();
    if (configured && !emailRes.sent && !allowDemoOtp()) {
      res.status(502).json({
        error: 'Could not send the verification email right now. Please check your mailer configuration.',
      });
      return;
    }

    const body: Record<string, unknown> = {
      ok: true,
      email: targetEmail,
      emailSent: emailRes.sent,
      emailConfigured: configured,
      demoMode: allowDemoOtp(),
      message: emailRes.sent
        ? `Verification code sent to ${targetEmail}.`
        : 'Email mailer is not configured on this server yet (add GMAIL_SMTP_USER and GMAIL_SMTP_APP_PASSWORD). Login remains unrestricted.',
    };
    if (!IS_PRODUCTION && allowDemoOtp() && !emailRes.sent) {
      body.devCode = code;
      console.log(`[BELIKA OWNER EMAIL VERIFY OTP for ${targetEmail}]: ${code}`);
    }
    res.json(body);
  });

  app.post('/api/auth/owner-email/confirm', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin access required.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`owner-verify-confirm:${ip}:${acc.id}`, 10, 15 * 60 * 1000)) {
      res.setHeader('Retry-After', '900');
      res.status(429).json({ error: 'Too many verification attempts. Please wait 15 minutes.' });
      return;
    }
    const code = String(req.body?.code ?? '').trim();
    const targetEmail = (
      (typeof req.body?.email === 'string' && req.body.email.trim()) ||
      acc.email ||
      (acc.identifier.includes('@') ? acc.identifier : '')
    )
      .trim()
      .toLowerCase();
    if (!targetEmail || !code || code.length !== 6) {
      res.status(400).json({ error: 'Enter the 6-digit verification code sent to your email.' });
      return;
    }
    const otpResult = db.verifyAndConsumeOtp(targetEmail, 'owner-verify-email', code);
    if (!otpResult.ok) {
      res.status(400).json({ error: otpResult.error });
      return;
    }
    if (String(otpResult.payload?.accountId ?? '') !== acc.id) {
      res.status(403).json({ error: 'Verification code does not match this Owner account.' });
      return;
    }
    acc.email = targetEmail;
    acc.emailVerified = true;
    db.upsertAccount(acc);
    db.addWorkspaceAudit({
      actorId: acc.id,
      actorName: acc.name,
      actorRole: acc.role,
      department: acc.department ?? 'Operations',
      action: `Verified owner email (${targetEmail})`,
      targetId: acc.id,
    });
    res.json({ ok: true, user: toPublicUser(acc) });
  });

  app.get('/api/auth/me', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Not signed in.' });
      return;
    }
    res.json({
      user: toPublicUser(acc),
    });
  });

  const handleSelfProfileUpdate = async (req: express.Request, res: express.Response) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      acc.name = req.body.name.trim().slice(0, 80);
    }
    if (req.body?.username !== undefined) {
      const parsedUsername = parseOptionalUsername(req.body.username);
      if (!parsedUsername.ok) {
        res.status(400).json({ error: parsedUsername.error });
        return;
      }
      if (parsedUsername.username) {
        const collisionByUsername = db.findAccountByUsername(parsedUsername.username);
        const collisionByIdent = db.findAccountByIdentifierOrEmail(parsedUsername.username);
        if (
          (collisionByUsername && collisionByUsername.id !== acc.id) ||
          (collisionByIdent && collisionByIdent.id !== acc.id)
        ) {
          res.status(409).json({ error: 'This username is already taken. Please choose another.' });
          return;
        }
        acc.username = parsedUsername.username;
      } else {
        acc.username = undefined;
      }
    }
    if (typeof req.body?.email === 'string') {
      const nextEmail = req.body.email.trim().toLowerCase();
      if (nextEmail && !nextEmail.includes('@')) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }
      if (nextEmail) {
        const collision = db.findAccountByIdentifierOrEmail(nextEmail);
        if (collision && collision.id !== acc.id) {
          res.status(409).json({ error: 'Another account already uses that email.' });
          return;
        }
        if ((acc.email || '').toLowerCase() !== (nextEmail || '').toLowerCase()) {
          acc.emailVerified = false;
        }
        acc.email = nextEmail;
      }
    }
    if (typeof req.body?.phone === 'string') {
      const nextPhone = req.body.phone.trim().slice(0, 32);
      if (nextPhone) {
        const phoneCollision = db.findAccountByIdentifierOrEmail(nextPhone);
        if (phoneCollision && phoneCollision.id !== acc.id) {
          res.status(409).json({ error: 'Another account already uses that phone number.' });
          return;
        }
      }
      acc.phone = nextPhone || undefined;
    }
    if (typeof req.body?.jobTitle === 'string' && req.body.jobTitle.trim() && (acc.role === 'owner' || acc.role === 'merchant')) {
      acc.jobTitle = req.body.jobTitle.trim().slice(0, 80);
    }
    if (req.body?.avatarUrl !== undefined) {
      const safeAvatar = sanitizeAvatarUrl(req.body.avatarUrl);
      if (safeAvatar !== undefined) {
        acc.avatarUrl = safeAvatar || undefined;
      }
    }
    if (req.body?.preferences && typeof req.body.preferences === 'object' && !Array.isArray(req.body.preferences)) {
      const rawPrefs = req.body.preferences as Record<string, unknown>;
      const nextPrefs: UserPreferences = { ...(acc.preferences ?? {}) };
      if (rawPrefs.language === 'en' || rawPrefs.language === 'am') {
        nextPrefs.language = rawPrefs.language;
      }
      if (typeof rawPrefs.orderAlerts === 'boolean') {
        nextPrefs.orderAlerts = rawPrefs.orderAlerts;
      }
      if (typeof rawPrefs.promoAlerts === 'boolean') {
        nextPrefs.promoAlerts = rawPrefs.promoAlerts;
      }
      if (typeof rawPrefs.restockAlerts === 'boolean') {
        nextPrefs.restockAlerts = rawPrefs.restockAlerts;
      }
      acc.preferences = nextPrefs;
    }
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword) {
      const minLen = acc.role === 'merchant' ? 6 : 10;
      if (newPassword.length < minLen) {
        res.status(400).json({
          error:
            acc.role === 'merchant'
              ? 'New staff PIN must be at least 6 characters.'
              : 'New password must be at least 10 characters.',
        });
        return;
      }
      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      if (!currentPassword || !(await verifySecret(currentPassword, acc.salt, acc.passwordHash))) {
        res.status(403).json({ error: 'Current password is incorrect.' });
        return;
      }
      if (acc.mustChangePin && newPassword === currentPassword) {
        res.status(400).json({ error: 'New PIN must be different from your temporary PIN.' });
        return;
      }
      const { salt, hash } = await hashSecret(newPassword);
      acc.salt = salt;
      acc.passwordHash = hash;
      acc.mustChangePin = false;
    }
    db.upsertAccount(acc);
    if (acc.role === 'owner' || acc.role === 'merchant') {
      db.addWorkspaceAudit({
        actorId: acc.id,
        actorName: acc.name,
        actorRole: acc.role,
        department: acc.department ?? 'Operations',
        action: `Updated profile settings (${acc.name})`,
        targetId: acc.id,
      });
    }
    res.json({ ok: true, user: toPublicUser(acc) });
  };

  app.post('/api/profile', handleSelfProfileUpdate);
  app.patch('/api/profile', handleSelfProfileUpdate);

  // Active Sessions viewer & remote revocation (self-scoped, never exposes raw tokens/hashes)
  app.get('/api/auth/sessions', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to inspect active sessions.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    const rawToken = getRequestSessionToken(req);
    const sessions = db.listActiveSessionsForAccount(acc.id, rawToken);
    res.json({ sessions });
  });

  app.post('/api/auth/sessions/revoke-others', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`sess-revoke-others:${ip}:${acc.id}`, 20, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many session revocation requests. Please wait a few minutes.' });
      return;
    }
    const rawToken = getRequestSessionToken(req);
    const revokedCount = db.revokeOtherSessionsForAccount(acc.id, rawToken);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      revokedCount,
      sessions: db.listActiveSessionsForAccount(acc.id, rawToken),
    });
  });

  app.delete('/api/auth/sessions/:sessionId', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`sess-revoke:${ip}:${acc.id}`, 30, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many session revocation requests. Please wait a few minutes.' });
      return;
    }
    const sessionId = String(req.params.sessionId ?? '').trim().slice(0, 80);
    if (!sessionId || !/^sess-[a-f0-9]{8,32}$/i.test(sessionId)) {
      res.status(400).json({ error: 'Valid session ID is required.' });
      return;
    }
    const rawToken = getRequestSessionToken(req);
    const before = db.listActiveSessionsForAccount(acc.id, rawToken);
    const target = before.find((s) => s.id === sessionId);
    if (!target) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    const removed = db.revokeSessionByIdForAccount(acc.id, sessionId);
    if (!removed) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    if (target.isCurrent) {
      clearSessionCookie(req, res);
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      revokedCurrent: target.isCurrent,
      sessions: target.isCurrent ? [] : db.listActiveSessionsForAccount(acc.id, rawToken),
    });
  });


  const routeCtx: ServerRouteContext = {
    app,
    db,
    mediaStore,
    rootDir: __dirname,
    resolvedDbPath,
    VALID_PAYMENT_METHODS,
    DEFAULT_SERVER_BRANCHES,
    ALLOWED_IMAGE_MIME,
    MAX_BASE64_LENGTH,
    checkRateLimit,
    getClientIp,
    normalizeIdentifier,
    normalizePhoneDigits,
    hashSecret,
    normalizeStaffDepartment,
    sanitizePermissionsPatch,
    requireStaffPermission,
    requireAnyStaffPermission,
    toPublicUser,
    computePromoUsageCounts,
    sanitizeReturnProofImage,
    sanitizeAvatarUrl,
    sanitizeHttpUrl,
    sanitizeOptionalHttpUrl,
    getAuthAccount,
    normalizeApprovalStatus,
    getCatalogForServer,
    ensureCatalogFreshFromCloud,
    saveProductsAndSyncCloud,
    buildItemSummaryFromProduct,
    resolveOrderDepartments,
    accountOwnsOrManagesOrder,
    merchantCanAccessOrder,
    merchantCanAccessProduct,
    merchantCanAccessSupport,
    parsePagination,
    buildPaginationMeta,
    isSafeProductImageRef,
    getUsableMapsApiKey,
    parseImagePayload,
    normalizeColors,
    sendCachedPublicJson,
  };

  registerCustomerAccountRoutes(routeCtx);

  app.post('/api/auth/push-token', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const token = String(req.body?.expoPushToken ?? '').trim();
    if (!token.startsWith('ExponentPushToken[')) {
      res.status(400).json({ error: 'Valid Expo push token is required.' });
      return;
    }
    db.updateAccountPushToken(acc.id, token);
    res.json({ ok: true });
  });

  app.post('/api/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      db.deleteSession(authHeader.slice(7).trim());
    }
    const cookieToken = parseCookies(req)[SESSION_COOKIE_NAME];
    if (cookieToken) {
      db.deleteSession(cookieToken);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/notifications', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Sign in to view notifications.' });
      return;
    }
    const notifications = db.getNotificationsForAccount(acc);
    const unreadCount = notifications.filter((n) => !n.isRead).length;
    res.json({ notifications, unreadCount });
  });

  app.post('/api/notifications/read', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const notificationId =
      typeof req.body?.id === 'string' && req.body.id.trim() ? req.body.id.trim() : undefined;
    db.markNotificationsRead(acc, notificationId);
    res.json({ ok: true });
  });


  registerStaffWorkspaceRoutes(routeCtx);

  app.put('/api/admin/branches', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin access required to edit branch info.' });
      return;
    }
    const incoming = req.body?.branches;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: 'Invalid branches payload.' });
      return;
    }
    const nextBranches: Record<string, Record<string, unknown>> = { ...db.getBranches() };
    for (const key of ['Women', 'Men', 'Kids'] as const) {
      const src = incoming[key];
      const base = nextBranches[key] || DEFAULT_SERVER_BRANCHES[key];
      if (!src || typeof src !== 'object') continue;
      const baseBankAccounts =
        base.bankAccounts && typeof base.bankAccounts === 'object'
          ? (base.bankAccounts as Record<string, string>)
          : { ...DEFAULT_BANK_ACCOUNTS };
      const incomingBanks =
        src.bankAccounts && typeof src.bankAccounts === 'object'
          ? (src.bankAccounts as Record<string, unknown>)
          : {};
      const nextBankAccounts: Record<string, string> = {};
      for (const bankKey of Object.keys(DEFAULT_BANK_ACCOUNTS)) {
        const rawVal = incomingBanks[bankKey];
        if (rawVal !== undefined) {
          nextBankAccounts[bankKey] = String(rawVal ?? '').trim().slice(0, 60);
        } else if (bankKey === 'cbe' && src.cbeAccount !== undefined) {
          nextBankAccounts[bankKey] = String(src.cbeAccount ?? '').trim().slice(0, 60);
        } else {
          nextBankAccounts[bankKey] = String(baseBankAccounts[bankKey] ?? '').trim().slice(0, 60);
        }
      }
      const nextCbe =
        src.cbeAccount !== undefined && incomingBanks.cbe === undefined
          ? String(src.cbeAccount ?? '').trim().slice(0, 60)
          : nextBankAccounts.cbe;
      nextBankAccounts.cbe = nextCbe;

      const basePaymentLogos =
        base.paymentLogos && typeof base.paymentLogos === 'object'
          ? (base.paymentLogos as Record<string, string>)
          : {};
      const incomingPaymentLogos =
        src.paymentLogos && typeof src.paymentLogos === 'object'
          ? (src.paymentLogos as Record<string, unknown>)
          : null;
      const nextPaymentLogos: Record<string, string> = {};
      for (const [k, v] of Object.entries(basePaymentLogos)) {
        if (VALID_PAYMENT_METHODS.has(k) && typeof v === 'string' && v.trim()) {
          nextPaymentLogos[k] = v;
        }
      }
      if (incomingPaymentLogos) {
        for (const [k, rawLogo] of Object.entries(incomingPaymentLogos)) {
          if (!VALID_PAYMENT_METHODS.has(k)) continue;
          const strVal = typeof rawLogo === 'string' ? rawLogo.trim() : '';
          if (!strVal) {
            delete nextPaymentLogos[k];
          } else if (
            strVal.startsWith('data:image/') &&
            strVal.length <= 240_000
          ) {
            nextPaymentLogos[k] = strVal;
          } else {
            const safeUrl = sanitizeOptionalHttpUrl(strVal, '');
            if (safeUrl) {
              nextPaymentLogos[k] = safeUrl;
            }
          }
        }
      }

      const sanitizeProductIdList = (rawList: unknown, fallbackList: unknown, max = 6): string[] => {
        if (!Array.isArray(rawList)) {
          return Array.isArray(fallbackList)
            ? fallbackList.map((item) => String(item ?? '').trim().slice(0, 80)).filter(Boolean).slice(0, max)
            : [];
        }
        return Array.from(
          new Set(rawList.map((item) => String(item ?? '').trim().slice(0, 80)).filter(Boolean)),
        ).slice(0, max);
      };

      const rawStoreLocations =
        src.storeLocations !== undefined
          ? src.storeLocations
          : base.storeLocations !== undefined
            ? base.storeLocations
            : DEFAULT_SERVER_BRANCHES[key].storeLocations;
      const sanitizedStoreLocations = normalizeStoreLocations(rawStoreLocations).map((loc) => ({
        ...loc,
        name: loc.name.slice(0, 80),
        ...(loc.nameAm ? { nameAm: loc.nameAm.slice(0, 80) } : {}),
        buildingFloor: loc.buildingFloor.slice(0, 140),
        shopNumber: loc.shopNumber.slice(0, 60),
        cityArea: loc.cityArea.slice(0, 120),
        mapsUrl: loc.mapsUrl ? sanitizeOptionalHttpUrl(loc.mapsUrl, '') : '',
        phone: loc.phone.slice(0, 40),
      }));

      const basePaymentAccounts = sanitizePaymentAccountsMap(base.paymentAccounts);
      const incomingPaymentAccounts =
        src.paymentAccounts && typeof src.paymentAccounts === 'object'
          ? sanitizePaymentAccountsMap(src.paymentAccounts)
          : {};
      const nextPaymentAccounts: Partial<Record<PaymentMethod, string>> = {
        ...basePaymentAccounts,
        ...incomingPaymentAccounts,
      };
      const nextTelebirr =
        incomingPaymentAccounts.telebirr !== undefined
          ? incomingPaymentAccounts.telebirr
          : String(src.telebirrAccount ?? base.telebirrAccount ?? '').trim().slice(0, 60);
      nextPaymentAccounts.telebirr = nextTelebirr;
      for (const bankKey of Object.keys(DEFAULT_BANK_ACCOUNTS)) {
        const pmKey = bankKey as PaymentMethod;
        if (incomingPaymentAccounts[pmKey] !== undefined && incomingBanks[bankKey] === undefined) {
          nextBankAccounts[bankKey] = incomingPaymentAccounts[pmKey] ?? '';
        } else {
          nextPaymentAccounts[pmKey] = nextBankAccounts[bankKey] ?? '';
        }
      }
      const syncedCbe = nextBankAccounts.cbe ?? '';

      const nextPaymentAccountNames: Partial<Record<PaymentMethod, string>> = {
        ...sanitizePaymentAccountNamesMap(base.paymentAccountNames),
        ...(src.paymentAccountNames && typeof src.paymentAccountNames === 'object'
          ? sanitizePaymentAccountNamesMap(src.paymentAccountNames)
          : {}),
      };

      const candidateBranch: Record<string, unknown> = {
        ...base,
        title: String(src.title ?? base.title).trim().slice(0, 100),
        titleAm: String(src.titleAm ?? base.titleAm).trim().slice(0, 100),
        address: String(src.address ?? base.address).trim().slice(0, 220),
        addressAm: String(src.addressAm ?? base.addressAm).trim().slice(0, 220),
        landmark: String(src.landmark ?? base.landmark).trim().slice(0, 180),
        landmarkAm: String(src.landmarkAm ?? base.landmarkAm).trim().slice(0, 180),
        salesPhone: String(src.salesPhone ?? base.salesPhone).trim().slice(0, 40),
        supportPhone: '',
        telegramChannel: sanitizeOptionalHttpUrl(src.telegramChannel, String(base.telegramChannel)),
        telegramChannelId: (() => {
          if (src.telegramChannelId === undefined) {
            return String(base.telegramChannelId ?? DEFAULT_SERVER_BRANCHES[key]?.telegramChannelId ?? '').trim();
          }
          const rawId = String(src.telegramChannelId ?? '').trim();
          if (!rawId) return '';
          return /^-?\d{5,22}$/.test(rawId) ? rawId : String(base.telegramChannelId ?? '').trim();
        })(),
        telegramSupport: sanitizeOptionalHttpUrl(src.telegramSupport, String(base.telegramSupport)),
        tiktokUrl: sanitizeOptionalHttpUrl(src.tiktokUrl, String(base.tiktokUrl ?? '')),
        mapsUrl: sanitizeHttpUrl(src.mapsUrl, String(base.mapsUrl)),
        hours: String(src.hours ?? base.hours).trim().slice(0, 100),
        hoursAm: String(src.hoursAm ?? base.hoursAm).trim().slice(0, 100),
        telebirrAccount: nextTelebirr,
        cbeAccount: syncedCbe,
        bankAccounts: nextBankAccounts,
        paymentAccounts: nextPaymentAccounts,
        paymentAccountNames: nextPaymentAccountNames,
        paymentLogos: nextPaymentLogos,
        heroFeaturedProductId:
          src.heroFeaturedProductId !== undefined
            ? String(src.heroFeaturedProductId ?? '').trim().slice(0, 80)
            : String(base.heroFeaturedProductId ?? '').trim().slice(0, 80),
        heroTrendingIds: sanitizeProductIdList(src.heroTrendingIds, base.heroTrendingIds, 6),
        heroPairingIds: sanitizeProductIdList(src.heroPairingIds, base.heroPairingIds, 6),
        storefrontAnnouncement:
          src.storefrontAnnouncement !== undefined
            ? normalizeStorefrontAnnouncement(src.storefrontAnnouncement)
            : base.storefrontAnnouncement !== undefined
              ? normalizeStorefrontAnnouncement(base.storefrontAnnouncement)
              : normalizeStorefrontAnnouncement(undefined),
        heroPromoCards:
          src.heroPromoCards !== undefined
            ? normalizeHeroPromoCards(src.heroPromoCards)
            : base.heroPromoCards !== undefined
              ? normalizeHeroPromoCards(base.heroPromoCards)
              : normalizeHeroPromoCards(undefined),
        storeLocations: sanitizedStoreLocations,
        deliveryPricing: (() => {
          const rawDp = src.deliveryPricing;
          if (!rawDp || typeof rawDp !== 'object') return base.deliveryPricing;
          const dpObj = rawDp as Record<string, unknown>;
          const baseDp =
            base.deliveryPricing && typeof base.deliveryPricing === 'object'
              ? (base.deliveryPricing as Record<string, unknown>)
              : {};
          const parseEtb = (val: unknown, fallback: number): number => {
            const n = Number(val);
            if (!Number.isFinite(n) || n < 0) return fallback;
            return Math.min(1_000_000, Math.round(n));
          };
          const cleanAreaRates: Record<string, number> = {};
          if (dpObj.areaRates && typeof dpObj.areaRates === 'object') {
            for (const [areaKey, rawRate] of Object.entries(dpObj.areaRates as Record<string, unknown>).slice(0, 60)) {
              const cleanKey = String(areaKey).trim().slice(0, 60);
              const rateNum = Number(rawRate);
              if (cleanKey && Number.isFinite(rateNum) && rateNum >= 0) {
                cleanAreaRates[cleanKey] = Math.min(100_000, Math.round(rateNum));
              }
            }
          } else if (baseDp.areaRates && typeof baseDp.areaRates === 'object') {
            Object.assign(cleanAreaRates, baseDp.areaRates);
          }
          return {
            flatRate: parseEtb(dpObj.flatRate, Number(baseDp.flatRate ?? 150)),
            freeThreshold: parseEtb(dpObj.freeThreshold, Number(baseDp.freeThreshold ?? 5000)),
            areaRates: cleanAreaRates,
          };
        })(),
        coords:
          src.coords && Number.isFinite(Number(src.coords.lat)) && Number.isFinite(Number(src.coords.lng))
            ? { lat: Number(src.coords.lat), lng: Number(src.coords.lng) }
            : base.coords,
      };
      const mergedRawActive = {
        ...(base.paymentActive && typeof base.paymentActive === 'object'
          ? (base.paymentActive as Record<string, unknown>)
          : {}),
        ...(src.paymentActive && typeof src.paymentActive === 'object'
          ? (src.paymentActive as Record<string, unknown>)
          : {}),
      };
      candidateBranch.paymentActive = sanitizePaymentActiveMap(
        candidateBranch as Partial<BranchInfo>,
        mergedRawActive,
      );
      nextBranches[key] = candidateBranch;
    }
    db.saveBranches(nextBranches);
    res.json({ branches: nextBranches });
  });

  const telegramDeps: TelegramRuntimeDeps = {
    db,
    mediaStore,
    getCatalog: getCatalogForServer,
    saveCatalog: (products) => db.saveProducts(products),
  };

  app.post('/api/telegram/webhook', async (req, res) => {
    const secretHeader = req.header('x-telegram-bot-api-secret-token');
    if (!verifyTelegramWebhookSecret(secretHeader)) {
      res.status(401).json({ error: 'Invalid Telegram webhook secret.' });
      return;
    }
    try {
      const outcome = await processTelegramUpdate(req.body, telegramDeps);
      res.json({ ok: true, ...outcome });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to process Telegram update.',
      });
    }
  });

  app.get('/api/admin/telegram/status', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin access required.' });
      return;
    }
    const botConfigured = isTelegramBotConfigured();
    const staffChatId = getTelegramStaffChatId();
    let webhookInfo: {
      url?: string;
      pending_update_count?: number;
      last_error_message?: string;
      last_error_date?: number;
    } | undefined;
    let botInfo: { username?: string; first_name?: string } | undefined;
    if (botConfigured && req.query.live === '1') {
      const [meRes, whRes] = await Promise.all([
        telegramApiCall<{ username?: string; first_name?: string }>('getMe'),
        telegramApiCall<{
          url?: string;
          pending_update_count?: number;
          last_error_message?: string;
          last_error_date?: number;
        }>('getWebhookInfo'),
      ]);
      if (meRes.ok) botInfo = meRes.result;
      if (whRes.ok) webhookInfo = whRes.result;
    }
    const branches = db.getBranches();
    res.json({
      ok: true,
      botConfigured,
      botUsername: botInfo?.username || BELIKA_TELEGRAM_BOT_USERNAME,
      staffGroupConfigured: Boolean(staffChatId),
      staffChatId: staffChatId || undefined,
      updateOffset: db.getTelegramUpdateOffset(),
      webhookActive: Boolean(webhookInfo?.url),
      webhookUrl: webhookInfo?.url || '',
      pendingUpdates: webhookInfo?.pending_update_count ?? 0,
      lastErrorMessage: webhookInfo?.last_error_message || '',
      lastErrorDate: webhookInfo?.last_error_date
        ? new Date(webhookInfo.last_error_date * 1000).toISOString()
        : '',
      channels: {
        Women: {
          url: String(branches.Women?.telegramChannel || ''),
          channelId: String(branches.Women?.telegramChannelId || ''),
          supportUrl: String(branches.Women?.telegramSupport || ''),
        },
        Men: {
          url: String(branches.Men?.telegramChannel || ''),
          channelId: String(branches.Men?.telegramChannelId || ''),
          supportUrl: String(branches.Men?.telegramSupport || ''),
        },
        Kids: {
          url: String(branches.Kids?.telegramChannel || ''),
          channelId: String(branches.Kids?.telegramChannelId || ''),
          supportUrl: String(branches.Kids?.telegramSupport || ''),
        },
      },
    });
  });

  app.post('/api/admin/telegram/test', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin access required.' });
      return;
    }
    if (!isTelegramBotConfigured() || !getTelegramStaffChatId()) {
      res.status(400).json({ error: 'TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID must be configured in Secrets.' });
      return;
    }
    const sent = await sendFreeTelegramAlertWithResult({
      heading: '✅ Belika Store Telegram Ops Test',
      lines: [
        `Triggered by: ${acc.name}`,
        `Bot: @${BELIKA_TELEGRAM_BOT_USERNAME}`,
        `Staff Ops connected & ready for support tickets, payment receipts, and 3-channel sync.`,
      ],
    });
    if (!sent.ok) {
      res.status(502).json({ error: 'Failed to send test alert to Staff Ops group.' });
      return;
    }
    res.json({ ok: true, messageId: sent.messageId });
  });

  app.post('/api/admin/telegram/sync-now', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['approve_products', 'adjust_stock'])) {
      res.status(403).json({ error: 'Product approval or stock permission required.' });
      return;
    }
    const result = await pollTelegramUpdatesOnce(telegramDeps, 0);
    if (!result.ok) {
      res.status(result.conflict ? 409 : 502).json({
        error: result.conflict
          ? 'Webhook mode is active; incoming updates arrive automatically.'
          : result.error || 'Failed to poll Telegram updates.',
      });
      return;
    }
    res.json({
      ok: true,
      processed: result.processed,
      draftsCreated: result.draftsCreated ?? 0,
      photosImported: result.photosImported ?? 0,
    });
  });

  app.post('/api/admin/telegram/setup-webhook', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin access required.' });
      return;
    }
    if (!isTelegramBotConfigured()) {
      res.status(400).json({ error: 'TELEGRAM_BOT_TOKEN is not configured.' });
      return;
    }
    const mode = String(req.body?.mode ?? 'webhook').trim().toLowerCase();
    if (mode === 'polling' || mode === 'delete') {
      const del = await telegramApiCall('deleteWebhook', { drop_pending_updates: false });
      if (!del.ok) {
        res.status(502).json({ error: del.description || 'Failed to delete webhook.' });
        return;
      }
      res.json({ ok: true, mode: 'polling' });
      return;
    }
    const forwardedHost = String(req.header('x-forwarded-host') || '').split(',')[0].trim();
    const host = forwardedHost || req.get('host') || '';
    const basePublicUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
    const defaultUrl = basePublicUrl ? `${basePublicUrl}/api/telegram/webhook` : host ? `https://${host}/api/telegram/webhook` : '';
    const webhookUrl = sanitizeHttpUrl(req.body?.webhookUrl, defaultUrl);
    if (!webhookUrl.startsWith('https://')) {
      res.status(400).json({ error: 'An HTTPS webhook URL is required for Telegram webhooks.' });
      return;
    }
    if (/^https:\/\/ais-dev-/i.test(webhookUrl)) {
      res.status(400).json({
        error:
          'Private dev preview URLs (ais-dev-*) require sign-in and return 302 to Telegram. Keep Polling mode in preview, or register your published public URL.',
      });
      return;
    }
    const setRes = await telegramApiCall('setWebhook', {
      url: webhookUrl,
      secret_token: getTelegramWebhookSecret(),
      allowed_updates: ['message', 'channel_post'],
    });
    if (!setRes.ok) {
      res.status(502).json({ error: setRes.description || 'Failed to register Telegram webhook.' });
      return;
    }
    res.json({ ok: true, mode: 'webhook', webhookUrl });
  });


  registerSupportWaitlistRoutes(routeCtx);
  registerCatalogRoutes(routeCtx);
  registerPosAndCatalogExtrasRoutes(routeCtx);

  // Order Persistence & Guest Tracking Endpoints
  app.get('/api/orders', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to view orders.' });
      return;
    }
    const { page, limit, offset } = parsePagination(req, 50, 200);
    if (acc.role === 'owner') {
      const { items, total } = db.getOrdersPage(limit, offset);
      res.json({
        orders: items,
        pagination: buildPaginationMeta(page, limit, total, items.length),
      });
      return;
    }
    if (acc.role === 'merchant') {
      if (!requireAnyStaffPermission(acc, ['manage_orders', 'verify_payments', 'reply_support'])) {
        res.status(403).json({ error: 'Order, payment, or support permission required to view store orders.' });
        return;
      }
      if (acc.assignedBranch === 'All') {
        const { items, total } = db.getOrdersPage(limit, offset);
        res.json({
          orders: items.map((ord) => sanitizeOrderForViewer(ord, acc)),
          pagination: buildPaginationMeta(page, limit, total, items.length),
        });
        return;
      }
      const branchProductIds = getCatalogForServer()
        .filter((p) => p.department === acc.assignedBranch)
        .map((p) => String(p.id));
      const { items, total } = db.getOrdersPageByBranch(branchProductIds, limit, offset);
      const paged = items.map((ord) => sanitizeOrderForViewer(ord, acc));
      res.json({
        orders: paged,
        pagination: buildPaginationMeta(page, limit, total, paged.length),
      });
      return;
    }
    const accPhone = normalizePhoneDigits(acc.phone || acc.identifier);
    const { items, total } = db.getOrdersPageByCustomer(acc.id, accPhone, limit, offset);
    res.json({
      orders: items,
      pagination: buildPaginationMeta(page, limit, total, items.length),
    });
  });

  app.post('/api/orders', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Please sign in to place an order.' });
      return;
    }
    const body = req.body as Partial<StoredOrder> | undefined;
    const customerName = String(body?.customerName ?? '').trim().slice(0, 120);
    const customerPhone = String(body?.customerPhone ?? '').trim().slice(0, 40);
    const rawItems = Array.isArray(body?.items) ? body.items : [];

    if (!customerName || !customerPhone || rawItems.length === 0) {
      res.status(400).json({ error: 'Customer contact and at least one item are required.' });
      return;
    }

    const idempotencyKeyRaw = String(req.headers['idempotency-key'] ?? body?.idempotencyKey ?? '').trim().slice(0, 80);
    if (idempotencyKeyRaw) {
      const existingByKey = db.getOrderByIdempotencyKey(acc.id, idempotencyKeyRaw);
      if (existingByKey) {
        res.json({ order: existingByKey, deduplicated: true });
        return;
      }
    }

    const catalog = getCatalogForServer();
    const sanitizedItems: StoredOrderItem[] = [];
    for (const line of rawItems.slice(0, 50)) {
      if (!line || typeof line !== 'object' || !line.productId) continue;
      const productId = String(line.productId).slice(0, 80);
      const prod = catalog.find((p) => p.id === productId);
      if (
        !prod ||
        !isProductPubliclyApproved({
          status: prod.status === 'draft' ? 'draft' : 'published',
          approvalStatus: normalizeApprovalStatus(prod.approvalStatus),
        })
      ) {
        res.status(400).json({ error: `Product "${productId}" is unavailable or awaiting Owner approval.` });
        return;
      }
      const qty = Math.max(1, Math.min(99, Math.floor(Number(line.quantity) || 1)));
      const variants = Array.isArray(prod.variants)
        ? (prod.variants as Array<{ id?: string; size?: string; color?: string; stock?: number }>)
        : [];
      const variantId = String(line.variantId ?? '').slice(0, 80);
      const matchedVariant = variants.find((v) => v.id === variantId);
      if (variants.length > 0 && (!matchedVariant || Number(matchedVariant.stock ?? 0) < qty)) {
        res.status(409).json({
          error: `Insufficient stock for ${String(prod.name ?? productId)} (${String(line.size ?? matchedVariant?.size ?? 'Standard')}).`,
        });
        return;
      }
      const authoritativePrice = Math.max(0, Number(prod.price) || 0);
      sanitizedItems.push({
        id: String(line.id ?? `line-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`).slice(0, 80),
        productId,
        productName: String(prod.name ?? line.productName ?? 'Item').slice(0, 160),
        variantId: matchedVariant?.id ?? variantId,
        size: String(matchedVariant?.size ?? line.size ?? 'Standard').slice(0, 40),
        color: String(matchedVariant?.color ?? line.color ?? 'Default').slice(0, 60),
        quantity: qty,
        unitPrice: authoritativePrice,
        customNote: line.customNote ? String(line.customNote).slice(0, 240) : undefined,
      });
    }

    if (sanitizedItems.length === 0) {
      res.status(400).json({ error: 'Order must contain at least one valid item.' });
      return;
    }

    const subtotal = sanitizedItems.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
    const requestedPromo = body?.promoCode ? String(body.promoCode).trim().toUpperCase().slice(0, 40) : undefined;
    let appliedPromoCode: string | undefined;
    let appliedPromoRecord: StoredPromo | undefined;
    let discountAmount = 0;
    if (requestedPromo) {
      const promo = db.getPromos().find((p) => p.active && p.code.toUpperCase() === requestedPromo);
      if (!promo) {
        res.status(400).json({ error: `Promo code "${requestedPromo}" is invalid or inactive.` });
        return;
      }
      if (isPromoExpired(promo)) {
        res.status(400).json({ error: `Promo code "${promo.code}" has expired.` });
        return;
      }
      if (promo.minSubtotal && subtotal < promo.minSubtotal) {
        res.status(400).json({
          error: `Promo code "${promo.code}" requires a minimum subtotal of ETB ${promo.minSubtotal.toLocaleString('en-US')}.`,
        });
        return;
      }
      appliedPromoCode = promo.code;
      appliedPromoRecord = promo;
      discountAmount =
        promo.type === 'percent'
          ? Math.round((subtotal * promo.value) / 100)
          : Math.min(subtotal, promo.value);
    }

    const rawOrderDept = (body as Record<string, unknown> | undefined)?.department;
    const checkoutDept: BranchDepartment =
      rawOrderDept === 'Men' || rawOrderDept === 'Kids' || rawOrderDept === 'Women'
        ? rawOrderDept
        : 'Women';
    const currentBranches = db.getBranches();
    const targetBranch = (currentBranches[checkoutDept] ??
      currentBranches.Women) as unknown as BranchInfo;

    const fulfillment: 'pickup' | 'delivery' = body?.fulfillment === 'pickup' ? 'pickup' : 'delivery';
    const deliveryCity = body?.deliveryCity ? String(body.deliveryCity).trim().slice(0, 80) : 'Addis Ababa';
    const deliverySubcity = body?.deliverySubcity ? String(body.deliverySubcity).trim().slice(0, 80) : undefined;
    const deliveryAddressForPricing = body?.deliveryAddress
      ? String(body.deliveryAddress).trim().slice(0, 220)
      : undefined;
    const deliveryDistanceKm =
      typeof body?.deliveryDistanceKm === 'number' && Number.isFinite(body.deliveryDistanceKm)
        ? body.deliveryDistanceKm
        : undefined;
    const discountedSubtotal = Math.max(0, subtotal - discountAmount);
    const estimatedDeliveryFee = calculateDeliveryFee({
      fulfillment,
      deliveryCity,
      deliverySubcity,
      deliveryAddress: deliveryAddressForPricing,
      deliveryDistanceKm,
      discountedSubtotal,
      branch: targetBranch,
    });

    const total = Math.max(0, discountedSubtotal + estimatedDeliveryFee);
    const paymentMethod =
      typeof body?.paymentMethod === 'string' && VALID_PAYMENT_METHODS.has(body.paymentMethod)
        ? body.paymentMethod
        : 'cod';
    if (
      !targetBranch ||
      !isPaymentMethodActive(targetBranch, paymentMethod as PaymentMethod)
    ) {
      res.status(400).json({
        error:
          'Selected payment method is currently inactive or missing an account number. Please choose an active payment method.',
      });
      return;
    }
    const paymentReference =
      paymentMethod !== 'cod' && body?.paymentReference
        ? String(body.paymentReference).trim().slice(0, 80)
        : undefined;

    if (paymentMethod !== 'cod' && paymentReference && paymentReference.length < 6) {
      res.status(400).json({ error: 'Transfer reference must be at least 6 characters.' });
      return;
    }

    const nowDate = new Date();
    const dateTag = nowDate.toISOString().slice(2, 10).replace(/-/g, '');
    const orderId = `BL-${dateTag}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const customerEmail = body?.customerEmail
      ? String(body.customerEmail).trim().slice(0, 120)
      : acc.email;

    const chapaKey = process.env.CHAPA_SECRET_KEY?.trim();
    if (paymentMethod === 'chapa' && !chapaKey) {
      res.status(400).json({ error: 'Chapa online checkout is not configured on this server yet.' });
      return;
    }

    let paymentStatus: PaymentVerificationStatus =
      paymentMethod === 'cod' ? 'cod' : 'pending_merchant_review';
    let paymentVerifiedAt: string | undefined;
    let paymentVerifiedBy: string | undefined;
    let gatewayTxId: string | undefined;

    if (paymentMethod === 'chapa' && chapaKey && paymentReference) {
      try {
        const resp = await fetch(
          `https://api.chapa.co/v1/transaction/verify/${encodeURIComponent(paymentReference)}`,
          {
            headers: { Authorization: `Bearer ${chapaKey}` },
            signal: AbortSignal.timeout(12_000),
          },
        );
        const payload = (await resp.json().catch(() => ({}))) as {
          status?: string;
          data?: { status?: string; amount?: number | string; tx_ref?: string };
        };
        const paidAmount = Number(payload?.data?.amount ?? 0);
        if (resp.ok && payload?.status === 'success' && payload?.data?.status === 'success' && paidAmount >= total) {
          paymentStatus = 'gateway_verified';
          paymentVerifiedAt = nowDate.toISOString();
          paymentVerifiedBy = 'Chapa Merchant API';
          gatewayTxId = payload.data.tx_ref || paymentReference;
        }
      } catch {
        // Keep pending_merchant_review if gateway verification could not complete synchronously
      }
    }

    let storedProofImageUrl: string | undefined;
    if (paymentMethod !== 'cod' && body?.paymentProofImage !== undefined && body?.paymentProofImage !== null) {
      if (typeof body.paymentProofImage !== 'string') {
        res.status(400).json({
          error: 'Invalid payment receipt format. Only JPEG, PNG, or WebP raster images are accepted.',
        });
        return;
      }
      const rawProof = body.paymentProofImage.trim();
      if (rawProof) {
        try {
          const stored = await mediaStore.storeReceiptDataUrl(rawProof);
          if (!stored.ok) {
            res.status(400).json({ error: stored.error });
            return;
          }
          storedProofImageUrl = stored.url;
        } catch {
          res.status(502).json({ error: 'Failed to store payment receipt image. Please try again.' });
          return;
        }
      }
    }

    const trackingToken = crypto.randomBytes(24).toString('hex');
    const created: StoredOrder = {
      id: orderId,
      userId: acc.id,
      idempotencyKey: idempotencyKeyRaw || undefined,
      trackingToken,
      customerName,
      customerPhone,
      customerEmail,
      fulfillment,
      deliveryProvider:
        fulfillment === 'pickup'
          ? 'pickup'
          : body?.deliveryProvider
            ? String(body.deliveryProvider).slice(0, 40)
            : 'mela',
      deliveryCity: fulfillment === 'delivery' ? deliveryCity : undefined,
      deliverySubcity: body?.deliverySubcity ? String(body.deliverySubcity).slice(0, 80) : undefined,
      paymentMethod,
      paymentReference,
      paymentProofImage: storedProofImageUrl,
      paymentStatus,
      paymentVerifiedAt,
      paymentVerifiedBy,
      promoCode: appliedPromoCode,
      discountAmount: discountAmount > 0 ? discountAmount : undefined,
      deliveryAddress: body?.deliveryAddress ? String(body.deliveryAddress).trim().slice(0, 220) : undefined,
      deliveryLandmark: body?.deliveryLandmark ? String(body.deliveryLandmark).trim().slice(0, 180) : undefined,
      deliveryCoords:
        body?.deliveryCoords &&
        typeof body.deliveryCoords.lat === 'number' &&
        typeof body.deliveryCoords.lng === 'number'
          ? { lat: body.deliveryCoords.lat, lng: body.deliveryCoords.lng }
          : undefined,
      deliveryZone: body?.deliveryZone ? String(body.deliveryZone).slice(0, 80) : undefined,
      deliveryDistanceKm:
        typeof body?.deliveryDistanceKm === 'number' && Number.isFinite(body.deliveryDistanceKm)
          ? body.deliveryDistanceKm
          : undefined,
      estimatedDeliveryFee: estimatedDeliveryFee > 0 ? estimatedDeliveryFee : undefined,
      items: sanitizedItems,
      subtotal,
      total,
      status: 'requested',
      createdAt: nowDate.toISOString(),
    };

    const firstLine = sanitizedItems[0];
    const firstProd = catalog.find((p) => p.id === firstLine.productId);
    const primarySummary = buildItemSummaryFromProduct(firstProd, {
      productName: firstLine.productName,
      color: firstLine.color,
      size: firstLine.size,
      quantity: firstLine.quantity,
      price: firstLine.unitPrice,
    });
    const involvedDepts = Array.from(resolveOrderDepartments(created, catalog));

    // 2-hour soft inventory reservation window prevents double-selling last units during manual bank review
    const txOutcome = db.runInTransaction(() => {
      const latestCatalog =
        db.getProducts() ?? (DEFAULT_SERVER_CATALOG as unknown as Array<Record<string, unknown>>);
      const existingOrdersSnapshot = db.getOrders(2000);
      if (appliedPromoRecord) {
        const promoKey = appliedPromoRecord.code.trim().toUpperCase();
        if (isPromoExpired(appliedPromoRecord, nowDate.getTime())) {
          return {
            ok: false as const,
            reason: 'promo' as const,
            error: `Promo code "${appliedPromoRecord.code}" has expired.`,
          };
        }
        if (appliedPromoRecord.assignedUserId && appliedPromoRecord.assignedUserId !== acc.id) {
          return {
            ok: false as const,
            reason: 'promo' as const,
            error: `Promo code "${appliedPromoRecord.code}" is a personal voucher assigned to another account.`,
          };
        }
        if (
          appliedPromoRecord.branch &&
          appliedPromoRecord.branch !== 'All' &&
          !involvedDepts.includes(appliedPromoRecord.branch)
        ) {
          return {
            ok: false as const,
            reason: 'promo' as const,
            error: `Promo code "${appliedPromoRecord.code}" is valid only for ${appliedPromoRecord.branch} branch items.`,
          };
        }
        const promoStats = db.getPromoUsageStats(
          promoKey,
          acc.id,
          customerPhone || acc.phone || acc.identifier,
          customerEmail || acc.email,
        );
        const totalPromoUses = promoStats.totalUses;
        const customerPromoUses = promoStats.customerUses;
        if (appliedPromoRecord.maxUses && totalPromoUses >= appliedPromoRecord.maxUses) {
          return {
            ok: false as const,
            reason: 'promo' as const,
            error: `Promo code "${appliedPromoRecord.code}" has reached its maximum redemption limit.`,
          };
        }
        if (
          appliedPromoRecord.perCustomerLimit &&
          customerPromoUses >= appliedPromoRecord.perCustomerLimit
        ) {
          return {
            ok: false as const,
            reason: 'promo' as const,
            error: `You have already reached the usage limit for promo code "${appliedPromoRecord.code}".`,
          };
        }
      }

      const reservedByVariant = db.getActiveSoftStockHolds(nowDate.getTime(), existingOrdersSnapshot);

      const requestedByVariant = new Map<string, number>();
      for (const line of sanitizedItems) {
        const vKey = `${line.productId}::${line.variantId}`;
        const cumulativeQty = (requestedByVariant.get(vKey) ?? 0) + line.quantity;
        requestedByVariant.set(vKey, cumulativeQty);
        const latestProd = latestCatalog.find((p) => p.id === line.productId);
        const latestVariants = Array.isArray(latestProd?.variants)
          ? (latestProd.variants as Array<{ id?: string; size?: string; stock?: number }>)
          : [];
        if (latestVariants.length === 0) continue;
        const matched = latestVariants.find((v) => v.id === line.variantId);
        const physicalStock = Number(matched?.stock ?? 0);
        const heldQty = reservedByVariant.get(vKey) ?? 0;
        const availableStock = Math.max(0, physicalStock - heldQty);
        if (!matched || availableStock < cumulativeQty) {
          return {
            ok: false as const,
            reason: 'stock' as const,
            error:
              heldQty > 0 && physicalStock >= cumulativeQty
                ? `${line.productName} (${line.size}) is temporarily reserved by a pending order (2-hour hold). Please check again shortly.`
                : `Insufficient stock for ${line.productName} (${line.size}).`,
          };
        }
      }

      if (paymentMethod !== 'cod' && paymentReference) {
        const refCheck = db.reserveOrUpdatePaymentVerification({
          paymentMethod,
          referenceNormalized: paymentReference,
          orderId: created.id,
          userId: acc.id,
          expectedAmount: created.total,
          status: paymentStatus === 'gateway_verified' ? 'gateway_verified' : 'pending_merchant_review',
          gatewayTxId,
          verifiedBy: paymentVerifiedBy,
        });
        if (!refCheck.ok) {
          return {
            ok: false as const,
            reason: 'duplicate_ref' as const,
            conflictOrderId: refCheck.conflictOrderId,
            conflictMethod: refCheck.conflictMethod,
          };
        }
      }
      db.upsertOrder(created);
      db.createNotification({
        userId: acc.id,
        contact: customerEmail || customerPhone,
        title: `Order ${created.id} Received`,
        titleAm: `ትዕዛዝ ${created.id} ደርሷል`,
        body: `We received your ETB ${created.total.toLocaleString('en-US')} order (${firstLine.productName}${sanitizedItems.length > 1 ? ` + ${sanitizedItems.length - 1} more` : ''}).`,
        bodyAm: `የETB ${created.total.toLocaleString('en-US')} ትዕዛዝዎ (${firstLine.productName}) ደርሷል፤ በቅርቡ ይረጋገጣል።`,
        kind: 'order',
        orderId: created.id,
        productId: firstLine.productId,
        variantId: firstLine.variantId,
        targetRole: 'customer',
        actionType: 'order',
        itemSummary: primarySummary,
      });

      const alertDepts: Department[] = involvedDepts.length > 0 ? involvedDepts : ['All'];
      const hasPaymentProof = paymentMethod !== 'cod';
      for (const dept of alertDepts) {
        const deptLine =
          sanitizedItems.find((line) => catalog.find((p) => p.id === line.productId)?.department === dept) || firstLine;
        const deptProd = catalog.find((p) => p.id === deptLine.productId);
        db.createNotification({
          title: hasPaymentProof
            ? `New Paid Order ${created.id} · ${deptLine.productName}`
            : `New Order ${created.id} · ${deptLine.productName}`,
          titleAm: hasPaymentProof
            ? `አዲስ ትዕዛዝ እና ክፍያ ${created.id} · ${deptLine.productName}`
            : `አዲስ ትዕዛዝ ${created.id} · ${deptLine.productName}`,
          body: `${created.customerName} (${created.customerPhone}) · ${deptLine.quantity}× ${deptLine.size} / ${deptLine.color} · ETB ${created.total.toLocaleString('en-US')}`,
          bodyAm: `${created.customerName} (${created.customerPhone}) · ${deptLine.quantity}× ${deptLine.size} / ${deptLine.color} · ETB ${created.total.toLocaleString('en-US')}`,
          kind: 'order',
          orderId: created.id,
          productId: deptLine.productId,
          variantId: deptLine.variantId,
          department: dept,
          targetRole: 'staff',
          actionType: hasPaymentProof ? 'payment' : 'order',
          itemSummary: buildItemSummaryFromProduct(deptProd, {
            productName: deptLine.productName,
            color: deptLine.color,
            size: deptLine.size,
            quantity: deptLine.quantity,
            price: deptLine.unitPrice,
          }),
        });
      }
      return { ok: true as const };
    });

    if (!txOutcome.ok) {
      if (txOutcome.reason === 'promo') {
        res.status(400).json({ error: txOutcome.error });
        return;
      }
      if (txOutcome.reason === 'stock') {
        res.status(409).json({ error: txOutcome.error });
        return;
      }
      res.status(409).json({
        error: `Duplicate payment reference: "${paymentReference}" was already submitted on order ${txOutcome.conflictOrderId}${txOutcome.conflictMethod ? ` (${txOutcome.conflictMethod.toUpperCase()})` : ''}.`,
      });
      return;
    }

    const escapeEmailHtml = (value: unknown): string =>
      String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    if (customerEmail && hasFreeEmailProviderConfigured()) {
      void sendFreeTransactionalEmail({
        to: customerEmail,
        subject: `Belika Store Order ${created.id} Received`,
        html: buildBoutiqueEmailHtml({
          heading: `Order ${escapeEmailHtml(created.id)} Received`,
          bodyHtml: `<p style="margin:0 0 12px;">Thank you, <strong>${escapeEmailHtml(created.customerName)}</strong>. We received your order and will confirm items shortly.</p><p style="margin:0;">Order Total: <strong style="color:#0B0B0A;">ETB ${created.total.toLocaleString('en-US')}</strong></p>`,
          footerNote: 'Track live order status anytime in the Belika Store portal.',
        }),
      }).catch(() => {});
    }

    if (hasFreeEmailProviderConfigured()) {
      const ownerRecipients = new Set<string>(db.getOwnerEmails());
      const envOwnerEmail = process.env.BELIKA_OWNER_EMAIL?.trim().toLowerCase();
      if (envOwnerEmail && envOwnerEmail.includes('@')) {
        ownerRecipients.add(envOwnerEmail);
      }
      if (ownerRecipients.size > 0) {
        const payLabel = formatPaymentMethodLabel(paymentMethod, 'en');
        const addressLine =
          created.fulfillment === 'pickup'
            ? 'In-store pickup'
            : [created.deliveryAddress, created.deliveryLandmark, created.deliverySubcity, created.deliveryCity]
                .filter(Boolean)
                .join(' · ') || 'Addis Ababa delivery';
        const itemsHtml = sanitizedItems
          .map(
            (line) =>
              `<li style="margin:4px 0;"><strong>${line.quantity}×</strong> ${escapeEmailHtml(line.productName)} (${escapeEmailHtml(line.color)} / ${escapeEmailHtml(line.size)}) — ETB ${(line.unitPrice * line.quantity).toLocaleString('en-US')}</li>`,
          )
          .join('');
        const ownerHtml = buildBoutiqueEmailHtml({
          heading: `New Order ${escapeEmailHtml(created.id)}`,
          bodyHtml: [
            `<p style="margin:0 0 10px;"><strong>Customer:</strong> ${escapeEmailHtml(created.customerName)} (${escapeEmailHtml(created.customerPhone)})</p>`,
            `<p style="margin:0 0 10px;"><strong>Fulfillment:</strong> ${escapeEmailHtml(addressLine)}</p>`,
            `<p style="margin:0 0 10px;"><strong>Payment:</strong> ${escapeEmailHtml(payLabel)}${created.paymentReference ? ` · Ref: <code>${escapeEmailHtml(created.paymentReference)}</code>` : ''}</p>`,
            `<ul style="margin:8px 0 12px;padding-left:18px;">${itemsHtml}</ul>`,
            `<p style="margin:0;font-size:15px;"><strong>Total: ETB ${created.total.toLocaleString('en-US')}</strong></p>`,
          ].join(''),
          footerNote: 'Open Belika Admin → Orders to review payment, print a delivery slip, or update status.',
        });
        for (const to of ownerRecipients) {
          void sendFreeTransactionalEmail({
            to,
            subject: `New Order ${created.id} — ETB ${created.total.toLocaleString('en-US')}`,
            html: ownerHtml,
          }).catch(() => {});
        }
      }
    }

    void sendFreeTelegramAlert({
      heading:
        paymentMethod !== 'cod'
          ? `New Paid Order ${created.id}`
          : `New Belika Order ${created.id}`,
      lines: [
        `Customer: ${created.customerName} (${created.customerPhone})`,
        `Items: ${sanitizedItems.map((l) => `${l.quantity}x ${l.productName} (${l.size}/${l.color})`).join(', ')}`,
        `Total: ETB ${created.total.toLocaleString('en-US')} · ${paymentMethod.toUpperCase()}`,
        created.deliveryCity ? `Delivery: ${created.deliverySubcity ? `${created.deliverySubcity}, ` : ''}${created.deliveryCity}` : `Fulfillment: ${created.fulfillment}`,
      ],
    });

    res.status(201).json({ order: created });
  });

  app.post('/api/payments/chapa/initialize', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Please sign in before launching Chapa checkout.' });
      return;
    }
    const chapaKey = process.env.CHAPA_SECRET_KEY?.trim();
    if (!chapaKey) {
      res.status(503).json({ error: 'Chapa online checkout is not configured on this server.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`chapa-init:${ip}:${acc.id}`, 15, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many Chapa checkout attempts. Please wait a few minutes.' });
      return;
    }

    const body = req.body || {};
    const requestedOrderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    if (!requestedOrderId) {
      res.status(400).json({ error: 'Valid orderId is required to initialize Chapa checkout.' });
      return;
    }
    const boundOrder = db.getOrderById(requestedOrderId);
    if (!boundOrder) {
      res.status(404).json({ error: 'Order not found for Chapa checkout.' });
      return;
    }
    if (boundOrder.userId !== acc.id) {
      res.status(403).json({ error: 'You cannot initialize payment for another customer order.' });
      return;
    }
    const eligibleChapaStatuses = new Set(['requested', 'confirmed', 'preparing', 'ready_for_pickup']);
    if (!eligibleChapaStatuses.has(boundOrder.status) || boundOrder.paymentStatus === 'gateway_verified') {
      res.status(409).json({ error: 'This order is not in an eligible unpaid state for Chapa checkout.' });
      return;
    }

    const clientAmount = Number(body.amount);
    const amount = Number(boundOrder.total);
    if (!Number.isInteger(amount) || amount < 1 || amount > 5_000_000) {
      res.status(400).json({ error: 'Valid integer order total amount (ETB) is required.' });
      return;
    }
    if (!Number.isInteger(clientAmount) || clientAmount < 1 || clientAmount !== amount) {
      res.status(400).json({ error: 'Checkout amount must be an exact integer matching the authoritative order total.' });
      return;
    }

    const fullName = String(body.customerName || acc.name || 'Belika Customer').trim().slice(0, 80);
    const nameParts = fullName.split(/\s+/).filter(Boolean);
    const firstName = nameParts[0] || 'Belika';
    const lastName = nameParts.slice(1).join(' ') || 'Shopper';
    const rawEmail = String(body.customerEmail || acc.email || '').trim().toLowerCase();
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : 'orders@belikastore.com';
    const phoneNumber = String(body.customerPhone || acc.phone || '').replace(/\s+/g, '').slice(0, 20);
    const txRef = `BL-CHAPA-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    try {
      const resp = await fetch('https://api.chapa.co/v1/transaction/initialize', {
        method: 'POST',
        signal: AbortSignal.timeout(12_000),
        headers: {
          Authorization: `Bearer ${chapaKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: String(Math.round(amount)),
          currency: 'ETB',
          email,
          first_name: firstName,
          last_name: lastName,
          ...(phoneNumber ? { phone_number: phoneNumber } : {}),
          tx_ref: txRef,
          customization: {
            title: 'Belika Store',
            description: 'Belika Boutique Order',
          },
        }),
      });

      const payload = (await resp.json().catch(() => ({}))) as {
        status?: string;
        message?: string | Record<string, unknown>;
        data?: { checkout_url?: string };
      };

      if (!resp.ok || payload?.status !== 'success' || !payload?.data?.checkout_url) {
        const msg =
          typeof payload?.message === 'string'
            ? payload.message
            : 'Chapa gateway declined initialization. Check your Chapa keys/currency settings.';
        res.status(502).json({ error: msg });
        return;
      }

      db.reserveOrUpdatePaymentVerification({
        paymentMethod: 'chapa',
        referenceNormalized: txRef,
        orderId: boundOrder.id,
        userId: acc.id,
        expectedAmount: Math.round(amount),
        status: 'pending_merchant_review',
      });

      res.json({
        checkoutUrl: payload.data.checkout_url,
        txRef,
      });
    } catch {
      res.status(502).json({ error: 'Could not reach Chapa initialization API right now.' });
    }
  });

  app.post('/api/payments/verify', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Please sign in before verifying a payment reference.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`pay-verify:${ip}:${acc.id}`, 35, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many payment verification checks. Please wait a few minutes.' });
      return;
    }

    const body = req.body || {};
    const paymentMethod = String(body.paymentMethod ?? 'telebirr').trim().toLowerCase();
    if (!isValidPaymentMethod(paymentMethod) || paymentMethod === 'cod') {
      res.status(400).json({
        verified: false,
        status: 'Invalid',
        error: 'Select a valid online or bank payment method to verify.',
      });
      return;
    }

    const requestedOrderId = typeof body.orderId === 'string' ? body.orderId.trim().slice(0, 60) : '';
    const linkedOrder = requestedOrderId ? db.getOrderById(requestedOrderId) : null;
    if (requestedOrderId && !linkedOrder) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (linkedOrder && !accountOwnsOrManagesOrder(acc, linkedOrder)) {
      res.status(403).json({ error: 'You do not have permission to verify payment for this order.' });
      return;
    }

    const reference = String(body.paymentReference || linkedOrder?.paymentReference || '').trim();
    const expectedAmount = linkedOrder ? linkedOrder.total : Number(body.expectedAmount || 0);

    if (!reference || reference.length < 6 || !/^[A-Za-z0-9\s\-_/.]+$/.test(reference)) {
      res.status(400).json({
        verified: false,
        status: 'Invalid',
        error: 'Enter a valid transfer reference number (6+ letters/digits, e.g. FT24...).',
      });
      return;
    }
    if (!Number.isFinite(expectedAmount) || expectedAmount <= 0) {
      res.status(400).json({
        verified: false,
        status: 'Invalid',
        error: 'Expected order total must be greater than ETB 0.',
      });
      return;
    }

    const existingRef = db.findDuplicatePaymentReference(reference, requestedOrderId);
    if (existingRef) {
      res.status(409).json({
        verified: false,
        status: 'Duplicate',
        error: `This transfer reference (${reference}) was already submitted on order ${existingRef.orderId} (${existingRef.paymentMethod.toUpperCase()}).`,
      });
      return;
    }

    const finalizeVerifiedOrder = (
      providerName: string,
      txId: string,
      paidAmount: number,
    ): { order: StoredOrder | null; error?: string } => {
      if (!linkedOrder) return { order: null };
      const catalogSnapshot = getCatalogForServer();
      const involvedDepts = Array.from(resolveOrderDepartments(linkedOrder, catalogSnapshot));
      const firstLine = linkedOrder.items[0];
      const firstProd = firstLine ? catalogSnapshot.find((p) => p.id === firstLine.productId) : undefined;
      const summary = buildItemSummaryFromProduct(firstProd, {
        productName: firstLine?.productName,
        color: firstLine?.color,
        size: firstLine?.size,
        quantity: firstLine?.quantity,
        price: firstLine?.unitPrice,
      });

      let refCheckOk = false;
      db.runInTransaction(() => {
        const refCheck = db.reserveOrUpdatePaymentVerification({
          paymentMethod,
          referenceNormalized: reference,
          orderId: linkedOrder.id,
          userId: linkedOrder.userId || acc.id,
          expectedAmount: linkedOrder.total,
          status: 'gateway_verified',
          gatewayTxId: txId,
          verifiedBy: providerName,
        });
        if (!refCheck.ok) {
          refCheckOk = false;
          return;
        }
        refCheckOk = true;

        linkedOrder.paymentMethod = paymentMethod;
        linkedOrder.paymentReference = reference;
        linkedOrder.paymentStatus = 'gateway_verified';
        linkedOrder.paymentVerifiedAt = new Date().toISOString();
        linkedOrder.paymentVerifiedBy = providerName;
        db.upsertOrder(linkedOrder);
        db.resolveManualVerificationTicketsByOrder(
          linkedOrder.id,
          'verified',
          providerName,
          `Automatically verified via ${providerName} (${txId}).`,
        );
        db.createNotification({
          userId: linkedOrder.userId,
          contact: linkedOrder.customerEmail || linkedOrder.customerPhone,
          title: `Payment Verified: ${linkedOrder.id}`,
          titleAm: `ክፍያ ተረጋግጧል፦ ${linkedOrder.id}`,
          body: `Your ETB ${paidAmount.toLocaleString('en-US')} payment via ${paymentMethod.toUpperCase()} was verified automatically.`,
          bodyAm: `ለትዕዛዝ ${linkedOrder.id} የከፈሉት ETB ${paidAmount.toLocaleString('en-US')} በራስ-ሰር ተረጋግጧል።`,
          kind: 'order',
          orderId: linkedOrder.id,
          productId: firstLine?.productId,
          variantId: firstLine?.variantId,
          targetRole: 'customer',
          actionType: 'payment',
          itemSummary: summary,
        });
        for (const dept of involvedDepts) {
          db.createNotification({
            title: `Payment Auto-Verified: ${linkedOrder.id}`,
            titleAm: `ክፍያ ተረጋግጧል፦ ${linkedOrder.id}`,
            body: `${providerName} verified ${linkedOrder.customerName}'s ETB ${paidAmount.toLocaleString('en-US')} transfer (${reference}).`,
            bodyAm: `${providerName} የ${linkedOrder.customerName}ን ክፍያ (${reference}) አረጋግጧል።`,
            kind: 'order',
            orderId: linkedOrder.id,
            productId: firstLine?.productId,
            variantId: firstLine?.variantId,
            department: dept,
            targetRole: 'staff',
            actionType: 'payment',
            itemSummary: summary,
          });
        }
      });
      if (!refCheckOk) {
        return { order: null, error: 'Payment reference conflict or already claimed by another order.' };
      }
      return { order: linkedOrder };
    };

    const chapaKey = process.env.CHAPA_SECRET_KEY?.trim();
    if (paymentMethod === 'chapa' && chapaKey) {
      try {
        const resp = await fetch(
          `https://api.chapa.co/v1/transaction/verify/${encodeURIComponent(reference)}`,
          {
            headers: { Authorization: `Bearer ${chapaKey}` },
            signal: AbortSignal.timeout(8000),
          },
        );
        const payload = (await resp.json().catch(() => ({}))) as {
          status?: string;
          message?: string;
          data?: { status?: string; amount?: number | string; tx_ref?: string };
        };
        const paidAmount = Number(payload?.data?.amount ?? 0);
        if (resp.ok && payload?.status === 'success' && payload?.data?.status === 'success') {
          if (paidAmount < expectedAmount) {
            res.status(200).json({
              verified: false,
              queuedForMerchantReview: false,
              referenceChecked: true,
              canManualVerify: false,
              provider: 'Chapa',
              status: 'Underpaid',
              verifiedAmount: paidAmount,
              expectedAmount,
              timestamp: new Date().toISOString(),
              message: `Paid amount (ETB ${paidAmount.toLocaleString('en-US')}) is less than required order total (ETB ${expectedAmount.toLocaleString('en-US')}). Payment rejected.`,
            });
            return;
          }
          const txId = payload.data.tx_ref || reference;
          const verifyResult = finalizeVerifiedOrder('Chapa Merchant API', txId, paidAmount);
          if (verifyResult.error) {
            res.status(409).json({
              verified: false,
              status: 'Conflict',
              error: verifyResult.error,
            });
            return;
          }
          const updatedOrder = verifyResult.order;
          res.json({
            verified: true,
            queuedForMerchantReview: false,
            status: 'Verified',
            provider: 'Chapa',
            gatewayTransactionId: txId,
            extractedAmount: paidAmount,
            verifiedAmount: paidAmount,
            timestamp: new Date().toISOString(),
            accountName: 'Belika Store Official Merchant',
            message: 'Verified live via Chapa Merchant API.',
            ...(updatedOrder ? { order: updatedOrder } : {}),
          });
          return;
        }
        res.status(200).json({
          verified: false,
          queuedForMerchantReview: true,
          referenceChecked: true,
          canManualVerify: true,
          provider: 'Chapa',
          status: 'PendingReview',
          verifiedAmount: expectedAmount,
          timestamp: new Date().toISOString(),
          message:
            payload?.message ||
            'Chapa has not confirmed this payment yet. Keep waiting or tap Manual Verify to escalate to department support.',
        });
        return;
      } catch {
        res.status(200).json({
          verified: false,
          queuedForMerchantReview: true,
          referenceChecked: true,
          canManualVerify: true,
          provider: 'Chapa',
          status: 'PendingReview',
          verifiedAmount: expectedAmount,
          timestamp: new Date().toISOString(),
          message:
            'Chapa check timed out. Tap Manual Verify to route your receipt to Belika department support.',
        });
        return;
      }
    }

    res.json({
      verified: false,
      queuedForMerchantReview: true,
      referenceChecked: true,
      canManualVerify: true,
      provider: 'Manual',
      status: 'PendingReview',
      verifiedAmount: expectedAmount,
      timestamp: new Date().toISOString(),
      accountName: 'Belika Store Official Merchant',
      message:
        'Reference is valid and waiting confirmation. Tap Manual Verify to escalate directly to your order department.',
    });
  });

  app.post('/api/payments/manual-verify', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Please sign in before escalating manual verification.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`manual-verify:${ip}:${acc.id}`, 12, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many manual verification requests. Please wait a few minutes.' });
      return;
    }

    const body = req.body || {};
    const requestedOrderId = typeof body.orderId === 'string' ? body.orderId.trim().slice(0, 60) : '';
    const linkedOrder = requestedOrderId ? db.getOrderById(requestedOrderId) : null;
    if (requestedOrderId && !linkedOrder) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (linkedOrder && !accountOwnsOrManagesOrder(acc, linkedOrder)) {
      res.status(403).json({ error: 'You do not have permission to verify this order.' });
      return;
    }

    const paymentMethodRaw = String(body.paymentMethod ?? linkedOrder?.paymentMethod ?? '').trim().toLowerCase();
    if (!isValidPaymentMethod(paymentMethodRaw) || paymentMethodRaw === 'cod') {
      res.status(400).json({ error: 'Select a valid bank, Telebirr, or Chapa method for manual verification.' });
      return;
    }
    const paymentMethod: PaymentMethod = paymentMethodRaw;

    const paymentReference = String(body.paymentReference || linkedOrder?.paymentReference || '').trim().slice(0, 80);
    if (!paymentReference || paymentReference.length < 6 || !/^[A-Za-z0-9\s\-_/.]+$/.test(paymentReference)) {
      res.status(400).json({ error: 'Enter a valid transfer reference number (6+ characters).' });
      return;
    }

    const orderAmount = Number(linkedOrder?.total ?? body.expectedAmount ?? body.orderAmount ?? 0);
    if (!Number.isFinite(orderAmount) || orderAmount <= 0) {
      res.status(400).json({ error: 'Valid order amount (ETB) is required for manual verification.' });
      return;
    }

    const existingRef = db.findDuplicatePaymentReference(paymentReference, linkedOrder?.id || '');
    if (existingRef) {
      res.status(409).json({
        error: `This transfer reference (${paymentReference}) was already submitted on order ${existingRef.orderId} (${existingRef.paymentMethod.toUpperCase()}).`,
      });
      return;
    }

    const catalog = getCatalogForServer();
    const deptSet = new Set<BranchDepartment>();
    if (linkedOrder) {
      for (const d of resolveOrderDepartments(linkedOrder, catalog)) {
        if (d === 'Men' || d === 'Women' || d === 'Kids') {
          deptSet.add(d);
        }
      }
    } else if (Array.isArray(body.items)) {
      for (const line of body.items.slice(0, 50)) {
        const pid = String((line as { productId?: unknown })?.productId ?? '').trim();
        const prod = catalog.find((p) => p.id === pid);
        const dept = prod?.department;
        if (dept === 'Men' || dept === 'Women' || dept === 'Kids') {
          deptSet.add(dept);
        }
      }
    }
    if (deptSet.size === 0 && (body.department === 'Men' || body.department === 'Women' || body.department === 'Kids')) {
      deptSet.add(body.department);
    }

    if (deptSet.size === 0) {
      res.status(400).json({
        error: 'Unable to determine store department (Women, Men, or Kids) for manual payment verification.',
      });
      return;
    }

    const targetDepts = Array.from(deptSet);
    let proofImage: string | undefined;
    if (body.paymentProofImage !== undefined && body.paymentProofImage !== null) {
      if (typeof body.paymentProofImage !== 'string') {
        res.status(400).json({
          error: 'Invalid payment receipt format. Only JPEG, PNG, or WebP raster images are accepted.',
        });
        return;
      }
      const rawProof = body.paymentProofImage.trim();
      if (rawProof) {
        if (linkedOrder?.paymentProofImage && rawProof === linkedOrder.paymentProofImage) {
          proofImage = rawProof;
        } else {
          try {
            const stored = await mediaStore.storeReceiptDataUrl(rawProof);
            if (!stored.ok) {
              res.status(400).json({ error: stored.error });
              return;
            }
            proofImage = stored.url;
          } catch {
            res.status(502).json({ error: 'Failed to store payment receipt image. Please try again.' });
            return;
          }
        }
      }
    }
    const customerName = String(linkedOrder?.customerName || body.customerName || acc.name || 'Customer').trim().slice(0, 80);
    const contact = String(
      linkedOrder?.customerEmail || linkedOrder?.customerPhone || body.contact || acc.email || acc.phone || acc.identifier,
    )
      .trim()
      .slice(0, 80);
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 280) : '';

    const createdTickets: StoredSupport[] = [];
    const manualTx = db.runInTransaction(() => {
      if (linkedOrder) {
        const refCheck = db.reserveOrUpdatePaymentVerification({
          paymentMethod,
          referenceNormalized: paymentReference,
          orderId: linkedOrder.id,
          userId: linkedOrder.userId || acc.id,
          expectedAmount: linkedOrder.total,
          status: 'pending_merchant_review',
        });
        if (!refCheck.ok) {
          return {
            ok: false as const,
            conflictOrderId: refCheck.conflictOrderId,
            conflictMethod: refCheck.conflictMethod,
          };
        }
        linkedOrder.paymentMethod = paymentMethod;
        linkedOrder.paymentReference = paymentReference;
        if (proofImage) linkedOrder.paymentProofImage = proofImage;
        linkedOrder.paymentStatus = 'pending_merchant_review';
        db.upsertOrder(linkedOrder);
      } else {
        const txDup = db.findDuplicatePaymentReference(paymentReference);
        if (txDup) {
          return {
            ok: false as const,
            conflictOrderId: txDup.orderId,
            conflictMethod: txDup.paymentMethod,
          };
        }
      }

      const summaryProdLine = linkedOrder?.items?.[0] ?? (Array.isArray(body.items) ? body.items[0] : undefined);
      const summaryProd = summaryProdLine
        ? catalog.find((p) => p.id === String((summaryProdLine as { productId?: unknown }).productId ?? ''))
        : undefined;
      const itemSummary = buildItemSummaryFromProduct(summaryProd, {
        productName: (summaryProdLine as { productName?: string } | undefined)?.productName,
        color: (summaryProdLine as { color?: string } | undefined)?.color,
        size: (summaryProdLine as { size?: string } | undefined)?.size,
        quantity: (summaryProdLine as { quantity?: number } | undefined)?.quantity,
        price: (summaryProdLine as { unitPrice?: number } | undefined)?.unitPrice,
      });

      const methodUpper = paymentMethod.toUpperCase();
      for (const dept of targetDepts) {
        const ticket: StoredSupport = {
          id: `sup-mv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          orderId: linkedOrder?.id,
          customerName,
          contact,
          department: dept,
          topic: 'Manual Payment Verification',
          message: [
            `Manual verify requested (${dept})`,
            linkedOrder ? `Order #${linkedOrder.id}` : 'Pre-checkout transfer',
            `Method: ${methodUpper}`,
            `Amount: ETB ${Math.round(orderAmount).toLocaleString('en-US')}`,
            `Ref: ${paymentReference}`,
            proofImage || linkedOrder?.paymentProofImage ? 'Receipt image attached' : '',
            note ? `Note: ${note}` : '',
          ]
            .filter(Boolean)
            .join(' · '),
          requestType: 'manual_verification',
          paymentMethod,
          paymentReference,
          orderAmount: Math.round(orderAmount),
          verificationStatus: 'pending',
          status: 'open',
          createdAt: new Date().toISOString(),
        };
        db.upsertSupport(ticket);
        createdTickets.push(ticket);

        db.createNotification({
          title: `Manual Verify (${dept}): ${linkedOrder ? linkedOrder.id : paymentReference}`,
          titleAm: `የክፍያ ማረጋገጫ (${dept})፦ ${linkedOrder ? linkedOrder.id : paymentReference}`,
          body: `${customerName} requested manual check · ${methodUpper} · ETB ${Math.round(orderAmount).toLocaleString('en-US')} · Ref ${paymentReference}`,
          bodyAm: `${customerName} በእጅ ማረጋገጫ ጠይቋል · ${methodUpper} · ETB ${Math.round(orderAmount).toLocaleString('en-US')} · Ref ${paymentReference}`,
          kind: 'support',
          orderId: linkedOrder?.id,
          productId: summaryProd ? String(summaryProd.id) : undefined,
          department: dept,
          targetRole: 'staff',
          actionType: 'payment',
          itemSummary,
        });
      }
      return { ok: true as const };
    });

    if (!manualTx.ok) {
      res.status(409).json({
        error: `This transfer reference (${paymentReference}) was already submitted on order ${manualTx.conflictOrderId} (${manualTx.conflictMethod.toUpperCase()}).`,
      });
      return;
    }

    const staffChatId = getTelegramStaffChatId();
    if (staffChatId && createdTickets.length > 0) {
      const primaryTicket = createdTickets[0];
      void sendFreeTelegramAlertWithResult({
        chatId: staffChatId,
        heading: `💳 Manual Payment Check (${targetDepts.join(', ')})`,
        lines: [
          `Customer: ${customerName} (${contact})`,
          ...(linkedOrder ? [`Order: ${linkedOrder.id}`] : ['Type: Pre-checkout transfer']),
          `Method: ${paymentMethod.toUpperCase()}`,
          `Amount: ETB ${Math.round(orderAmount).toLocaleString('en-US')}`,
          `Ref: ${paymentReference}`,
          ...(proofImage || linkedOrder?.paymentProofImage ? ['Receipt photo uploaded in Belika Admin'] : []),
          ...(note ? [`Note: ${note}`] : []),
          `Ticket: ${primaryTicket.id}`,
        ],
      }).then((tgRes) => {
        if (tgRes.ok && tgRes.messageId) {
          db.saveTelegramSupportLink({
            staffChatId,
            staffMessageId: tgRes.messageId,
            customerChatId: acc.telegramChatId || '',
            customerName,
            customerUsername: acc.telegramUsername,
            supportId: primaryTicket.id,
            department: targetDepts[0],
          });
        }
      });
    }

    res.status(201).json({
      ok: true,
      escalatedDepartments: targetDepts,
      supportTickets: createdTickets,
      ...(linkedOrder ? { order: linkedOrder } : {}),
    });
  });

  app.post('/api/payments/chapa/webhook', async (req, res) => {
    const webhookSecret = process.env.CHAPA_WEBHOOK_SECRET?.trim();
    const chapaKey = process.env.CHAPA_SECRET_KEY?.trim();
    if (!webhookSecret || !chapaKey) {
      res.status(503).json({ error: 'Chapa webhook is not configured on this server.' });
      return;
    }

    // Read both supported signature headers independently and reject conflicting values
    const headerPrimary = req.headers['chapa-signature'];
    const headerAlt = req.headers['x-chapa-signature'];
    if (Array.isArray(headerPrimary) || Array.isArray(headerAlt)) {
      res.status(401).json({ error: 'Multiple conflicting Chapa signature headers rejected.' });
      return;
    }
    const sigPrimary = String(headerPrimary ?? '').trim().toLowerCase();
    const sigAlt = String(headerAlt ?? '').trim().toLowerCase();
    if (sigPrimary && sigAlt && sigPrimary !== sigAlt) {
      res.status(401).json({ error: 'Conflicting Chapa signature headers rejected.' });
      return;
    }
    const signature = sigPrimary || sigAlt;

    // Strictly verify HMAC against the captured raw request body buffer
    const rawBuf = (req as express.Request & { rawBody?: Buffer }).rawBody;
    if (!rawBuf || rawBuf.length === 0) {
      res.status(400).json({ error: 'Missing raw request body for Chapa signature verification.' });
      return;
    }
    const expectedSig = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBuf)
      .digest('hex')
      .toLowerCase();

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length === 0 || sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(401).json({ error: 'Invalid Chapa webhook signature.' });
      return;
    }

    const txRef = String(req.body?.tx_ref || req.body?.trx_ref || '').trim();
    if (!txRef) {
      res.status(400).json({ error: 'Missing tx_ref in Chapa webhook payload.' });
      return;
    }

    const verif = db.findPaymentVerification('chapa', txRef);
    if (!verif) {
      res.status(200).json({ received: true, matched: false });
      return;
    }

    const existingOrder = db.getOrderById(verif.orderId);
    if (existingOrder && existingOrder.paymentStatus === 'gateway_verified') {
      res.status(200).json({
        received: true,
        matched: true,
        verified: true,
        alreadyVerified: true,
        orderId: verif.orderId,
      });
      return;
    }

    try {
      const verifyResp = await fetch(
        `https://api.chapa.co/v1/transaction/verify/${encodeURIComponent(txRef)}`,
        {
          headers: { Authorization: `Bearer ${chapaKey}` },
          signal: AbortSignal.timeout(12_000),
        },
      );
      const verifyPayload = (await verifyResp.json().catch(() => ({}))) as {
        status?: string;
        data?: { status?: string; amount?: number | string; currency?: string; tx_ref?: string };
      };
      const paidAmount = Number(verifyPayload?.data?.amount ?? NaN);
      const verifiedTxRef = String(verifyPayload?.data?.tx_ref ?? '').trim();
      const verifiedCurrency = verifyPayload?.data?.currency;
      const currencyValid = String(verifiedCurrency ?? '').trim().toUpperCase() === 'ETB';
      const refMatches = verifiedTxRef.length === 0 ? false : verifiedTxRef === txRef;
      const exactAmountMatches =
        Number.isFinite(paidAmount) && Math.abs(paidAmount - verif.expectedAmount) <= 0.01;

      if (
        !verifyResp.ok ||
        verifyPayload?.status !== 'success' ||
        verifyPayload?.data?.status !== 'success' ||
        !currencyValid ||
        !refMatches ||
        !exactAmountMatches
      ) {
        res.status(200).json({
          received: true,
          matched: true,
          verified: false,
          reason: !currencyValid
            ? 'currency_mismatch'
            : !refMatches
              ? 'tx_ref_mismatch'
              : !exactAmountMatches
                ? 'amount_mismatch'
                : 'gateway_not_confirmed',
        });
        return;
      }

      let stockConflict = false;
      const order = db.getOrderById(verif.orderId);
      if (order && order.paymentStatus !== 'gateway_verified') {
        const catalogSnapshot = getCatalogForServer();
        const firstLine = order.items[0];
        const firstProd = firstLine
          ? catalogSnapshot.find((p) => p.id === firstLine.productId)
          : undefined;
        const primarySummary = buildItemSummaryFromProduct(firstProd, {
          productName: firstLine?.productName,
          color: firstLine?.color,
          size: firstLine?.size,
          quantity: firstLine?.quantity,
          price: firstLine?.unitPrice,
        });
        const involvedDepts = Array.from(resolveOrderDepartments(order, catalogSnapshot));

        db.runInTransaction(() => {
          // Re-read inside transaction to prevent concurrent double-deduction
          const freshOrder = db.getOrderById(order.id);
          if (!freshOrder || freshOrder.paymentStatus === 'gateway_verified') {
            return;
          }
          freshOrder.paymentStatus = 'gateway_verified';
          freshOrder.paymentVerifiedAt = new Date().toISOString();
          freshOrder.paymentVerifiedBy = 'Chapa Webhook';
          if (freshOrder.status === 'requested') {
            const currentCatalog = db.getProducts() ?? catalogSnapshot;
            const demandByVariant = new Map();
            for (const line of freshOrder.items) {
              const k = `${line.productId}::${line.variantId}`;
              demandByVariant.set(k, (demandByVariant.get(k) ?? 0) + Number(line.quantity ?? 0));
            }
            const enoughStock = Array.from(demandByVariant.entries()).every(([k, qty]) => {
              const [pid, vid] = k.split('::');
              const prod = currentCatalog.find((p) => p.id === pid);
              const vs = Array.isArray((prod as { variants?: unknown[] } | undefined)?.variants) ? ((prod as { variants: Array<{ id?: string; stock?: number }> }).variants) : [];
              const v = vs.find((x) => x.id === vid);
              return Boolean(v && Number(v.stock ?? 0) >= qty);
            });
            if (enoughStock) {
              const updatedProducts = currentCatalog.map((prod) => {
                const vs = Array.isArray((prod as { variants?: unknown[] }).variants) ? ((prod as { variants: Array<{ id?: string; stock?: number }> }).variants) : null;
                if (!vs) return prod;
                return {
                  ...prod,
                  variants: vs.map((variant) => {
                    const qty = demandByVariant.get(`${prod.id}::${variant.id}`) ?? 0;
                    if (qty <= 0) return variant;
                    const prevStock = Number(variant.stock ?? 0);
                    const nextStock = Math.max(0, prevStock - qty);
                    db.addStockMovement({ productId: String(prod.id), variantId: String(variant.id), kind: 'order', quantity: -qty, previousStock: prevStock, newStock: nextStock, reason: `Order ${freshOrder.id} (Chapa confirmed)`, staffLabel: 'Chapa Webhook' });
                    return { ...variant, stock: nextStock };
                  }),
                };
              });
              db.saveProducts(updatedProducts);
              freshOrder.status = 'confirmed';
              freshOrder.statusUpdatedAt = new Date().toISOString();
            } else {
              // Captured payment with insufficient stock: hold safely without negative/partial deduction
              stockConflict = true;
              const conflictTag =
                '[STOCK CONFLICT] Chapa payment captured, but stock was insufficient for auto-confirmation. Review manual fulfillment or refund.';
              freshOrder.note = freshOrder.note
                ? `${freshOrder.note} | ${conflictTag}`
                : conflictTag;
              freshOrder.statusUpdatedAt = new Date().toISOString();
            }
          }
          db.upsertOrder(freshOrder);
          db.updatePaymentVerificationByOrder(freshOrder.id, 'gateway_verified', 'Chapa Webhook');
          db.createNotification({
            userId: freshOrder.userId,
            contact: freshOrder.customerEmail || freshOrder.customerPhone,
            title: stockConflict
              ? `Payment Received — Stock Check: ${freshOrder.id}`
              : `Chapa Payment Confirmed: ${freshOrder.id}`,
            titleAm: stockConflict
              ? `ክፍያ ደርሷል — የእቃ ማረጋገጫ፦ ${freshOrder.id}`
              : `የቻፓ ክፍያ ተረጋግጧል፦ ${freshOrder.id}`,
            body: stockConflict
              ? `Your ETB ${paidAmount.toLocaleString('en-US')} Chapa payment for Order ${freshOrder.id} was received. Our team is confirming stock availability or will arrange a prompt refund.`
              : `Your ETB ${paidAmount.toLocaleString('en-US')} Chapa payment for Order ${freshOrder.id} is confirmed.`,
            bodyAm: stockConflict
              ? `ለትዕዛዝ ${freshOrder.id} የከፈሉት ETB ${paidAmount.toLocaleString('en-US')} ደርሷል። ቡድናችን የእቃ ብዛት በማረጋገጥ ላይ ነው።`
              : `ለትዕዛዝ ${freshOrder.id} የከፈሉት ETB ${paidAmount.toLocaleString('en-US')} በቻፓ ተረጋግጧል።`,
            kind: 'order',
            orderId: freshOrder.id,
            productId: firstLine?.productId,
            variantId: firstLine?.variantId,
            targetRole: 'customer',
            actionType: 'payment',
            itemSummary: primarySummary,
          });
          for (const dept of involvedDepts) {
            db.createNotification({
              title: stockConflict
                ? `URGENT Stock Conflict (Paid): ${freshOrder.id}`
                : `Chapa Paid: ${freshOrder.id} (ETB ${paidAmount.toLocaleString('en-US')})`,
              titleAm: stockConflict
                ? `አስቸኳይ የእቃ እጥረት (ተከፍሏል)፦ ${freshOrder.id}`
                : `ቻፓ ተከፍሏል፦ ${freshOrder.id}`,
              body: stockConflict
                ? `Chapa captured ETB ${paidAmount.toLocaleString('en-US')} (${txRef}) for ${freshOrder.customerName}, but variant stock is insufficient. Do not double-deduct; restock or refund.`
                : `Chapa webhook verified ${freshOrder.customerName}'s payment (${txRef}). Ready for packing.`,
              bodyAm: stockConflict
                ? `የ${freshOrder.customerName} የቻፓ ክፍያ (${txRef}) ተይዟል ነገር ግን እቃው በቂ አይደለም። እባክዎ ያረጋግጡ ወይም ገንዘብ ይመልሱ።`
                : `የ${freshOrder.customerName} የቻፓ ክፍያ (${txRef}) ተረጋግጧል።`,
              kind: 'order',
              orderId: freshOrder.id,
              productId: firstLine?.productId,
              variantId: firstLine?.variantId,
              department: dept,
              targetRole: 'staff',
              actionType: 'payment',
              itemSummary: primarySummary,
            });
          }
          order.status = freshOrder.status;
        });
        void sendFreeTelegramAlert({
          heading: stockConflict
            ? `URGENT Stock Conflict · Paid Order ${order.id}`
            : `Chapa Payment Confirmed · ${order.id}`,
          lines: [
            `Customer: ${order.customerName} (${order.customerPhone})`,
            `Amount: ETB ${paidAmount.toLocaleString('en-US')}`,
            `Ref: ${txRef}`,
            `Status: ${order.status}${stockConflict ? ' (MANUAL REVIEW / REFUND)' : ''}`,
          ],
        });
      }

      res.status(200).json({
        received: true,
        matched: true,
        verified: true,
        stockConflict,
        orderId: verif.orderId,
      });
    } catch {
      res.status(502).json({ error: 'Could not reach Chapa verification API during webhook check.' });
    }
  });

  app.post('/api/orders/:id/payment-decision', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireStaffPermission(acc, 'verify_payments')) {
      res.status(403).json({ error: 'Payment verification permission required.' });
      return;
    }
    const order = db.getOrderById(req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (!merchantCanAccessOrder(acc, order)) {
      res.status(403).json({ error: `Order belongs to another branch (your branch: ${acc.assignedBranch}).` });
      return;
    }
    const decision = req.body?.decision;
    if (decision !== 'verified' && decision !== 'rejected') {
      res.status(400).json({ error: 'Decision must be "verified" or "rejected".' });
      return;
    }
    const nextPaymentStatus: PaymentVerificationStatus =
      decision === 'verified' ? 'merchant_verified' : 'rejected';

    const catalogForAlert = getCatalogForServer();
    const firstLinePay = order.items[0];
    const firstProdPay = firstLinePay
      ? catalogForAlert.find((p) => p.id === firstLinePay.productId)
      : undefined;

    const decisionTx = db.runInTransaction(() => {
      if (decision === 'verified' && order.paymentMethod !== 'cod' && order.paymentReference) {
        const dup = db.findDuplicatePaymentReference(order.paymentReference, order.id);
        if (dup) {
          return {
            ok: false as const,
            conflictOrderId: dup.orderId,
            conflictMethod: dup.paymentMethod,
          };
        }
      }
      order.paymentStatus = nextPaymentStatus;
      order.paymentVerifiedAt = new Date().toISOString();
      order.paymentVerifiedBy = acc.name;
      db.upsertOrder(order);
      db.updatePaymentVerificationByOrder(order.id, nextPaymentStatus, acc.name);
      db.resolveManualVerificationTicketsByOrder(
        order.id,
        decision,
        acc.name,
        decision === 'verified'
          ? `Payment verified by ${acc.name}.`
          : `Payment verification rejected by ${acc.name}.`,
      );
      db.createNotification({
        userId: order.userId,
        contact: order.customerEmail || order.customerPhone,
        title:
          decision === 'verified'
            ? `Payment Confirmed: ${order.id}`
            : `Payment Issue: ${order.id}`,
        titleAm:
          decision === 'verified'
            ? `ክፍያ ተረጋግጧል፦ ${order.id}`
            : `የክፍያ ማረጋገጫ ችግር፦ ${order.id}`,
        body:
          decision === 'verified'
            ? `Belika staff confirmed your ETB ${order.total.toLocaleString('en-US')} transfer for Order ${order.id}.`
            : `We could not match your payment reference for Order ${order.id}. Please contact Belika Support.`,
        bodyAm:
          decision === 'verified'
            ? `ለትዕዛዝ ${order.id} የከፈሉት ETB ${order.total.toLocaleString('en-US')} በሱቃችን ተረጋግጧል።`
            : `ለትዕዛዝ ${order.id} የላኩት የክፍያ ማረጋገጫ አልተዛመደም። እባክዎ ድጋፍን ያግኙ።`,
        kind: 'order',
        orderId: order.id,
        productId: firstLinePay?.productId,
        variantId: firstLinePay?.variantId,
        targetRole: 'customer',
        actionType: 'payment',
        itemSummary: buildItemSummaryFromProduct(firstProdPay, {
          productName: firstLinePay?.productName,
          color: firstLinePay?.color,
          size: firstLinePay?.size,
          quantity: firstLinePay?.quantity,
          price: firstLinePay?.unitPrice,
        }),
      });
      return { ok: true as const };
    });

    if (!decisionTx.ok) {
      res.status(409).json({
        error: `Cannot verify duplicate reference "${order.paymentReference}": already used on active order ${decisionTx.conflictOrderId} (${decisionTx.conflictMethod.toUpperCase()}).`,
      });
      return;
    }

    res.json({ order });
  });

  app.patch('/api/orders/:id/status', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireStaffPermission(acc, 'manage_orders')) {
      res.status(403).json({ error: 'Order management permission required.' });
      return;
    }
    const nextStatus = req.body?.status;
    const validStatuses = new Set(['requested', 'confirmed', 'out-for-delivery', 'completed', 'cancelled']);
    if (typeof nextStatus !== 'string' || !validStatuses.has(nextStatus)) {
      res.status(400).json({ error: 'Valid order status is required.' });
      return;
    }

    const ALLOWED_TRANSITIONS: Record<StoredOrder['status'], StoredOrder['status'][]> = {
      requested: ['confirmed', 'cancelled'],
      confirmed: ['out-for-delivery', 'completed', 'cancelled'],
      'out-for-delivery': ['completed', 'cancelled'],
      completed: [],
      cancelled: [],
    };

    const txResult = db.runInTransaction(() => {
      const order = db.getOrderById(req.params.id);
      if (!order) {
        return { ok: false as const, errorStatus: 404, error: 'Order not found.' };
      }
      if (!merchantCanAccessOrder(acc, order)) {
        return {
          ok: false as const,
          errorStatus: 403,
          error: `Branch access denied. Assigned branch: ${acc.assignedBranch}.`,
        };
      }
      if (order.status === nextStatus) {
        return { ok: true as const, order, currentProducts: db.getProducts(), unchanged: true };
      }
      if (!ALLOWED_TRANSITIONS[order.status].includes(nextStatus as StoredOrder['status'])) {
        return {
          ok: false as const,
          errorStatus: 409,
          error: `Cannot transition order from "${order.status}" to "${nextStatus}".`,
        };
      }

      let currentProducts = db.getProducts();
      const catalogForStock = currentProducts ?? (DEFAULT_SERVER_CATALOG as unknown as Array<Record<string, unknown>>);

      if ((nextStatus === 'confirmed' && order.status === 'requested') || (nextStatus === 'cancelled' && (order.status === 'confirmed' || order.status === 'out-for-delivery'))) {
        const deltaSign = nextStatus === 'confirmed' ? -1 : 1;
        if (deltaSign === -1) {
          const enoughStock = order.items.every((line) => {
            const prod = catalogForStock.find((p) => p.id === line.productId);
            const variants = Array.isArray((prod as { variants?: unknown[] } | undefined)?.variants)
              ? ((prod as { variants: Array<{ id?: string; stock?: number }> }).variants)
              : [];
            const variant = variants.find((v) => v.id === line.variantId);
            return Boolean(variant && Number(variant.stock ?? 0) >= line.quantity);
          });
          if (!enoughStock) {
            return { ok: false as const, errorStatus: 409, error: 'Insufficient stock to confirm order.' };
          }
        }
        const updatedProducts = catalogForStock.map((prod) => {
          const variants = Array.isArray((prod as { variants?: unknown[] }).variants)
            ? ((prod as { variants: Array<{ id?: string; stock?: number }> }).variants)
            : null;
          if (!variants) return prod;
          return {
            ...prod,
            variants: variants.map((variant) => {
              const line = order.items.find(
                (item) => item.productId === prod.id && item.variantId === variant.id,
              );
              if (!line) return variant;
              const prevStock = Number(variant.stock ?? 0);
              const nextStock = Math.max(0, prevStock + deltaSign * line.quantity);
              db.addStockMovement({
                productId: String(prod.id),
                variantId: String(variant.id),
                kind: nextStatus === 'confirmed' ? 'order' : 'return',
                quantity: deltaSign * line.quantity,
                previousStock: prevStock,
                newStock: nextStock,
                reason: `Order ${order.id} (${nextStatus})`,
                staffLabel: acc.name,
              });
              return {
                ...variant,
                stock: nextStock,
              };
            }),
          };
        });
        db.saveProducts(updatedProducts);
        currentProducts = updatedProducts;
      }

      if (nextStatus === 'completed' && order.deliveryPinRequired && order.deliveryPin) {
        const ownerBypass = acc.role === 'owner' && req.body?.bypassDeliveryPin === true;
        if (ownerBypass) {
          order.deliveryPinVerifiedAt = new Date().toISOString();
          order.deliveryPinVerifiedBy = `${acc.name} (Owner override)`;
          db.addWorkspaceAudit({
            actorId: acc.id,
            actorName: acc.name,
            actorRole: acc.role,
            department: acc.department ?? 'Operations',
            action: `Completed order ${order.id} with delivery PIN override`,
            targetId: order.id,
          });
        } else {
          if (!checkRateLimit(`delivery-pin:${order.id}`, 10, 30 * 60 * 1000)) {
            return {
              ok: false as const,
              errorStatus: 429,
              error: 'Too many invalid delivery PIN attempts for this order. Ask the Store Owner to override.',
            };
          }
          const providedPin = String(req.body?.deliveryPin ?? '').trim();
          if (!/^\d{4}$/.test(providedPin)) {
            return {
              ok: false as const,
              errorStatus: 400,
              error: 'A 4-digit customer delivery PIN is required to mark this order delivered.',
            };
          }
          if (!verifyPasscodeMatch(providedPin, order.deliveryPin)) {
            return {
              ok: false as const,
              errorStatus: 400,
              error: 'Invalid 4-digit customer delivery PIN. Please confirm with the customer.',
            };
          }
          order.deliveryPinVerifiedAt = new Date().toISOString();
          order.deliveryPinVerifiedBy = acc.name;
        }
      }

      if (nextStatus === 'out-for-delivery' && req.body?.requireDeliveryPin === true) {
        order.deliveryPinRequired = true;
        if (!order.deliveryPin) {
          order.deliveryPin = String(crypto.randomInt(1000, 10000));
        }
      }

      order.status = nextStatus as StoredOrder['status'];
      if (typeof req.body?.deliveryRiderName === 'string') {
        order.deliveryRiderName = req.body.deliveryRiderName.trim();
      }
      if (typeof req.body?.deliveryRiderPhone === 'string') {
        order.deliveryRiderPhone = req.body.deliveryRiderPhone.trim();
      }
      if (typeof req.body?.cancellationReason === 'string') {
        order.cancellationReason = req.body.cancellationReason.trim();
      }
      if (nextStatus === 'cancelled') {
        db.updatePaymentVerificationByOrder(order.id, 'cancelled');
      }
      order.statusUpdatedAt = new Date().toISOString();
      db.upsertOrder(order);
      const chatId = (order as any).telegramChatId || (order.userId ? (db.findAccountById(order.userId) as (StoredAccount & { telegramChatId?: string }) | null)?.telegramChatId : undefined);
      if (chatId && (nextStatus === 'confirmed' || nextStatus === 'out-for-delivery' || nextStatus === 'completed')) {
        const rEn = order.deliveryRiderName ? '\n🛵 Rider: ' + order.deliveryRiderName + (order.deliveryRiderPhone ? ' (' + order.deliveryRiderPhone + ')' : '') : '';
        const rAm = order.deliveryRiderName ? '\n🛵 አድራሽ: ' + order.deliveryRiderName + (order.deliveryRiderPhone ? ' (' + order.deliveryRiderPhone + ')' : '') : '';
        const pEn = nextStatus === 'out-for-delivery' && order.deliveryPinRequired && order.deliveryPin ? '\n🔐 Delivery PIN: *' + order.deliveryPin + '*' : '';
        const pAm = nextStatus === 'out-for-delivery' && order.deliveryPinRequired && order.deliveryPin ? '\n🔐 የመረከቢያ ሚስጥር ቁጥር: *' + order.deliveryPin + '*' : '';
        const msgs: Record<string, string> = {
          confirmed: '✅ *Order Confirmed — Belika Store*\nOrder #' + order.id + ' is confirmed and being prepared.\n\n✅ *ትዕዛዝዎ ተረጋግጧል — ቤሊካ ስቶር*\nትዕዛዝ ቁጥር #' + order.id + ' ተረጋግጦ እየተዘጋጀ ነው።',
          'out-for-delivery': '🚚 *Out for Delivery — Belika Store*\nOrder #' + order.id + ' is on the way!' + rEn + pEn + '\n\n🚚 *ትዕዛዝዎ በመንገድ ላይ ነው — ቤሊካ ስቶር*\nትዕዛዝ ቁጥር #' + order.id + ' ወደ እርስዎ እየመጣ ነው!' + rAm + pAm,
          completed: '🎉 *Order Delivered — Belika Store*\nOrder #' + order.id + ' is complete. Thank you!\n\n🎉 *ትዕዛዝዎ ደርሷል — ቤሊካ ስቶር*\nትዕዛዝ ቁጥር #' + order.id + ' ተጠናቋል። እናመሰግናለን!'
        };
        void telegramApiCall('sendMessage', { chat_id: chatId, text: msgs[nextStatus], parse_mode: 'Markdown' }).catch(() => {});
      }

      // v2.5.0: Idempotently award loyalty points when an order is delivered/completed
      let awardedPoints = 0;
      if (nextStatus === 'completed' && order.userId) {
        const loyState = db.getAccountLoyaltyState(order.userId);
        const pts = estimateOrderLoyaltyPoints(order.total, loyState.lifetimePoints);
        const resAward = db.awardLoyaltyPointsIdempotent({
          userId: order.userId,
          points: pts,
          kind: 'order_earn',
          refKey: `order-complete:${order.id}`,
          description: `Earned from delivered order ${order.id} (ETB ${order.total.toLocaleString('en-US')})`,
          descriptionAm: `ከደረሰው ትዕዛዝ ${order.id} የተገኘ ነጥብ (ETB ${order.total.toLocaleString('en-US')})`,
        });
        if (resAward.awarded) {
          awardedPoints = pts;
          db.createNotification({
            userId: order.userId,
            title: `+${pts} Belika Reward Points Earned!`,
            titleAm: `+${pts} የቤሊካ ሽልማት ነጥብ አግኝተዋል!`,
            body: `You earned ${pts} pts from order ${order.id}. Balance: ${resAward.newBalance} pts.`,
            bodyAm: `ከትዕዛዝ ${order.id} ${pts} ነጥብ አግኝተዋል። አጠቃላይ ቀሪ፦ ${resAward.newBalance} ነጥብ።`,
            kind: 'order',
            orderId: order.id,
            targetRole: 'customer',
            actionType: 'order',
          });
        }
      }

      return { ok: true as const, order, currentProducts, unchanged: false, awardedPoints };
    });

    if (!txResult.ok) {
      res.status(txResult.errorStatus).json({ error: txResult.error });
      return;
    }

    const { order, currentProducts, unchanged } = txResult;
    if (unchanged) {
      res.json({ order: sanitizeOrderForViewer(order, acc), products: currentProducts });
      return;
    }

    const statusLabelEn =
      nextStatus === 'confirmed'
        ? 'Confirmed & Packed'
        : nextStatus === 'out-for-delivery'
          ? 'Out for Delivery'
          : nextStatus === 'completed'
            ? 'Completed & Delivered'
            : nextStatus === 'cancelled'
              ? 'Cancelled'
              : 'Requested';
    const statusLabelAm =
      nextStatus === 'confirmed'
        ? 'ተረጋግጧል'
        : nextStatus === 'out-for-delivery'
          ? 'በመንገድ ላይ ነው'
          : nextStatus === 'completed'
            ? 'ደርሷል'
            : nextStatus === 'cancelled'
              ? 'ተሰርዟል'
              : 'ተጠይቋል';

    const pinNoteEn =
      order.deliveryPinRequired && order.deliveryPin
        ? ` Delivery confirmation PIN: ${order.deliveryPin} — share only upon handoff.`
        : '';
    const pinNoteAm =
      order.deliveryPinRequired && order.deliveryPin
        ? ` የርክክብ ማረጋገጫ ፒን፡ ${order.deliveryPin} — ዕቃውን ሲረከቡ ብቻ ለአድራሹ ይስጡ።`
        : '';

    const notifBodyEn =
      nextStatus === 'confirmed'
        ? `Payment & items confirmed for Order ${order.id}. Belika staff is packing your selection.`
        : nextStatus === 'out-for-delivery'
          ? `Order ${order.id} is out for delivery! Assigned driver: ${order.deliveryRiderName || 'Store Delivery'} (${order.deliveryRiderPhone || '0917229698'}).${pinNoteEn}`
          : nextStatus === 'completed'
            ? `Order ${order.id} has been delivered successfully. Thank you for shopping with Belika!`
            : nextStatus === 'cancelled'
              ? `Order ${order.id} was cancelled. ${order.cancellationReason ? `Reason: ${order.cancellationReason}` : ''}`
              : `Order ${order.id} is pending review.`;

    const notifBodyAm =
      nextStatus === 'confirmed'
        ? `ለትዕዛዝ ${order.id} ክፍያ እና ዕቃዎች ተረጋግጠዋል። ሰራተኞች በማዘጋጀት ላይ ናቸው።`
        : nextStatus === 'out-for-delivery'
          ? `ትዕዛዝ ${order.id} በመንገድ ላይ ነው! አድራሽ፡ ${order.deliveryRiderName || 'የሱቅ አድራሽ'} (${order.deliveryRiderPhone || '0917229698'})።${pinNoteAm}`
          : nextStatus === 'completed'
            ? `ትዕዛዝ ${order.id} በተሳካ ሁኔታ ደርሷል። በሊካን ስለመረጡ እናመሰግናለን!`
            : nextStatus === 'cancelled'
              ? `ትዕዛዝ ${order.id} ተሰርዟል።`
              : `ትዕዛዝ ${order.id} በመጠባበቅ ላይ ነው።`;

    const firstLineStatus = order.items[0];
    const catalogNow = getCatalogForServer();
    const firstProdStatus = firstLineStatus
      ? catalogNow.find((p) => p.id === firstLineStatus.productId)
      : undefined;

    db.createNotification({
      userId: order.userId,
      contact: order.customerEmail || order.customerPhone,
      title: `Order ${order.id}: ${statusLabelEn}`,
      titleAm: `ትዕዛዝ ${order.id}፦ ${statusLabelAm}`,
      body: notifBodyEn,
      bodyAm: notifBodyAm,
      kind: 'order',
      orderId: order.id,
      productId: firstLineStatus?.productId,
      variantId: firstLineStatus?.variantId,
      targetRole: 'customer',
      actionType: 'order',
      itemSummary: buildItemSummaryFromProduct(firstProdStatus, {
        productName: firstLineStatus?.productName,
        color: firstLineStatus?.color,
        size: firstLineStatus?.size,
        quantity: firstLineStatus?.quantity,
        price: firstLineStatus?.unitPrice,
      }),
    });

    const ownerAcc = order.userId ? db.findAccountById(order.userId) : null;
    if (ownerAcc?.expoPushToken) {
      void sendFreeExpoPushNotification({
        expoPushToken: ownerAcc.expoPushToken,
        title: `Order ${order.id} · ${statusLabelEn}`,
        body: notifBodyEn,
        data: { kind: 'order', orderId: order.id, status: nextStatus },
      });
    }
    if (order.customerEmail && hasFreeEmailProviderConfigured() && (nextStatus === 'confirmed' || nextStatus === 'out-for-delivery')) {
      void sendFreeTransactionalEmail({
        to: order.customerEmail,
        subject: `Belika Order ${order.id} is ${statusLabelEn}`,
        html: buildBoutiqueEmailHtml({
          heading: `Order ${order.id}: ${statusLabelEn}`,
          bodyHtml: `<p style="margin:0 0 10px;">Hi ${order.customerName},</p><p style="margin:0 0 12px;">${notifBodyEn}</p><p style="margin:0;">Order Total: <strong style="color:#0B0B0A;">ETB ${order.total.toLocaleString('en-US')}</strong></p>`,
        }),
      });
    }

    res.json({ order: sanitizeOrderForViewer(order, acc), products: currentProducts });
  });

  // Customer order cancellation (authenticated owner of order or staff)
  app.post('/api/orders/:id/cancel', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to cancel an order.' });
      return;
    }
    const reason = String(req.body?.reason || 'Customer requested cancellation via portal').trim().slice(0, 240);

    const txResult = db.runInTransaction(() => {
      const order = db.getOrderById(req.params.id);
      if (!order) {
        return { ok: false as const, errorStatus: 404, error: 'Order not found.' };
      }
      const isStaff = acc.role === 'merchant' || acc.role === 'owner';
      const accPhone = normalizePhoneDigits(acc.phone || acc.identifier);
      const ownsOrder =
        order.userId === acc.id ||
        (accPhone.length >= 9 && normalizePhoneDigits(order.customerPhone) === accPhone);
      if (!isStaff && !ownsOrder) {
        return { ok: false as const, errorStatus: 403, error: 'You do not have permission to cancel this order.' };
      }
      if (isStaff) {
        if (!requireStaffPermission(acc, 'manage_orders')) {
          return { ok: false as const, errorStatus: 403, error: 'Order management permission required.' };
        }
        if (!merchantCanAccessOrder(acc, order)) {
          return {
            ok: false as const,
            errorStatus: 403,
            error: `Branch access denied. Assigned branch: ${acc.assignedBranch}.`,
          };
        }
      }
      if (order.status === 'completed' || order.status === 'out-for-delivery' || order.status === 'cancelled') {
        return { ok: false as const, errorStatus: 400, error: `Cannot cancel an order that is already ${order.status}.` };
      }

      let currentProducts = db.getProducts();
      if (order.status === 'confirmed') {
        const catalogForStock = currentProducts ?? (DEFAULT_SERVER_CATALOG as unknown as Array<Record<string, unknown>>);
        const restored = catalogForStock.map((prod) => {
          const variants = Array.isArray((prod as { variants?: unknown[] }).variants)
            ? ((prod as { variants: Array<{ id?: string; stock?: number }> }).variants)
            : null;
          if (!variants) return prod;
          return {
            ...prod,
            variants: variants.map((variant) => {
              const line = order.items.find(
                (item) => item.productId === prod.id && item.variantId === variant.id,
              );
              if (!line) return variant;
              const prevStock = Number(variant.stock ?? 0);
              const nextStock = Math.max(0, prevStock + line.quantity);
              db.addStockMovement({
                productId: String(prod.id),
                variantId: String(variant.id),
                kind: 'return',
                quantity: line.quantity,
                previousStock: prevStock,
                newStock: nextStock,
                reason: `Order ${order.id} cancelled`,
                staffLabel: acc.name,
              });
              return {
                ...variant,
                stock: nextStock,
              };
            }),
          };
        });
        db.saveProducts(restored);
        currentProducts = restored;
      }

      order.status = 'cancelled';
      order.cancellationReason = reason;
      order.statusUpdatedAt = new Date().toISOString();
      db.upsertOrder(order);
      db.updatePaymentVerificationByOrder(order.id, 'cancelled');

      const firstLineCancel = order.items[0];
      const cancelCatalog = getCatalogForServer();
      const firstProdCancel = firstLineCancel
        ? cancelCatalog.find((p) => p.id === firstLineCancel.productId)
        : undefined;
      const cancelSummary = buildItemSummaryFromProduct(firstProdCancel, {
        productName: firstLineCancel?.productName,
        color: firstLineCancel?.color,
        size: firstLineCancel?.size,
        quantity: firstLineCancel?.quantity,
        price: firstLineCancel?.unitPrice,
      });

      db.createNotification({
        userId: order.userId,
        contact: order.customerEmail || order.customerPhone,
        title: `Order ${order.id}: Cancelled`,
        titleAm: `ትዕዛዝ ${order.id}፦ ተሰርዟል`,
        body: `Order ${order.id} has been cancelled successfully.`,
        bodyAm: `ትዕዛዝ ${order.id} በተሳካ ሁኔታ ተሰርዟል።`,
        kind: 'order',
        orderId: order.id,
        productId: firstLineCancel?.productId,
        variantId: firstLineCancel?.variantId,
        targetRole: 'customer',
        actionType: 'order',
        itemSummary: cancelSummary,
      });

      const cancelDepts = Array.from(resolveOrderDepartments(order, cancelCatalog));
      for (const dept of cancelDepts) {
        db.createNotification({
          title: `Order ${order.id} Cancelled`,
          titleAm: `ትዕዛዝ ${order.id} ተሰርዟል`,
          body: `${order.customerName} · ${reason}`,
          bodyAm: `${order.customerName} · ${reason}`,
          kind: 'order',
          orderId: order.id,
          productId: firstLineCancel?.productId,
          department: dept,
          targetRole: 'staff',
          actionType: 'order',
          itemSummary: cancelSummary,
        });
      }

      return { ok: true as const, order, products: currentProducts };
    });

    if (!txResult.ok) {
      res.status(txResult.errorStatus).json({ error: txResult.error });
      return;
    }

    res.json({ ok: true, order: txResult.order, products: txResult.products });
  });

  function maskPersonName(raw: string | undefined): string | undefined {
    const clean = String(raw ?? '').trim();
    if (!clean) return undefined;
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return `${parts[0].slice(0, 1)}***`;
    return `${parts[0]} ${parts[parts.length - 1].slice(0, 1)}.`;
  }

  const handleOrderTrackLookup = (req: express.Request, res: express.Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`track:${ip}`, 20, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many tracking lookups. Please wait a few minutes.' });
      return;
    }
    const source = req.method === 'POST' ? (req.body ?? {}) : req.query;
    const orderId = String(source.orderId ?? '').trim().toUpperCase();
    const trackingToken = String(source.trackingToken ?? source.token ?? '').trim();
    const phone = String(source.phone ?? '').trim();
    const phoneDigits = normalizePhoneDigits(phone);

    if (!orderId || (!trackingToken && phoneDigits.length < 7)) {
      res.status(400).json({ error: 'Order ID and tracking token or customer phone number are required.' });
      return;
    }

    const order = db.getOrderForTracking(orderId, trackingToken || phoneDigits);
    if (!order) {
      res.status(404).json({ error: 'Order not found or invalid tracking credentials.' });
      return;
    }

    const caller = getAuthAccount(req);
    const isAuthorizedViewer = Boolean(caller && accountOwnsOrManagesOrder(caller, order));

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      order: {
        id: order.id,
        // Mask personal customer name, exact street address, and rider phone on unauthenticated public tracking
        customerName: isAuthorizedViewer ? order.customerName : maskPersonName(order.customerName),
        fulfillment: order.fulfillment,
        deliveryCity: order.deliveryCity,
        deliverySubcity: order.deliverySubcity,
        ...(isAuthorizedViewer
          ? {
              deliveryAddress: order.deliveryAddress,
              deliveryRiderPhone: order.deliveryRiderPhone,
            }
          : {}),
        deliveryRiderName: isAuthorizedViewer
          ? order.deliveryRiderName
          : maskPersonName(order.deliveryRiderName),
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        items: order.items,
        total: order.total,
        status: order.status,
        statusUpdatedAt: order.statusUpdatedAt,
        createdAt: order.createdAt,
      },
    });
  };

  app.post('/api/orders/track', handleOrderTrackLookup);
  app.get('/api/orders/track', handleOrderTrackLookup);


  registerReturnsRoutes(routeCtx);
  registerAdminOpsRoutes(routeCtx);
  registerV25CommerceRoutes(routeCtx);
  registerV25AdminIntelligenceRoutes(routeCtx);

  const catalogImagesDir = path.resolve(__dirname, 'src/assets/images');
  app.use('/catalog-images', (req, _res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD') {
      const match = /^\/([A-Za-z0-9_-]+)\.jpe?g$/i.exec(req.path);
      if (match) {
        const jpgCandidate = path.join(catalogImagesDir, `${match[1]}.jpg`);
        const webpCandidate = path.join(catalogImagesDir, `${match[1]}.webp`);
        if (!fs.existsSync(jpgCandidate) && fs.existsSync(webpCandidate)) {
          req.url = `/${match[1]}.webp`;
        }
      }
    }
    next();
  });
  app.use(
    '/catalog-images',
    express.static(catalogImagesDir, {
      maxAge: '30d',
      immutable: false,
    }),
  );
  app.use('/uploads/receipts', async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to view payment receipts.' });
      return;
    }
    const cleanRel = req.path.replace(/^\/+/, '');
    if (!/^[a-f0-9]{64}\.(?:jpg|png|webp)$/.test(cleanRel)) {
      res.status(400).json({ error: 'Invalid receipt file name.' });
      return;
    }
    const expectedUrl = `/uploads/receipts/${cleanRel}`;
    if (acc.role === 'owner') {
      // Owner has full receipt audit access
    } else if (acc.role === 'merchant') {
      if (!requireAnyStaffPermission(acc, ['verify_payments', 'manage_orders'])) {
        res.status(403).json({ error: 'Order or payment verification permission required.' });
        return;
      }
      const linkedOrders = db.getOrders(5000).filter((o) => o.paymentProofImage === expectedUrl);
      if (linkedOrders.length > 0 && !linkedOrders.some((o) => merchantCanAccessOrder(acc, o))) {
        res.status(403).json({ error: 'Receipt belongs to another branch.' });
        return;
      }
    } else {
      const ownsReceipt = db
        .getOrders(5000)
        .some((o) => o.paymentProofImage === expectedUrl && accountOwnsOrManagesOrder(acc, o));
      if (!ownsReceipt) {
        res.status(403).json({ error: 'You do not have permission to view this payment receipt.' });
        return;
      }
    }
    const receiptBuf = await mediaStore.readPrivateReceipt(cleanRel);
    if (!receiptBuf) {
      res.status(404).json({ error: 'Payment receipt not found.' });
      return;
    }
    const mimeByExt: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
    };
    const ext = path.extname(cleanRel).toLowerCase();
    res.setHeader('Content-Type', mimeByExt[ext] || 'application/octet-stream');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(receiptBuf);
  });

  app.use(
    '/uploads',
    express.static(mediaStore.uploadsDir, {
      dotfiles: 'ignore',
      index: false,
      maxAge: '30d',
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    }),
  );


  registerMapsAndAiRoutes(routeCtx);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(
    '/api',
    (
      err: {
        status?: number;
        statusCode?: number;
        type?: string;
        message?: string;
        cause?: { message?: string; code?: string };
      },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      const rawStatus =
        typeof err?.status === 'number'
          ? err.status
          : typeof err?.statusCode === 'number'
            ? err.statusCode
            : undefined;
      if (err?.type === 'entity.too.large' || rawStatus === 413) {
        res.status(413).json({
          error: 'Uploaded photo payload is too large. Please try fewer or smaller photos.',
        });
        return;
      }
      if (err instanceof SyntaxError || rawStatus === 400) {
        res.status(400).json({ error: err?.message || 'Invalid JSON request body.' });
        return;
      }
      const statusCode =
        typeof rawStatus === 'number' && rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
      if (statusCode >= 500) {
        const causeDetail =
          err?.cause && typeof err.cause === 'object'
            ? [err.cause.code, err.cause.message].filter(Boolean).join(': ')
            : '';
        console.error(
          '[belika:api] Unhandled server error:',
          err?.message || 'unknown error',
          causeDetail ? `(${causeDetail})` : '',
        );
      }
      res.status(statusCode).json({
        error:
          statusCode >= 500 && IS_PRODUCTION
            ? 'Unexpected server error.'
            : err?.message || 'Unexpected server error.',
      });
    },
  );

  if (options.attachVite !== false) {
    if (IS_PRODUCTION) {
      const distDir = path.resolve(__dirname, 'dist');
      const hashedAssetPattern = /[\\/]assets[\\/][^\\/]+-[A-Za-z0-9_-]{6,}\.[a-z0-9]+$/i;
      const workboxPattern = /[\\/]workbox-[A-Za-z0-9_-]+\.js$/i;
      const noCachePattern = /[\\/](index\.html|sw\.js|registerSW\.js|manifest\.webmanifest|manifest\.json)$/i;
      app.use(
        express.static(distDir, {
          etag: true,
          lastModified: true,
          setHeaders: (res, filePath) => {
            if (noCachePattern.test(filePath)) {
              res.setHeader('Cache-Control', 'no-cache');
            } else if (hashedAssetPattern.test(filePath) || workboxPattern.test(filePath)) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            } else {
              res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
            }
          },
        }),
      );
      app.get('*', (_req, res) => {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(path.join(distDir, 'index.html'));
      });
    } else {
      const { createServer: createViteServer } = await import('vite');
      const hmrDisabled = process.env.DISABLE_HMR === 'true';
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          allowedHosts: true,
          ...(options.httpServer
            ? {
                ws: { server: options.httpServer },
                hmr: hmrDisabled ? false : { server: options.httpServer },
              }
            : hmrDisabled
              ? { hmr: false }
              : {}),
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    }
  }

  if (supabaseBackupUrl && supabaseBackupKey) {
    // Defer the first synchronous SQLite snapshot until the server has returned
    // from createApp and begun accepting traffic.
    const startupBackupTimer = setTimeout(() => {
      void queueEncryptedFullDatabaseBackup('server-startup');
    }, 30_000);
    startupBackupTimer.unref?.();
    const fullBackupTimer = setInterval(() => {
      void queueEncryptedFullDatabaseBackup('scheduled-daily-backup');
    }, 24 * 60 * 60 * 1000);
    fullBackupTimer.unref?.();
  }

  return { app, db, telegramDeps };
}

export async function startServer() {
  const httpServer = http.createServer();
  const { app, db, telegramDeps } = await createApp({ attachVite: true, httpServer });
  httpServer.on('request', app);
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Belika Shop server running on http://0.0.0.0:${PORT}`);
  });
  const stopTelegramPolling = startTelegramPollingLoop(telegramDeps);
  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    stopTelegramPolling();
    const forceTimer = setTimeout(() => {
      try {
        db.checkpointWal();
        db.close();
      } catch {
        // Ignore close errors during forced exit
      }
      process.exit(1);
    }, 5_000);
    forceTimer.unref?.();
    httpServer.close(() => {
      clearTimeout(forceTimer);
      try {
        db.checkpointWal();
      } catch {
        // Ignore checkpoint error if DB already closed
      }
      db.close();
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

const isEntryPoint =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  (path.resolve(process.argv[1]) === __filename ||
    process.argv[1].endsWith('server.ts') ||
    process.argv[1].endsWith('server.js') ||
    (typeof import.meta.url === 'string' && import.meta.url === `file://${process.argv[1]}`));

if (isEntryPoint) {
  startServer().catch((err) => {
    console.error('[belika:server] Fatal startup error:', err);
    process.exit(1);
  });
}
