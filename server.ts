import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';
import { getConfiguredAiSources, runGeminiVision } from './serverAiRouter.ts';
import { DEFAULT_SERVER_CATALOG } from './serverCatalogSeed.ts';
import {
  BelikaStoreDatabase,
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
import {
  buildBoutiqueEmailHtml,
  buildOtpEmailHtml,
  hasFreeEmailProviderConfigured,
  sendFreeExpoPushNotification,
  sendFreeTelegramAlert,
  sendFreeTransactionalEmail,
} from './serverNotify.ts';
import {
  calculateDeliveryFee,
  createDefaultBankAccounts,
  DEFAULT_BRANCHES,
  DEFAULT_DEPARTMENT_PERMISSIONS,
  DEFAULT_LOW_STOCK_LIMIT,
  formatPaymentMethodLabel,
  isPaymentMethodActive,
  isProductPubliclyApproved,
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
  type StaffDepartment,
  type StaffPermissionKey,
  type StaffPermissionMatrix,
  type StockMovement,
  type StoreCategory,
  type WorkspaceTask,
  type WorkspaceTaskPriority,
  type WorkspaceTaskStatus,
  isMockupProduct,
} from './shared/belikaDomain.ts';
import {
  BELIKA_AUDIT_REPORT,
  generateAuditMarkdownReport,
  generateAuditPdfBytes,
} from './shared/belikaAuditReport.ts';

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
  const candidate = process.env.GOOGLE_MAPS_API_KEY?.trim();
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
  return colors.map((c: Record<string, unknown>) => {
    const rawHex = String(c?.hex ?? '').trim();
    const cleaned = rawHex.startsWith('#') ? rawHex : `#${rawHex.replace(/^#+/, '')}`;
    const validHex = /^#[0-9a-fA-F]{6}$/.test(cleaned) ? cleaned.toUpperCase() : '#8C857B';
    return {
      name: String(c?.name ?? 'Classic'),
      nameAm: String(c?.nameAm ?? c?.name ?? 'መደበኛ'),
      hex: validHex,
    };
  });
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
      mustChangePin: Boolean(acc.mustChangePin),
      permissions: acc.permissions,
      lastLoginAt: acc.lastLoginAt,
      lastSeenAt: acc.lastSeenAt,
      active: acc.active,
      createdAt: acc.createdAt,
    };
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

  function setSessionCookie(req: express.Request, res: express.Response, token: string) {
    const isHttps = isHttpsRequest(req);
    const parts = [
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
      'Path=/',
      'HttpOnly',
      'Max-Age=2592000',
    ];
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
      if (origin && expectedHost) {
        try {
          const originHost = new URL(origin).host;
          if (originHost !== expectedHost && !hasCustomHeader) {
            return null;
          }
        } catch {
          return null;
        }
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

  function getCatalogForServer(): Array<Record<string, unknown>> {
    let saved = db.getProducts();
    if (!Array.isArray(saved)) {
      saved = DEFAULT_SERVER_CATALOG as unknown as Array<Record<string, unknown>>;
      db.saveProducts(saved);
    }
    const groupedReviews = db.getAllReviewsGrouped();
    return saved.map((prod) => {
      const pid = String(prod.id ?? '');
      const seedMatch = DEFAULT_SERVER_CATALOG.find((s) => s.id === pid);
      const baseProd: Record<string, unknown> = seedMatch
        ? { ...seedMatch, ...prod }
        : { ...prod };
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
      baseProd.approvalStatus = normalizeApprovalStatus(baseProd.approvalStatus);
      const seedOrExistingReviews = Array.isArray(baseProd.reviews)
        ? (baseProd.reviews as ProductReview[])
        : [];
      const dbReviews = groupedReviews[pid] ?? [];
      if (dbReviews.length === 0) return baseProd;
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
      if (sameHost || allowedOriginsSet.has(origin) || !IS_PRODUCTION) {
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
    "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://maps.googleapis.com https://maps.gstatic.com https://storage.googleapis.com",
    "connect-src 'self' data: blob: https://fonts.googleapis.com https://fonts.gstatic.com https://maps.googleapis.com https://maps.gstatic.com https://storage.googleapis.com https://tfhub.dev https://*.kaggle.com https://api.chapa.co",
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

  app.use(
    express.json({
      limit: '15mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );

  app.get('/api/health', (_req, res) => {
    const aiSources = getConfiguredAiSources();
    res.json({
      ok: true,
      aiConfigured: aiSources.length > 0,
      aiSources,
      mapsConfigured: Boolean(getUsableMapsApiKey()),
      emailConfigured: hasFreeEmailProviderConfigured(),
      chapaConfigured: Boolean(process.env.CHAPA_SECRET_KEY?.trim()),
      chapaWebhookConfigured: Boolean(process.env.CHAPA_WEBHOOK_SECRET?.trim()),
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
      return db.createSession(ownerAcc.id);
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
      return db.createSession(account.id);
    });

    if (!token) {
      res.status(409).json({ error: 'Could not create or update Owner Admin account.' });
      return;
    }
    const ownerAcc = db.getAllAccounts().find((a) => a.identifier === identifier || a.email === identifier);
    setSessionCookie(req, res, token);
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
    if (!name || !identifier || password.length < 10) {
      res.status(400).json({ error: 'Full name, phone or email, and a password (10+ characters) are required.' });
      return;
    }
    if (db.findAccountByIdentifierOrEmail(identifier)) {
      res.status(409).json({ error: 'This phone number or email is already registered. Please sign in.' });
      return;
    }
    const { salt, hash } = await hashSecret(password);
    const nowIso = new Date().toISOString();
    const account: StoredAccount = {
      id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      identifier,
      phone: identifier.includes('@') ? String(req.body?.phone ?? '').trim() || undefined : identifier,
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
    const token = db.createSession(account.id);
    setSessionCookie(req, res, token);
    res.status(201).json({ token, user: toPublicUser(account) });
  });

  app.post('/api/auth/send-otp', async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const ip = getClientIp(req);
    if (!checkRateLimit(`otp:${ip}:${email}`, 5, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many verification code requests. Please wait 15 minutes.' });
      return;
    }
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid email address is required for OTP verification.' });
      return;
    }
    const existing = db.findAccountByIdentifierOrEmail(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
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
    const { salt, hash } = await hashSecret(rawPassword);
    db.savePendingOtp(email, 'register', code, {
      name: String(req.body?.name ?? '').trim(),
      identifier: normalizeIdentifier(req.body?.identifier || email),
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
  });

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
    const wantsOwner = Boolean(data?.isOwner);
    const isOwner = wantsOwner && Boolean(getAdminPasscode()) && !db.hasActiveOwner();

    if (db.findAccountByIdentifierOrEmail(identifier)) {
      res.status(409).json({ error: 'An account with this phone or email already exists.' });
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

    const nowIso = new Date().toISOString();
    const account: StoredAccount = {
      id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      identifier,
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
    const token = db.createSession(account.id);
    setSessionCookie(req, res, token);
    res.status(201).json({ token, user: toPublicUser(account) });
  });

  app.post('/api/auth/forgot-password', async (req, res) => {
    const rawIdent = String(req.body?.identifier ?? req.body?.email ?? '').trim();
    const ip = getClientIp(req);
    if (!checkRateLimit(`forgot:${ip}`, 6, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many password reset requests. Please wait 15 minutes.' });
      return;
    }
    const cleanIdent = normalizeIdentifier(rawIdent);
    if (!cleanIdent) {
      res.status(400).json({ error: 'Enter your registered email address or phone number.' });
      return;
    }

    const neutralMessage =
      'If an account with a verified email matches that login, a 6-digit reset code has been dispatched.';

    const account = db.findAccountByIdentifierOrEmail(cleanIdent);
    const targetEmail =
      account ? account.email || (account.identifier.includes('@') ? account.identifier : '') : '';

    if (!account || !targetEmail) {
      res.json({
        ok: true,
        emailSent: false,
        demoMode: allowDemoOtp(),
        message: neutralMessage,
      });
      return;
    }

    const code = crypto.randomInt(100000, 999999).toString();
    db.savePendingOtp(targetEmail, 'reset-password', code, { accountId: account.id });

    const emailRes = await sendFreeTransactionalEmail({
      to: targetEmail,
      subject: 'Belika Store Password Reset Code',
      html: buildOtpEmailHtml({ code, purpose: 'reset-password' }),
    });

    if (hasFreeEmailProviderConfigured() && !emailRes.sent && !allowDemoOtp()) {
      res.status(502).json({
        error:
          'Could not deliver the reset email right now. Please verify your email provider settings or reset using your Admin Setup Passcode.',
      });
      return;
    }

    const responseBody: Record<string, unknown> = {
      ok: true,
      emailSent: emailRes.sent,
      demoMode: allowDemoOtp(),
      message: neutralMessage,
    };
    if (!IS_PRODUCTION && allowDemoOtp() && !emailRes.sent) {
      responseBody.devCode = code;
      console.log(`[BELIKA RESET OTP (dev demo mode) for ${targetEmail}]: ${code}`);
    }
    res.json(responseBody);
  });

  app.post('/api/auth/reset-password', async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const code = String(req.body?.code ?? '').trim();
    const newPassword = String(req.body?.newPassword ?? '');
    const ip = getClientIp(req);
    if (!checkRateLimit(`reset:${ip}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many reset attempts. Please wait a few minutes.' });
      return;
    }
    if (!email || !code || newPassword.length < 10) {
      res.status(400).json({ error: 'Email, 6-digit code, and new password (10+ characters) are required.' });
      return;
    }
    const otpResult = db.verifyAndConsumeOtp(email, 'reset-password', code);
    if (!otpResult.ok) {
      res.status(400).json({ error: otpResult.error });
      return;
    }
    const account = db.findAccountByIdentifierOrEmail(email);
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
    if (account.email) {
      db.clearAuthLockout(account.email);
      db.clearAuthLockout(`acct:${account.email}`);
    }
    const token = db.createSession(account.id);
    setSessionCookie(req, res, token);
    res.json({ ok: true, token, user: toPublicUser(account) });
  });

  const LOGIN_LOCKOUT_MAX_FAILURES = 5;
  const LOGIN_LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

  app.post('/api/auth/login', async (req, res) => {
    const identifier = normalizeIdentifier(req.body?.identifier);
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
      res.status(400).json({ error: 'Phone/email and password or PIN are required.' });
      return;
    }

    // Check IP lockout first, then account lockout (supports phone/email aliases on same account)
    const ipLockout = db.getAuthLockout(ipLockKey);
    const account = db.findAccountByIdentifierOrEmail(identifier);
    const acctKeys = Array.from(
      new Set(
        [
          `acct:${identifier}`,
          account?.identifier ? `acct:${account.identifier}` : '',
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
    if (account.email) db.clearAuthLockout(account.email);
    db.clearAuthLockout(ipLockKey);

    const loginAt = db.recordAccountLogin(account.id);
    account.lastLoginAt = loginAt;
    account.lastSeenAt = loginAt;
    const token = db.createSession(account.id);
    setSessionCookie(req, res, token);
    res.json({ token, user: toPublicUser(account) });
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
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const cookieToken = parseCookies(req)[SESSION_COOKIE_NAME] || '';
    res.json({
      token: bearerToken || cookieToken || undefined,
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
      acc.phone = req.body.phone.trim().slice(0, 32) || undefined;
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

  // Phase 2 — Customer Profile Hub: Saved Addresses & Server-Synchronized Wishlist
  const MAX_CUSTOMER_ADDRESSES = 15;
  const MAX_CUSTOMER_WISHLIST = 100;

  function parseOptionalCoords(
    raw: unknown,
  ):
    | { ok: true; value: { lat: number; lng: number } | null | undefined }
    | { ok: false; error: string } {
    if (raw === undefined) return { ok: true, value: undefined };
    if (raw === null) return { ok: true, value: null };
    if (typeof raw !== 'object' || Array.isArray(raw)) {
      return { ok: false, error: 'Coordinates must be an object with latitude and longitude.' };
    }
    const obj = raw as { lat?: unknown; lng?: unknown };
    const latEmpty = obj.lat === undefined || obj.lat === null || obj.lat === '';
    const lngEmpty = obj.lng === undefined || obj.lng === null || obj.lng === '';
    if (latEmpty && lngEmpty) return { ok: true, value: null };
    if (latEmpty || lngEmpty) {
      return { ok: false, error: 'Provide both latitude and longitude, or omit coordinates.' };
    }
    const lat = typeof obj.lat === 'number' ? obj.lat : Number(obj.lat);
    const lng = typeof obj.lng === 'number' ? obj.lng : Number(obj.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return {
        ok: false,
        error: 'Optional coordinates must include valid latitude (-90 to 90) and longitude (-180 to 180).',
      };
    }
    return {
      ok: true,
      value: {
        lat: Math.round(lat * 1_000_000) / 1_000_000,
        lng: Math.round(lng * 1_000_000) / 1_000_000,
      },
    };
  }

  function sanitizeOptionalAddressText(raw: unknown, maxLen: number): string | undefined {
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim().slice(0, maxLen);
    return trimmed || undefined;
  }

  app.get('/api/customer/addresses', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to view saved addresses.' });
      return;
    }
    res.json({ addresses: db.getCustomerAddresses(acc.id) });
  });

  app.post('/api/customer/addresses', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to save an address.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`cust-addr:${ip}:${acc.id}`, 40, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many address updates. Please wait a few minutes.' });
      return;
    }
    const existing = db.getCustomerAddresses(acc.id);
    if (existing.length >= MAX_CUSTOMER_ADDRESSES) {
      res.status(400).json({
        error: `You can save up to ${MAX_CUSTOMER_ADDRESSES} delivery addresses. Delete an older one first.`,
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const label = typeof body.label === 'string' ? body.label.trim().slice(0, 50) : '';
    const city = typeof body.city === 'string' ? body.city.trim().slice(0, 80) : '';
    const address = typeof body.address === 'string' ? body.address.trim().slice(0, 220) : '';
    if (!label) {
      res.status(400).json({ error: 'Address label is required (e.g. Home, Office).' });
      return;
    }
    if (!city) {
      res.status(400).json({ error: 'City is required.' });
      return;
    }
    if (address.length < 3) {
      res.status(400).json({ error: 'Delivery address must be at least 3 characters.' });
      return;
    }
    if (body.isDefault !== undefined && typeof body.isDefault !== 'boolean') {
      res.status(400).json({ error: 'isDefault must be a boolean.' });
      return;
    }

    const parsedCoords = parseOptionalCoords(body.coords);
    if (!parsedCoords.ok) {
      res.status(400).json({ error: parsedCoords.error });
      return;
    }

    const created = db.createCustomerAddress({
      userId: acc.id,
      label,
      recipientName: sanitizeOptionalAddressText(body.recipientName, 80),
      recipientPhone: sanitizeOptionalAddressText(body.recipientPhone, 32),
      city,
      subcity: sanitizeOptionalAddressText(body.subcity, 80),
      address,
      landmark: sanitizeOptionalAddressText(body.landmark, 180),
      zone: sanitizeOptionalAddressText(body.zone, 80),
      coords: parsedCoords.value ?? undefined,
      isDefault: Boolean(body.isDefault),
    });

    res.status(201).json({
      ok: true,
      address: created,
      addresses: db.getCustomerAddresses(acc.id),
    });
  });

  app.patch('/api/customer/addresses/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to update an address.' });
      return;
    }
    const addrId = String(req.params.id ?? '').trim().slice(0, 80);
    if (!addrId) {
      res.status(400).json({ error: 'Address ID is required.' });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const patch: Parameters<typeof db.updateCustomerAddress>[2] = {};

    if (body.label !== undefined) {
      const label = typeof body.label === 'string' ? body.label.trim().slice(0, 50) : '';
      if (!label) {
        res.status(400).json({ error: 'Address label cannot be empty.' });
        return;
      }
      patch.label = label;
    }
    if (body.city !== undefined) {
      const city = typeof body.city === 'string' ? body.city.trim().slice(0, 80) : '';
      if (!city) {
        res.status(400).json({ error: 'City cannot be empty.' });
        return;
      }
      patch.city = city;
    }
    if (body.address !== undefined) {
      const address = typeof body.address === 'string' ? body.address.trim().slice(0, 220) : '';
      if (address.length < 3) {
        res.status(400).json({ error: 'Delivery address must be at least 3 characters.' });
        return;
      }
      patch.address = address;
    }
    if (body.recipientName !== undefined) {
      patch.recipientName = body.recipientName === null ? null : (sanitizeOptionalAddressText(body.recipientName, 80) ?? null);
    }
    if (body.recipientPhone !== undefined) {
      patch.recipientPhone = body.recipientPhone === null ? null : (sanitizeOptionalAddressText(body.recipientPhone, 32) ?? null);
    }
    if (body.subcity !== undefined) {
      patch.subcity = body.subcity === null ? null : (sanitizeOptionalAddressText(body.subcity, 80) ?? null);
    }
    if (body.landmark !== undefined) {
      patch.landmark = body.landmark === null ? null : (sanitizeOptionalAddressText(body.landmark, 180) ?? null);
    }
    if (body.zone !== undefined) {
      patch.zone = body.zone === null ? null : (sanitizeOptionalAddressText(body.zone, 80) ?? null);
    }
    if (body.coords !== undefined) {
      const parsedCoords = parseOptionalCoords(body.coords);
      if (!parsedCoords.ok) {
        res.status(400).json({ error: parsedCoords.error });
        return;
      }
      patch.coords = parsedCoords.value;
    }
    if (body.isDefault !== undefined) {
      if (typeof body.isDefault !== 'boolean') {
        res.status(400).json({ error: 'isDefault must be a boolean.' });
        return;
      }
      patch.isDefault = body.isDefault;
    }

    const result = db.updateCustomerAddress(addrId, acc.id, patch);
    if (result.status === 'not_found') {
      res.status(404).json({ error: 'Saved address not found.' });
      return;
    }
    if (result.status === 'forbidden') {
      res.status(403).json({ error: 'You do not have permission to update this address.' });
      return;
    }
    res.json({
      ok: true,
      address: result.address,
      addresses: db.getCustomerAddresses(acc.id),
    });
  });

  app.post('/api/customer/addresses/:id/default', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to set default address.' });
      return;
    }
    const addrId = String(req.params.id ?? '').trim().slice(0, 80);
    const result = db.updateCustomerAddress(addrId, acc.id, { isDefault: true });
    if (result.status === 'not_found') {
      res.status(404).json({ error: 'Saved address not found.' });
      return;
    }
    if (result.status === 'forbidden') {
      res.status(403).json({ error: 'You do not have permission to update this address.' });
      return;
    }
    res.json({
      ok: true,
      address: result.address,
      addresses: db.getCustomerAddresses(acc.id),
    });
  });

  app.delete('/api/customer/addresses/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to delete an address.' });
      return;
    }
    const addrId = String(req.params.id ?? '').trim().slice(0, 80);
    const result = db.deleteCustomerAddress(addrId, acc.id);
    if (result.status === 'not_found') {
      res.status(404).json({ error: 'Saved address not found.' });
      return;
    }
    if (result.status === 'forbidden') {
      res.status(403).json({ error: 'You do not have permission to delete this address.' });
      return;
    }
    res.json({
      ok: true,
      promotedDefaultId: result.promotedDefaultId,
      addresses: db.getCustomerAddresses(acc.id),
    });
  });

  function isProductVisibleForWishlist(
    acc: StoredAccount,
    prod: Record<string, unknown> | undefined,
  ): prod is Record<string, unknown> {
    if (!prod) return false;
    const isPublic =
      String(prod.status ?? 'published') !== 'draft' &&
      isProductPubliclyApproved(prod as { approvalStatus?: ApprovalStatus });
    if (isPublic) return true;
    return (acc.role === 'owner' || acc.role === 'merchant') && merchantCanAccessProduct(acc, prod);
  }

  function validateWishlistEntry(
    acc: StoredAccount,
    productId: string,
    variantId: string | undefined,
    catalog: Array<Record<string, unknown>>,
  ):
    | { ok: true; product: Record<string, unknown>; variant?: { id: string; size: string; color: string; stock: number } }
    | { ok: false; status: number; error: string } {
    if (!productId || productId.length > 80) {
      return { ok: false, status: 400, error: 'Valid productId is required.' };
    }
    const prod = catalog.find((p) => String(p.id ?? '') === productId);
    if (!isProductVisibleForWishlist(acc, prod)) {
      return { ok: false, status: 404, error: 'Product not found or currently unavailable.' };
    }
    if (variantId) {
      if (variantId.length > 80) {
        return { ok: false, status: 400, error: 'Invalid variantId.' };
      }
      const variants = Array.isArray(prod.variants)
        ? (prod.variants as Array<{ id?: unknown; size?: unknown; color?: unknown; stock?: unknown }>)
        : [];
      const matched = variants.find((v) => String(v.id ?? '') === variantId);
      if (!matched) {
        return { ok: false, status: 400, error: 'Selected product variant does not exist for this product.' };
      }
      return {
        ok: true,
        product: prod,
        variant: {
          id: String(matched.id),
          size: String(matched.size ?? ''),
          color: String(matched.color ?? ''),
          stock: Math.max(0, Number(matched.stock ?? 0)),
        },
      };
    }
    return { ok: true, product: prod };
  }

  function buildCustomerWishlistPayload(acc: StoredAccount, catalog = getCatalogForServer()) {
    const rawItems = db.getCustomerWishlist(acc.id);
    const items = rawItems
      .map((entry) => {
        const prod = catalog.find((p) => String(p.id ?? '') === entry.productId);
        if (!isProductVisibleForWishlist(acc, prod)) return null;
        const variants = Array.isArray(prod.variants)
          ? (prod.variants as Array<{ id?: unknown; size?: unknown; color?: unknown; stock?: unknown }>)
          : [];
        const matchedVariant = entry.variantId
          ? variants.find((v) => String(v.id ?? '') === entry.variantId)
          : undefined;
        const totalStock = variants.reduce((sum, v) => sum + Math.max(0, Number(v.stock ?? 0)), 0);
        const images = Array.isArray(prod.images) ? (prod.images as unknown[]) : [];
        const thumbnail = typeof images[0] === 'string' ? images[0] : undefined;
        return {
          ...entry,
          productName: String(prod.name ?? entry.productId),
          productNameAm: String(prod.nameAm ?? prod.name ?? entry.productId),
          price: Number(prod.price ?? 0),
          department: String(prod.department ?? ''),
          thumbnail,
          inStock: matchedVariant ? Number(matchedVariant.stock ?? 0) > 0 : totalStock > 0,
          variantSize: matchedVariant ? String(matchedVariant.size ?? '') : undefined,
          variantColor: matchedVariant ? String(matchedVariant.color ?? '') : undefined,
          variantStock: matchedVariant ? Math.max(0, Number(matchedVariant.stock ?? 0)) : undefined,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const productIds = Array.from(new Set(items.map((item) => item.productId)));
    return { items, productIds };
  }

  app.get('/api/customer/wishlist', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to view wishlist.' });
      return;
    }
    res.json(buildCustomerWishlistPayload(acc));
  });

  app.post('/api/customer/wishlist', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to update wishlist.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`cust-wish:${ip}:${acc.id}`, 80, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many wishlist updates. Please wait a few minutes.' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const productId = typeof body.productId === 'string' ? body.productId.trim() : '';
    const variantId =
      typeof body.variantId === 'string' && body.variantId.trim()
        ? body.variantId.trim()
        : undefined;

    const catalog = getCatalogForServer();
    const validation = validateWishlistEntry(acc, productId, variantId, catalog);
    if (!validation.ok) {
      res.status(validation.status).json({ error: validation.error });
      return;
    }

    const currentItems = db.getCustomerWishlist(acc.id);
    const alreadySaved = currentItems.some(
      (i) => i.productId === productId && (i.variantId ?? '') === (variantId ?? ''),
    );
    if (!alreadySaved && currentItems.length >= MAX_CUSTOMER_WISHLIST) {
      res.status(400).json({
        error: `Wishlist limit reached (${MAX_CUSTOMER_WISHLIST} items). Remove an item before adding more.`,
      });
      return;
    }

    const { item, created } = db.addCustomerWishlistItem(acc.id, productId, variantId);
    const payload = buildCustomerWishlistPayload(acc, catalog);
    res.status(created ? 201 : 200).json({
      ok: true,
      created,
      item,
      ...payload,
    });
  });

  app.post('/api/customer/wishlist/sync', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to sync wishlist.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`cust-wish-sync:${ip}:${acc.id}`, 20, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many wishlist sync requests. Please wait a few minutes.' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const candidates: Array<{ productId: string; variantId?: string }> = [];
    if (Array.isArray(body.items)) {
      for (const raw of body.items.slice(0, 50)) {
        if (raw && typeof raw === 'object') {
          const obj = raw as { productId?: unknown; variantId?: unknown };
          if (typeof obj.productId === 'string' && obj.productId.trim()) {
            candidates.push({
              productId: obj.productId.trim(),
              variantId:
                typeof obj.variantId === 'string' && obj.variantId.trim()
                  ? obj.variantId.trim()
                  : undefined,
            });
          }
        }
      }
    }
    if (Array.isArray(body.productIds)) {
      for (const rawId of body.productIds.slice(0, 50)) {
        if (typeof rawId === 'string' && rawId.trim()) {
          candidates.push({ productId: rawId.trim() });
        }
      }
    }

    const catalog = getCatalogForServer();
    let addedCount = 0;
    let skippedCount = 0;

    db.runInTransaction(() => {
      let currentCount = db.getCustomerWishlist(acc.id).length;
      const seen = new Set<string>();
      for (const candidate of candidates) {
        const dedupeKey = `${candidate.productId}::${candidate.variantId ?? ''}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        const check = validateWishlistEntry(acc, candidate.productId, candidate.variantId, catalog);
        if (!check.ok) {
          skippedCount += 1;
          continue;
        }
        const existingList = db.getCustomerWishlist(acc.id);
        const already = existingList.some(
          (i) =>
            i.productId === candidate.productId &&
            (i.variantId ?? '') === (candidate.variantId ?? ''),
        );
        if (already) continue;
        if (currentCount >= MAX_CUSTOMER_WISHLIST) {
          skippedCount += 1;
          continue;
        }
        const result = db.addCustomerWishlistItem(acc.id, candidate.productId, candidate.variantId);
        if (result.created) {
          addedCount += 1;
          currentCount += 1;
        }
      }
    });

    res.json({
      ok: true,
      addedCount,
      skippedCount,
      ...buildCustomerWishlistPayload(acc, catalog),
    });
  });

  app.delete('/api/customer/wishlist/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to remove wishlist items.' });
      return;
    }
    const targetId = String(req.params.id ?? '').trim().slice(0, 80);
    if (!targetId) {
      res.status(400).json({ error: 'Wishlist item ID or product ID is required.' });
      return;
    }

    const byIdResult = db.removeCustomerWishlistById(targetId, acc.id);
    if (byIdResult === 'forbidden') {
      res.status(403).json({ error: 'You do not have permission to remove this wishlist item.' });
      return;
    }
    if (byIdResult === 'ok') {
      res.json({ ok: true, ...buildCustomerWishlistPayload(acc) });
      return;
    }

    const variantQuery =
      typeof req.query.variantId === 'string' ? req.query.variantId.trim() : undefined;
    const removedCount = db.removeCustomerWishlistByProduct(acc.id, targetId, variantQuery);
    if (removedCount === 0) {
      res.status(404).json({ error: 'Wishlist item not found.' });
      return;
    }
    res.json({ ok: true, ...buildCustomerWishlistPayload(acc) });
  });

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

  app.get('/api/admin/staff', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || !requireStaffPermission(acc, 'manage_staff')) {
      res.status(403).json({ error: 'Staff management permission required.' });
      return;
    }
    const staff = db
      .getAllAccounts()
      .filter((a) => a.role === 'merchant' || a.role === 'owner')
      .map(toPublicUser);
    res.json({ staff });
  });

  app.get('/api/admin/customers', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['manage_orders', 'reply_support', 'manage_staff'])) {
      res.status(403).json({ error: 'Orders, support, or staff permission required to view customers.' });
      return;
    }
    const { page, limit, offset } = parsePagination(req, 50, 200);
    const { items, total } = db.getCustomersPage(limit, offset);
    const customers = items.map(toPublicUser);
    res.json({
      customers,
      pagination: buildPaginationMeta(page, limit, total, customers.length),
    });
  });

  app.post('/api/admin/staff', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || !requireStaffPermission(acc, 'manage_staff')) {
      res.status(403).json({ error: 'Staff management permission required.' });
      return;
    }
    const name = String(req.body?.name ?? '').trim();
    const identifier = normalizeIdentifier(req.body?.identifier);
    const pin = String(req.body?.pin ?? req.body?.password ?? '');
    const branchRaw = String(req.body?.assignedBranch ?? 'All');
    const assignedBranch: StoredAccount['assignedBranch'] =
      branchRaw === 'Men' || branchRaw === 'Women' || branchRaw === 'Kids' ? branchRaw : 'All';
    const department = req.body?.department ? normalizeStaffDepartment(req.body.department) : 'Operations';
    const jobTitle = String(req.body?.jobTitle ?? '').trim().slice(0, 80) || 'Branch Merchant';
    const permissionsPatch = sanitizePermissionsPatch(req.body?.permissions);

    if (!name || !identifier || pin.length < 6) {
      res.status(400).json({ error: 'Merchant name, login phone/email, and temporary PIN (6+ characters) are required.' });
      return;
    }
    if (acc.role !== 'owner' && req.body?.role === 'owner') {
      res.status(403).json({ error: 'Only Owner Admin can grant the Owner role.' });
      return;
    }
    if (permissionsPatch && acc.role !== 'owner') {
      for (const [k, v] of Object.entries(permissionsPatch)) {
        if (v === true && !requireStaffPermission(acc, k as StaffPermissionKey)) {
          res.status(403).json({ error: `Cannot grant permission "${k}" without possessing it.` });
          return;
        }
      }
    }
    const existing = db.findAccountByIdentifierOrEmail(identifier);
    const { salt, hash } = await hashSecret(pin);
    if (existing) {
      if (existing.role === 'owner') {
        if (acc.role !== 'owner') {
          res.status(403).json({ error: 'Only Owner Admin can modify Owner accounts.' });
          return;
        }
        if (existing.id !== acc.id) {
          res.status(409).json({ error: 'Cannot overwrite another Owner account.' });
          return;
        }
      }
      existing.name = name;
      existing.role = existing.role === 'owner' ? 'owner' : 'merchant';
      existing.assignedBranch = assignedBranch;
      existing.department = department;
      existing.jobTitle = jobTitle;
      if (permissionsPatch) {
        existing.permissions = { ...(existing.permissions ?? {}), ...permissionsPatch };
      }
      existing.active = true;
      existing.salt = salt;
      existing.passwordHash = hash;
      if (existing.role !== 'owner') {
        existing.mustChangePin = true;
      }
      db.upsertAccount(existing);
      db.addWorkspaceAudit({
        actorId: acc.id,
        actorName: acc.name,
        actorRole: acc.role,
        department,
        action: `Updated staff account ${existing.name}`,
        detail: `${jobTitle} · ${department} · ${assignedBranch} branch`,
        targetId: existing.id,
      });
      res.json({ staff: toPublicUser(existing) });
      return;
    }
    const created: StoredAccount = {
      id: `stf-${Date.now()}`,
      name,
      identifier,
      phone: identifier.includes('@') ? undefined : identifier,
      email: identifier.includes('@') ? identifier : undefined,
      role: 'merchant',
      assignedBranch,
      department,
      jobTitle,
      permissions: permissionsPatch,
      mustChangePin: true,
      active: true,
      salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    };
    db.upsertAccount(created);
    db.addWorkspaceAudit({
      actorId: acc.id,
      actorName: acc.name,
      actorRole: acc.role,
      department,
      action: `Invited staff member ${created.name}`,
      detail: `${jobTitle} · ${department} · ${assignedBranch} branch`,
      targetId: created.id,
    });
    res.status(201).json({ staff: toPublicUser(created) });
  });

  app.patch('/api/admin/staff/:id', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || !requireStaffPermission(acc, 'manage_staff')) {
      res.status(403).json({ error: 'Staff management permission required.' });
      return;
    }
    const target = db.findAccountById(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Staff account not found.' });
      return;
    }
    if (target.role === 'owner' && acc.role !== 'owner') {
      res.status(403).json({ error: 'Only Owner Admin can modify Owner accounts.' });
      return;
    }
    if (acc.role !== 'owner' && req.body?.role === 'owner') {
      res.status(403).json({ error: 'Only Owner Admin can grant the Owner role.' });
      return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      target.name = req.body.name.trim().slice(0, 80);
    }
    if (typeof req.body?.email === 'string') {
      const nextEmail = req.body.email.trim().toLowerCase();
      if (nextEmail) target.email = nextEmail;
    }
    if (typeof req.body?.phone === 'string') {
      target.phone = req.body.phone.trim().slice(0, 32) || undefined;
    }
    if (req.body?.avatarUrl !== undefined) {
      const safeAvatar = sanitizeAvatarUrl(req.body.avatarUrl);
      if (safeAvatar !== undefined) target.avatarUrl = safeAvatar || undefined;
    }
    if (typeof req.body?.active === 'boolean' && target.id !== acc.id) {
      target.active = req.body.active;
      if (!target.active) db.deleteAllSessionsForAccount(target.id);
    }
    const branchRaw = String(req.body?.assignedBranch ?? '');
    if (branchRaw === 'All' || branchRaw === 'Men' || branchRaw === 'Women' || branchRaw === 'Kids') {
      target.assignedBranch = branchRaw;
    }
    if (req.body?.department !== undefined) {
      target.department = normalizeStaffDepartment(req.body.department);
    }
    if (typeof req.body?.jobTitle === 'string' && req.body.jobTitle.trim()) {
      target.jobTitle = req.body.jobTitle.trim().slice(0, 80);
    }
    const permissionsPatch = sanitizePermissionsPatch(req.body?.permissions);
    if (permissionsPatch) {
      if (acc.role !== 'owner') {
        for (const [k, v] of Object.entries(permissionsPatch)) {
          if (v === true && !requireStaffPermission(acc, k as StaffPermissionKey)) {
            res.status(403).json({ error: `Cannot grant permission "${k}" without possessing it.` });
            return;
          }
        }
      }
      target.permissions = { ...(target.permissions ?? {}), ...permissionsPatch };
    }
    if (typeof req.body?.pin === 'string' && req.body.pin.trim().length > 0) {
      const nextPin = req.body.pin.trim();
      const minLen = target.role === 'owner' ? 10 : 6;
      if (nextPin.length < minLen) {
        res.status(400).json({
          error:
            target.role === 'owner'
              ? 'Owner password must be at least 10 characters.'
              : 'Staff PIN must be at least 6 characters.',
        });
        return;
      }
      const { salt, hash } = await hashSecret(nextPin);
      target.salt = salt;
      target.passwordHash = hash;
      if (target.role === 'merchant' && target.id !== acc.id) {
        target.mustChangePin = true;
        db.deleteAllSessionsForAccount(target.id);
      }
    }
    db.upsertAccount(target);
    db.addWorkspaceAudit({
      actorId: acc.id,
      actorName: acc.name,
      actorRole: acc.role,
      department: target.department ?? 'Operations',
      action: target.active
        ? `Updated role/access for ${target.name}`
        : `Suspended access for ${target.name}`,
      detail: `${target.jobTitle || 'Branch Merchant'} · ${target.department || 'Operations'} (${target.assignedBranch})`,
      targetId: target.id,
    });
    res.json({ staff: toPublicUser(target) });
  });

  app.delete('/api/admin/staff/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || !requireStaffPermission(acc, 'manage_staff')) {
      res.status(403).json({ error: 'Staff management permission required.' });
      return;
    }
    if (req.params.id === acc.id) {
      res.status(400).json({ error: 'You cannot delete the active Owner account.' });
      return;
    }
    const existing = db.findAccountById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Staff account not found.' });
      return;
    }
    if (existing.role === 'owner') {
      res.status(403).json({ error: 'Cannot delete an Owner account.' });
      return;
    }
    db.deleteAccount(req.params.id);
    if (existing) {
      db.addWorkspaceAudit({
        actorId: acc.id,
        actorName: acc.name,
        actorRole: acc.role,
        department: existing.department ?? 'Operations',
        action: `Removed staff account ${existing.name}`,
        targetId: existing.id,
      });
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/role-permissions', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || !requireStaffPermission(acc, 'manage_staff')) {
      res.status(403).json({ error: 'Staff management permission required.' });
      return;
    }
    res.json({ departmentPermissions: db.getDepartmentPermissions() });
  });

  app.put('/api/admin/role-permissions', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin access required.' });
      return;
    }
    const incoming = req.body?.departmentPermissions;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: 'Invalid departmentPermissions payload.' });
      return;
    }
    const current = db.getDepartmentPermissions();
    const next = { ...current };
    for (const dept of STAFF_DEPARTMENTS) {
      const patch = sanitizePermissionsPatch((incoming as Record<string, unknown>)[dept]);
      if (patch) {
        next[dept] = { ...current[dept], ...patch };
      }
    }
    db.saveDepartmentPermissions(next);
    db.addWorkspaceAudit({
      actorId: acc.id,
      actorName: acc.name,
      actorRole: acc.role,
      department: 'Operations',
      action: 'Updated department permission matrix',
      detail: 'Synchronized SQLite role rules across Operations, Support, Inventory, Finance & Marketing.',
    });
    res.json({ departmentPermissions: next });
  });

  app.get('/api/workspace/overview', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    const allTasks = db.getWorkspaceTasks();
    const tasks =
      acc.role === 'owner' || acc.assignedBranch === 'All'
        ? allTasks
        : allTasks.filter((t) => !t.branch || t.branch === 'All' || t.branch === acc.assignedBranch);
    const audit = db.getWorkspaceAudit(60);
    const team = db
      .getAllAccounts()
      .filter((a) => a.role === 'owner' || a.role === 'merchant')
      .map((a) => ({
        id: a.id,
        name: a.name,
        role: a.role,
        assignedBranch: a.assignedBranch,
        department: a.department ?? 'Operations',
        jobTitle: a.jobTitle ?? (a.role === 'owner' ? 'Store Owner' : 'Branch Merchant'),
        active: a.active,
        lastSeenAt: a.lastSeenAt,
      }));
    res.json({
      tasks,
      audit,
      team,
      departmentPermissions: db.getDepartmentPermissions(),
    });
  });

  app.post('/api/workspace/tasks', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    const title = String(req.body?.title ?? '').trim().slice(0, 140);
    if (!title) {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }
    const department = normalizeStaffDepartment(req.body?.department);
    const priorityRaw = String(req.body?.priority ?? 'medium');
    const priority: WorkspaceTaskPriority =
      priorityRaw === 'low' || priorityRaw === 'medium' || priorityRaw === 'high' || priorityRaw === 'urgent'
        ? priorityRaw
        : 'medium';
    const statusRaw = String(req.body?.status ?? (priority === 'urgent' ? 'urgent' : 'todo'));
    const status: WorkspaceTaskStatus =
      statusRaw === 'todo' || statusRaw === 'in_progress' || statusRaw === 'urgent' || statusRaw === 'completed'
        ? statusRaw
        : 'todo';
    const assigneeId = typeof req.body?.assigneeId === 'string' && req.body.assigneeId.trim()
      ? req.body.assigneeId.trim()
      : undefined;
    const assigneeAcc = assigneeId ? db.findAccountById(assigneeId) : null;
    const branchRaw = String(req.body?.branch ?? acc.assignedBranch);
    const branch: Department =
      acc.role === 'merchant' && acc.assignedBranch !== 'All'
        ? acc.assignedBranch
        : branchRaw === 'Men' || branchRaw === 'Women' || branchRaw === 'Kids'
          ? branchRaw
          : 'All';
    const nowIso = new Date().toISOString();
    const task: WorkspaceTask = {
      id: `tsk-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      title,
      description: String(req.body?.description ?? '').trim().slice(0, 500) || undefined,
      department,
      priority,
      status,
      assigneeId: assigneeAcc?.id ?? assigneeId,
      assigneeName: assigneeAcc?.name ?? (String(req.body?.assigneeName ?? '').trim() || undefined),
      branch,
      dueAt: typeof req.body?.dueAt === 'string' && req.body.dueAt.trim() ? req.body.dueAt.trim() : undefined,
      createdById: acc.id,
      createdByName: acc.name,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.upsertWorkspaceTask(task);
    db.addWorkspaceAudit({
      actorId: acc.id,
      actorName: acc.name,
      actorRole: acc.role,
      department,
      action: `Created task "${task.title}"`,
      detail: `${priority.toUpperCase()} priority${task.assigneeName ? ` · Assigned to ${task.assigneeName}` : ''}`,
      targetId: task.id,
    });
    res.status(201).json({ task });
  });

  app.patch('/api/workspace/tasks/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    const existing = db.getWorkspaceTaskById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Workspace task not found.' });
      return;
    }
    if (
      acc.role === 'merchant' &&
      acc.assignedBranch !== 'All' &&
      existing.branch &&
      existing.branch !== 'All' &&
      existing.branch !== acc.assignedBranch
    ) {
      res.status(403).json({ error: `Branch access denied. Assigned branch: ${acc.assignedBranch}.` });
      return;
    }
    const statusRaw = String(req.body?.status ?? '');
    if (statusRaw === 'todo' || statusRaw === 'in_progress' || statusRaw === 'urgent' || statusRaw === 'completed') {
      existing.status = statusRaw;
    }
    const priorityRaw = String(req.body?.priority ?? '');
    if (priorityRaw === 'low' || priorityRaw === 'medium' || priorityRaw === 'high' || priorityRaw === 'urgent') {
      existing.priority = priorityRaw;
    }
    if (req.body?.department !== undefined) {
      existing.department = normalizeStaffDepartment(req.body.department);
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      existing.title = req.body.title.trim().slice(0, 140);
    }
    if (req.body?.assigneeId !== undefined) {
      const aid = String(req.body.assigneeId || '').trim();
      const targetAcc = aid ? db.findAccountById(aid) : null;
      existing.assigneeId = targetAcc?.id || undefined;
      existing.assigneeName = targetAcc?.name || undefined;
    }
    existing.updatedAt = new Date().toISOString();
    db.upsertWorkspaceTask(existing);
    db.addWorkspaceAudit({
      actorId: acc.id,
      actorName: acc.name,
      actorRole: acc.role,
      department: existing.department,
      action: `Marked "${existing.title}" as ${existing.status.replace('_', ' ')}`,
      targetId: existing.id,
    });
    res.json({ task: existing });
  });

  app.delete('/api/workspace/tasks/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    const existing = db.getWorkspaceTaskById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Workspace task not found.' });
      return;
    }
    if (acc.role !== 'owner' && existing.createdById !== acc.id) {
      res.status(403).json({ error: 'Only Owner or task creator can delete this task.' });
      return;
    }
    db.deleteWorkspaceTask(existing.id);
    db.addWorkspaceAudit({
      actorId: acc.id,
      actorName: acc.name,
      actorRole: acc.role,
      department: existing.department,
      action: `Removed task "${existing.title}"`,
      targetId: existing.id,
    });
    res.json({ ok: true });
  });

  app.get('/api/admin/system-capacity', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin access required.' });
      return;
    }
    const productsCount = getCatalogForServer().length;
    const stats = db.getStorageStats();
    res.json({
      ...stats,
      sqliteBytes: stats.dbSizeBytes,
      accountsCount: stats.counts.accounts,
      ordersCount: stats.counts.orders,
      productsCount,
      notificationsCount: stats.counts.notifications,
      supportCount: stats.counts.supportMessages,
      waitlistCount: stats.counts.waitlist,
      freeResources: {
        database: 'Node 22 Built-in SQLite WAL (Free, persistent local disk)',
        mediaStorage: mediaStore.isR2Enabled()
          ? 'Cloudflare R2 Object Storage (10GB Free, Zero Egress)'
          : 'Local /uploads Disk + Content-Addressed WebP (Free, Zero-Config)',
        aiProviders: getConfiguredAiSources(),
        emailConfigured: hasFreeEmailProviderConfigured(),
        pushNotifications: 'Expo Push API (Free unlimited push delivery)',
      },
    });
  });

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

  app.post('/api/support', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`support:${ip}`, 12, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many support requests. Please wait a few minutes.' });
      return;
    }
    const customerName = String(req.body?.customerName ?? '').trim().slice(0, 80);
    const contact = String(req.body?.contact ?? '').trim().slice(0, 80);
    const message = String(req.body?.message ?? '').trim().slice(0, 800);
    const topic = String(req.body?.topic ?? 'Order Support').trim().slice(0, 80);
    const orderId = String(req.body?.orderId ?? '').trim().slice(0, 40) || undefined;
    let department = String(req.body?.department ?? '').trim().slice(0, 20) || undefined;
    if (!customerName || !contact || !message) {
      res.status(400).json({ error: 'Name, contact phone/email, and support message are required.' });
      return;
    }

    const catalog = getCatalogForServer();
    const linkedOrder = orderId ? db.getOrderById(orderId) : null;
    if (!department && linkedOrder) {
      const orderDepts = Array.from(resolveOrderDepartments(linkedOrder, catalog));
      if (orderDepts.length === 1) {
        department = orderDepts[0];
      }
    }

    const created: StoredSupport = {
      id: `sup-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      orderId,
      customerName,
      contact,
      department,
      topic,
      message,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    db.upsertSupport(created);

    const firstLine = linkedOrder?.items?.[0];
    const firstProd = firstLine ? catalog.find((p) => p.id === firstLine.productId) : undefined;
    const itemSummary = buildItemSummaryFromProduct(firstProd, {
      productName: firstLine?.productName,
      color: firstLine?.color,
      size: firstLine?.size,
      quantity: firstLine?.quantity,
      price: firstLine?.unitPrice,
    });
    const alertDept: Department =
      department === 'Men' || department === 'Women' || department === 'Kids' ? department : 'All';

    db.createNotification({
      title: orderId ? `Customer Message · ${orderId}` : `Support Request · ${topic}`,
      titleAm: orderId ? `የደንበኛ መልዕክት · ${orderId}` : `የድጋፍ መልዕክት · ${topic}`,
      body: `${customerName} (${contact}): ${message}`,
      bodyAm: `${customerName} (${contact}): ${message}`,
      kind: 'support',
      orderId,
      productId: firstLine?.productId,
      department: alertDept,
      targetRole: 'staff',
      actionType: 'support',
      itemSummary,
    });

    res.status(201).json({ supportMessage: created });
  });

  app.get('/api/support', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to view support messages.' });
      return;
    }
    const allMessages = db.getSupportMessages();
    if (acc.role === 'owner') {
      res.json({ messages: allMessages });
      return;
    }
    if (acc.role === 'merchant') {
      if (!requireAnyStaffPermission(acc, ['reply_support', 'verify_payments'])) {
        res.status(403).json({ error: 'Support reply or payment verification permission required.' });
        return;
      }
      res.json({
        messages:
          acc.assignedBranch === 'All'
            ? allMessages
            : allMessages.filter((m) => merchantCanAccessSupport(acc, m)),
      });
      return;
    }
    const accIdentifiers = new Set(
      [acc.identifier, acc.email, acc.phone]
        .filter(Boolean)
        .map((s) => String(s).trim().toLowerCase()),
    );
    const accPhone = normalizePhoneDigits(acc.phone || acc.identifier);
    res.json({
      messages: allMessages.filter((m) => {
        const contactLower = m.contact.trim().toLowerCase();
        if (accIdentifiers.has(contactLower)) return true;
        if (accPhone.length >= 9 && normalizePhoneDigits(m.contact) === accPhone) return true;
        return false;
      }),
    });
  });

  app.patch('/api/support/:id', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    const msg = db.getSupportMessageById(req.params.id);
    if (!msg) {
      res.status(404).json({ error: 'Support message not found.' });
      return;
    }
    if (!merchantCanAccessSupport(acc, msg)) {
      res.status(403).json({ error: `Branch access denied. Assigned branch: ${acc.assignedBranch}.` });
      return;
    }

    const decision = req.body?.decision;
    if (decision !== undefined && decision !== 'verified' && decision !== 'rejected') {
      res.status(400).json({ error: 'Decision must be "verified" or "rejected".' });
      return;
    }
    if (decision && !requireStaffPermission(acc, 'verify_payments')) {
      res.status(403).json({ error: 'Payment verification permission required.' });
      return;
    }
    const touchesSupportFields =
      typeof req.body?.reply === 'string' ||
      req.body?.status === 'open' ||
      req.body?.status === 'resolved';
    if (!decision && touchesSupportFields && !requireStaffPermission(acc, 'reply_support')) {
      res.status(403).json({ error: 'Support reply permission required.' });
      return;
    }
    if (!decision && !touchesSupportFields && !requireAnyStaffPermission(acc, ['reply_support', 'verify_payments'])) {
      res.status(403).json({ error: 'Support reply or payment verification permission required.' });
      return;
    }

    const linkedOrder = msg.orderId ? db.getOrderById(msg.orderId) : null;
    if (decision && linkedOrder && !merchantCanAccessOrder(acc, linkedOrder)) {
      res.status(403).json({ error: `Order belongs to another branch (your branch: ${acc.assignedBranch}).` });
      return;
    }

    let updatedOrder: StoredOrder | null = null;
    db.runInTransaction(() => {
      if (typeof req.body?.reply === 'string') {
        msg.reply = req.body.reply.trim().slice(0, 800);
      }
      if (req.body?.status === 'open' || req.body?.status === 'resolved') {
        msg.status = req.body.status;
      }
      if (decision) {
        msg.verificationStatus = decision;
        msg.status = 'resolved';
        msg.resolvedBy = acc.name;
        msg.resolvedAt = new Date().toISOString();
        if (!msg.reply) {
          msg.reply =
            decision === 'verified'
              ? `Payment verified by ${acc.name}.`
              : `Payment reference could not be matched by ${acc.name}. Please double-check your receipt reference.`;
        }
      } else if (msg.status === 'resolved' && !msg.resolvedAt) {
        msg.resolvedBy = acc.name;
        msg.resolvedAt = new Date().toISOString();
      }
      db.upsertSupport(msg);

      if (decision && linkedOrder) {
        const nextPayStatus: PaymentVerificationStatus =
          decision === 'verified' ? 'merchant_verified' : 'rejected';
        linkedOrder.paymentStatus = nextPayStatus;
        linkedOrder.paymentVerifiedAt = new Date().toISOString();
        linkedOrder.paymentVerifiedBy = acc.name;
        db.upsertOrder(linkedOrder);
        db.updatePaymentVerificationByOrder(linkedOrder.id, nextPayStatus, acc.name);
        db.resolveManualVerificationTicketsByOrder(linkedOrder.id, decision, acc.name, msg.reply);
        updatedOrder = linkedOrder;

        const firstLinePay = linkedOrder.items[0];
        const firstProdPay = firstLinePay
          ? getCatalogForServer().find((p) => p.id === firstLinePay.productId)
          : undefined;
        db.createNotification({
          userId: linkedOrder.userId,
          contact: linkedOrder.customerEmail || linkedOrder.customerPhone,
          title:
            decision === 'verified'
              ? `Payment Confirmed: ${linkedOrder.id}`
              : `Payment Issue: ${linkedOrder.id}`,
          titleAm:
            decision === 'verified'
              ? `ክፍያ ተረጋግጧል፦ ${linkedOrder.id}`
              : `የክፍያ ማረጋገጫ ችግር፦ ${linkedOrder.id}`,
          body:
            decision === 'verified'
              ? `Belika staff confirmed your ETB ${linkedOrder.total.toLocaleString('en-US')} transfer for Order ${linkedOrder.id}.`
              : `We could not match your payment reference for Order ${linkedOrder.id}. Please contact Belika Support.`,
          bodyAm:
            decision === 'verified'
              ? `ለትዕዛዝ ${linkedOrder.id} የከፈሉት ETB ${linkedOrder.total.toLocaleString('en-US')} በሱቃችን ተረጋግጧል።`
              : `ለትዕዛዝ ${linkedOrder.id} የላኩት የክፍያ ማረጋገጫ አልተዛመደም። እባክዎ ድጋፍን ያግኙ።`,
          kind: 'order',
          orderId: linkedOrder.id,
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
      } else if (msg.reply) {
        const firstLine = linkedOrder?.items?.[0];
        const firstProd = firstLine
          ? getCatalogForServer().find((p) => p.id === firstLine.productId)
          : undefined;
        db.createNotification({
          contact: msg.contact,
          title: `Support Reply: ${msg.topic}`,
          titleAm: `የድጋፍ መልስ፦ ${msg.topic}`,
          body: msg.reply,
          bodyAm: msg.reply,
          kind: 'support',
          orderId: msg.orderId,
          productId: firstLine?.productId,
          targetRole: 'customer',
          actionType: 'support',
          itemSummary: buildItemSummaryFromProduct(firstProd, {
            productName: firstLine?.productName,
            color: firstLine?.color,
            size: firstLine?.size,
            quantity: firstLine?.quantity,
            price: firstLine?.unitPrice,
          }),
        });
      }
    });

    if (msg.reply) {
      const targetAcc = db.findAccountByIdentifierOrEmail(msg.contact);
      if (targetAcc?.expoPushToken) {
        void sendFreeExpoPushNotification({
          expoPushToken: targetAcc.expoPushToken,
          title: `Belika Support: ${msg.topic}`,
          body: msg.reply,
          data: { kind: 'support', orderId: msg.orderId },
        });
      }
    }

    res.json({ supportMessage: msg, ...(updatedOrder ? { order: updatedOrder } : {}) });
  });

  // Restock Waitlist Persistence Endpoints (PII & management routes restricted to staff)
  app.get('/api/waitlist', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required to view waitlist.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['adjust_stock', 'reply_support', 'manage_orders'])) {
      res.status(403).json({ error: 'Stock, support, or order permission required to view waitlist.' });
      return;
    }
    const allWaitlist = db.getWaitlist();
    if (acc.role === 'owner' || acc.assignedBranch === 'All') {
      res.json({ waitlist: allWaitlist });
      return;
    }
    const catalog = getCatalogForServer();
    res.json({
      waitlist: allWaitlist.filter((entry) => {
        const prod = catalog.find((p) => p.id === entry.productId);
        return merchantCanAccessProduct(acc, prod);
      }),
    });
  });

  app.get('/api/waitlist/mine', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Sign in to view your restock alerts.' });
      return;
    }
    const accEmails = new Set(
      [acc.email, acc.identifier]
        .filter((v): v is string => Boolean(v && v.includes('@')))
        .map((v) => v.trim().toLowerCase()),
    );
    const accPhone = normalizePhoneDigits(acc.phone || acc.identifier);
    const mine = db.getWaitlist().filter((entry) => {
      const entryEmail = (entry.email || '').trim().toLowerCase();
      if (entryEmail && accEmails.has(entryEmail)) return true;
      const entryPhone = normalizePhoneDigits(entry.phone);
      if (accPhone.length >= 9 && entryPhone === accPhone) return true;
      return false;
    });
    res.json({ waitlist: mine });
  });

  app.post('/api/waitlist', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`waitlist-sub:${ip}`, 15, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many restock alert requests. Please wait a few minutes.' });
      return;
    }
    const productId = String(req.body?.productId ?? '').trim().slice(0, 80);
    const productName = String(req.body?.productName ?? '').trim().slice(0, 140);
    const variantId = String(req.body?.variantId ?? '').trim().slice(0, 80) || undefined;
    const size = String(req.body?.size ?? 'Standard').trim().slice(0, 40);
    const color = String(req.body?.color ?? 'Default').trim().slice(0, 60);
    const email = String(req.body?.email ?? '').trim().slice(0, 120) || undefined;
    const phone = String(req.body?.phone ?? '').trim().slice(0, 40) || undefined;
    const id = `wl-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

    if (!productId || !productName || (!email && !phone)) {
      res.status(400).json({ error: 'Product and contact email or phone are required.' });
      return;
    }

    const existing = db.getWaitlist().find(
      (item) =>
        item.productId === productId &&
        item.size.toLowerCase() === size.toLowerCase() &&
        item.color.toLowerCase() === color.toLowerCase() &&
        (email ? (item.email ?? '').toLowerCase() === email.toLowerCase() : (item.phone ?? '') === phone) &&
        item.status === 'pending',
    );
    if (existing) {
      res.json({ entry: existing, deduplicated: true });
      return;
    }

    const created: StoredWaitlist = {
      id,
      productId,
      productName,
      variantId,
      size,
      color,
      email,
      phone,
      createdAt: new Date().toISOString(),
      dismissedAlert: false,
      status: 'pending',
    };
    db.upsertWaitlist(created);
    res.status(201).json({ entry: created });
  });

  app.post('/api/waitlist/notify-batch', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['adjust_stock', 'reply_support'])) {
      res.status(403).json({ error: 'Stock or support permission required to notify waitlist.' });
      return;
    }
    const ids = Array.isArray(req.body?.ids)
      ? req.body.ids.filter((id: unknown): id is string => typeof id === 'string')
      : [];
    if (ids.length === 0) {
      res.json({ updated: 0 });
      return;
    }
    const catalog = getCatalogForServer();
    const idSet = new Set(ids);
    const nowIso = new Date().toISOString();
    let updated = 0;
    for (const item of db.getWaitlist()) {
      const prod = catalog.find((p) => p.id === item.productId);
      if (!merchantCanAccessProduct(acc, prod)) continue;
      if (idSet.has(item.id) && item.status !== 'notified') {
        updated += 1;
        const nextItem: StoredWaitlist = {
          ...item,
          status: 'notified',
          notifiedAt: nowIso,
          dismissedAlert: false,
        };
        db.upsertWaitlist(nextItem);
        const contact = item.email || item.phone;
        if (contact) {
          db.createNotification({
            contact,
            title: `Back in Stock: ${item.productName}`,
            titleAm: `እቃ ተመልሷል፦ ${item.productName}`,
            body: `${item.productName} (${item.size} · ${item.color}) is available to order again.`,
            bodyAm: `${item.productName} (${item.size} · ${item.color}) አሁን መግዛት ይችላሉ።`,
            kind: 'waitlist',
            productId: item.productId,
            variantId: item.variantId,
            department: prod?.department ? (String(prod.department) as Department) : undefined,
            targetRole: 'customer',
            actionType: 'product',
            itemSummary: buildItemSummaryFromProduct(prod, {
              productName: item.productName,
              color: item.color,
              size: item.size,
            }),
          });
        }
      }
    }
    res.json({ updated });
  });

  app.patch('/api/waitlist/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['adjust_stock', 'reply_support'])) {
      res.status(403).json({ error: 'Stock or support permission required to update waitlist.' });
      return;
    }
    const target = db.getWaitlistById(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Waitlist entry not found.' });
      return;
    }
    const prod = getCatalogForServer().find((p) => p.id === target.productId);
    if (!merchantCanAccessProduct(acc, prod)) {
      res.status(403).json({ error: `Branch access denied. Assigned branch: ${acc.assignedBranch}.` });
      return;
    }
    if (req.body?.status === 'pending' || req.body?.status === 'notified') {
      target.status = req.body.status;
      target.notifiedAt = req.body.status === 'notified' ? new Date().toISOString() : undefined;
    }
    if (typeof req.body?.dismissedAlert === 'boolean') {
      target.dismissedAlert = req.body.dismissedAlert;
    }
    db.upsertWaitlist(target);
    res.json({ entry: target });
  });

  app.delete('/api/waitlist/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['adjust_stock', 'reply_support'])) {
      res.status(403).json({ error: 'Stock or support permission required to remove waitlist entries.' });
      return;
    }
    const target = db.getWaitlistById(req.params.id);
    if (target) {
      const prod = getCatalogForServer().find((p) => p.id === target.productId);
      if (!merchantCanAccessProduct(acc, prod)) {
        res.status(403).json({ error: `Branch access denied. Assigned branch: ${acc.assignedBranch}.` });
        return;
      }
    }
    db.deleteWaitlist(req.params.id);
    res.json({ ok: true });
  });

  // Catalog, Categories, Reviews, Promos, Approvals, Walk-In Sales & Stock Endpoints
  app.get('/api/categories', (_req, res) => {
    res.json({ categories: db.getCategories() });
  });

  app.put('/api/categories', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['approve_products', 'adjust_stock'])) {
      res.status(403).json({ error: 'Product or stock permission required to update categories.' });
      return;
    }
    const incoming = req.body?.categories;
    if (!Array.isArray(incoming)) {
      res.status(400).json({ error: 'Categories array is required.' });
      return;
    }
    const isScopedMerchant = acc.role === 'merchant' && acc.assignedBranch !== 'All';
    const sanitizedIncoming: StoreCategory[] = incoming
      .filter((c): c is Partial<StoreCategory> => Boolean(c && typeof c === 'object' && c.name))
      .slice(0, 120)
      .map((c, idx) => ({
        id: String(c.id || `cat-${Date.now()}-${idx}`).trim().slice(0, 80),
        name: String(c.name).trim().slice(0, 80),
        nameAm: String(c.nameAm || c.name).trim().slice(0, 80),
        department: isScopedMerchant
          ? acc.assignedBranch
          : c.department === 'Men' || c.department === 'Women' || c.department === 'Kids'
            ? c.department
            : 'All',
        subcategories: Array.isArray(c.subcategories)
          ? c.subcategories.map((s) => String(s).trim()).filter(Boolean).slice(0, 40)
          : [],
        accentColor: String(c.accentColor || '#0B0B0A').trim().slice(0, 20),
        isCustom: Boolean(c.isCustom),
      }));

    if (isScopedMerchant) {
      const preservedOther = db
        .getCategories()
        .filter((cat) => cat.department !== acc.assignedBranch);
      db.saveCategories([...preservedOther, ...sanitizedIncoming]);
    } else {
      db.saveCategories(sanitizedIncoming);
    }
    res.json({ categories: db.getCategories() });
  });

  app.post('/api/categories', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['approve_products', 'adjust_stock'])) {
      res.status(403).json({ error: 'Product or stock permission required to create categories.' });
      return;
    }
    const name = String(req.body?.name ?? '').trim().slice(0, 80);
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const forcedDept: Department =
      acc.role === 'merchant' && acc.assignedBranch !== 'All'
        ? acc.assignedBranch
        : req.body?.department === 'Men' ||
            req.body?.department === 'Women' ||
            req.body?.department === 'Kids'
          ? req.body.department
          : 'All';
    const cat: StoreCategory = {
      id: String(req.body?.id || `cat-${Date.now()}`).trim().slice(0, 80),
      name,
      nameAm: String(req.body?.nameAm || name).trim().slice(0, 80),
      department: forcedDept,
      subcategories: Array.isArray(req.body?.subcategories)
        ? req.body.subcategories.map((s: unknown) => String(s).trim()).filter(Boolean).slice(0, 40)
        : [],
      accentColor: String(req.body?.accentColor || '#0B0B0A').trim().slice(0, 20),
      isCustom: req.body?.isCustom !== undefined ? Boolean(req.body.isCustom) : true,
    };
    db.upsertCategory(cat);
    res.status(201).json({ category: cat, categories: db.getCategories() });
  });

  app.delete('/api/categories/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['approve_products', 'adjust_stock'])) {
      res.status(403).json({ error: 'Product or stock permission required to delete categories.' });
      return;
    }
    if (acc.role === 'merchant' && acc.assignedBranch !== 'All') {
      const targetCat = db.getCategories().find((c) => c.id === req.params.id);
      if (targetCat && targetCat.department !== acc.assignedBranch) {
        res.status(403).json({ error: `Branch access denied. Assigned branch: ${acc.assignedBranch}.` });
        return;
      }
    }
    db.deleteCategory(req.params.id);
    res.json({ ok: true, categories: db.getCategories() });
  });

  app.get('/api/products', (req, res) => {
    const publicProducts = getCatalogForServer().filter((p) =>
      isProductPubliclyApproved({
        status: p.status === 'draft' ? 'draft' : 'published',
        approvalStatus: normalizeApprovalStatus(p.approvalStatus),
      }),
    );
    if (req.query.page !== undefined || req.query.limit !== undefined) {
      const { page, limit, offset } = parsePagination(req, 100, 500);
      const paged = publicProducts.slice(offset, offset + limit);
      res.json({
        products: paged,
        pagination: buildPaginationMeta(page, limit, publicProducts.length, paged.length),
      });
      return;
    }
    res.json({ products: publicProducts, total: publicProducts.length });
  });

  app.get('/api/admin/products', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['approve_products', 'adjust_stock', 'manage_orders'])) {
      res.status(403).json({ error: 'Product, stock, or order permission required to view admin catalog.' });
      return;
    }
    const fullCatalog = getCatalogForServer();
    const scoped =
      acc.role === 'owner' || acc.assignedBranch === 'All'
        ? fullCatalog
        : fullCatalog.filter((p) => p.department === acc.assignedBranch);
    const { page, limit, offset } = parsePagination(req, 50, 250);
    const paged = scoped.slice(offset, offset + limit);
    res.json({
      products: paged,
      pagination: buildPaginationMeta(page, limit, scoped.length, paged.length),
    });
  });

  app.post('/api/admin/media/upload', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['approve_products', 'adjust_stock'])) {
      res.status(403).json({ error: 'Product or stock permission required to upload media.' });
      return;
    }
    const rawItems = Array.isArray(req.body?.images) ? req.body.images.slice(0, 8) : [];
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Provide at least one image payload.' });
      return;
    }
    try {
      const uploaded: Array<{ fullUrl: string; thumbnailUrl: string; storage: 'r2' | 'disk' }> = [];
      for (const entry of rawItems) {
        const fullRaw =
          typeof entry === 'string'
            ? entry
            : entry && typeof entry === 'object' && typeof (entry as { full?: unknown }).full === 'string'
              ? String((entry as { full: string }).full)
              : '';
        const thumbRaw =
          entry && typeof entry === 'object' && typeof (entry as { thumbnail?: unknown }).thumbnail === 'string'
            ? String((entry as { thumbnail: string }).thumbnail)
            : '';

        if (!isSafeProductImageRef(fullRaw)) {
          res.status(400).json({ error: 'Invalid or unsupported image format.' });
          return;
        }
        const storedFull = fullRaw.startsWith('data:image/')
          ? await mediaStore.storeDataUrl(fullRaw)
          : { ok: true as const, url: fullRaw.trim(), storage: (mediaStore.isR2Enabled() ? 'r2' : 'disk') as 'r2' | 'disk', bytes: 0 };
        if (!storedFull.ok) {
          res.status(400).json({ error: storedFull.error });
          return;
        }
        let thumbnailUrl = storedFull.url;
        if (thumbRaw && isSafeProductImageRef(thumbRaw)) {
          if (thumbRaw.startsWith('data:image/')) {
            const storedThumb = await mediaStore.storeDataUrl(thumbRaw);
            if (storedThumb.ok) thumbnailUrl = storedThumb.url;
          } else {
            thumbnailUrl = thumbRaw.trim();
          }
        }
        uploaded.push({
          fullUrl: storedFull.url,
          thumbnailUrl,
          storage: storedFull.storage,
        });
      }
      res.json({ ok: true, items: uploaded });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to store uploaded media.',
      });
    }
  });

  const normalizeAdminProductRecord = async (
    item: Record<string, unknown>,
    existing: Record<string, unknown> | undefined,
    acc: StoredAccount,
    isOwner: boolean,
    isScopedMerchant: boolean,
    nowIso: string,
    newlySubmittedForApproval: Array<Record<string, unknown>>,
  ): Promise<Record<string, unknown>> => {
    const pid = String(item.id);
    const rawDept =
      item.department === 'Men' || item.department === 'Women' || item.department === 'Kids'
        ? item.department
        : existing?.department === 'Men' || existing?.department === 'Women' || existing?.department === 'Kids'
          ? existing.department
          : 'Women';
    const effectiveDept: BranchDepartment = isScopedMerchant
      ? (acc.assignedBranch as BranchDepartment)
      : (rawDept as BranchDepartment);

    let approvalStatus: ApprovalStatus;
    const approvalNote =
      typeof item.approvalNote === 'string'
        ? item.approvalNote
        : typeof existing?.approvalNote === 'string'
          ? existing.approvalNote
          : undefined;
    let approvedBy =
      typeof item.approvedBy === 'string'
        ? item.approvedBy
        : typeof existing?.approvedBy === 'string'
          ? existing.approvedBy
          : undefined;
    let approvedAt =
      typeof item.approvedAt === 'string'
        ? item.approvedAt
        : typeof existing?.approvedAt === 'string'
          ? existing.approvedAt
          : undefined;
    const submittedBy =
      typeof item.submittedBy === 'string'
        ? item.submittedBy
        : typeof existing?.submittedBy === 'string'
          ? existing.submittedBy
          : acc.name;

    if (isOwner) {
      approvalStatus =
        item.approvalStatus === 'pending_approval' ||
        item.approvalStatus === 'rejected' ||
        item.approvalStatus === 'approved'
          ? item.approvalStatus
          : existing
            ? normalizeApprovalStatus(existing.approvalStatus)
            : 'approved';
      if (approvalStatus === 'approved' && !approvedBy) {
        approvedBy = acc.name;
        approvedAt = approvedAt || nowIso;
      }
    } else {
      const prevStatus = existing ? normalizeApprovalStatus(existing.approvalStatus) : null;
      if (!existing || prevStatus !== 'approved' || item.approvalStatus === 'pending_approval') {
        approvalStatus = 'pending_approval';
        if (!existing || prevStatus !== 'pending_approval') {
          newlySubmittedForApproval.push({
            ...item,
            department: effectiveDept,
            approvalStatus,
            submittedBy,
          });
        }
      } else {
        approvalStatus = 'approved';
      }
    }

    const rawImages = Array.isArray(item.images) ? item.images.filter(isSafeProductImageRef).slice(0, 8) : undefined;
    const cleanImages = rawImages
      ? await Promise.all(rawImages.map((imgRef) => mediaStore.externalizeImageRef(imgRef)))
      : undefined;

    const rawThumbnails = Array.isArray(item.thumbnails)
      ? item.thumbnails.filter(isSafeProductImageRef).slice(0, 8)
      : undefined;
    const cleanThumbnails = rawThumbnails
      ? await Promise.all(rawThumbnails.map((imgRef) => mediaStore.externalizeImageRef(imgRef)))
      : undefined;

    const rawThumbnail = isSafeProductImageRef(item.thumbnail) ? item.thumbnail.trim() : undefined;
    const cleanThumbnail = rawThumbnail
      ? await mediaStore.externalizeImageRef(rawThumbnail)
      : cleanThumbnails?.[0] ?? cleanImages?.[0];

    const { thumbnail: _rawThumb, thumbnails: _rawThumbs, images: _rawImgs, ...restItem } = item;
    return {
      ...restItem,
      id: pid,
      ...(cleanImages && cleanImages.length > 0 ? { images: cleanImages } : {}),
      ...(cleanThumbnails && cleanThumbnails.length > 0 ? { thumbnails: cleanThumbnails } : {}),
      ...(cleanThumbnail ? { thumbnail: cleanThumbnail } : {}),
      department: effectiveDept,
      approvalStatus,
      approvalNote,
      approvedBy,
      approvedAt,
      submittedBy,
    };
  };

  app.post('/api/admin/products/upsert', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['approve_products', 'adjust_stock'])) {
      res.status(403).json({ error: 'Product or stock permission required to save product.' });
      return;
    }
    const rawProduct = req.body?.product;
    if (!rawProduct || typeof rawProduct !== 'object' || typeof (rawProduct as { id?: unknown }).id !== 'string') {
      res.status(400).json({ error: 'Valid product object with id is required.' });
      return;
    }

    const existingCatalog = getCatalogForServer();
    const pid = String((rawProduct as { id: string }).id);
    const existingIdx = existingCatalog.findIndex((p) => String(p.id) === pid);
    const existing = existingIdx >= 0 ? existingCatalog[existingIdx] : undefined;
    const isOwner = acc.role === 'owner';
    const isScopedMerchant = acc.role === 'merchant' && acc.assignedBranch !== 'All';
    const nowIso = new Date().toISOString();
    const newlySubmittedForApproval: Array<Record<string, unknown>> = [];

    const normalized = await normalizeAdminProductRecord(
      rawProduct as Record<string, unknown>,
      existing,
      acc,
      isOwner,
      isScopedMerchant,
      nowIso,
      newlySubmittedForApproval,
    );

    const nextCatalog =
      existingIdx >= 0
        ? existingCatalog.map((p, idx) => (idx === existingIdx ? normalized : p))
        : [normalized, ...existingCatalog];
    db.saveProducts(nextCatalog);

    for (const pendingItem of newlySubmittedForApproval) {
      const dept = (pendingItem.department as Department) || acc.assignedBranch;
      const pname = String(pendingItem.name ?? pid);
      const price = Number(pendingItem.price ?? 0);
      db.createNotification({
        title: `Approval Needed: ${pname}`,
        titleAm: `ማረጋገጫ ያስፈልጋል፦ ${pname}`,
        body: `${acc.name} (${dept}) uploaded "${pname}" (ETB ${price.toLocaleString('en-US')}) for Owner approval.`,
        bodyAm: `${acc.name} (${dept}) "${pname}" (ETB ${price.toLocaleString('en-US')}) ለባለቤት ማረጋገጫ ልከዋል።`,
        kind: 'approval',
        productId: pid,
        department: dept,
        targetRole: 'owner',
        actionType: 'approval',
        itemSummary: buildItemSummaryFromProduct(pendingItem, {
          productName: pname,
          price,
        }),
      });
    }

    res.json({ ok: true, product: normalized, count: nextCatalog.length });
  });

  app.put('/api/admin/products', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['approve_products', 'adjust_stock'])) {
      res.status(403).json({ error: 'Product or stock permission required to update catalog.' });
      return;
    }
    const incoming = req.body?.products;
    if (!Array.isArray(incoming)) {
      res.status(400).json({ error: 'Products array is required.' });
      return;
    }
    const existingCatalog = getCatalogForServer();
    const existingMap = new Map<string, Record<string, unknown>>();
    for (const p of existingCatalog) {
      existingMap.set(String(p.id), p);
    }

    const isOwner = acc.role === 'owner';
    const isScopedMerchant = acc.role === 'merchant' && acc.assignedBranch !== 'All';
    const nowIso = new Date().toISOString();
    const newlySubmittedForApproval: Array<Record<string, unknown>> = [];

    const filteredIncoming = incoming
      .filter((item): item is Record<string, unknown> =>
        Boolean(item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string'),
      )
      .slice(0, 10_000);

    const normalizedIncoming = await Promise.all(
      filteredIncoming.map((item) =>
        normalizeAdminProductRecord(
          item,
          existingMap.get(String(item.id)),
          acc,
          isOwner,
          isScopedMerchant,
          nowIso,
          newlySubmittedForApproval,
        ),
      ),
    );

    let mergedCatalog: Array<Record<string, unknown>>;
    if (isScopedMerchant) {
      // Preserve other departments completely so a branch merchant cannot overwrite or drop them
      const otherBranches = existingCatalog.filter((p) => p.department !== acc.assignedBranch);
      mergedCatalog = [...otherBranches, ...normalizedIncoming];
    } else {
      mergedCatalog = normalizedIncoming;
    }

    db.saveProducts(mergedCatalog);

    for (const pendingItem of newlySubmittedForApproval) {
      const dept = (pendingItem.department as Department) || acc.assignedBranch;
      const pid = String(pendingItem.id);
      const pname = String(pendingItem.name ?? pid);
      const price = Number(pendingItem.price ?? 0);
      db.createNotification({
        title: `Approval Needed: ${pname}`,
        titleAm: `ማረጋገጫ ያስፈልጋል፦ ${pname}`,
        body: `${acc.name} (${dept}) uploaded "${pname}" (ETB ${price.toLocaleString('en-US')}) for Owner approval.`,
        bodyAm: `${acc.name} (${dept}) "${pname}" (ETB ${price.toLocaleString('en-US')}) ለባለቤት ማረጋገጫ ልከዋል።`,
        kind: 'approval',
        productId: pid,
        department: dept,
        targetRole: 'owner',
        actionType: 'approval',
        itemSummary: buildItemSummaryFromProduct(pendingItem, {
          productName: pname,
          price,
        }),
      });
    }

    const updatedCatalog = getCatalogForServer();
    const scopedResponse = isScopedMerchant
      ? updatedCatalog.filter((p) => p.department === acc.assignedBranch)
      : updatedCatalog;
    res.json({ ok: true, count: scopedResponse.length, products: scopedResponse });
  });

  app.post('/api/admin/products/:id/approval', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Only Owner Admin can approve or reject catalog items.' });
      return;
    }
    const decisionRaw = req.body?.decision;
    if (decisionRaw !== 'approved' && decisionRaw !== 'rejected' && decisionRaw !== 'pending_approval') {
      res.status(400).json({ error: 'Decision must be "approved", "rejected", or "pending_approval".' });
      return;
    }
    const decision: ApprovalStatus = decisionRaw;
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 260) : undefined;
    const productId = req.params.id;
    const fullCatalog = getCatalogForServer();
    const idx = fullCatalog.findIndex((p) => p.id === productId);
    if (idx < 0) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const target = fullCatalog[idx];
    const updatedProduct: Record<string, unknown> = {
      ...target,
      approvalStatus: decision,
      approvalNote: note || (decision === 'approved' ? undefined : target.approvalNote),
      approvedBy: decision === 'approved' ? acc.name : undefined,
      approvedAt: decision === 'approved' ? nowIso : undefined,
      status: decision === 'approved' ? 'published' : target.status,
    };
    const nextCatalog = fullCatalog.map((p, i) => (i === idx ? updatedProduct : p));
    db.saveProducts(nextCatalog);

    const dept = (String(updatedProduct.department || 'Women') as Department);
    const pname = String(updatedProduct.name ?? productId);
    db.createNotification({
      title: decision === 'approved' ? `Item Approved: ${pname}` : `Item Returned: ${pname}`,
      titleAm: decision === 'approved' ? `ምርት ጸድቋል፦ ${pname}` : `ምርት ተመልሷል፦ ${pname}`,
      body:
        decision === 'approved'
          ? `${acc.name} approved "${pname}" for live storefront publishing (${dept}).`
          : `${acc.name} marked "${pname}" as ${decision === 'rejected' ? 'rejected' : 'pending'}.${note ? ` Note: ${note}` : ''}`,
      bodyAm:
        decision === 'approved'
          ? `${acc.name} "${pname}" በቀጥታ እንዲታይ አጽድቀዋል።`
          : `${acc.name} "${pname}" እንዲስተካከል መልሰዋል።${note ? ` ማስታወሻ፦ ${note}` : ''}`,
      kind: 'approval',
      productId,
      department: dept,
      targetRole: 'staff',
      actionType: 'product',
      itemSummary: buildItemSummaryFromProduct(updatedProduct, {
        productName: pname,
        price: Number(updatedProduct.price ?? 0),
      }),
    });

    res.json({ ok: true, product: updatedProduct, products: getCatalogForServer() });
  });

  app.delete('/api/admin/products/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['approve_products', 'adjust_stock'])) {
      res.status(403).json({ error: 'Permission required to delete catalog items.' });
      return;
    }
    const productId = req.params.id;
    if (isMockupProduct(productId)) {
      res.status(400).json({
        error: 'Demo mock-up products cannot be deleted. You can clear uploaded items or edit details instead.',
        errorAm: 'የሙከራ ናሙና ምርቶችን መሰረዝ አይቻልም። የተጫኑትን እቃዎች ማጽዳት ወይም ማረም ይችላሉ።',
      });
      return;
    }

    const existingCatalog = getCatalogForServer();
    const target = existingCatalog.find((p) => p.id === productId);
    if (!target) {
      res.status(404).json({ error: 'Product not found in catalog.' });
      return;
    }
    if (acc.role === 'merchant' && acc.assignedBranch !== 'All' && target.department !== acc.assignedBranch) {
      res.status(403).json({ error: 'You can only delete products in your assigned branch.' });
      return;
    }

    const filtered = existingCatalog.filter((p) => p.id !== productId);
    db.saveProducts(filtered);

    const updatedCatalog = getCatalogForServer();
    const isScopedMerchant = acc.role === 'merchant' && acc.assignedBranch !== 'All';
    const scopedResponse = isScopedMerchant
      ? updatedCatalog.filter((p) => p.department === acc.assignedBranch)
      : updatedCatalog;

    res.json({
      ok: true,
      deletedId: productId,
      products: scopedResponse,
    });
  });

  app.post('/api/admin/products/clear-uploaded', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['approve_products', 'adjust_stock'])) {
      res.status(403).json({ error: 'Permission required to manage catalog.' });
      return;
    }

    const existingCatalog = getCatalogForServer();
    const isOwner = acc.role === 'owner' || acc.assignedBranch === 'All';
    const merchantBranch = acc.assignedBranch;

    let clearedCount = 0;
    const nextCatalog = existingCatalog.filter((p) => {
      // Keep demo mock-up samples intact at all times
      if (isMockupProduct(String(p.id))) {
        return true;
      }
      // If branch scoped merchant, only delete products in their assigned department
      if (!isOwner && p.department !== merchantBranch) {
        return true;
      }
      clearedCount += 1;
      return false;
    });

    db.saveProducts(nextCatalog);

    const updatedCatalog = getCatalogForServer();
    const isScopedMerchant = acc.role === 'merchant' && acc.assignedBranch !== 'All';
    const scopedResponse = isScopedMerchant
      ? updatedCatalog.filter((p) => p.department === acc.assignedBranch)
      : updatedCatalog;

    res.json({
      ok: true,
      clearedCount,
      products: scopedResponse,
    });
  });

  app.get('/api/admin/shop-sales', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['manage_orders', 'verify_payments', 'adjust_stock'])) {
      res.status(403).json({ error: 'Orders, payment, or stock permission required to view shop sales.' });
      return;
    }
    const requestedDeptRaw = String(req.query.department ?? '').trim();
    const requestedDept: Department | undefined =
      requestedDeptRaw === 'Men' || requestedDeptRaw === 'Women' || requestedDeptRaw === 'Kids'
        ? requestedDeptRaw
        : undefined;
    const scopeDept: Department | undefined =
      acc.role === 'owner' || acc.assignedBranch === 'All'
        ? requestedDept
        : acc.assignedBranch;
    const sales = db.getShopSales(scopeDept, 400);
    const activeSales = sales.filter((s) => !s.voided);
    const totalRevenue = activeSales.reduce((sum, s) => sum + s.totalAmount, 0);
    const totalUnits = activeSales.reduce((sum, s) => sum + s.quantity, 0);
    const byDepartment: Record<BranchDepartment, { revenue: number; units: number; count: number }> = {
      Women: { revenue: 0, units: 0, count: 0 },
      Men: { revenue: 0, units: 0, count: 0 },
      Kids: { revenue: 0, units: 0, count: 0 },
    };
    for (const s of activeSales) {
      byDepartment[s.department].revenue += s.totalAmount;
      byDepartment[s.department].units += s.quantity;
      byDepartment[s.department].count += 1;
    }
    res.json({
      sales,
      summary: {
        totalRevenue,
        totalUnits,
        salesCount: activeSales.length,
        byDepartment,
      },
    });
  });

  app.post('/api/admin/shop-sales', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['manage_orders', 'adjust_stock'])) {
      res.status(403).json({ error: 'Order management or stock permission required to record walk-in sales.' });
      return;
    }
    const productId = String(req.body?.productId ?? '').trim().slice(0, 80);
    let variantId = String(req.body?.variantId ?? '').trim().slice(0, 80);
    const quantity = Math.floor(Number(req.body?.quantity ?? 1));
    const unitPriceRaw = req.body?.unitPrice !== undefined ? Number(req.body.unitPrice) : undefined;
    const paymentMethodRaw = String(req.body?.paymentMethod ?? 'cod').trim().toLowerCase();
    const paymentMethod: PaymentMethod = VALID_PAYMENT_METHODS.has(paymentMethodRaw)
      ? (paymentMethodRaw as PaymentMethod)
      : 'cod';
    const rawNote = req.body?.customerNote ?? req.body?.note ?? req.body?.notes;
    const customerNote = typeof rawNote === 'string' ? rawNote.trim().slice(0, 220) : undefined;
    const clientSaleId = req.body?.clientSaleId ? String(req.body.clientSaleId).trim().slice(0, 100) : undefined;

    if (!productId || !Number.isFinite(quantity) || quantity < 1 || quantity > 99) {
      res.status(400).json({ error: 'Valid productId and quantity (1–99) are required.' });
      return;
    }

    const catalogSnapshot = getCatalogForServer();
    const targetProduct = catalogSnapshot.find((p) => p.id === productId);
    if (!targetProduct) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    if (!variantId && Array.isArray(targetProduct.variants) && targetProduct.variants.length > 0) {
      variantId = String((targetProduct.variants[0] as { id?: string }).id ?? '');
    }

    const targetDeptRaw = String(targetProduct.department ?? 'Women');
    const targetDept: BranchDepartment =
      targetDeptRaw === 'Men' || targetDeptRaw === 'Kids' ? targetDeptRaw : 'Women';
    const storedBranches = db.getBranches();
    const rawTargetBranch = storedBranches[targetDept] ?? storedBranches.Women;
    const targetBranch = {
      ...DEFAULT_SERVER_BRANCHES[targetDept],
      ...(rawTargetBranch ?? {}),
      department: targetDept,
    } as unknown as BranchInfo;
    if (paymentMethod !== 'cod' && !isPaymentMethodActive(targetBranch, paymentMethod)) {
      res.status(400).json({
        error:
          'Selected payment method is currently inactive or missing an account number. Choose an active method or Cash.',
      });
      return;
    }

    const outcome = db.recordShopSale({
      productId,
      variantId,
      quantity,
      unitPrice: unitPriceRaw,
      paymentMethod,
      customerNote,
      staffId: acc.id,
      staffName: acc.name,
      assignedBranch: acc.role === 'owner' ? 'All' : acc.assignedBranch,
      fallbackCatalog: catalogSnapshot,
      clientSaleId,
    });

    if (!outcome.ok) {
      if (outcome.status === 409) {
        db.createNotification({
          title: `POS Conflict Flagged: ${String(targetProduct.name || targetProduct.id)}`,
          titleAm: `የሱቅ ሽያጭ ክምችት ግጭት፦ ${String(targetProduct.name || targetProduct.id)}`,
          body: `Walk-in POS sale (${quantity}× ${String(targetProduct.name || targetProduct.id)}) failed due to insufficient stock (${outcome.error}). Flagged for Owner review.`,
          bodyAm: `ለ${String(targetProduct.name || targetProduct.id)} የተደረገ የሱቅ ሽያጭ በቂ ክምችት ባለመኖሩ አልተፈጸመም (${outcome.error})። ለባለቤቱ ተልኳል።`,
          kind: 'stock',
          productId: String(targetProduct.id),
          variantId,
          department: targetDept,
          targetRole: 'owner',
          actionType: 'product',
          itemSummary: {
            productName: String(targetProduct.name || targetProduct.id),
            thumbnail: Array.isArray(targetProduct.images) && targetProduct.images[0] ? String(targetProduct.images[0]) : undefined,
            quantity,
            price: Number(targetProduct.price) || 0,
          },
        });
      }
      res.status(outcome.status).json({
        error: outcome.error,
        conflictFlagged: outcome.status === 409,
        message: outcome.status === 409 ? `${outcome.error} (Flagged for Owner review)` : outcome.error,
      });
      return;
    }

    const itemSummary: AppNotification['itemSummary'] = {
      productName: outcome.sale.productName,
      thumbnail: outcome.thumbnail,
      color: outcome.sale.color,
      size: outcome.sale.size,
      quantity: outcome.sale.quantity,
      price: outcome.sale.unitPrice,
    };

    db.createNotification({
      title: `Walk-In Sale ${outcome.sale.id}: ${outcome.sale.productName}`,
      titleAm: `የሱቅ ሽያጭ ${outcome.sale.id}፦ ${outcome.sale.productName}`,
      body: `${outcome.sale.quantity}× ${outcome.sale.size} · ${outcome.sale.color} sold for ETB ${outcome.sale.totalAmount.toLocaleString('en-US')} by ${acc.name} (${outcome.newStock} left).`,
      bodyAm: `${outcome.sale.quantity}× ${outcome.sale.size} · ${outcome.sale.color} በETB ${outcome.sale.totalAmount.toLocaleString('en-US')} ተሸጧል (${outcome.newStock} ቀርቷል)።`,
      kind: 'sale',
      productId: outcome.sale.productId,
      variantId: outcome.sale.variantId,
      department: outcome.sale.department,
      targetRole: 'owner',
      actionType: 'sale',
      itemSummary,
    });

    if (outcome.newStock <= 2) {
      db.createNotification({
        title: outcome.newStock === 0 ? `Out of Stock: ${outcome.sale.productName}` : `Low Stock (${outcome.newStock} left): ${outcome.sale.productName}`,
        titleAm: outcome.newStock === 0 ? `አልቋል፦ ${outcome.sale.productName}` : `አነስተኛ ክምችት (${outcome.newStock})፦ ${outcome.sale.productName}`,
        body: `${outcome.sale.size} · ${outcome.sale.color} dropped to ${outcome.newStock} after walk-in sale ${outcome.sale.id}.`,
        bodyAm: `${outcome.sale.size} · ${outcome.sale.color} ከሽያጭ በኋላ ${outcome.newStock} ብቻ ቀርቷል።`,
        kind: 'stock',
        productId: outcome.sale.productId,
        variantId: outcome.sale.variantId,
        department: outcome.sale.department,
        targetRole: 'staff',
        actionType: 'product',
        itemSummary,
      });
    }

    const updatedCatalog = getCatalogForServer();
    const scopedProducts =
      acc.role === 'owner' || acc.assignedBranch === 'All'
        ? updatedCatalog
        : updatedCatalog.filter((p) => p.department === acc.assignedBranch);

    res.status(201).json({
      ok: true,
      sale: outcome.sale,
      movement: outcome.movement,
      previousStock: outcome.previousStock,
      newStock: outcome.newStock,
      lowStockAlert: outcome.newStock <= DEFAULT_LOW_STOCK_LIMIT,
      products: scopedProducts,
    });
  });

  app.post('/api/admin/shop-sales/:id/void', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Only the store owner can void a walk-in sale.' });
      return;
    }
    const saleId = String(req.params.id ?? '').trim().slice(0, 80);
    if (!saleId) {
      res.status(400).json({ error: 'Valid sale ID is required.' });
      return;
    }
    const rawReason = req.body?.reason;
    const reason = typeof rawReason === 'string' ? rawReason.trim().slice(0, 180) : undefined;
    const outcome = db.voidShopSale({
      saleId,
      actorId: acc.id,
      actorName: acc.name,
      reason,
      fallbackCatalog: getCatalogForServer(),
    });
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    db.createNotification({
      title: `Voided Sale ${outcome.sale.id}: ${outcome.sale.productName}`,
      titleAm: `የተሰረዘ ሽያጭ ${outcome.sale.id}፦ ${outcome.sale.productName}`,
      body: `${acc.name} voided ${outcome.sale.quantity}× ${outcome.sale.size} · ${outcome.sale.color} (ETB ${outcome.sale.totalAmount.toLocaleString('en-US')}). Stock restored ${outcome.previousStock} → ${outcome.newStock}.${reason ? ` Reason: ${reason}` : ''}`,
      bodyAm: `${acc.name} ሽያጩን ሰርዘዋል፤ ክምችት ከ${outcome.previousStock} ወደ ${outcome.newStock} ተመልሷል።`,
      kind: 'stock',
      productId: outcome.sale.productId,
      variantId: outcome.sale.variantId,
      department: outcome.sale.department,
      targetRole: 'owner',
      actionType: 'product',
    });

    res.json({
      ok: true,
      sale: outcome.sale,
      movement: outcome.movement,
      previousStock: outcome.previousStock,
      newStock: outcome.newStock,
      products: getCatalogForServer(),
    });
  });

  app.post('/api/admin/shop-sales/flag-conflict', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    const productId = String(req.body?.productId ?? '').trim().slice(0, 80);
    const reason = String(req.body?.reason ?? 'Offline stock conflict').trim().slice(0, 250);
    const quantity = Math.max(1, Math.floor(Number(req.body?.quantity ?? 1)));
    const catalog = getCatalogForServer();
    const prod = catalog.find((p) => p.id === productId);
    const prodName = prod ? prod.name : (productId || 'Product');
    const dept = (prod?.department ?? 'Women') as BranchDepartment;

    db.createNotification({
      title: `POS Conflict Flagged: ${prodName}`,
      titleAm: `የሱቅ ሽያጭ ክምችት ግጭት፦ ${prodName}`,
      body: `Offline Walk-In POS sale (${quantity}× ${prodName}) could not be completed: ${reason}. Flagged by ${acc.name} for Owner review.`,
      bodyAm: `ከመስመር ውጭ የተመዘገበ የሱቅ ሽያጭ (${quantity}× ${prodName}) አልተጠናቀቀም፦ ${reason}። ለባለቤቱ ተልኳል።`,
      kind: 'stock',
      productId: productId || undefined,
      department: dept,
      targetRole: 'owner',
      actionType: 'product',
      itemSummary: prod ? {
        productName: String(prod.name || prod.id),
        thumbnail: Array.isArray(prod.images) && prod.images[0] ? String(prod.images[0]) : undefined,
        quantity,
        price: Number(prod.price) || 0,
      } : undefined,
    });

    res.status(200).json({ ok: true, message: 'Stock conflict flagged for owner review.' });
  });

  const escapeCsvCell = (value: unknown): string => {
    const raw = String(value ?? '');
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  app.get('/api/admin/reports/sales.csv', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['manage_orders', 'verify_payments'])) {
      res.status(403).json({ error: 'Order or payment permission required to export sales reports.' });
      return;
    }
    const requestedDeptRaw = String(req.query.department ?? '').trim();
    const requestedDept: BranchDepartment | undefined =
      requestedDeptRaw === 'Men' || requestedDeptRaw === 'Women' || requestedDeptRaw === 'Kids'
        ? requestedDeptRaw
        : undefined;
    const scopeDept: BranchDepartment | undefined =
      acc.role === 'owner' || acc.assignedBranch === 'All'
        ? requestedDept
        : (acc.assignedBranch as BranchDepartment);

    const catalogSnapshot = getCatalogForServer();
    const shopSales = db.getShopSales(scopeDept, 1000);
    const onlineOrders = db
      .getOrders(1000)
      .filter((o) => {
        if (o.status === 'cancelled') return false;
        if (!merchantCanAccessOrder(acc, o)) return false;
        if (scopeDept) {
          return resolveOrderDepartments(o, catalogSnapshot).has(scopeDept);
        }
        return true;
      });

    const header = [
      'Channel',
      'RecordID',
      'DateISO',
      'Department',
      'CustomerOrSummary',
      'ItemCountOrQty',
      'PaymentMethod',
      'PaymentStatus',
      'OrderStatus',
      'TotalETB',
    ].join(',');

    const onlineRows = onlineOrders.map((o) =>
      [
        'Online Order',
        o.id,
        o.createdAt,
        Array.from(resolveOrderDepartments(o, catalogSnapshot)).join(' / ') || 'Mixed',
        o.customerName,
        o.items.reduce((sum, line) => sum + line.quantity, 0),
        o.paymentMethod || 'cod',
        o.paymentStatus || 'cod',
        o.status,
        o.total,
      ]
        .map(escapeCsvCell)
        .join(','),
    );

    const walkInRows = shopSales
      .filter((s) => !s.voided)
      .map((s) =>
      [
        'Walk-In POS',
        s.id,
        s.createdAt,
        s.department,
        `${s.productName} (${s.color} · ${s.size})`,
        s.quantity,
        s.paymentMethod,
        'confirmed',
        'completed',
        s.totalAmount,
      ]
        .map(escapeCsvCell)
        .join(','),
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="belika-sales-report.csv"');
    res.send([header, ...onlineRows, ...walkInRows].join('\n'));
  });

  app.get('/api/admin/reports/inventory.csv', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['adjust_stock', 'approve_products'])) {
      res.status(403).json({ error: 'Stock or product permission required to export inventory reports.' });
      return;
    }
    const requestedDeptRaw = String(req.query.department ?? '').trim();
    const requestedDept: BranchDepartment | undefined =
      requestedDeptRaw === 'Men' || requestedDeptRaw === 'Women' || requestedDeptRaw === 'Kids'
        ? requestedDeptRaw
        : undefined;
    const scopeDept: BranchDepartment | undefined =
      acc.role === 'owner' || acc.assignedBranch === 'All'
        ? requestedDept
        : (acc.assignedBranch as BranchDepartment);

    const catalog = getCatalogForServer().filter((p) =>
      scopeDept ? p.department === scopeDept : true,
    );

    const header = [
      'ProductID',
      'Department',
      'Category',
      'ProductName',
      'Brand',
      'ApprovalStatus',
      'PriceETB',
      'VariantID',
      'Size',
      'Color',
      'Stock',
      'SoldCount',
    ].join(',');

    const rows: string[] = [];
    for (const p of catalog) {
      const variants = Array.isArray(p.variants)
        ? (p.variants as Array<Record<string, unknown>>)
        : [];
      if (variants.length === 0) {
        rows.push(
          [
            p.id,
            p.department,
            p.category,
            p.name,
            p.brand,
            p.approvalStatus || 'approved',
            p.price,
            '',
            p.sizes || 'Standard',
            '',
            0,
            p.soldCount ?? 0,
          ]
            .map(escapeCsvCell)
            .join(','),
        );
      } else {
        for (const v of variants) {
          rows.push(
            [
              p.id,
              p.department,
              p.category,
              p.name,
              p.brand,
              p.approvalStatus || 'approved',
              p.price,
              v.id,
              v.size,
              v.color,
              v.stock ?? 0,
              p.soldCount ?? 0,
            ]
              .map(escapeCsvCell)
              .join(','),
          );
        }
      }
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="belika-inventory-report.csv"');
    res.send([header, ...rows].join('\n'));
  });

  app.get('/api/stock-movements', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['adjust_stock', 'approve_products', 'manage_orders'])) {
      res.status(403).json({ error: 'Stock, product, or order permission required to view stock movements.' });
      return;
    }
    const { page, limit, offset } = parsePagination(req, 50, 200);
    if (acc.role === 'owner' || acc.assignedBranch === 'All') {
      const { items, total } = db.getStockMovementsPage(limit, offset);
      res.json({
        movements: items,
        pagination: buildPaginationMeta(page, limit, total, items.length),
      });
      return;
    }
    const branchProductIds = new Set(
      getCatalogForServer()
        .filter((p) => p.department === acc.assignedBranch)
        .map((p) => String(p.id)),
    );
    const scoped = db.getStockMovements(500).filter((m) => branchProductIds.has(m.productId));
    const paged = scoped.slice(offset, offset + limit);
    res.json({
      movements: paged,
      pagination: buildPaginationMeta(page, limit, scoped.length, paged.length),
    });
  });

  app.post('/api/admin/stock-adjustments', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireStaffPermission(acc, 'adjust_stock')) {
      res.status(403).json({ error: 'Stock adjustment permission required.' });
      return;
    }
    const productId = String(req.body?.productId ?? '').trim().slice(0, 80);
    const variantId = String(req.body?.variantId ?? '').trim().slice(0, 80);
    const difference = Math.round(Number(req.body?.difference ?? 0));
    const kindRaw = String(req.body?.kind ?? (difference >= 0 ? 'restock' : 'sale'));
    const kind: StockMovement['kind'] =
      kindRaw === 'restock' || kindRaw === 'sale' || kindRaw === 'order' || kindRaw === 'return'
        ? kindRaw
        : difference >= 0
          ? 'restock'
          : 'sale';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 180) : undefined;

    if (!productId || !variantId || !Number.isFinite(difference) || difference === 0) {
      res.status(400).json({ error: 'Valid productId, variantId, and non-zero difference are required.' });
      return;
    }

    const catalogSnapshot = getCatalogForServer();
    const targetProduct = catalogSnapshot.find((p) => p.id === productId);
    if (
      acc.role !== 'owner' &&
      acc.assignedBranch !== 'All' &&
      targetProduct &&
      targetProduct.department !== acc.assignedBranch
    ) {
      res.status(403).json({
        error: `Branch access denied. Assigned branch: ${acc.assignedBranch}.`,
      });
      return;
    }

    const outcome = db.adjustVariantStock({
      productId,
      variantId,
      difference,
      kind,
      reason: reason || `Staff adjustment (${acc.name})`,
      staffLabel: acc.name,
      fallbackCatalog: catalogSnapshot,
    });

    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    if (outcome.previousStock === 0 && outcome.newStock > 0) {
      const nowIso = new Date().toISOString();
      for (const entry of db.getWaitlist()) {
        if (
          entry.status === 'pending' &&
          entry.productId === productId &&
          entry.size.toLowerCase() === outcome.size.toLowerCase() &&
          entry.color.toLowerCase() === outcome.color.toLowerCase()
        ) {
          db.upsertWaitlist({
            ...entry,
            status: 'notified',
            notifiedAt: nowIso,
            dismissedAlert: false,
          });
          const contact = entry.email || entry.phone;
          if (contact) {
            db.createNotification({
              contact,
              title: `Back in Stock: ${outcome.productName}`,
              titleAm: `እቃ ተመልሷል፦ ${outcome.productName}`,
              body: `${outcome.productName} (${outcome.size} · ${outcome.color}) is available to order again.`,
              bodyAm: `${outcome.productName} (${outcome.size} · ${outcome.color}) አሁን መግዛት ይችላሉ።`,
              kind: 'waitlist',
              productId,
              variantId,
              department: targetProduct?.department ? (String(targetProduct.department) as Department) : undefined,
              targetRole: 'customer',
              actionType: 'product',
              itemSummary: buildItemSummaryFromProduct(targetProduct, {
                productName: outcome.productName,
                color: outcome.color,
                size: outcome.size,
              }),
            });
          }
        }
      }
    }

    const updatedCatalog = getCatalogForServer();
    const scopedProducts =
      acc.role === 'owner' || acc.assignedBranch === 'All'
        ? updatedCatalog
        : updatedCatalog.filter((p) => p.department === acc.assignedBranch);

    res.json({
      ok: true,
      movement: outcome.movement,
      previousStock: outcome.previousStock,
      newStock: outcome.newStock,
      products: scopedProducts,
    });
  });

  app.get('/api/products/:id/reviews', (req, res) => {
    const product = getCatalogForServer().find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const reviews = Array.isArray(product.reviews) ? (product.reviews as ProductReview[]) : [];
    res.json({
      reviews,
      rating: Number(product.rating ?? 5),
      reviewCount: Number(product.reviewCount ?? reviews.length),
    });
  });

  app.post('/api/products/:id/reviews', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Please sign in to submit a product review.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`review:${ip}:${acc.id}`, 12, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many review submissions. Please wait a few minutes.' });
      return;
    }
    const productId = req.params.id;
    const catalog = getCatalogForServer();
    const product = catalog.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const rating = Number(req.body?.rating);
    const fitRaw = String(req.body?.fit ?? 'true-to-size');
    const fit: ProductReview['fit'] =
      fitRaw === 'runs-small' || fitRaw === 'runs-large' ? fitRaw : 'true-to-size';
    const comment = String(req.body?.comment ?? '').trim().slice(0, 600);
    const author = String(req.body?.author ?? acc.name).trim().slice(0, 80) || acc.name;

    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Rating must be between 1 and 5.' });
      return;
    }
    if (comment.length < 3) {
      res.status(400).json({ error: 'Please write a short review (at least 3 characters).' });
      return;
    }

    const accPhone = normalizePhoneDigits(acc.phone || acc.identifier);
    const verifiedPurchase = db.getOrders(500).some((ord) => {
      if (ord.status !== 'completed') return false;
      const matchesUser =
        ord.userId === acc.id ||
        (accPhone.length >= 9 && normalizePhoneDigits(ord.customerPhone) === accPhone);
      return matchesUser && ord.items.some((item) => item.productId === productId);
    });

    const created = db.addProductReview({
      productId,
      userId: acc.id,
      author,
      rating,
      fit,
      comment,
      verifiedPurchase,
    });

    const updatedCatalog = getCatalogForServer();
    const updatedProduct = updatedCatalog.find((p) => p.id === productId);
    const reviews = Array.isArray(updatedProduct?.reviews)
      ? (updatedProduct.reviews as ProductReview[])
      : [created];
    const nextRating = Number(updatedProduct?.rating ?? created.rating);
    const nextCount = Number(updatedProduct?.reviewCount ?? reviews.length);

    const savedProducts = db.getProducts();
    if (Array.isArray(savedProducts)) {
      db.saveProducts(
        savedProducts.map((p) =>
          p.id === productId
            ? { ...p, rating: nextRating, reviewCount: nextCount }
            : p,
        ),
      );
    }

    res.status(201).json({
      review: created,
      reviews,
      rating: nextRating,
      reviewCount: nextCount,
    });
  });

  app.get('/api/promos', (_req, res) => {
    res.json({ promos: db.getPromos() });
  });

  app.put('/api/admin/promos', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireStaffPermission(acc, 'manage_promos')) {
      res.status(403).json({ error: 'Promo management permission required.' });
      return;
    }
    const incoming = req.body?.promos;
    if (!Array.isArray(incoming)) {
      res.status(400).json({ error: 'Promos array is required.' });
      return;
    }
    const sanitized: StoredPromo[] = incoming
      .filter((p): p is Partial<StoredPromo> => Boolean(p && typeof p === 'object' && p.code))
      .slice(0, 100)
      .map((p) => ({
        code: String(p.code).trim().toUpperCase().slice(0, 32),
        type: p.type === 'fixed' ? 'fixed' : 'percent',
        value: Math.max(0, Number(p.value) || 0),
        minSubtotal:
          typeof p.minSubtotal === 'number' && Number.isFinite(p.minSubtotal)
            ? Math.max(0, p.minSubtotal)
            : undefined,
        label: String(p.label ?? '').trim().slice(0, 140),
        labelAm: String(p.labelAm ?? p.label ?? '').trim().slice(0, 140),
        active: Boolean(p.active ?? true),
      }));
    db.savePromos(sanitized);
    res.json({ promos: sanitized });
  });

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
          orders: items,
          pagination: buildPaginationMeta(page, limit, total, items.length),
        });
        return;
      }
      const allOrders = db.getOrders(500);
      const scoped = allOrders.filter((ord) => merchantCanAccessOrder(acc, ord));
      const paged = scoped.slice(offset, offset + limit);
      res.json({
        orders: paged,
        pagination: buildPaginationMeta(page, limit, scoped.length, paged.length),
      });
      return;
    }
    const allOrders = db.getOrders(500);
    const accPhone = normalizePhoneDigits(acc.phone || acc.identifier);
    const mine = allOrders.filter(
      (order) =>
        order.userId === acc.id ||
        (accPhone.length >= 9 && normalizePhoneDigits(order.customerPhone) === accPhone),
    );
    const paged = mine.slice(offset, offset + limit);
    res.json({
      orders: paged,
      pagination: buildPaginationMeta(page, limit, mine.length, paged.length),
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
    let discountAmount = 0;
    if (requestedPromo) {
      const promo = db.getPromos().find((p) => p.active && p.code.toUpperCase() === requestedPromo);
      if (!promo) {
        res.status(400).json({ error: `Promo code "${requestedPromo}" is invalid or inactive.` });
        return;
      }
      if (promo.minSubtotal && subtotal < promo.minSubtotal) {
        res.status(400).json({
          error: `Promo code "${promo.code}" requires a minimum subtotal of ETB ${promo.minSubtotal.toLocaleString('en-US')}.`,
        });
        return;
      }
      appliedPromoCode = promo.code;
      discountAmount =
        promo.type === 'percent'
          ? Math.round((subtotal * promo.value) / 100)
          : Math.min(subtotal, promo.value);
    }

    const fulfillment: 'pickup' | 'delivery' = body?.fulfillment === 'pickup' ? 'pickup' : 'delivery';
    const deliveryCity = body?.deliveryCity ? String(body.deliveryCity).trim().slice(0, 80) : 'Addis Ababa';
    const deliverySubcity = body?.deliverySubcity ? String(body.deliverySubcity).trim().slice(0, 80) : undefined;
    const deliveryDistanceKm =
      typeof body?.deliveryDistanceKm === 'number' && Number.isFinite(body.deliveryDistanceKm)
        ? body.deliveryDistanceKm
        : undefined;
    const discountedSubtotal = Math.max(0, subtotal - discountAmount);
    const estimatedDeliveryFee = calculateDeliveryFee({
      fulfillment,
      deliveryCity,
      deliverySubcity,
      deliveryDistanceKm,
      discountedSubtotal,
    });

    const total = Math.max(0, discountedSubtotal + estimatedDeliveryFee);
    const paymentMethod =
      typeof body?.paymentMethod === 'string' && VALID_PAYMENT_METHODS.has(body.paymentMethod)
        ? body.paymentMethod
        : 'cod';
    const rawOrderDept = (body as Record<string, unknown> | undefined)?.department;
    const checkoutDept: BranchDepartment =
      rawOrderDept === 'Men' || rawOrderDept === 'Kids' || rawOrderDept === 'Women'
        ? rawOrderDept
        : 'Women';
    const currentBranches = db.getBranches();
    const targetBranch = (currentBranches[checkoutDept] ??
      currentBranches.Women) as unknown as BranchInfo;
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
      paymentProofImage:
        paymentMethod !== 'cod' &&
        typeof body?.paymentProofImage === 'string' &&
        body.paymentProofImage.startsWith('data:image/')
          ? body.paymentProofImage.slice(0, 350_000)
          : undefined,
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

    const txOutcome = db.runInTransaction(() => {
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
          return { ok: false as const, conflictOrderId: refCheck.conflictOrderId };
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
      res.status(409).json({
        error: `Duplicate payment reference: "${paymentReference}" was already submitted on order ${txOutcome.conflictOrderId}.`,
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
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount < 1 || amount > 5_000_000) {
      res.status(400).json({ error: 'Valid order total amount (ETB) is required.' });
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
    const expectedAmount = Number(body.expectedAmount || linkedOrder?.total || 0);

    if (!reference || reference.length < 6 || !/^[A-Za-z0-9\-_/.]+$/.test(reference)) {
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

    const existingRef = db.findPaymentVerification(paymentMethod, reference);
    if (
      existingRef &&
      existingRef.orderId !== requestedOrderId &&
      existingRef.status !== 'cancelled' &&
      existingRef.status !== 'rejected'
    ) {
      res.status(409).json({
        verified: false,
        status: 'Duplicate',
        error: `This ${paymentMethod.toUpperCase()} reference (${reference}) was already submitted on order ${existingRef.orderId}.`,
      });
      return;
    }

    const finalizeVerifiedOrder = (providerName: string, txId: string, paidAmount: number): StoredOrder | null => {
      if (!linkedOrder) return null;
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

      db.runInTransaction(() => {
        linkedOrder.paymentMethod = paymentMethod;
        linkedOrder.paymentReference = reference;
        linkedOrder.paymentStatus = 'gateway_verified';
        linkedOrder.paymentVerifiedAt = new Date().toISOString();
        linkedOrder.paymentVerifiedBy = providerName;
        db.upsertOrder(linkedOrder);
        db.reserveOrUpdatePaymentVerification({
          paymentMethod,
          referenceNormalized: reference,
          orderId: linkedOrder.id,
          userId: linkedOrder.userId || acc.id,
          expectedAmount: linkedOrder.total,
          status: 'gateway_verified',
          gatewayTxId: txId,
          verifiedBy: providerName,
        });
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
      return linkedOrder;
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
        if (resp.ok && payload?.status === 'success' && payload?.data?.status === 'success' && paidAmount >= expectedAmount) {
          const txId = payload.data.tx_ref || reference;
          const updatedOrder = finalizeVerifiedOrder('Chapa Merchant API', txId, paidAmount);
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

  app.post('/api/payments/manual-verify', (req, res) => {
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
    if (!paymentReference || paymentReference.length < 6 || !/^[A-Za-z0-9\-_/.]+$/.test(paymentReference)) {
      res.status(400).json({ error: 'Enter a valid transfer reference number (6+ characters).' });
      return;
    }

    const orderAmount = Number(linkedOrder?.total ?? body.expectedAmount ?? body.orderAmount ?? 0);
    if (!Number.isFinite(orderAmount) || orderAmount <= 0) {
      res.status(400).json({ error: 'Valid order amount (ETB) is required for manual verification.' });
      return;
    }

    const existingRef = db.findPaymentVerification(paymentMethod, paymentReference);
    if (
      existingRef &&
      existingRef.orderId !== (linkedOrder?.id || '') &&
      existingRef.status !== 'cancelled' &&
      existingRef.status !== 'rejected'
    ) {
      res.status(409).json({
        error: `This ${paymentMethod.toUpperCase()} reference (${paymentReference}) was already submitted on order ${existingRef.orderId}.`,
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
    const proofImage =
      typeof body.paymentProofImage === 'string' && body.paymentProofImage.startsWith('data:image/')
        ? body.paymentProofImage.slice(0, 350_000)
        : undefined;
    const customerName = String(linkedOrder?.customerName || body.customerName || acc.name || 'Customer').trim().slice(0, 80);
    const contact = String(
      linkedOrder?.customerEmail || linkedOrder?.customerPhone || body.contact || acc.email || acc.phone || acc.identifier,
    )
      .trim()
      .slice(0, 80);
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 280) : '';

    const createdTickets: StoredSupport[] = [];
    db.runInTransaction(() => {
      if (linkedOrder) {
        linkedOrder.paymentMethod = paymentMethod;
        linkedOrder.paymentReference = paymentReference;
        if (proofImage) linkedOrder.paymentProofImage = proofImage;
        linkedOrder.paymentStatus = 'pending_merchant_review';
        db.upsertOrder(linkedOrder);
        db.reserveOrUpdatePaymentVerification({
          paymentMethod,
          referenceNormalized: paymentReference,
          orderId: linkedOrder.id,
          userId: linkedOrder.userId || acc.id,
          expectedAmount: linkedOrder.total,
          status: 'pending_merchant_review',
        });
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
    });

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
        { headers: { Authorization: `Bearer ${chapaKey}` } },
      );
      const verifyPayload = (await verifyResp.json().catch(() => ({}))) as {
        status?: string;
        data?: { status?: string; amount?: number | string; currency?: string; tx_ref?: string };
      };
      const paidAmount = Number(verifyPayload?.data?.amount ?? NaN);
      const verifiedTxRef = String(verifyPayload?.data?.tx_ref ?? '').trim();
      const verifiedCurrency = verifyPayload?.data?.currency;
      const currencyValid =
        verifiedCurrency === undefined ||
        String(verifiedCurrency).trim().toUpperCase() === 'ETB';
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
            const enoughStock = freshOrder.items.every((line) => {
              const prod = currentCatalog.find((p) => p.id === line.productId);
              const variants = Array.isArray((prod as { variants?: unknown[] } | undefined)?.variants)
                ? ((prod as { variants: Array<{ id?: string; stock?: number }> }).variants)
                : [];
              const variant = variants.find((v) => v.id === line.variantId);
              return Boolean(variant && Number(variant.stock ?? 0) >= line.quantity);
            });
            if (enoughStock) {
              const updatedProducts = currentCatalog.map((prod) => {
                const variants = Array.isArray((prod as { variants?: unknown[] }).variants)
                  ? ((prod as { variants: Array<{ id?: string; stock?: number }> }).variants)
                  : null;
                if (!variants) return prod;
                return {
                  ...prod,
                  variants: variants.map((variant) => {
                    const line = freshOrder.items.find(
                      (item) => item.productId === prod.id && item.variantId === variant.id,
                    );
                    if (!line) return variant;
                    const prevStock = Number(variant.stock ?? 0);
                    const nextStock = Math.max(0, prevStock - line.quantity);
                    db.addStockMovement({
                      productId: String(prod.id),
                      variantId: String(variant.id),
                      kind: 'order',
                      quantity: -line.quantity,
                      previousStock: prevStock,
                      newStock: nextStock,
                      reason: `Order ${freshOrder.id} (Chapa confirmed)`,
                      staffLabel: 'Chapa Webhook',
                    });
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

    db.runInTransaction(() => {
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
    });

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

      return { ok: true as const, order, currentProducts, unchanged: false };
    });

    if (!txResult.ok) {
      res.status(txResult.errorStatus).json({ error: txResult.error });
      return;
    }

    const { order, currentProducts, unchanged } = txResult;
    if (unchanged) {
      res.json({ order, products: currentProducts });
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

    const notifBodyEn =
      nextStatus === 'confirmed'
        ? `Payment & items confirmed for Order ${order.id}. Belika staff is packing your selection.`
        : nextStatus === 'out-for-delivery'
          ? `Order ${order.id} is out for delivery! Assigned driver: ${order.deliveryRiderName || 'Store Delivery'} (${order.deliveryRiderPhone || '0917229698'}).`
          : nextStatus === 'completed'
            ? `Order ${order.id} has been delivered successfully. Thank you for shopping with Belika!`
            : nextStatus === 'cancelled'
              ? `Order ${order.id} was cancelled. ${order.cancellationReason ? `Reason: ${order.cancellationReason}` : ''}`
              : `Order ${order.id} is pending review.`;

    const notifBodyAm =
      nextStatus === 'confirmed'
        ? `ለትዕዛዝ ${order.id} ክፍያ እና ዕቃዎች ተረጋግጠዋል። ሰራተኞች በማዘጋጀት ላይ ናቸው።`
        : nextStatus === 'out-for-delivery'
          ? `ትዕዛዝ ${order.id} በመንገድ ላይ ነው! አድራሽ፡ ${order.deliveryRiderName || 'የሱቅ አድራሽ'} (${order.deliveryRiderPhone || '0917229698'})።`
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

    res.json({ order, products: currentProducts });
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

  type ExportTicketKind = 'project' | 'expo' | 'audit-md' | 'audit-pdf';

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
      rawKind === 'expo' || rawKind === 'audit-md' || rawKind === 'audit-pdf'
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
      const rootDir = path.resolve(__dirname);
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
      const expoAppPath = path.resolve(__dirname, 'expo/App.tsx');
      const expoAssetsDir = path.resolve(__dirname, 'expo/assets');

      if (!fs.existsSync(expoAppPath)) {
        res.status(404).json({ error: 'expo/App.tsx not found.' });
        return;
      }

      zip.file('App.tsx', fs.readFileSync(expoAppPath));
      const expoPackagePath = path.resolve(__dirname, 'expo/package.json');
      const expoAppJsonPath = path.resolve(__dirname, 'expo/app.json');
      const expoTsconfigPath = path.resolve(__dirname, 'expo/tsconfig.json');
      if (fs.existsSync(expoPackagePath)) {
        zip.file('package.json', fs.readFileSync(expoPackagePath));
      }
      if (fs.existsSync(expoAppJsonPath)) {
        zip.file('app.json', fs.readFileSync(expoAppJsonPath));
      }
      if (fs.existsSync(expoTsconfigPath)) {
        zip.file('tsconfig.json', fs.readFileSync(expoTsconfigPath));
      }

      if (fs.existsSync(expoAssetsDir)) {
        const assetFiles = fs.readdirSync(expoAssetsDir, { withFileTypes: true });
        for (const entry of assetFiles) {
          if (entry.isFile()) {
            const isCompressedMedia = /\.(jpe?g|png|webp|ico|woff2?|mp4)$/i.test(entry.name);
            zip.file(
              `assets/${entry.name}`,
              fs.readFileSync(path.join(expoAssetsDir, entry.name)),
              isCompressedMedia
                ? { compression: 'STORE' }
                : { compression: 'DEFLATE', compressionOptions: { level: 6 } },
            );
          }
        }
      }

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
    const markdown = generateAuditMarkdownReport();
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="belika-project-audit-upgrade-report.md"',
    );
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(markdown);
  });

  app.get('/api/admin/audit-report.pdf', (req, res) => {
    const acc = resolveExportOwner(req, 'audit-pdf');
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Owner Admin authentication is required to download the audit PDF report.' });
      return;
    }
    const pdfBuffer = Buffer.from(generateAuditPdfBytes());
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="belika-project-audit-upgrade-report.pdf"',
    );
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(pdfBuffer);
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
    const expoAppPath = path.resolve(__dirname, 'expo/App.tsx');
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

  app.use('/catalog-images', express.static(path.resolve(__dirname, 'src/assets/images')));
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

  app.get('/api/maps/reverse-geocode', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const lang = req.query.language === 'am' ? 'am' : 'en';

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Invalid latitude or longitude coordinates.' });
      return;
    }

    const mapsKey = getUsableMapsApiKey();
    if (!mapsKey) {
      res.status(503).json({ error: 'Google Maps API key is not configured on the server.' });
      return;
    }

    try {
      const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
      url.searchParams.set('latlng', `${lat},${lng}`);
      url.searchParams.set('language', lang);
      url.searchParams.set('key', mapsKey);

      const response = await fetch(url.toString());
      const data = (await response.json()) as {
        status?: string;
        error_message?: string;
        results?: Array<{
          formatted_address?: string;
          place_id?: string;
          address_components?: Array<{
            long_name: string;
            types: string[];
          }>;
        }>;
      };

      if (response.status === 429 || data.status === 'OVER_QUERY_LIMIT' || data.status === 'OVER_DAILY_LIMIT') {
        res.status(429).json({
          error: data.error_message || 'Google Maps Geocoding quota exceeded.',
          quotaExceeded: true,
        });
        return;
      }

      if (!response.ok || (data.status && data.status !== 'OK' && data.status !== 'ZERO_RESULTS')) {
        res.status(502).json({
          error: data.error_message || `Geocoding failed with status: ${data.status ?? response.status}`,
        });
        return;
      }

      const first = data.results?.[0];
      if (!first) {
        res.json({
          formattedAddress: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          neighborhood: '',
          subcity: '',
          placeId: '',
        });
        return;
      }

      const components = first.address_components ?? [];
      const findComponent = (types: string[]) =>
        components.find((comp) => types.some((t) => comp.types.includes(t)))?.long_name ?? '';

      res.json({
        formattedAddress: first.formatted_address ?? `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        neighborhood: findComponent(['neighborhood', 'sublocality_level_2', 'sublocality_level_1', 'route']),
        subcity: findComponent(['sublocality_level_1', 'administrative_area_level_2', 'locality']),
        placeId: first.place_id ?? '',
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to reverse-geocode location.',
      });
    }
  });

  app.get('/api/maps/places-autocomplete', async (req, res) => {
    const input = String(req.query.input ?? '').trim();
    if (!input || input.length < 2) {
      res.json({ predictions: [] });
      return;
    }
    const mapsKey = getUsableMapsApiKey();
    if (!mapsKey) {
      res.json({ predictions: [] });
      return;
    }
    try {
      const url = new URL('https://maps.googleapis.com/maps/api/place/autocomplete/json');
      url.searchParams.set('input', input);
      url.searchParams.set('components', 'country:et');
      url.searchParams.set('location', '9.0205,38.8022');
      url.searchParams.set('radius', '30000');
      url.searchParams.set('key', mapsKey);

      const response = await fetch(url.toString());
      const data = await response.json() as { predictions?: any[]; status?: string; error_message?: string };
      if (!response.ok || data.status === 'REQUEST_DENIED' || data.status === 'OVER_QUERY_LIMIT') {
        res.json({ predictions: [], error: data.error_message || data.status });
        return;
      }
      res.json(data);
    } catch {
      res.json({ predictions: [] });
    }
  });

  app.get('/api/maps/place-details', async (req, res) => {
    const placeId = String(req.query.place_id ?? '').trim();
    if (!placeId) {
      res.status(400).json({ error: 'place_id is required' });
      return;
    }
    const mapsKey = getUsableMapsApiKey();
    if (!mapsKey) {
      res.status(503).json({ error: 'Maps API key not configured' });
      return;
    }
    try {
      const url = new URL('https://maps.googleapis.com/maps/api/place/details/json');
      url.searchParams.set('place_id', placeId);
      url.searchParams.set('fields', 'formatted_address,geometry,name,address_components');
      url.searchParams.set('key', mapsKey);

      const response = await fetch(url.toString());
      const data = await response.json() as { result?: any; status?: string; error_message?: string };
      res.json(data);
    } catch (e) {
      res.status(500).json({ error: 'Failed to fetch place details' });
    }
  });

  app.post('/api/ai/analyze-garment', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required for catalog AI analysis.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['approve_products', 'adjust_stock'])) {
      res.status(403).json({ error: 'Product or stock permission required for catalog AI analysis.' });
      return;
    }
    const ip = getClientIp(req);
    if (
      !checkRateLimit(`ai-garment-ip:${ip}`, 600, 15 * 60 * 1000) ||
      !checkRateLimit(`ai-garment:${ip}:${acc.id}`, 400, 15 * 60 * 1000)
    ) {
      res.setHeader('Retry-After', '900');
      res.status(429).json({ error: 'Too many AI catalog analysis requests. Please wait a minute and retry.' });
      return;
    }
    const rawImages: unknown[] = Array.isArray(req.body?.images) && req.body.images.length > 0
      ? req.body.images.slice(0, 8)
      : req.body?.imageBase64
        ? [req.body.imageBase64]
        : [];

    const parsedImages: Array<{ data: string; mimeType: string }> = [];
    for (const raw of rawImages) {
      const parsed = parseImagePayload(raw, req.body?.mimeType);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error });
        return;
      }
      parsedImages.push({ data: parsed.data, mimeType: parsed.mimeType });
    }

    if (parsedImages.length === 0) {
      res.status(400).json({ error: 'At least one garment image is required.' });
      return;
    }

    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
    const existingCategories = Array.isArray(req.body?.existingCategories)
      ? req.body.existingCategories.filter((c: unknown): c is string => typeof c === 'string').slice(0, 20)
      : [];

    const categoryHint = existingCategories.length
      ? `Prefer matching one of these store categories if appropriate: ${existingCategories.join(', ')}.`
      : 'Use standard fashion categories such as Dresses & Kemis, Tops & Polos, Jackets & Outerwear, Trousers & Denim, Footwear, or Accessories & Sets.';

    const prompt = `You are a senior fashion merchandiser and textile analyst for Belika Shop, a modern Ethiopian boutique in Addis Ababa.
You are inspecting ${parsedImages.length} labeled photos ("Photo 1" through "Photo ${parsedImages.length}"). You MUST inspect EVERY single photo from 1 to ${parsedImages.length} — do not skip any photo.
${categoryHint}
${note ? `Merchant note: ${note}` : ''}
1. Decide which photos show the SAME product (same cut, style, seams, collar, design, and brand — just different colors or angles) versus DIFFERENT products (different garment type, silhouette, shoe, bag, or unrelated item).
2. Fill "productGroups":
   - Group matching photos together into one entry with their 1-based "photoNumbers" (for example [1, 3, 5]).
   - Put different/non-matching products into SEPARATE entries in "productGroups".
   - Every photo number from 1 to ${parsedImages.length} must appear in EXACTLY ONE group.
3. Study the silhouette, fit, cut, seams, zippers, collars, and styling carefully so you NEVER confuse women's activewear/jumpsuits/dresses with men's suits or footwear.
4. Inspect tags, collars, chest logos, embroidery, prints, and patches closely to detect the real BRAND name (use "Belika Select" only if unbranded).
5. Identify clear English "name" and natural Amharic "nameAm", exact material/fabric ("fabric"), "department" ("Men", "Women", or "Kids"), best matching store "category", "subcategory", and realistic "recommendedSizes" (apparel XS-XXL, shoes 38-43, kids sizes, or ["Free size"] for one-size bags/accessories).
6. Inspect ONLY the product itself (ignore wall, floor, hanger, or mannequin stand) in EVERY photo 1..${parsedImages.length}:
   - Top-level "perImageColors" MUST have length ${parsedImages.length} in exact order [Photo 1 color, Photo 2 color, ..., Photo ${parsedImages.length} color].
   - Each group's "perImageColors" MUST match its "photoNumbers" in order, and "colors" MUST include every distinct color across that product's photos with accurate CSS hex codes (#RRGGBB), English names, and Amharic names.`;

    const result = await runGeminiVision({
      mode: 'garment',
      images: parsedImages,
      prompt,
    });

    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
      });
      return;
    }

    const data = { ...result.data } as Record<string, unknown>;
    const topColors = normalizeColors(data.colors);
    const rawTopPerImage = Array.isArray(data.perImageColors)
      ? data.perImageColors.map((c) => String(c ?? '').trim())
      : [];

    const totalPhotos = parsedImages.length;
    const rawGroups = Array.isArray(data.productGroups) ? data.productGroups : [];
    const seenPhotoIdx = new Set<number>();

    const normalizedGroups: Array<Record<string, unknown>> = [];
    for (const rawGroup of rawGroups) {
      if (!rawGroup || typeof rawGroup !== 'object') continue;
      const g = rawGroup as Record<string, unknown>;
      const rawNums = Array.isArray(g.photoNumbers) ? g.photoNumbers : [];
      const photoIndices: number[] = [];
      for (const n of rawNums) {
        const idx = Number(n) - 1;
        if (Number.isInteger(idx) && idx >= 0 && idx < totalPhotos && !seenPhotoIdx.has(idx)) {
          seenPhotoIdx.add(idx);
          photoIndices.push(idx);
        }
      }
      if (photoIndices.length === 0) continue;

      const groupColors = normalizeColors(g.colors);
      const rawGroupPerImg = Array.isArray(g.perImageColors)
        ? g.perImageColors.map((c) => String(c ?? '').trim())
        : [];
      const groupPerImageColors = photoIndices.map((photoIdx, pos) => {
        return (
          rawGroupPerImg[pos] ||
          rawTopPerImage[photoIdx] ||
          groupColors[pos]?.name ||
          groupColors[0]?.name ||
          topColors[0]?.name ||
          'Standard'
        );
      });

      const mergedGroupColors = [...groupColors];
      groupPerImageColors.forEach((colorName) => {
        if (
          colorName &&
          colorName !== 'Standard' &&
          !mergedGroupColors.some((c) => c.name.toLowerCase() === colorName.toLowerCase())
        ) {
          const matchingTop = topColors.find(
            (c) => c.name.toLowerCase() === colorName.toLowerCase(),
          );
          mergedGroupColors.push(
            matchingTop ?? { name: colorName, nameAm: colorName, hex: '#8C857B' },
          );
        }
      });

      const deptRaw = String(g.department ?? data.department ?? 'Women');
      const dept = deptRaw === 'Men' || deptRaw === 'Women' || deptRaw === 'Kids' ? deptRaw : 'Women';

      normalizedGroups.push({
        photoIndices,
        name: String(g.name ?? data.name ?? '').trim(),
        nameAm: String(g.nameAm ?? data.nameAm ?? '').trim(),
        brand: String(g.brand ?? data.brand ?? 'Belika Select').trim() || 'Belika Select',
        department: dept,
        category: String(g.category ?? data.category ?? '').trim(),
        subcategory: String(g.subcategory ?? data.subcategory ?? '').trim(),
        colors: mergedGroupColors,
        perImageColors: groupPerImageColors,
        pattern: String(g.pattern ?? data.pattern ?? '').trim(),
        fabric: String(g.fabric ?? data.fabric ?? '').trim(),
        recommendedSizes: Array.isArray(g.recommendedSizes)
          ? g.recommendedSizes.map((s) => String(s ?? '').trim()).filter(Boolean)
          : Array.isArray(data.recommendedSizes)
            ? data.recommendedSizes.map((s) => String(s ?? '').trim()).filter(Boolean)
            : [],
        sizeGuidance: String(g.sizeGuidance ?? data.sizeGuidance ?? '').trim(),
        sizeGuidanceAm: String(g.sizeGuidanceAm ?? data.sizeGuidanceAm ?? '').trim(),
        styleTags: Array.isArray(g.styleTags)
          ? g.styleTags.map((s) => String(s ?? '').trim()).filter(Boolean)
          : [],
        customizable: Boolean(g.customizable ?? data.customizable),
        description: String(g.description ?? data.description ?? '').trim(),
      });
    }

    // Guarantee every uploaded photo 0..totalPhotos-1 is included in normalizedGroups
    const missingIndices: number[] = [];
    for (let idx = 0; idx < totalPhotos; idx += 1) {
      if (!seenPhotoIdx.has(idx)) {
        missingIndices.push(idx);
      }
    }
    if (missingIndices.length > 0) {
      if (normalizedGroups.length === 0) {
        normalizedGroups.push({
          photoIndices: missingIndices,
          name: String(data.name ?? '').trim(),
          nameAm: String(data.nameAm ?? '').trim(),
          brand: String(data.brand ?? 'Belika Select').trim() || 'Belika Select',
          department:
            data.department === 'Men' || data.department === 'Women' || data.department === 'Kids'
              ? data.department
              : 'Women',
          category: String(data.category ?? '').trim(),
          subcategory: String(data.subcategory ?? '').trim(),
          colors: topColors,
          perImageColors: missingIndices.map(
            (idx) => rawTopPerImage[idx] || topColors[idx]?.name || topColors[0]?.name || 'Standard',
          ),
          pattern: String(data.pattern ?? '').trim(),
          fabric: String(data.fabric ?? '').trim(),
          recommendedSizes: Array.isArray(data.recommendedSizes)
            ? data.recommendedSizes.map((s) => String(s ?? '').trim()).filter(Boolean)
            : [],
          sizeGuidance: String(data.sizeGuidance ?? '').trim(),
          sizeGuidanceAm: String(data.sizeGuidanceAm ?? '').trim(),
          styleTags: Array.isArray(data.styleTags)
            ? data.styleTags.map((s) => String(s ?? '').trim()).filter(Boolean)
            : [],
          customizable: Boolean(data.customizable),
          description: String(data.description ?? '').trim(),
        });
      } else {
        missingIndices.forEach((idx) => {
          const colorName = rawTopPerImage[idx] || topColors[idx]?.name || 'Standard';
          const matchedTop = topColors.find(
            (c) => c.name.toLowerCase() === colorName.toLowerCase(),
          );
          normalizedGroups.push({
            photoIndices: [idx],
            name: String(data.name ?? `Product Photo ${idx + 1}`).trim(),
            nameAm: String(data.nameAm ?? '').trim(),
            brand: String(data.brand ?? 'Belika Select').trim() || 'Belika Select',
            department:
              data.department === 'Men' || data.department === 'Women' || data.department === 'Kids'
                ? data.department
                : 'Women',
            category: String(data.category ?? '').trim(),
            subcategory: String(data.subcategory ?? '').trim(),
            colors: matchedTop
              ? [matchedTop]
              : colorName && colorName !== 'Standard'
                ? [{ name: colorName, nameAm: colorName, hex: '#8C857B' }]
                : topColors,
            perImageColors: [colorName],
            pattern: String(data.pattern ?? '').trim(),
            fabric: String(data.fabric ?? '').trim(),
            recommendedSizes: Array.isArray(data.recommendedSizes)
              ? data.recommendedSizes.map((s) => String(s ?? '').trim()).filter(Boolean)
              : [],
            sizeGuidance: String(data.sizeGuidance ?? '').trim(),
            sizeGuidanceAm: String(data.sizeGuidanceAm ?? '').trim(),
            styleTags: Array.isArray(data.styleTags)
              ? data.styleTags.map((s) => String(s ?? '').trim()).filter(Boolean)
              : [],
            customizable: Boolean(data.customizable),
            description: String(data.description ?? '').trim(),
          });
        });
      }
    }

    // Build exact perImageColors of length totalPhotos using group + top-level detections
    const finalPerImageColors = new Array<string>(totalPhotos).fill('');
    normalizedGroups.forEach((grp) => {
      const indices = grp.photoIndices as number[];
      const grpPer = grp.perImageColors as string[];
      indices.forEach((photoIdx, pos) => {
        finalPerImageColors[photoIdx] = grpPer[pos] || rawTopPerImage[photoIdx] || 'Standard';
      });
    });

    const mergedTopColors = [...topColors];
    finalPerImageColors.forEach((colorName) => {
      if (
        colorName &&
        colorName !== 'Standard' &&
        !mergedTopColors.some((c) => c.name.toLowerCase() === colorName.toLowerCase())
      ) {
        const fromGroup = normalizedGroups
          .flatMap((g) => g.colors as Array<{ name: string; nameAm: string; hex: string }>)
          .find((c) => c.name.toLowerCase() === colorName.toLowerCase());
        mergedTopColors.push(
          fromGroup ?? { name: colorName, nameAm: colorName, hex: '#8C857B' },
        );
      }
    });

    data.colors = mergedTopColors;
    data.perImageColors = finalPerImageColors;
    data.productGroups = normalizedGroups;
    data.aiSource = result.aiSource;
    res.json(data);
  });

  app.post('/api/ai/visual-search', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`ai-search:${ip}`, 20, 15 * 60 * 1000)) {
      res.setHeader('Retry-After', '900');
      res.status(429).json({ error: 'Too many visual search requests. Please wait a few minutes.' });
      return;
    }
    const parsedImage = parseImagePayload(req.body?.imageBase64, req.body?.mimeType);
    if (!parsedImage.ok) {
      res.status(400).json({ error: parsedImage.error });
      return;
    }

    const catalog = getCatalogForServer()
      .filter((item) =>
        isProductPubliclyApproved({
          status: item.status === 'draft' ? 'draft' : 'published',
          approvalStatus: normalizeApprovalStatus(item.approvalStatus),
        }),
      )
      .slice(0, 120)
      .map((item: Record<string, unknown>) => ({
        id: String(item.id ?? ''),
        name: String(item.name ?? ''),
        nameAm: String(item.nameAm ?? ''),
        department: String(item.department ?? ''),
        category: String(item.category ?? ''),
        subcategory: String(item.subcategory ?? ''),
        colors: Array.isArray(item.colorSwatches)
          ? (item.colorSwatches as Array<{ name?: string }>).map((c) => c.name || '').filter(Boolean)
          : Array.isArray(item.colors)
            ? item.colors
            : [],
        styleTags: Array.isArray(item.styleTags) ? item.styleTags : [],
        price: Number(item.price ?? 0),
      }));

    const prompt = `You are Belika Shop's visual search engine.
1. Inspect the uploaded fashion photo: identify the garment/shoe/accessory, its likely department (Men, Women, Kids, or All), category, visible colors (with CSS #RRGGBB hex codes + English & Amharic names), and style keywords.
2. Rank the best matching products from this Belika catalog JSON based on garment type, silhouette, color palette, department, and style similarity. Return only real IDs from the catalog.

Catalog:
${JSON.stringify(catalog)}`;

    const result = await runGeminiVision({
      mode: 'visual-search',
      images: [{ data: parsedImage.data, mimeType: parsedImage.mimeType }],
      prompt,
    });

    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
      });
      return;
    }

    const data = { ...result.data };
    data.colors = normalizeColors(data.colors);
    data.aiSource = result.aiSource;
    res.json(data);
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(
    '/api',
    (
      err: { status?: number; type?: string; message?: string },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      if (err?.type === 'entity.too.large' || err?.status === 413) {
        res.status(413).json({
          error: 'Uploaded photo payload is too large. Please try fewer or smaller photos.',
        });
        return;
      }
      if (err instanceof SyntaxError || err?.status === 400) {
        res.status(400).json({ error: 'Invalid JSON request body.' });
        return;
      }
      res.status(err?.status || 500).json({
        error: err?.message || 'Unexpected server error.',
      });
    },
  );

  if (options.attachVite !== false) {
    if (IS_PRODUCTION) {
      const distDir = path.resolve(__dirname, 'dist');
      const hashedAssetPattern = /[\\/]assets[\\/][^\\/]+-[A-Za-z0-9_-]{6,}\.[a-z0-9]+$/i;
      const workboxPattern = /[\\/]workbox-[A-Za-z0-9_-]+\.js$/i;
      const noCachePattern = /[\\/](index\.html|sw\.js|registerSW\.js|manifest\.webmanifest)$/i;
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
          allowedHosts: ['.run.app', 'localhost', '127.0.0.1'],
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

  return { app, db };
}

export async function startServer() {
  const httpServer = http.createServer();
  const { app, db } = await createApp({ attachVite: true, httpServer });
  httpServer.on('request', app);
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Belika Shop server running on http://0.0.0.0:${PORT}`);
  });
  const shutdown = () => {
    httpServer.close(() => {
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
  path.resolve(process.argv[1]) === __filename;

if (isEntryPoint) {
  void startServer();
}
