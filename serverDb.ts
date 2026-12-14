import { DatabaseSync } from 'node:sqlite';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  DEFAULT_BRANCHES,
  DEFAULT_CATEGORIES,
  DEFAULT_DEPARTMENT_PERMISSIONS,
  DEFAULT_PROMO_CODES,
  sanitizeBankAccountsMap,
  sanitizePaymentAccountNamesMap,
  sanitizePaymentAccountsMap,
  sanitizePaymentActiveMap,
  sanitizePaymentLogosMap,
  type ActiveSessionInfo,
  type AppNotification,
  type BranchDepartment,
  type CustomerAddress,
  type CustomerSegmentId,
  type CustomerWishlistItem,
  type Department,
  type LoyaltyLedgerEntry,
  type MarketingCampaignRecord,
  type PaymentMethod,
  type PriceAlertRecord,
  type ProductReview,
  type PurchaseOrderItem,
  type PurchaseOrderRecord,
  type PurchaseOrderStatus,
  type ReturnRequest,
  type ShopSale,
  type StaffDepartment,
  type StaffPermissionMatrix,
  type StockMovement,
  type StockTransferRecord,
  type StockTransferStatus,
  type StoreCategory,
  type SupplierRecord,
  type SyncedCartItem,
  type UserPreferences,
  type WorkspaceActivityItem,
  type WorkspaceTask,
} from './shared/belikaDomain.ts';

export type StoredRole = 'customer' | 'merchant' | 'owner';

export type StoredAccount = {
  id: string;
  name: string;
  identifier: string;
  username?: string;
  phone?: string;
  email?: string;
  role: StoredRole;
  assignedBranch: 'All' | 'Men' | 'Women' | 'Kids';
  department?: StaffDepartment;
  jobTitle?: string;
  avatarUrl?: string;
  emailVerified?: boolean;
  telegramChatId?: string;
  telegramUsername?: string;
  mustChangePin?: boolean;
  permissions?: Partial<StaffPermissionMatrix>;
  preferences?: UserPreferences;
  lastLoginAt?: string;
  lastSeenAt?: string;
  active: boolean;
  salt: string;
  passwordHash: string;
  expoPushToken?: string;
  createdAt: string;
};

export type StoredSupport = {
  id: string;
  orderId?: string;
  customerName: string;
  contact: string;
  telegramChatId?: string;
  telegramUsername?: string;
  telegramMessageId?: number;
  department?: string;
  topic: string;
  message: string;
  requestType?: 'general' | 'manual_verification';
  paymentMethod?: PaymentMethod;
  paymentReference?: string;
  orderAmount?: number;
  verificationStatus?: 'pending' | 'verified' | 'rejected';
  resolvedBy?: string;
  resolvedAt?: string;
  reply?: string;
  status: 'open' | 'resolved';
  createdAt: string;
};

export type StoredWaitlist = {
  id: string;
  productId: string;
  productName: string;
  variantId?: string;
  size: string;
  color: string;
  email?: string;
  phone?: string;
  createdAt: string;
  notifiedAt?: string;
  dismissedAlert?: boolean;
  status: 'pending' | 'notified';
};

export type StoredOrderItem = {
  id: string;
  productId: string;
  productName: string;
  variantId: string;
  size: string;
  color: string;
  quantity: number;
  unitPrice: number;
  customNote?: string;
};

export type PaymentVerificationStatus =
  | 'cod'
  | 'pending_merchant_review'
  | 'gateway_verified'
  | 'merchant_verified'
  | 'rejected';

export type StoredOrder = {
  id: string;
  userId?: string;
  idempotencyKey?: string;
  trackingToken?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  fulfillment: 'pickup' | 'delivery';
  deliveryProvider?: string;
  deliveryCity?: string;
  deliverySubcity?: string;
  deliveryRiderName?: string;
  deliveryRiderPhone?: string;
  deliveryPinRequired?: boolean;
  deliveryPin?: string;
  deliveryPinVerifiedAt?: string;
  deliveryPinVerifiedBy?: string;
  cancellationReason?: string;
  note?: string;
  paymentMethod?: string;
  paymentReference?: string;
  paymentProofImage?: string;
  paymentStatus?: PaymentVerificationStatus;
  paymentVerifiedAt?: string;
  paymentVerifiedBy?: string;
  promoCode?: string;
  discountAmount?: number;
  deliveryAddress?: string;
  deliveryLandmark?: string;
  deliveryCoords?: { lat: number; lng: number };
  deliveryZone?: string;
  deliveryDistanceKm?: number;
  estimatedDeliveryFee?: number;
  items: StoredOrderItem[];
  subtotal: number;
  total: number;
  status: 'requested' | 'confirmed' | 'out-for-delivery' | 'completed' | 'cancelled';
  statusUpdatedAt?: string;
  createdAt: string;
};

export type StoredPaymentVerification = {
  id: string;
  paymentMethod: string;
  referenceNormalized: string;
  orderId: string;
  userId: string;
  expectedAmount: number;
  status: 'pending_merchant_review' | 'gateway_verified' | 'merchant_verified' | 'rejected' | 'cancelled';
  gatewayTxId?: string;
  verifiedBy?: string;
  createdAt: string;
  updatedAt: string;
};

export type StoredPromo = {
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minSubtotal?: number;
  expiresAt?: string;
  maxUses?: number;
  perCustomerLimit?: number;
  usedCount?: number;
  branch?: Department;
  assignedUserId?: string;
  source?: 'manual' | 'loyalty' | 'referral' | 'recovery' | 'campaign';
  label: string;
  labelAm: string;
  active: boolean;
};

export type StoredNotification = AppNotification;

export type OtpPurpose = 'register' | 'reset-password' | 'owner-verify-email';

export type PendingOtpRecord = {
  email: string;
  purpose: OtpPurpose;
  codeHash: string;
  salt: string;
  attempts: number;
  expiresAt: number;
  payload: Record<string, unknown>;
};

export const DEFAULT_SERVER_PROMOS: StoredPromo[] = DEFAULT_PROMO_CODES;

export function hashOtpCode(code: string, salt?: string): { salt: string; hash: string } {
  const useSalt = salt || crypto.randomBytes(12).toString('hex');
  const hash = crypto.scryptSync(code, useSalt, 32).toString('hex');
  return { salt: useSalt, hash };
}

export function verifyOtpCode(code: string, salt: string, expectedHex: string): boolean {
  try {
    const derived = crypto.scryptSync(code, salt, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function scryptHashAsync(secret: string, salt?: string, keyLen = 64): Promise<{ salt: string; hash: string }> {
  const useSalt = salt || crypto.randomBytes(16).toString('hex');
  return new Promise((resolve, reject) => {
    crypto.scrypt(secret, useSalt, keyLen, (err, derived) => {
      if (err) {
        reject(err);
        return;
      }
      resolve({ salt: useSalt, hash: derived.toString('hex') });
    });
  });
}

export function scryptVerifyAsync(secret: string, salt: string, expectedHex: string, keyLen = 64): Promise<boolean> {
  return new Promise((resolve) => {
    crypto.scrypt(secret, salt, keyLen, (err, derived) => {
      if (err) {
        resolve(false);
        return;
      }
      try {
        const expected = Buffer.from(expectedHex, 'hex');
        if (derived.length !== expected.length) {
          resolve(false);
          return;
        }
        resolve(crypto.timingSafeEqual(derived, expected));
      } catch {
        resolve(false);
      }
    });
  });
}

export function extractEthiopianPhoneVariants(raw: string): string[] {
  const compact = raw.trim().replace(/[\s\-().]/g, '');
  if (!compact) return [];
  const match = compact.match(/^(?:\+?251|00251)?0?([79]\d{8})$/);
  if (!match) return [];
  const core = match[1];
  return Array.from(new Set([`0${core}`, `+251${core}`, `251${core}`]));
}

export function normalizeUsername(raw: unknown): string {
  return String(raw ?? '').trim().replace(/^@+/, '');
}

export class BelikaStoreDatabase {
  private db: DatabaseSync;
  public readonly dbFilePath: string;
  private defaultBranches: Record<string, Record<string, unknown>>;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;
  private inTransaction = false;
  private liveLastSeenMap = new Map<string, string>();
  public catalogVersion = 1;
  public categoriesVersion = 1;
  public ordersVersion = 1;

  bumpCatalogVersion() {
    this.catalogVersion += 1;
  }

  constructor(
    baseDir: string,
    defaultBranches: Record<string, Record<string, unknown>>,
    legacyJsonPath?: string,
    customDbPath?: string,
  ) {
    this.defaultBranches = defaultBranches;
    const belikaDbPath = path.resolve(baseDir, 'belika.db');
    this.dbFilePath = customDbPath
      ? path.resolve(customDbPath)
      : fs.existsSync(belikaDbPath)
        ? belikaDbPath
        : path.resolve(baseDir, '.belika_store.sqlite');
    fs.mkdirSync(path.dirname(this.dbFilePath), { recursive: true });
    this.db = new DatabaseSync(this.dbFilePath);

    try {
      this.db.exec('PRAGMA journal_mode = WAL;');
      this.db.exec('PRAGMA synchronous = NORMAL;');
      this.db.exec('PRAGMA foreign_keys = ON;');
      this.db.exec('PRAGMA busy_timeout = 5000;');
    } catch {
      // Ignore if pragma unsupported
    }

    this.initSchema();
    this.seedCategoriesIfEmpty();
    if (legacyJsonPath) {
      this.migrateLegacyJsonIfNeeded(legacyJsonPath);
    }
    this.migrateKvProductsIfNeeded();
    this.purgeExpiredSessionsAndOtps();
    const walPath = `${this.dbFilePath}-wal`;
    if (fs.existsSync(walPath) && fs.statSync(walPath).size > 0) {
      this.checkpointWal();
    }
    this.cleanupTimer = setInterval(() => {
      try {
        this.purgeExpiredSessionsAndOtps();
      } catch {
        // ignore periodic cleanup errors
      }
    }, 15 * 60 * 1000);
    if (typeof this.cleanupTimer.unref === 'function') {
      this.cleanupTimer.unref();
    }
  }

  checkpointWal() {
    if (this.inTransaction) return;
    try {
      this.db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch {
      // Ignore checkpoint errors if another handle holds a lock
    }
  }

  close() {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    this.checkpointWal();
    try {
      this.db.close();
    } catch {
      // ignore already closed
    }
  }

  runInTransaction<T>(fn: () => T): T {
    if (this.inTransaction) {
      return fn();
    }
    this.inTransaction = true;
    this.db.exec('BEGIN IMMEDIATE;');
    let committed = false;
    try {
      const result = fn();
      this.db.exec('COMMIT;');
      committed = true;
      return result;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK;');
      } catch {
        // ignore rollback error
      }
      throw err;
    } finally {
      this.inTransaction = false;
      if (committed) {
        this.checkpointWal();
      }
    }
  }

  private initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        identifier TEXT UNIQUE NOT NULL,
        username TEXT,
        phone TEXT,
        email TEXT,
        role TEXT NOT NULL,
        assigned_branch TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        expo_push_token TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_accounts_email ON accounts(email);
      CREATE INDEX IF NOT EXISTS idx_accounts_phone ON accounts(phone);

      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_account ON sessions(account_id);

      CREATE TABLE IF NOT EXISTS rate_limits (
        key TEXT PRIMARY KEY,
        hits_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS auth_lockouts (
        identifier TEXT PRIMARY KEY,
        failed_attempts INTEGER NOT NULL DEFAULT 0,
        locked_until INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS change_journal (
        id TEXT PRIMARY KEY,
        action TEXT NOT NULL,
        table_name TEXT NOT NULL,
        record_id TEXT NOT NULL,
        payload_json TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_change_journal_created ON change_journal(created_at DESC);

      CREATE TABLE IF NOT EXISTS pending_otps (
        email TEXT NOT NULL,
        purpose TEXT NOT NULL,
        code_hash TEXT NOT NULL,
        salt TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        expires_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (email, purpose)
      );

      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        idempotency_key TEXT,
        tracking_token TEXT,
        customer_name TEXT NOT NULL,
        customer_phone TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
      CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);

      CREATE TABLE IF NOT EXISTS payment_verifications (
        id TEXT PRIMARY KEY,
        payment_method TEXT NOT NULL,
        reference_normalized TEXT NOT NULL,
        order_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        expected_amount REAL NOT NULL,
        status TEXT NOT NULL,
        gateway_tx_id TEXT,
        verified_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(payment_method, reference_normalized)
      );

      CREATE INDEX IF NOT EXISTS idx_payment_verif_order ON payment_verifications(order_id);

      CREATE TABLE IF NOT EXISTS waitlist (
        id TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS support_messages (
        id TEXT PRIMARY KEY,
        contact TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        contact TEXT,
        title TEXT NOT NULL,
        title_am TEXT NOT NULL,
        body TEXT NOT NULL,
        body_am TEXT NOT NULL,
        kind TEXT NOT NULL,
        order_id TEXT,
        is_read INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_notif_contact ON notifications(contact, created_at DESC);

      CREATE TABLE IF NOT EXISTS store_kv (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        name_am TEXT NOT NULL,
        department TEXT NOT NULL,
        subcategories_json TEXT NOT NULL,
        accent_color TEXT NOT NULL,
        is_custom INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS stock_movements (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        variant_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        quantity REAL NOT NULL,
        previous_stock REAL,
        new_stock REAL,
        reason TEXT,
        staff_label TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_stock_movements_created ON stock_movements(created_at DESC);

      CREATE TABLE IF NOT EXISTS product_reviews (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        user_id TEXT,
        author TEXT NOT NULL,
        rating INTEGER NOT NULL,
        fit TEXT NOT NULL,
        comment TEXT NOT NULL,
        verified_purchase INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_product_reviews_product ON product_reviews(product_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS shop_sales (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        product_name TEXT NOT NULL,
        variant_id TEXT NOT NULL,
        size TEXT NOT NULL,
        color TEXT NOT NULL,
        department TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        unit_price REAL NOT NULL,
        total_amount REAL NOT NULL,
        payment_method TEXT NOT NULL,
        customer_note TEXT,
        staff_id TEXT,
        staff_name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        voided INTEGER NOT NULL DEFAULT 0,
        voided_at TEXT,
        voided_by TEXT,
        void_reason TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_shop_sales_dept_created ON shop_sales(department, created_at DESC);

      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        department TEXT NOT NULL,
        category TEXT NOT NULL,
        subcategory TEXT,
        name TEXT NOT NULL,
        name_am TEXT NOT NULL,
        brand TEXT NOT NULL,
        price REAL NOT NULL DEFAULT 0,
        compare_at_price REAL,
        badge TEXT,
        sizes TEXT,
        fit_note TEXT,
        fabric TEXT,
        pattern TEXT,
        care_instructions TEXT,
        size_guidance TEXT,
        size_guidance_am TEXT,
        style_tags_json TEXT,
        status TEXT NOT NULL DEFAULT 'published',
        rating REAL NOT NULL DEFAULT 5,
        review_count INTEGER NOT NULL DEFAULT 0,
        sold_count INTEGER NOT NULL DEFAULT 0,
        description TEXT,
        description_am TEXT,
        images_json TEXT NOT NULL DEFAULT '[]',
        image_labels_json TEXT,
        color_swatches_json TEXT,
        reviews_json TEXT,
        approval_status TEXT NOT NULL DEFAULT 'approved',
        approval_note TEXT,
        approved_by TEXT,
        approved_at TEXT,
        created_by_branch TEXT,
        extra_json TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_products_dept_approval ON products(department, approval_status);

      CREATE TABLE IF NOT EXISTS product_variants (
        id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        size TEXT NOT NULL,
        color TEXT NOT NULL,
        stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
        sort_order INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (product_id, id),
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_product_variants_product ON product_variants(product_id);

      CREATE TABLE IF NOT EXISTS workspace_tasks (
        id TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        department TEXT NOT NULL,
        priority TEXT NOT NULL,
        created_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_workspace_tasks_status ON workspace_tasks(status, created_at DESC);

      CREATE TABLE IF NOT EXISTS workspace_audit (
        id TEXT PRIMARY KEY,
        department TEXT NOT NULL,
        created_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_workspace_audit_created ON workspace_audit(created_at DESC);

      CREATE TABLE IF NOT EXISTS customer_addresses (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        label TEXT NOT NULL,
        recipient_name TEXT,
        recipient_phone TEXT,
        city TEXT NOT NULL,
        subcity TEXT,
        address TEXT NOT NULL,
        landmark TEXT,
        zone TEXT,
        coords_json TEXT,
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES accounts(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_customer_addresses_user ON customer_addresses(user_id, is_default DESC, updated_at DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_addresses_single_default ON customer_addresses(user_id) WHERE is_default = 1;

      CREATE TABLE IF NOT EXISTS customer_wishlist (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        variant_id TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        UNIQUE(user_id, product_id, variant_id),
        FOREIGN KEY (user_id) REFERENCES accounts(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_customer_wishlist_user ON customer_wishlist(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS return_requests (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        department TEXT NOT NULL,
        type TEXT NOT NULL,
        status TEXT NOT NULL,
        restocked INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_return_requests_user ON return_requests(user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_return_requests_order ON return_requests(order_id);
      CREATE INDEX IF NOT EXISTS idx_return_requests_status ON return_requests(status, created_at DESC);

      -- ===== v2.5.0 Advanced E-Commerce Tables =====
      CREATE TABLE IF NOT EXISTS customer_carts (
        user_id TEXT PRIMARY KEY,
        items_json TEXT NOT NULL,
        subtotal_etb REAL NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        reminder_sent_at TEXT,
        FOREIGN KEY (user_id) REFERENCES accounts(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_customer_carts_updated ON customer_carts(updated_at DESC);

      CREATE TABLE IF NOT EXISTS customer_recently_viewed (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        viewed_at TEXT NOT NULL,
        UNIQUE(user_id, product_id),
        FOREIGN KEY (user_id) REFERENCES accounts(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_recently_viewed_user ON customer_recently_viewed(user_id, viewed_at DESC);

      CREATE TABLE IF NOT EXISTS price_alerts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        target_price REAL,
        baseline_price REAL NOT NULL,
        last_notified_price REAL,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        UNIQUE(user_id, product_id),
        FOREIGN KEY (user_id) REFERENCES accounts(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_price_alerts_product ON price_alerts(product_id, active);

      CREATE TABLE IF NOT EXISTS shared_wishlists (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES accounts(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS loyalty_ledger (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        points_delta INTEGER NOT NULL,
        kind TEXT NOT NULL,
        ref_key TEXT UNIQUE,
        description TEXT NOT NULL,
        description_am TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES accounts(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_loyalty_ledger_user ON loyalty_ledger(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS stock_transfers (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        variant_id TEXT NOT NULL,
        product_name TEXT NOT NULL,
        variant_label TEXT NOT NULL,
        from_branch TEXT NOT NULL,
        to_branch TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        status TEXT NOT NULL,
        note TEXT,
        requested_by TEXT NOT NULL,
        completed_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_stock_transfers_status ON stock_transfers(status, created_at DESC);

      CREATE TABLE IF NOT EXISTS suppliers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        contact_name TEXT,
        phone TEXT,
        email TEXT,
        city TEXT,
        lead_time_days INTEGER NOT NULL DEFAULT 7,
        notes TEXT,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS purchase_orders (
        id TEXT PRIMARY KEY,
        supplier_id TEXT NOT NULL,
        supplier_name TEXT NOT NULL,
        branch TEXT NOT NULL,
        status TEXT NOT NULL,
        items_json TEXT NOT NULL,
        total_cost_etb REAL NOT NULL DEFAULT 0,
        expected_at TEXT,
        received_at TEXT,
        note TEXT,
        created_by TEXT NOT NULL,
        received_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_purchase_orders_status ON purchase_orders(status, created_at DESC);

      CREATE TABLE IF NOT EXISTS marketing_campaigns (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        title_am TEXT NOT NULL,
        message TEXT NOT NULL,
        message_am TEXT NOT NULL,
        segment TEXT NOT NULL,
        branch TEXT NOT NULL,
        promo_code TEXT,
        recipients_count INTEGER NOT NULL DEFAULT 0,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_marketing_campaigns_created ON marketing_campaigns(created_at DESC);

      CREATE TABLE IF NOT EXISTS telegram_auth_sessions (
        token TEXT PRIMARY KEY,
        purpose TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        chat_id TEXT,
        telegram_username TEXT,
        telegram_name TEXT,
        phone TEXT,
        otp_code_hash TEXT NOT NULL,
        otp_salt TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        payload_json TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_tg_auth_expires ON telegram_auth_sessions(expires_at);
      CREATE INDEX IF NOT EXISTS idx_tg_auth_chat ON telegram_auth_sessions(chat_id);

      CREATE TABLE IF NOT EXISTS telegram_support_map (
        staff_chat_id TEXT NOT NULL,
        staff_message_id INTEGER NOT NULL,
        customer_chat_id TEXT NOT NULL,
        customer_name TEXT,
        customer_username TEXT,
        support_id TEXT,
        department TEXT,
        created_at TEXT NOT NULL,
        PRIMARY KEY (staff_chat_id, staff_message_id)
      );

      CREATE INDEX IF NOT EXISTS idx_tg_support_customer ON telegram_support_map(customer_chat_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS telegram_channel_imports (
        channel_id TEXT NOT NULL,
        message_id INTEGER NOT NULL,
        media_group_id TEXT,
        product_id TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (channel_id, message_id)
      );

      CREATE INDEX IF NOT EXISTS idx_tg_channel_media_group ON telegram_channel_imports(channel_id, media_group_id, created_at DESC);
    `);

    const accountMigrations = [
      'ALTER TABLE accounts ADD COLUMN username TEXT;',
      'ALTER TABLE accounts ADD COLUMN department TEXT;',
      'ALTER TABLE accounts ADD COLUMN job_title TEXT;',
      'ALTER TABLE accounts ADD COLUMN avatar_url TEXT;',
      'ALTER TABLE accounts ADD COLUMN permissions_json TEXT;',
      'ALTER TABLE accounts ADD COLUMN preferences_json TEXT;',
      'ALTER TABLE accounts ADD COLUMN last_seen_at TEXT;',
      'ALTER TABLE accounts ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;',
      'ALTER TABLE accounts ADD COLUMN telegram_chat_id TEXT;',
      'ALTER TABLE accounts ADD COLUMN telegram_username TEXT;',
      'ALTER TABLE accounts ADD COLUMN last_login_at TEXT;',
      'ALTER TABLE accounts ADD COLUMN must_change_pin INTEGER NOT NULL DEFAULT 0;',
      'ALTER TABLE accounts ADD COLUMN referral_code TEXT;',
      'ALTER TABLE accounts ADD COLUMN referred_by_user_id TEXT;',
      'ALTER TABLE accounts ADD COLUMN loyalty_points INTEGER NOT NULL DEFAULT 0;',
      'ALTER TABLE accounts ADD COLUMN lifetime_points INTEGER NOT NULL DEFAULT 0;',
      'ALTER TABLE sessions ADD COLUMN session_id TEXT;',
      'ALTER TABLE sessions ADD COLUMN device_label TEXT;',
      'ALTER TABLE sessions ADD COLUMN last_seen_at TEXT;',
    ];
    for (const stmt of accountMigrations) {
      try {
        this.db.exec(stmt);
      } catch {
        // Column already exists
      }
    }
    try {
      this.db.exec(
        'CREATE UNIQUE INDEX IF NOT EXISTS idx_accounts_username_lower ON accounts(lower(username)) WHERE username IS NOT NULL;',
      );
      this.db.exec(
        'CREATE INDEX IF NOT EXISTS idx_accounts_telegram_chat ON accounts(telegram_chat_id) WHERE telegram_chat_id IS NOT NULL;',
      );
      this.db.exec(
        'CREATE INDEX IF NOT EXISTS idx_accounts_telegram_user_lower ON accounts(lower(telegram_username)) WHERE telegram_username IS NOT NULL;',
      );
    } catch {
      // Ignore if index already exists
    }

    try {
      this.db.exec('ALTER TABLE orders ADD COLUMN idempotency_key TEXT;');
    } catch {
      // Column already exists on fresh DBs
    }
    try {
      this.db.exec('ALTER TABLE orders ADD COLUMN tracking_token TEXT;');
    } catch {
      // Column already exists on fresh DBs
    }
    try {
      this.db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_user_idempotency ON orders(user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;');
    } catch {
      // Ignore if index already exists
    }
    const notifMigrations = [
      'ALTER TABLE notifications ADD COLUMN product_id TEXT;',
      'ALTER TABLE notifications ADD COLUMN variant_id TEXT;',
      'ALTER TABLE notifications ADD COLUMN department TEXT;',
      'ALTER TABLE notifications ADD COLUMN target_role TEXT;',
      'ALTER TABLE notifications ADD COLUMN action_type TEXT;',
      'ALTER TABLE notifications ADD COLUMN item_summary_json TEXT;',
    ];
    for (const stmt of notifMigrations) {
      try {
        this.db.exec(stmt);
      } catch {
        // Column already exists
      }
    }
    const shopSalesMigrations = [
      'ALTER TABLE shop_sales ADD COLUMN voided INTEGER NOT NULL DEFAULT 0;',
      'ALTER TABLE shop_sales ADD COLUMN voided_at TEXT;',
      'ALTER TABLE shop_sales ADD COLUMN voided_by TEXT;',
      'ALTER TABLE shop_sales ADD COLUMN void_reason TEXT;',
      'ALTER TABLE shop_sales ADD COLUMN client_sale_id TEXT;',
      'ALTER TABLE shop_sales ADD COLUMN conflict_flagged INTEGER NOT NULL DEFAULT 0;',
      'CREATE INDEX IF NOT EXISTS idx_shop_sales_client_sale_id ON shop_sales(client_sale_id) WHERE client_sale_id IS NOT NULL;',
    ];
    for (const stmt of shopSalesMigrations) {
      try {
        this.db.exec(stmt);
      } catch {
        // Column already exists
      }
    }
    try {
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_notif_role_dept ON notifications(target_role, department, created_at DESC);');
    } catch {
      // Ignore if index already exists
    }

    // Additional indexes on frequently queried/paginated columns
    const extraIndexes = [
      'CREATE INDEX IF NOT EXISTS idx_accounts_role_created ON accounts(role, created_at DESC);',
      'CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);',
      'CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at DESC);',
      'CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(customer_phone);',
      'CREATE INDEX IF NOT EXISTS idx_orders_tracking_token ON orders(tracking_token) WHERE tracking_token IS NOT NULL;',
      'CREATE INDEX IF NOT EXISTS idx_products_status_approval_sort ON products(status, approval_status, sort_order);',
      'CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);',
      'CREATE INDEX IF NOT EXISTS idx_stock_movements_product_created ON stock_movements(product_id, created_at DESC);',
      'CREATE INDEX IF NOT EXISTS idx_waitlist_status_created ON waitlist(status, created_at DESC);',
      'CREATE INDEX IF NOT EXISTS idx_support_status_created ON support_messages(status, created_at DESC);',
    ];
    for (const stmt of extraIndexes) {
      try {
        this.db.exec(stmt);
      } catch {
        // Ignore if index already exists or unsupported
      }
    }

    // Additive atomic recovery change_journal triggers (non-sensitive metadata only — never password hashes/salts/tokens)
    this.db.exec(`
      CREATE TRIGGER IF NOT EXISTS trg_cj_orders_insert AFTER INSERT ON orders
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'INSERT', 'orders', NEW.id, json_object('status', NEW.status, 'userId', NEW.user_id), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_orders_update AFTER UPDATE ON orders
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'UPDATE', 'orders', NEW.id, json_object('prevStatus', OLD.status, 'status', NEW.status), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_orders_delete AFTER DELETE ON orders
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'DELETE', 'orders', OLD.id, json_object('status', OLD.status), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_payverif_insert AFTER INSERT ON payment_verifications
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'INSERT', 'payment_verifications', NEW.id, json_object('orderId', NEW.order_id, 'method', NEW.payment_method, 'status', NEW.status, 'amount', NEW.expected_amount), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_payverif_update AFTER UPDATE ON payment_verifications
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'UPDATE', 'payment_verifications', NEW.id, json_object('orderId', NEW.order_id, 'prevStatus', OLD.status, 'status', NEW.status), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_accounts_insert AFTER INSERT ON accounts
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'INSERT', 'accounts', NEW.id, json_object('role', NEW.role, 'active', NEW.active), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_accounts_delete AFTER DELETE ON accounts
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'DELETE', 'accounts', OLD.id, json_object('role', OLD.role), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_products_insert AFTER INSERT ON products
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'INSERT', 'products', NEW.id, json_object('department', NEW.department, 'status', NEW.status, 'approvalStatus', NEW.approval_status, 'price', NEW.price), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_products_update AFTER UPDATE ON products
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'UPDATE', 'products', NEW.id, json_object('status', NEW.status, 'approvalStatus', NEW.approval_status, 'price', NEW.price), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_products_delete AFTER DELETE ON products
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'DELETE', 'products', OLD.id, json_object('department', OLD.department), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_variants_insert AFTER INSERT ON product_variants
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'INSERT', 'product_variants', NEW.id, json_object('productId', NEW.product_id, 'size', NEW.size, 'color', NEW.color, 'stock', NEW.stock), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_variants_update AFTER UPDATE OF stock ON product_variants
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'UPDATE', 'product_variants', NEW.id, json_object('productId', NEW.product_id, 'prevStock', OLD.stock, 'stock', NEW.stock), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_variants_delete AFTER DELETE ON product_variants
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'DELETE', 'product_variants', OLD.id, json_object('productId', OLD.product_id, 'size', OLD.size, 'color', OLD.color), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_shopsales_insert AFTER INSERT ON shop_sales
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'INSERT', 'shop_sales', NEW.id, json_object('productId', NEW.product_id, 'variantId', NEW.variant_id, 'quantity', NEW.quantity, 'total', NEW.total_amount), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_shopsales_update AFTER UPDATE OF voided ON shop_sales
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'UPDATE', 'shop_sales', NEW.id, json_object('voided', NEW.voided), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_stockmov_insert AFTER INSERT ON stock_movements
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'INSERT', 'stock_movements', NEW.id, json_object('productId', NEW.product_id, 'variantId', NEW.variant_id, 'kind', NEW.kind, 'quantity', NEW.quantity, 'newStock', NEW.new_stock), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_returns_insert AFTER INSERT ON return_requests
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'INSERT', 'return_requests', NEW.id, json_object('orderId', NEW.order_id, 'status', NEW.status), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_returns_update AFTER UPDATE ON return_requests
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'UPDATE', 'return_requests', NEW.id, json_object('orderId', NEW.order_id, 'prevStatus', OLD.status, 'status', NEW.status, 'restocked', NEW.restocked), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_categories_insert AFTER INSERT ON categories
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'INSERT', 'categories', NEW.id, json_object('department', NEW.department), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;

      CREATE TRIGGER IF NOT EXISTS trg_cj_categories_delete AFTER DELETE ON categories
      BEGIN
        INSERT INTO change_journal (id, action, table_name, record_id, payload_json, created_at)
        VALUES (lower(hex(randomblob(12))), 'DELETE', 'categories', OLD.id, json_object('department', OLD.department), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
      END;
    `);
  }

  private migrateLegacyJsonIfNeeded(legacyJsonPath: string) {
    try {
      const migratedFlag = this.db
        .prepare('SELECT value_json FROM store_kv WHERE key = ?')
        .get('legacy_json_migrated') as { value_json?: string } | undefined;
      if (migratedFlag?.value_json === 'true') return;
      if (!fs.existsSync(legacyJsonPath)) {
        this.setKv('legacy_json_migrated', 'true');
        return;
      }

      const raw = fs.readFileSync(legacyJsonPath, 'utf8');
      const parsed = JSON.parse(raw) as {
        accounts?: StoredAccount[];
        branches?: Record<string, Record<string, unknown>>;
        supportMessages?: StoredSupport[];
        waitlist?: StoredWaitlist[];
        orders?: StoredOrder[];
        products?: Array<Record<string, unknown>> | null;
      };

      if (Array.isArray(parsed.accounts)) {
        for (const acc of parsed.accounts) {
          if (acc?.id && acc?.identifier && acc?.salt && acc?.passwordHash) {
            this.upsertAccount(acc);
          }
        }
      }
      if (parsed.branches && typeof parsed.branches === 'object') {
        this.saveBranches(parsed.branches);
      }
      if (Array.isArray(parsed.products)) {
        this.saveProducts(parsed.products);
      }
      if (Array.isArray(parsed.orders)) {
        for (const ord of parsed.orders) {
          if (ord?.id) this.upsertOrder(ord);
        }
      }
      if (Array.isArray(parsed.waitlist)) {
        for (const wl of parsed.waitlist) {
          if (wl?.id) this.upsertWaitlist(wl);
        }
      }
      if (Array.isArray(parsed.supportMessages)) {
        for (const sup of parsed.supportMessages) {
          if (sup?.id) this.upsertSupport(sup);
        }
      }
      this.setKv('legacy_json_migrated', 'true');
    } catch {
      // Ignore legacy parse errors
    }
  }

  private getKv<T>(key: string, fallback: T): T {
    const row = this.db
      .prepare('SELECT value_json FROM store_kv WHERE key = ?')
      .get(key) as { value_json?: string } | undefined;
    if (!row?.value_json) return fallback;
    try {
      return JSON.parse(row.value_json) as T;
    } catch {
      return fallback;
    }
  }

  private setKv(key: string, value: unknown) {
    this.db
      .prepare(
        `INSERT INTO store_kv (key, value_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
      )
      .run(key, typeof value === 'string' ? value : JSON.stringify(value), new Date().toISOString());
  }

  private rowToAccount(row: Record<string, unknown> | undefined): StoredAccount | null {
    if (!row) return null;
    let parsedPermissions: Partial<StaffPermissionMatrix> | undefined;
    if (typeof row.permissions_json === 'string' && row.permissions_json.trim()) {
      try {
        parsedPermissions = JSON.parse(row.permissions_json) as Partial<StaffPermissionMatrix>;
      } catch {
        parsedPermissions = undefined;
      }
    }
    let parsedPreferences: UserPreferences | undefined;
    if (typeof row.preferences_json === 'string' && row.preferences_json.trim()) {
      try {
        parsedPreferences = JSON.parse(row.preferences_json) as UserPreferences;
      } catch {
        parsedPreferences = undefined;
      }
    }
    const rawDept = row.department ? String(row.department) : '';
    const department: StaffDepartment | undefined =
      rawDept === 'Operations' ||
      rawDept === 'Support' ||
      rawDept === 'Inventory' ||
      rawDept === 'Finance' ||
      rawDept === 'Marketing'
        ? rawDept
        : undefined;
    const id = String(row.id);
    const dbLastSeen = row.last_seen_at ? String(row.last_seen_at) : undefined;
    const liveLastSeen = this.liveLastSeenMap.get(id);
    return {
      id,
      name: String(row.name),
      identifier: String(row.identifier),
      username: row.username ? String(row.username) : undefined,
      phone: row.phone ? String(row.phone) : undefined,
      email: row.email ? String(row.email) : undefined,
      role: String(row.role) as StoredRole,
      assignedBranch: String(row.assigned_branch) as StoredAccount['assignedBranch'],
      department,
      jobTitle: row.job_title ? String(row.job_title) : undefined,
      avatarUrl: row.avatar_url ? String(row.avatar_url) : undefined,
      emailVerified: Boolean(row.email_verified),
      telegramChatId: row.telegram_chat_id ? String(row.telegram_chat_id) : undefined,
      telegramUsername: row.telegram_username ? String(row.telegram_username) : undefined,
      mustChangePin: Boolean(row.must_change_pin),
      permissions: parsedPermissions,
      preferences: parsedPreferences,
      lastLoginAt: row.last_login_at ? String(row.last_login_at) : undefined,
      lastSeenAt: liveLastSeen ?? dbLastSeen,
      active: Boolean(row.active),
      salt: String(row.salt),
      passwordHash: String(row.password_hash),
      expoPushToken: row.expo_push_token ? String(row.expo_push_token) : undefined,
      createdAt: String(row.created_at),
    };
  }

  // Accounts
  getAllAccounts(): StoredAccount[] {
    const rows = this.db.prepare('SELECT * FROM accounts ORDER BY created_at DESC').all() as Array<
      Record<string, unknown>
    >;
    return rows.map((r) => this.rowToAccount(r)!).filter(Boolean);
  }

  getCustomersPage(limit = 50, offset = 0): { items: StoredAccount[]; total: number } {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    const safeOffset = Math.max(0, Math.floor(offset));
    const countRow = this.db
      .prepare("SELECT COUNT(1) as cnt FROM accounts WHERE role = 'customer'")
      .get() as { cnt?: number } | undefined;
    const total = Number(countRow?.cnt ?? 0);
    const rows = this.db
      .prepare("SELECT * FROM accounts WHERE role = 'customer' ORDER BY created_at DESC LIMIT ? OFFSET ?")
      .all(safeLimit, safeOffset) as Array<Record<string, unknown>>;
    return {
      items: rows.map((r) => this.rowToAccount(r)!).filter(Boolean),
      total,
    };
  }

  hasActiveOwner(): boolean {
    const row = this.db
      .prepare("SELECT COUNT(1) as cnt FROM accounts WHERE role = 'owner' AND active = 1")
      .get() as { cnt?: number } | undefined;
    return Number(row?.cnt ?? 0) > 0;
  }

  findAccountById(id: string): StoredAccount | null {
    const row = this.db.prepare('SELECT * FROM accounts WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return this.rowToAccount(row);
  }

  findAccountByUsername(username: string): StoredAccount | null {
    const clean = normalizeUsername(username).toLowerCase();
    if (!clean) return null;
    const row = this.db
      .prepare('SELECT * FROM accounts WHERE lower(username) = ? LIMIT 1')
      .get(clean) as Record<string, unknown> | undefined;
    return this.rowToAccount(row);
  }

  findAccountByTelegramChatId(chatId: string): StoredAccount | null {
    const clean = String(chatId ?? '').trim();
    if (!clean) return null;
    const row = this.db
      .prepare('SELECT * FROM accounts WHERE telegram_chat_id = ? LIMIT 1')
      .get(clean) as Record<string, unknown> | undefined;
    return this.rowToAccount(row);
  }

  findAccountByTelegramUsername(username: string): StoredAccount | null {
    const clean = normalizeUsername(username).toLowerCase();
    if (!clean) return null;
    const row = this.db
      .prepare('SELECT * FROM accounts WHERE lower(telegram_username) = ? LIMIT 1')
      .get(clean) as Record<string, unknown> | undefined;
    return this.rowToAccount(row);
  }

  findAccountByIdentifierOrEmail(identifierOrEmail: string): StoredAccount | null {
    const trimmed = identifierOrEmail.trim();
    if (!trimmed) return null;
    const clean = trimmed.toLowerCase().replace(/\s+/g, '');
    const cleanUsername = normalizeUsername(trimmed).toLowerCase();
    const phoneVariants = extractEthiopianPhoneVariants(trimmed);
    if (phoneVariants.length >= 3) {
      const [v0, v251plus, v251] = phoneVariants;
      const row = this.db
        .prepare(
          `SELECT * FROM accounts
           WHERE identifier IN (?, ?, ?)
              OR lower(email) = ?
              OR lower(username) = ?
              OR replace(replace(replace(replace(COALESCE(phone, ''), ' ', ''), '-', ''), '(', ''), ')', '') IN (?, ?, ?)
           LIMIT 1`,
        )
        .get(v0, v251plus, v251, clean, cleanUsername, v0, v251plus, v251) as
        | Record<string, unknown>
        | undefined;
      return this.rowToAccount(row);
    }
    const row = this.db
      .prepare(
        'SELECT * FROM accounts WHERE identifier = ? OR lower(email) = ? OR lower(username) = ? LIMIT 1',
      )
      .get(clean, clean, cleanUsername) as Record<string, unknown> | undefined;
    return this.rowToAccount(row);
  }

  upsertAccount(acc: StoredAccount) {
    let targetAcc = acc;
    let cleanUsername = targetAcc.username ? normalizeUsername(targetAcc.username) || null : null;
    const cleanTgUsername = targetAcc.telegramUsername ? normalizeUsername(targetAcc.telegramUsername) || null : null;

    // Resolve any conflicting account with the same unique identifier under a different ID
    const existingByIdentifier = this.db
      .prepare('SELECT id FROM accounts WHERE identifier = ? LIMIT 1')
      .get(targetAcc.identifier) as { id: string } | undefined;

    if (existingByIdentifier && existingByIdentifier.id !== targetAcc.id) {
      const activeSessions = this.listActiveSessionsForAccount(existingByIdentifier.id);
      const orderCount = Number(
        (
          this.db
            .prepare('SELECT COUNT(1) as cnt FROM orders WHERE user_id = ?')
            .get(existingByIdentifier.id) as { cnt?: number }
        )?.cnt ?? 0
      );

      if (activeSessions.length === 0 && orderCount === 0) {
        // Safe to remove the conflicting unreferenced placeholder account (e.g. freshly bootstrapped cold-start owner)
        // so that the incoming persistent account can be inserted cleanly under targetAcc.id
        this.deleteAccount(existingByIdentifier.id);
      } else {
        // Retain existing ID to preserve relational integrity across foreign keys & sessions
        targetAcc = { ...targetAcc, id: existingByIdentifier.id };
      }
    }

    if (cleanUsername) {
      const existingByUsername = this.db
        .prepare('SELECT id FROM accounts WHERE lower(username) = ? AND id != ? LIMIT 1')
        .get(cleanUsername.toLowerCase(), targetAcc.id) as { id: string } | undefined;
      if (existingByUsername) {
        cleanUsername = null;
      }
    }

    this.db
      .prepare(
        `INSERT INTO accounts (id, name, identifier, username, phone, email, role, assigned_branch, department, job_title, avatar_url, email_verified, telegram_chat_id, telegram_username, must_change_pin, permissions_json, preferences_json, last_login_at, last_seen_at, active, salt, password_hash, expo_push_token, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           identifier = excluded.identifier,
           username = excluded.username,
           phone = excluded.phone,
           email = excluded.email,
           role = excluded.role,
           assigned_branch = excluded.assigned_branch,
           department = excluded.department,
           job_title = excluded.job_title,
           avatar_url = excluded.avatar_url,
           email_verified = excluded.email_verified,
           telegram_chat_id = excluded.telegram_chat_id,
           telegram_username = excluded.telegram_username,
           must_change_pin = excluded.must_change_pin,
           permissions_json = excluded.permissions_json,
           preferences_json = excluded.preferences_json,
           last_login_at = COALESCE(excluded.last_login_at, accounts.last_login_at),
           last_seen_at = COALESCE(excluded.last_seen_at, accounts.last_seen_at),
           active = excluded.active,
           salt = excluded.salt,
           password_hash = excluded.password_hash,
           expo_push_token = COALESCE(excluded.expo_push_token, accounts.expo_push_token)`,
      )
      .run(
        targetAcc.id,
        targetAcc.name,
        targetAcc.identifier,
        cleanUsername,
        targetAcc.phone ?? null,
        targetAcc.email ?? null,
        targetAcc.role,
        targetAcc.assignedBranch,
        targetAcc.department ?? null,
        targetAcc.jobTitle ?? null,
        targetAcc.avatarUrl ?? null,
        targetAcc.emailVerified ? 1 : 0,
        targetAcc.telegramChatId ?? null,
        cleanTgUsername,
        targetAcc.mustChangePin ? 1 : 0,
        targetAcc.permissions ? JSON.stringify(targetAcc.permissions) : null,
        targetAcc.preferences ? JSON.stringify(targetAcc.preferences) : null,
        targetAcc.lastLoginAt ?? null,
        targetAcc.lastSeenAt ?? null,
        targetAcc.active ? 1 : 0,
        targetAcc.salt,
        targetAcc.passwordHash,
        targetAcc.expoPushToken ?? null,
        targetAcc.createdAt,
      );
    this.checkpointWal();
  }

  recordAccountLogin(accountId: string): string {
    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE accounts SET last_login_at = ?, last_seen_at = ? WHERE id = ?')
      .run(now, now, accountId);
    this.liveLastSeenMap.set(accountId, now);
    return now;
  }

  touchAccountLastSeen(accountId: string) {
    this.liveLastSeenMap.set(accountId, new Date().toISOString());
  }

  updateAccountPushToken(accountId: string, pushToken: string) {
    this.db
      .prepare('UPDATE accounts SET expo_push_token = ? WHERE id = ?')
      .run(pushToken, accountId);
  }

  deleteAccount(accountId: string) {
    this.db.prepare('DELETE FROM sessions WHERE account_id = ?').run(accountId);
    this.db.prepare('DELETE FROM customer_addresses WHERE user_id = ?').run(accountId);
    this.db.prepare('DELETE FROM customer_wishlist WHERE user_id = ?').run(accountId);
    this.db.prepare('DELETE FROM accounts WHERE id = ?').run(accountId);
  }

  // Sessions (hash-only storage with dual-lookup legacy migration)
  createSession(accountId: string, ttlDays = 30, deviceLabel?: string): string {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const sessionId = `sess-${crypto.randomBytes(8).toString('hex')}`;
    const safeLabel = String(deviceLabel ?? 'Web Browser').trim().slice(0, 80) || 'Web Browser';
    const expiresAt = Date.now() + ttlDays * 24 * 60 * 60 * 1000;
    const nowIso = new Date().toISOString();
    this.liveLastSeenMap.set(accountId, nowIso);
    this.db
      .prepare('UPDATE accounts SET last_seen_at = ? WHERE id = ?')
      .run(nowIso, accountId);
    this.db
      .prepare(
        'INSERT INTO sessions (token, account_id, expires_at, created_at, session_id, device_label, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(tokenHash, accountId, expiresAt, nowIso, sessionId, safeLabel, nowIso);
    this.checkpointWal();
    return rawToken;
  }

  getAccountBySessionToken(token: string): StoredAccount | null {
    if (!token) return null;
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    let row = this.db
      .prepare('SELECT account_id, expires_at, last_seen_at FROM sessions WHERE token = ?')
      .get(tokenHash) as { account_id?: string; expires_at?: number; last_seen_at?: string } | undefined;

    if (!row?.account_id) {
      const legacyRow = this.db
        .prepare('SELECT account_id, expires_at, last_seen_at FROM sessions WHERE token = ?')
        .get(token) as { account_id?: string; expires_at?: number; last_seen_at?: string } | undefined;
      if (legacyRow?.account_id) {
        row = legacyRow;
        try {
          this.db
            .prepare('UPDATE sessions SET token = ? WHERE token = ?')
            .run(tokenHash, token);
        } catch {
          // Ignore unique constraint if hash exists
        }
      }
    }

    if (!row?.account_id) return null;
    if (Number(row.expires_at ?? 0) < Date.now()) {
      this.deleteSession(token);
      return null;
    }
    const lastSeenMs = row.last_seen_at ? Date.parse(row.last_seen_at) : 0;
    if (!lastSeenMs || Date.now() - lastSeenMs > 5 * 60 * 1000) {
      try {
        this.db
          .prepare('UPDATE sessions SET last_seen_at = ? WHERE token = ?')
          .run(new Date().toISOString(), tokenHash);
      } catch {
        // Non-fatal
      }
    }
    const acc = this.findAccountById(row.account_id);
    if (!acc || !acc.active) return null;
    return acc;
  }

  listActiveSessionsForAccount(accountId: string, currentRawToken?: string): ActiveSessionInfo[] {
    const now = Date.now();
    const currentHash = currentRawToken
      ? crypto.createHash('sha256').update(currentRawToken).digest('hex')
      : '';
    const rows = this.db
      .prepare(
        `SELECT token, session_id, device_label, created_at, last_seen_at, expires_at
         FROM sessions
         WHERE account_id = ? AND expires_at >= ?
         ORDER BY COALESCE(last_seen_at, created_at) DESC`,
      )
      .all(accountId, now) as Array<Record<string, unknown>>;
    return rows.map((r) => {
      const storedToken = String(r.token ?? '');
      let sid = r.session_id ? String(r.session_id) : '';
      if (!sid) {
        sid = `sess-${crypto.createHash('sha256').update(`sid:${storedToken}`).digest('hex').slice(0, 16)}`;
        try {
          this.db.prepare('UPDATE sessions SET session_id = ? WHERE token = ?').run(sid, storedToken);
        } catch {
          // Non-fatal
        }
      }
      return {
        id: sid,
        deviceLabel: r.device_label ? String(r.device_label) : 'Signed-in device',
        createdAt: String(r.created_at),
        lastSeenAt: r.last_seen_at ? String(r.last_seen_at) : String(r.created_at),
        expiresAt: Number(r.expires_at ?? 0),
        isCurrent: Boolean(currentHash && (storedToken === currentHash || storedToken === currentRawToken)),
      };
    });
  }

  revokeSessionByIdForAccount(accountId: string, sessionId: string): boolean {
    const cleanId = String(sessionId ?? '').trim();
    if (!cleanId) return false;
    const res = this.db
      .prepare('DELETE FROM sessions WHERE account_id = ? AND session_id = ?')
      .run(accountId, cleanId);
    if (Number(res.changes ?? 0) > 0) {
      this.checkpointWal();
      return true;
    }
    return false;
  }

  revokeOtherSessionsForAccount(accountId: string, currentRawToken: string): number {
    if (!currentRawToken) return 0;
    const currentHash = crypto.createHash('sha256').update(currentRawToken).digest('hex');
    const res = this.db
      .prepare('DELETE FROM sessions WHERE account_id = ? AND token <> ? AND token <> ?')
      .run(accountId, currentHash, currentRawToken);
    const removed = Number(res.changes ?? 0);
    if (removed > 0) this.checkpointWal();
    return removed;
  }

  deleteSession(token: string) {
    if (!token) return;
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    this.db.prepare('DELETE FROM sessions WHERE token = ? OR token = ?').run(tokenHash, token);
  }

  deleteAllSessionsForAccount(accountId: string) {
    this.db.prepare('DELETE FROM sessions WHERE account_id = ?').run(accountId);
  }

  purgeExpiredSessionsAndOtps() {
    const now = Date.now();
    const expiredSess = this.db
      .prepare('SELECT COUNT(1) as cnt FROM sessions WHERE expires_at < ?')
      .get(now) as { cnt?: number } | undefined;
    if (Number(expiredSess?.cnt ?? 0) > 0) {
      this.db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
    }
    const expiredOtps = this.db
      .prepare('SELECT COUNT(1) as cnt FROM pending_otps WHERE expires_at < ?')
      .get(now) as { cnt?: number } | undefined;
    if (Number(expiredOtps?.cnt ?? 0) > 0) {
      this.db.prepare('DELETE FROM pending_otps WHERE expires_at < ?').run(now);
    }
    const expiredTgAuth = this.db
      .prepare('SELECT COUNT(1) as cnt FROM telegram_auth_sessions WHERE expires_at < ?')
      .get(now) as { cnt?: number } | undefined;
    if (Number(expiredTgAuth?.cnt ?? 0) > 0) {
      this.db.prepare('DELETE FROM telegram_auth_sessions WHERE expires_at < ?').run(now);
    }
    const staleRateCutoff = new Date(now - 24 * 60 * 60 * 1000).toISOString();
    this.db.prepare('DELETE FROM rate_limits WHERE updated_at < ?').run(staleRateCutoff);
    this.db
      .prepare('DELETE FROM auth_lockouts WHERE locked_until > 0 AND locked_until < ?')
      .run(now);
  }

  // Persistent SQLite sliding-window rate limiter (survives server restarts)
  checkRateLimit(bucketKey: string, maxRequests: number, windowMs: number): boolean {
    const cleanKey = String(bucketKey ?? '').slice(0, 220);
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    return this.runInTransaction(() => {
      const row = this.db
        .prepare('SELECT hits_json FROM rate_limits WHERE key = ?')
        .get(cleanKey) as { hits_json?: string } | undefined;

      let hits: number[] = [];
      if (row?.hits_json) {
        try {
          const parsed = JSON.parse(row.hits_json);
          if (Array.isArray(parsed)) {
            hits = parsed.filter((ts): ts is number => typeof ts === 'number' && now - ts < windowMs);
          }
        } catch {
          hits = [];
        }
      }

      if (hits.length >= maxRequests) {
        this.db
          .prepare(
            `INSERT INTO rate_limits (key, hits_json, updated_at) VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET hits_json = excluded.hits_json, updated_at = excluded.updated_at`,
          )
          .run(cleanKey, JSON.stringify(hits), nowIso);
        return false;
      }

      hits.push(now);
      this.db
        .prepare(
          `INSERT INTO rate_limits (key, hits_json, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET hits_json = excluded.hits_json, updated_at = excluded.updated_at`,
        )
        .run(cleanKey, JSON.stringify(hits), nowIso);
      return true;
    });
  }

  // Persistent per-identifier failed login lockout
  getAuthLockout(identifier: string): { locked: boolean; retryAfterMs: number; failedAttempts: number } {
    const clean = String(identifier ?? '').trim().toLowerCase().slice(0, 180);
    if (!clean) return { locked: false, retryAfterMs: 0, failedAttempts: 0 };
    const row = this.db
      .prepare('SELECT failed_attempts, locked_until FROM auth_lockouts WHERE identifier = ?')
      .get(clean) as { failed_attempts?: number; locked_until?: number } | undefined;
    if (!row) return { locked: false, retryAfterMs: 0, failedAttempts: 0 };
    const now = Date.now();
    const lockedUntil = Number(row.locked_until ?? 0);
    if (lockedUntil > now) {
      return {
        locked: true,
        retryAfterMs: lockedUntil - now,
        failedAttempts: Number(row.failed_attempts ?? 0),
      };
    }
    return {
      locked: false,
      retryAfterMs: 0,
      failedAttempts: Number(row.failed_attempts ?? 0),
    };
  }

  recordAuthFailure(identifier: string, maxFailures = 5, lockMs = 15 * 60 * 1000): { locked: boolean; failedAttempts: number; retryAfterMs: number } {
    const clean = String(identifier ?? '').trim().toLowerCase().slice(0, 180);
    if (!clean) return { locked: false, failedAttempts: 0, retryAfterMs: 0 };
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    return this.runInTransaction(() => {
      const row = this.db
        .prepare('SELECT failed_attempts, locked_until, updated_at FROM auth_lockouts WHERE identifier = ?')
        .get(clean) as { failed_attempts?: number; locked_until?: number; updated_at?: string } | undefined;
      const expiredLock = row && Number(row.locked_until ?? 0) > 0 && Number(row.locked_until ?? 0) <= now;
      const lastUpdatedTs = row?.updated_at ? Date.parse(row.updated_at) : 0;
      const staleWindow =
        Boolean(row) &&
        Number(row?.locked_until ?? 0) === 0 &&
        Number.isFinite(lastUpdatedTs) &&
        lastUpdatedTs > 0 &&
        now - lastUpdatedTs > lockMs;
      const nextCount = (expiredLock || staleWindow ? 0 : Number(row?.failed_attempts ?? 0)) + 1;
      const lockedUntil = nextCount >= maxFailures ? now + lockMs : 0;
      this.db
        .prepare(
          `INSERT INTO auth_lockouts (identifier, failed_attempts, locked_until, updated_at) VALUES (?, ?, ?, ?)
           ON CONFLICT(identifier) DO UPDATE SET
             failed_attempts = excluded.failed_attempts,
             locked_until = excluded.locked_until,
             updated_at = excluded.updated_at`,
        )
        .run(clean, nextCount, lockedUntil, nowIso);
      return {
        locked: lockedUntil > now,
        failedAttempts: nextCount,
        retryAfterMs: lockedUntil > now ? lockedUntil - now : 0,
      };
    });
  }

  clearAuthLockout(identifier: string) {
    const clean = String(identifier ?? '').trim().toLowerCase().slice(0, 180);
    if (!clean) return;
    this.db.prepare('DELETE FROM auth_lockouts WHERE identifier = ?').run(clean);
  }

  getRecentChangeJournal(limit = 50): Array<{
    id: string;
    action: string;
    tableName: string;
    recordId: string;
    payload: Record<string, unknown> | null;
    createdAt: string;
  }> {
    const cap = Math.max(1, Math.min(500, Math.floor(limit)));
    const rows = this.db
      .prepare('SELECT id, action, table_name, record_id, payload_json, created_at FROM change_journal ORDER BY created_at DESC LIMIT ?')
      .all(cap) as Array<{
      id: string;
      action: string;
      table_name: string;
      record_id: string;
      payload_json?: string;
      created_at: string;
    }>;
    return rows.map((r) => {
      let payload: Record<string, unknown> | null = null;
      if (r.payload_json) {
        try {
          payload = JSON.parse(r.payload_json) as Record<string, unknown>;
        } catch {
          payload = null;
        }
      }
      return {
        id: r.id,
        action: r.action,
        tableName: r.table_name,
        recordId: r.record_id,
        payload,
        createdAt: r.created_at,
      };
    });
  }

  // Pending OTPs (hashed in SQLite)
  savePendingOtp(
    email: string,
    purpose: OtpPurpose,
    code: string,
    payload: Record<string, unknown>,
    ttlMs = 10 * 60 * 1000,
  ) {
    const { salt, hash } = hashOtpCode(code);
    const expiresAt = Date.now() + ttlMs;
    this.db
      .prepare(
        `INSERT INTO pending_otps (email, purpose, code_hash, salt, attempts, expires_at, payload_json, created_at)
         VALUES (?, ?, ?, ?, 0, ?, ?, ?)
         ON CONFLICT(email, purpose) DO UPDATE SET
           code_hash = excluded.code_hash,
           salt = excluded.salt,
           attempts = 0,
           expires_at = excluded.expires_at,
           payload_json = excluded.payload_json,
           created_at = excluded.created_at`,
      )
      .run(
        email.trim().toLowerCase(),
        purpose,
        hash,
        salt,
        expiresAt,
        JSON.stringify(payload),
        new Date().toISOString(),
      );
    this.checkpointWal();
  }

  verifyAndConsumeOtp(
    email: string,
    purpose: OtpPurpose,
    code: string,
  ):
    | { ok: true; payload: Record<string, unknown> }
    | { ok: false; error: string } {
    const cleanEmail = email.trim().toLowerCase();
    const row = this.db
      .prepare('SELECT * FROM pending_otps WHERE email = ? AND purpose = ?')
      .get(cleanEmail, purpose) as
      | {
          code_hash: string;
          salt: string;
          attempts: number;
          expires_at: number;
          payload_json: string;
        }
      | undefined;

    if (!row || Date.now() > Number(row.expires_at)) {
      this.db
        .prepare('DELETE FROM pending_otps WHERE email = ? AND purpose = ?')
        .run(cleanEmail, purpose);
      return {
        ok: false,
        error: 'Verification code expired or not requested. Please request a new code.',
      };
    }

    if (Number(row.attempts) >= 5) {
      this.db
        .prepare('DELETE FROM pending_otps WHERE email = ? AND purpose = ?')
        .run(cleanEmail, purpose);
      return {
        ok: false,
        error: 'Too many failed code attempts. Please request a new verification code.',
      };
    }

    const valid = verifyOtpCode(code.trim(), row.salt, row.code_hash);
    if (!valid) {
      this.db
        .prepare(
          'UPDATE pending_otps SET attempts = attempts + 1 WHERE email = ? AND purpose = ?',
        )
        .run(cleanEmail, purpose);
      return {
        ok: false,
        error: 'Incorrect verification code. Please check and try again.',
      };
    }

    this.db
      .prepare('DELETE FROM pending_otps WHERE email = ? AND purpose = ?')
      .run(cleanEmail, purpose);
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(row.payload_json) as Record<string, unknown>;
    } catch {
      payload = {};
    }
    return { ok: true, payload };
  }

  // Branches, Products, Promos
  getBranches(): Record<string, Record<string, unknown>> {
    const raw = this.getKv('branches', this.defaultBranches);
    const sanitized: Record<string, Record<string, unknown>> = {};
    for (const dep of ['Women', 'Men', 'Kids'] as const) {
      const src = (raw[dep] && typeof raw[dep] === 'object' ? raw[dep] : DEFAULT_BRANCHES[dep]) as Record<string, unknown>;
      const bankAccounts = sanitizeBankAccountsMap(
        src.bankAccounts,
        typeof src.cbeAccount === 'string' ? src.cbeAccount : undefined,
      );
      const paymentLogos = sanitizePaymentLogosMap(src.paymentLogos);
      const paymentAccounts = sanitizePaymentAccountsMap(src.paymentAccounts);
      const paymentAccountNames = sanitizePaymentAccountNamesMap(src.paymentAccountNames);
      const telebirrAccount =
        typeof src.telebirrAccount === 'string'
          ? src.telebirrAccount.trim()
          : DEFAULT_BRANCHES[dep].telebirrAccount;
      const rawChannel =
        typeof src.telegramChannel === 'string'
          ? src.telegramChannel.trim()
          : DEFAULT_BRANCHES[dep].telegramChannel;
      const normalizedChannel =
        dep === 'Women' && rawChannel.toLowerCase() === 'https://t.me/belikawomen'
          ? DEFAULT_BRANCHES.Women.telegramChannel
          : rawChannel;
      const rawSupport =
        typeof src.telegramSupport === 'string'
          ? src.telegramSupport.trim()
          : DEFAULT_BRANCHES[dep].telegramSupport;
      const legacyBroadcastUrl =
        dep === 'Women'
          ? 'https://t.me/belikawomen'
          : dep === 'Men'
            ? 'https://t.me/belikaman'
            : 'https://t.me/belikakids';
      const normalizedSupport =
        !rawSupport ||
        rawSupport.toLowerCase() === legacyBroadcastUrl ||
        rawSupport.toLowerCase() === normalizedChannel.toLowerCase()
          ? DEFAULT_BRANCHES[dep].telegramSupport
          : rawSupport;
      const normalizedChannelId =
        typeof src.telegramChannelId === 'string' && src.telegramChannelId.trim()
          ? src.telegramChannelId.trim()
          : DEFAULT_BRANCHES[dep].telegramChannelId || '';

      const mergedBranch: Record<string, unknown> = {
        ...DEFAULT_BRANCHES[dep],
        ...src,
        department: dep,
        telegramChannel: normalizedChannel,
        telegramChannelId: normalizedChannelId,
        telegramSupport: normalizedSupport,
        telebirrAccount,
        bankAccounts,
        cbeAccount: bankAccounts.cbe || '',
        paymentLogos,
        paymentAccounts,
        paymentAccountNames,
      };
      mergedBranch.paymentActive = sanitizePaymentActiveMap(
        mergedBranch as Partial<(typeof DEFAULT_BRANCHES)['Women']>,
        src.paymentActive,
      );
      sanitized[dep] = mergedBranch;
    }
    return sanitized;
  }

  saveBranches(branches: Record<string, Record<string, unknown>>) {
    this.setKv('branches', branches);
  }

  private migrateKvProductsIfNeeded() {
    try {
      const countRow = this.db.prepare('SELECT COUNT(1) as cnt FROM products').get() as
        | { cnt?: number }
        | undefined;
      if (Number(countRow?.cnt ?? 0) > 0) return;
      const legacyProducts = this.getKv<Array<Record<string, unknown>> | null>('products', null);
      if (Array.isArray(legacyProducts) && legacyProducts.length > 0) {
        this.saveProducts(legacyProducts);
      }
    } catch {
      // Ignore migration check error
    }
  }

  private static readonly KNOWN_PRODUCT_KEYS = new Set([
    'id',
    'department',
    'category',
    'subcategory',
    'name',
    'nameAm',
    'brand',
    'price',
    'compareAtPrice',
    'badge',
    'sizes',
    'fitNote',
    'fabric',
    'pattern',
    'careInstructions',
    'sizeGuidance',
    'sizeGuidanceAm',
    'styleTags',
    'status',
    'rating',
    'reviewCount',
    'soldCount',
    'description',
    'descriptionAm',
    'images',
    'imageLabels',
    'colorSwatches',
    'reviews',
    'approvalStatus',
    'approvalNote',
    'approvedBy',
    'approvedAt',
    'createdByBranch',
    'variants',
  ]);

  getProducts(): Array<Record<string, unknown>> | null {
    const productRows = this.db
      .prepare('SELECT * FROM products ORDER BY sort_order ASC, rowid ASC')
      .all() as Array<Record<string, unknown>>;

    if (productRows.length === 0) {
      const kvFallback = this.getKv<Array<Record<string, unknown>> | null>('products', null);
      return Array.isArray(kvFallback) && kvFallback.length > 0 ? kvFallback : null;
    }

    const variantRows = this.db
      .prepare('SELECT * FROM product_variants ORDER BY sort_order ASC, rowid ASC')
      .all() as Array<Record<string, unknown>>;

    const variantsByProduct = new Map<string, Array<{ id: string; size: string; color: string; stock: number }>>();
    for (const vr of variantRows) {
      const pid = String(vr.product_id ?? '');
      if (!pid) continue;
      const list = variantsByProduct.get(pid) ?? [];
      list.push({
        id: String(vr.id),
        size: String(vr.size),
        color: String(vr.color),
        stock: Math.max(0, Number(vr.stock ?? 0)),
      });
      variantsByProduct.set(pid, list);
    }

    const parseJsonSafe = <T>(raw: unknown, fallback: T): T => {
      if (typeof raw !== 'string' || !raw) return fallback;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return fallback;
      }
    };

    return productRows.map((r) => {
      const id = String(r.id);
      const extra = parseJsonSafe<Record<string, unknown>>(r.extra_json, {});
      const out: Record<string, unknown> = {
        ...extra,
        id,
        department: String(r.department),
        category: String(r.category),
        name: String(r.name),
        nameAm: String(r.name_am),
        brand: String(r.brand),
        price: Number(r.price ?? 0),
        status: String(r.status || 'published'),
        rating: Number(r.rating ?? 5),
        reviewCount: Number(r.review_count ?? 0),
        soldCount: Number(r.sold_count ?? 0),
        images: parseJsonSafe<string[]>(r.images_json, []),
        approvalStatus: String(r.approval_status || 'approved'),
        variants: variantsByProduct.get(id) ?? [],
      };
      if (r.subcategory) out.subcategory = String(r.subcategory);
      if (r.compare_at_price !== null && r.compare_at_price !== undefined) {
        out.compareAtPrice = Number(r.compare_at_price);
      }
      if (r.badge) out.badge = String(r.badge);
      if (r.sizes) out.sizes = String(r.sizes);
      if (r.fit_note) out.fitNote = String(r.fit_note);
      if (r.fabric) out.fabric = String(r.fabric);
      if (r.pattern) out.pattern = String(r.pattern);
      if (r.care_instructions) out.careInstructions = String(r.care_instructions);
      if (r.size_guidance) out.sizeGuidance = String(r.size_guidance);
      if (r.size_guidance_am) out.sizeGuidanceAm = String(r.size_guidance_am);
      if (r.style_tags_json) out.styleTags = parseJsonSafe<string[]>(r.style_tags_json, []);
      if (r.description !== null && r.description !== undefined) out.description = String(r.description);
      if (r.description_am !== null && r.description_am !== undefined) out.descriptionAm = String(r.description_am);
      if (r.image_labels_json) out.imageLabels = parseJsonSafe<string[]>(r.image_labels_json, []);
      if (r.color_swatches_json) {
        out.colorSwatches = parseJsonSafe<Array<Record<string, unknown>>>(r.color_swatches_json, []);
      }
      if (r.reviews_json) out.reviews = parseJsonSafe<Array<Record<string, unknown>>>(r.reviews_json, []);
      if (r.approval_note) out.approvalNote = String(r.approval_note);
      if (r.approved_by) out.approvedBy = String(r.approved_by);
      if (r.approved_at) out.approvedAt = String(r.approved_at);
      if (r.created_by_branch) out.createdByBranch = String(r.created_by_branch);
      return out;
    });
  }

  saveProducts(products: Array<Record<string, unknown>>) {
    const now = new Date().toISOString();
    this.runInTransaction(() => {
      this.db.exec('DELETE FROM product_variants;');
      this.db.exec('DELETE FROM products;');

      const insertProd = this.db.prepare(
        `INSERT INTO products (
           id, department, category, subcategory, name, name_am, brand,
           price, compare_at_price, badge, sizes, fit_note, fabric, pattern,
           care_instructions, size_guidance, size_guidance_am, style_tags_json,
           status, rating, review_count, sold_count, description, description_am,
           images_json, image_labels_json, color_swatches_json, reviews_json,
           approval_status, approval_note, approved_by, approved_at, created_by_branch,
           extra_json, sort_order, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );

      const insertVar = this.db.prepare(
        `INSERT INTO product_variants (id, product_id, size, color, stock, sort_order)
         VALUES (?, ?, ?, ?, ?, ?)`,
      );

      products.forEach((p, idx) => {
        const pid = String(p.id ?? `prod-${idx}`).trim();
        if (!pid) return;
        const extra: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(p)) {
          if (!BelikaStoreDatabase.KNOWN_PRODUCT_KEYS.has(k) && v !== undefined) {
            extra[k] = v;
          }
        }
        insertProd.run(
          pid,
          String(p.department ?? 'Women'),
          String(p.category ?? 'Dresses & Kemis'),
          p.subcategory ? String(p.subcategory) : null,
          String(p.name ?? pid),
          String(p.nameAm ?? p.name ?? pid),
          String(p.brand ?? 'Belika'),
          Number(p.price ?? 0),
          typeof p.compareAtPrice === 'number' ? p.compareAtPrice : null,
          p.badge ? String(p.badge) : null,
          p.sizes ? String(p.sizes) : null,
          p.fitNote ? String(p.fitNote) : null,
          p.fabric ? String(p.fabric) : null,
          p.pattern ? String(p.pattern) : null,
          p.careInstructions ? String(p.careInstructions) : null,
          p.sizeGuidance ? String(p.sizeGuidance) : null,
          p.sizeGuidanceAm ? String(p.sizeGuidanceAm) : null,
          Array.isArray(p.styleTags) ? JSON.stringify(p.styleTags) : null,
          String(p.status ?? 'published'),
          Number(p.rating ?? 5),
          Number(p.reviewCount ?? 0),
          Number(p.soldCount ?? 0),
          typeof p.description === 'string' ? p.description : null,
          typeof p.descriptionAm === 'string' ? p.descriptionAm : null,
          JSON.stringify(Array.isArray(p.images) ? p.images : []),
          Array.isArray(p.imageLabels) ? JSON.stringify(p.imageLabels) : null,
          Array.isArray(p.colorSwatches) ? JSON.stringify(p.colorSwatches) : null,
          Array.isArray(p.reviews) ? JSON.stringify(p.reviews) : null,
          String(p.approvalStatus ?? 'approved'),
          p.approvalNote ? String(p.approvalNote) : null,
          p.approvedBy ? String(p.approvedBy) : null,
          p.approvedAt ? String(p.approvedAt) : null,
          p.createdByBranch ? String(p.createdByBranch) : null,
          Object.keys(extra).length > 0 ? JSON.stringify(extra) : null,
          idx,
          now,
        );

        const variants = Array.isArray(p.variants)
          ? (p.variants as Array<Record<string, unknown>>)
          : [];
        const seenVariantIds = new Set<string>();
        variants.forEach((v, vIdx) => {
          const baseVid = String(v.id ?? `${v.size ?? 'S'}-${v.color ?? 'C'}-${vIdx}`).trim() || `v-${vIdx}`;
          const vid = seenVariantIds.has(baseVid) ? `${baseVid}-${vIdx}` : baseVid;
          seenVariantIds.add(vid);
          insertVar.run(
            vid,
            pid,
            String(v.size ?? 'Standard'),
            String(v.color ?? 'Classic'),
            Math.max(0, Math.floor(Number(v.stock ?? 0))),
            vIdx,
          );
        });
      });

      this.setKv('products', products);
    });
    this.catalogVersion += 1;
  }

  getPromos(): StoredPromo[] {
    return this.getKv<StoredPromo[]>('promos', DEFAULT_SERVER_PROMOS);
  }

  savePromos(promos: StoredPromo[]) {
    this.setKv('promos', promos);
  }

  getPromoUsageStats(
    promoCode: string,
    userId?: string,
    callerPhone?: string,
    callerEmail?: string,
  ): { totalUses: number; customerUses: number } {
    const codeKey = String(promoCode || '').trim().toUpperCase();
    if (!codeKey) return { totalUses: 0, customerUses: 0 };

    const digits = String(callerPhone ?? '').replace(/\D/g, '');
    const phoneTail = digits.length >= 9 ? digits.slice(-9) : '';
    const emailLower = String(callerEmail ?? '').trim().toLowerCase();
    const phoneExpr =
      "substr(replace(replace(replace(replace(replace(replace(customer_phone, '+', ''), ' ', ''), '-', ''), '(', ''), ')', ''), '.', ''), -9)";

    const query = phoneTail
      ? `
        SELECT
          COUNT(1) as total_uses,
          SUM(
            CASE
              WHEN (? != '' AND user_id = ?)
                OR (${phoneExpr} = ?)
                OR (? != '' AND lower(json_extract(data_json, '$.customerEmail')) = ?)
              THEN 1
              ELSE 0
            END
          ) as customer_uses
        FROM orders
        WHERE status != 'cancelled'
          AND json_extract(data_json, '$.promoCode') IS NOT NULL
          AND upper(trim(json_extract(data_json, '$.promoCode'))) = ?
      `
      : `
        SELECT
          COUNT(1) as total_uses,
          SUM(
            CASE
              WHEN (? != '' AND user_id = ?)
                OR (? != '' AND lower(json_extract(data_json, '$.customerEmail')) = ?)
              THEN 1
              ELSE 0
            END
          ) as customer_uses
        FROM orders
        WHERE status != 'cancelled'
          AND json_extract(data_json, '$.promoCode') IS NOT NULL
          AND upper(trim(json_extract(data_json, '$.promoCode'))) = ?
      `;

    const userIdParam = userId || '';
    const emailParam = emailLower || '';

    const params = phoneTail
      ? [userIdParam, userIdParam, phoneTail, emailParam, emailParam, codeKey]
      : [userIdParam, userIdParam, emailParam, emailParam, codeKey];

    try {
      const row = this.db.prepare(query).get(...params) as
        | { total_uses?: number; customer_uses?: number }
        | undefined;
      return {
        totalUses: Number(row?.total_uses ?? 0),
        customerUses: Number(row?.customer_uses ?? 0),
      };
    } catch {
      return { totalUses: 0, customerUses: 0 };
    }
  }

  getPromoUsageCounts(): Map<string, number> {
    const map = new Map<string, number>();
    try {
      const rows = this.db
        .prepare(
          `SELECT upper(trim(json_extract(data_json, '$.promoCode'))) as pcode, COUNT(1) as cnt
           FROM orders
           WHERE status != 'cancelled' AND json_extract(data_json, '$.promoCode') IS NOT NULL
           GROUP BY upper(trim(json_extract(data_json, '$.promoCode')))`,
        )
        .all() as Array<{ pcode: string; cnt: number }>;
      for (const r of rows) {
        if (r.pcode) map.set(r.pcode, Number(r.cnt ?? 0));
      }
    } catch {
      // fallback
    }
    return map;
  }

  // Categories
  private seedCategoriesIfEmpty() {
    const existing = this.getCategories();
    if (existing.length === 0) {
      this.saveCategories(DEFAULT_CATEGORIES);
      return;
    }

    const existingById = new Map(existing.map((c) => [c.id, c]));
    let changed = false;

    const mergedBuiltins: StoreCategory[] = DEFAULT_CATEGORIES.map((def) => {
      const cur = existingById.get(def.id);
      if (!cur) {
        changed = true;
        return def;
      }
      const curSubs = Array.isArray(cur.subcategories) ? cur.subcategories : [];
      const combinedSubs = Array.from(new Set([...def.subcategories, ...curSubs]));
      if (
        !cur.isCustom &&
        (cur.name !== def.name ||
          cur.nameAm !== def.nameAm ||
          cur.department !== def.department ||
          combinedSubs.length !== curSubs.length)
      ) {
        changed = true;
        return {
          ...def,
          subcategories: combinedSubs,
        };
      }
      return cur;
    });

    const builtinIds = new Set(DEFAULT_CATEGORIES.map((d) => d.id));
    const extras = existing.filter((c) => !builtinIds.has(c.id));

    if (changed) {
      this.saveCategories([...mergedBuiltins, ...extras]);
    }
  }

  getCategories(): StoreCategory[] {
    const rows = this.db
      .prepare('SELECT * FROM categories ORDER BY sort_order ASC, rowid ASC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => {
      let subcategories: string[] = [];
      try {
        const parsed = JSON.parse(String(r.subcategories_json || '[]'));
        if (Array.isArray(parsed)) {
          subcategories = parsed.map((s) => String(s));
        }
      } catch {
        subcategories = [];
      }
      return {
        id: String(r.id),
        name: String(r.name),
        nameAm: String(r.name_am),
        department: String(r.department) as StoreCategory['department'],
        subcategories,
        accentColor: String(r.accent_color || '#0B0B0A'),
        isCustom: Boolean(r.is_custom),
      };
    });
  }

  saveCategories(categories: StoreCategory[]) {
    const now = new Date().toISOString();
    this.runInTransaction(() => {
      this.db.prepare('DELETE FROM categories').run();
      const stmt = this.db.prepare(
        `INSERT INTO categories (id, name, name_am, department, subcategories_json, accent_color, is_custom, sort_order, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      categories.forEach((cat, idx) => {
        stmt.run(
          cat.id,
          cat.name,
          cat.nameAm || cat.name,
          cat.department || 'All',
          JSON.stringify(Array.isArray(cat.subcategories) ? cat.subcategories : []),
          cat.accentColor || '#0B0B0A',
          cat.isCustom ? 1 : 0,
          idx,
          now,
        );
      });
    });
    this.categoriesVersion += 1;
  }

  upsertCategory(cat: StoreCategory) {
    const existingCount = (
      this.db.prepare('SELECT COUNT(1) as cnt FROM categories').get() as { cnt?: number } | undefined
    )?.cnt ?? 0;
    this.db
      .prepare(
        `INSERT INTO categories (id, name, name_am, department, subcategories_json, accent_color, is_custom, sort_order, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           name_am = excluded.name_am,
           department = excluded.department,
           subcategories_json = excluded.subcategories_json,
           accent_color = excluded.accent_color,
           is_custom = excluded.is_custom,
           updated_at = excluded.updated_at`,
      )
      .run(
        cat.id,
        cat.name,
        cat.nameAm || cat.name,
        cat.department || 'All',
        JSON.stringify(Array.isArray(cat.subcategories) ? cat.subcategories : []),
        cat.accentColor || '#0B0B0A',
        cat.isCustom ? 1 : 0,
        Number(existingCount),
        new Date().toISOString(),
      );
    this.categoriesVersion += 1;
  }

  deleteCategory(id: string) {
    this.db.prepare('DELETE FROM categories WHERE id = ?').run(id);
    this.categoriesVersion += 1;
  }

  // Stock Movement Ledger
  getStockMovements(limit = 200): StockMovement[] {
    const rows = this.db
      .prepare('SELECT * FROM stock_movements ORDER BY created_at DESC, rowid DESC LIMIT ?')
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      productId: String(r.product_id),
      variantId: String(r.variant_id),
      kind: String(r.kind) as StockMovement['kind'],
      quantity: Number(r.quantity),
      previousStock: r.previous_stock !== null && r.previous_stock !== undefined ? Number(r.previous_stock) : undefined,
      newStock: r.new_stock !== null && r.new_stock !== undefined ? Number(r.new_stock) : undefined,
      reason: r.reason ? String(r.reason) : undefined,
      staffLabel: r.staff_label ? String(r.staff_label) : undefined,
      createdAt: String(r.created_at),
    }));
  }

  getStockMovementsPage(limit = 50, offset = 0): { items: StockMovement[]; total: number } {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    const safeOffset = Math.max(0, Math.floor(offset));
    const countRow = this.db
      .prepare('SELECT COUNT(1) as cnt FROM stock_movements')
      .get() as { cnt?: number } | undefined;
    const total = Number(countRow?.cnt ?? 0);
    const rows = this.db
      .prepare('SELECT * FROM stock_movements ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?')
      .all(safeLimit, safeOffset) as Array<Record<string, unknown>>;
    return {
      items: rows.map((r) => ({
        id: String(r.id),
        productId: String(r.product_id),
        variantId: String(r.variant_id),
        kind: String(r.kind) as StockMovement['kind'],
        quantity: Number(r.quantity),
        previousStock: r.previous_stock !== null && r.previous_stock !== undefined ? Number(r.previous_stock) : undefined,
        newStock: r.new_stock !== null && r.new_stock !== undefined ? Number(r.new_stock) : undefined,
        reason: r.reason ? String(r.reason) : undefined,
        staffLabel: r.staff_label ? String(r.staff_label) : undefined,
        createdAt: String(r.created_at),
      })),
      total,
    };
  }

  addStockMovement(entry: Omit<StockMovement, 'id' | 'createdAt'> & { id?: string; createdAt?: string }): StockMovement {
    const created: StockMovement = {
      id: entry.id || `mv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      productId: entry.productId,
      variantId: entry.variantId,
      kind: entry.kind,
      quantity: entry.quantity,
      previousStock: entry.previousStock,
      newStock: entry.newStock,
      reason: entry.reason,
      staffLabel: entry.staffLabel,
      createdAt: entry.createdAt || new Date().toISOString(),
    };
    this.db
      .prepare(
        `INSERT INTO stock_movements (id, product_id, variant_id, kind, quantity, previous_stock, new_stock, reason, staff_label, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        created.id,
        created.productId,
        created.variantId,
        created.kind,
        created.quantity,
        created.previousStock ?? null,
        created.newStock ?? null,
        created.reason ?? null,
        created.staffLabel ?? null,
        created.createdAt,
      );
    return created;
  }

  adjustVariantStock(params: {
    productId: string;
    variantId: string;
    difference: number;
    kind: StockMovement['kind'];
    reason?: string;
    staffLabel?: string;
    fallbackCatalog: Array<Record<string, unknown>>;
  }):
    | { ok: false; status: number; error: string }
    | {
        ok: true;
        previousStock: number;
        newStock: number;
        productName: string;
        size: string;
        color: string;
        movement: StockMovement;
        products: Array<Record<string, unknown>>;
      } {
    return this.runInTransaction(() => {
      const currentCatalog = this.getProducts() ?? params.fallbackCatalog;
      const productIndex = currentCatalog.findIndex((p) => p.id === params.productId);
      if (productIndex < 0) {
        return { ok: false as const, status: 404, error: 'Product not found.' };
      }
      const targetProd = currentCatalog[productIndex];
      const variants = Array.isArray((targetProd as { variants?: unknown[] }).variants)
        ? ((targetProd as { variants: Array<Record<string, unknown>> }).variants)
        : [];
      const variantIndex = variants.findIndex((v) => v.id === params.variantId);
      if (variantIndex < 0) {
        return { ok: false as const, status: 404, error: 'Product variant not found.' };
      }
      const targetVariant = variants[variantIndex];
      const previousStock = Number(targetVariant.stock ?? 0);
      const nextStock = previousStock + params.difference;
      if (nextStock < 0) {
        return {
          ok: false as const,
          status: 409,
          error: `Insufficient stock (${previousStock} remaining).`,
        };
      }

      const updatedVariants = variants.map((v, idx) =>
        idx === variantIndex ? { ...v, stock: nextStock } : v,
      );
      const updatedProducts = currentCatalog.map((p, idx) =>
        idx === productIndex ? { ...p, variants: updatedVariants } : p,
      );
      this.saveProducts(updatedProducts);

      const movement = this.addStockMovement({
        productId: params.productId,
        variantId: params.variantId,
        kind: params.kind,
        quantity: params.difference,
        previousStock,
        newStock: nextStock,
        reason: params.reason,
        staffLabel: params.staffLabel,
      });

      return {
        ok: true as const,
        previousStock,
        newStock: nextStock,
        productName: String(targetProd.name ?? params.productId),
        size: String(targetVariant.size ?? 'Standard'),
        color: String(targetVariant.color ?? 'Default'),
        movement,
        products: updatedProducts,
      };
    });
  }

  // Product Reviews
  getReviewsForProduct(productId: string): Array<ProductReview & { userId?: string }> {
    const rows = this.db
      .prepare('SELECT * FROM product_reviews WHERE product_id = ? ORDER BY created_at DESC, rowid DESC')
      .all(productId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      userId: r.user_id ? String(r.user_id) : undefined,
      author: String(r.author),
      rating: Number(r.rating),
      fit: String(r.fit) as ProductReview['fit'],
      comment: String(r.comment),
      verifiedPurchase: Boolean(r.verified_purchase),
      createdAt: String(r.created_at),
    }));
  }

  getAllReviewsGrouped(): Record<string, ProductReview[]> {
    const rows = this.db
      .prepare('SELECT * FROM product_reviews ORDER BY created_at DESC, rowid DESC')
      .all() as Array<Record<string, unknown>>;
    const grouped: Record<string, ProductReview[]> = {};
    for (const r of rows) {
      const pid = String(r.product_id);
      if (!grouped[pid]) grouped[pid] = [];
      grouped[pid].push({
        id: String(r.id),
        author: String(r.author),
        rating: Number(r.rating),
        fit: String(r.fit) as ProductReview['fit'],
        comment: String(r.comment),
        verifiedPurchase: Boolean(r.verified_purchase),
        createdAt: String(r.created_at),
      });
    }
    return grouped;
  }

  addProductReview(entry: {
    productId: string;
    userId?: string;
    author: string;
    rating: number;
    fit: ProductReview['fit'];
    comment: string;
    verifiedPurchase: boolean;
  }): ProductReview {
    const created: ProductReview = {
      id: `rev-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      author: entry.author.trim().slice(0, 80) || 'Verified Shopper',
      rating: Math.max(1, Math.min(5, Math.round(entry.rating))),
      fit: entry.fit,
      comment: entry.comment.trim().slice(0, 600),
      verifiedPurchase: entry.verifiedPurchase,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    this.db
      .prepare(
        `INSERT INTO product_reviews (id, product_id, user_id, author, rating, fit, comment, verified_purchase, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        created.id,
        entry.productId,
        entry.userId ?? null,
        created.author,
        created.rating,
        created.fit,
        created.comment,
        created.verifiedPurchase ? 1 : 0,
        created.createdAt,
      );
    this.catalogVersion += 1;
    return created;
  }

  // Orders
  getOrders(limit = 500): StoredOrder[] {
    const rows = this.db
      .prepare('SELECT data_json FROM orders ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<{ data_json: string }>;
    return rows
      .map((r) => {
        try {
          return JSON.parse(r.data_json) as StoredOrder;
        } catch {
          return null;
        }
      })
      .filter((o): o is StoredOrder => o !== null);
  }

  getOrdersPage(limit = 50, offset = 0): { items: StoredOrder[]; total: number } {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    const safeOffset = Math.max(0, Math.floor(offset));
    const countRow = this.db
      .prepare('SELECT COUNT(1) as cnt FROM orders')
      .get() as { cnt?: number } | undefined;
    const total = Number(countRow?.cnt ?? 0);
    const rows = this.db
      .prepare('SELECT data_json FROM orders ORDER BY created_at DESC LIMIT ? OFFSET ?')
      .all(safeLimit, safeOffset) as Array<{ data_json: string }>;
    return {
      items: rows
        .map((r) => {
          try {
            return JSON.parse(r.data_json) as StoredOrder;
          } catch {
            return null;
          }
        })
        .filter((o): o is StoredOrder => o !== null),
      total,
    };
  }

  getOrdersPageByCustomer(
    userId: string,
    normalizedPhone: string,
    limit = 50,
    offset = 0,
  ): { items: StoredOrder[]; total: number } {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    const safeOffset = Math.max(0, Math.floor(offset));
    const digits = String(normalizedPhone ?? '').replace(/\D/g, '');
    const phoneTail = digits.length >= 9 ? digits.slice(-9) : '';
    const phoneExpr =
      "substr(replace(replace(replace(replace(replace(replace(customer_phone, '+', ''), ' ', ''), '-', ''), '(', ''), ')', ''), '.', ''), -9)";
    const whereClause = phoneTail
      ? `user_id = ? OR (length(replace(replace(replace(replace(replace(replace(customer_phone, '+', ''), ' ', ''), '-', ''), '(', ''), ')', ''), '.', '')) >= 9 AND ${phoneExpr} = ?)`
      : 'user_id = ?';
    const params = phoneTail ? [userId, phoneTail] : [userId];
    const countRow = this.db
      .prepare(`SELECT COUNT(1) as cnt FROM orders WHERE ${whereClause}`)
      .get(...params) as { cnt?: number } | undefined;
    const total = Number(countRow?.cnt ?? 0);
    const rows = this.db
      .prepare(
        `SELECT data_json FROM orders WHERE ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      )
      .all(...params, safeLimit, safeOffset) as Array<{ data_json: string }>;
    return {
      items: rows
        .map((r) => {
          try {
            return JSON.parse(r.data_json) as StoredOrder;
          } catch {
            return null;
          }
        })
        .filter((o): o is StoredOrder => o !== null),
      total,
    };
  }

  getOrdersPageByBranch(
    branchProductIds: string[],
    limit = 50,
    offset = 0,
  ): { items: StoredOrder[]; total: number } {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    const safeOffset = Math.max(0, Math.floor(offset));
    if (!Array.isArray(branchProductIds) || branchProductIds.length === 0) {
      return { items: [], total: 0 };
    }
    const idsJson = JSON.stringify(branchProductIds);
    const whereClause = `EXISTS (
      SELECT 1 FROM json_each(orders.data_json, '$.items') AS je
      WHERE json_extract(je.value, '$.productId') IN (SELECT value FROM json_each(?))
    )`;
    const countRow = this.db
      .prepare(`SELECT COUNT(1) as cnt FROM orders WHERE ${whereClause}`)
      .get(idsJson) as { cnt?: number } | undefined;
    const total = Number(countRow?.cnt ?? 0);
    const rows = this.db
      .prepare(
        `SELECT data_json FROM orders WHERE ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      )
      .all(idsJson, safeLimit, safeOffset) as Array<{ data_json: string }>;
    return {
      items: rows
        .map((r) => {
          try {
            return JSON.parse(r.data_json) as StoredOrder;
          } catch {
            return null;
          }
        })
        .filter((o): o is StoredOrder => o !== null),
      total,
    };
  }

  getOrderById(orderId: string): StoredOrder | null {
    const row = this.db
      .prepare('SELECT data_json FROM orders WHERE upper(id) = upper(?) LIMIT 1')
      .get(orderId.trim()) as { data_json?: string } | undefined;
    if (!row?.data_json) return null;
    try {
      return JSON.parse(row.data_json) as StoredOrder;
    } catch {
      return null;
    }
  }

  getOrderByIdempotencyKey(userId: string, idempotencyKey: string): StoredOrder | null {
    const cleanKey = idempotencyKey.trim();
    if (!cleanKey || !userId) return null;
    const row = this.db
      .prepare('SELECT data_json FROM orders WHERE user_id = ? AND idempotency_key = ? LIMIT 1')
      .get(userId, cleanKey) as { data_json?: string } | undefined;
    if (!row?.data_json) return null;
    try {
      return JSON.parse(row.data_json) as StoredOrder;
    } catch {
      return null;
    }
  }

  getOrderForTracking(orderId: string, trackingTokenOrPhone: string): StoredOrder | null {
    const cleanId = orderId.trim();
    const queryTerm = trackingTokenOrPhone.trim();
    const row = this.db
      .prepare('SELECT data_json, tracking_token FROM orders WHERE upper(id) = upper(?) LIMIT 1')
      .get(cleanId) as { data_json?: string; tracking_token?: string } | undefined;
    if (!row?.data_json) return null;
    try {
      const order = JSON.parse(row.data_json) as StoredOrder;
      if (order.trackingToken && queryTerm === order.trackingToken) {
        return order;
      }
      if (row.tracking_token && queryTerm === row.tracking_token) {
        return order;
      }
      const phoneDigits = queryTerm.replace(/\D/g, '');
      const normalizedQueryPhone = phoneDigits.length >= 9 ? phoneDigits.slice(-9) : phoneDigits;
      const orderDigits = String(order.customerPhone ?? '').replace(/\D/g, '');
      const normalizedOrderPhone = orderDigits.length >= 9 ? orderDigits.slice(-9) : orderDigits;
      if (normalizedQueryPhone.length >= 7 && normalizedQueryPhone === normalizedOrderPhone) {
        return order;
      }
      return null;
    } catch {
      return null;
    }
  }

  upsertOrder(order: StoredOrder) {
    this.db
      .prepare(
        `INSERT INTO orders (id, user_id, idempotency_key, tracking_token, customer_name, customer_phone, status, created_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           user_id = COALESCE(excluded.user_id, orders.user_id),
           idempotency_key = COALESCE(excluded.idempotency_key, orders.idempotency_key),
           tracking_token = COALESCE(excluded.tracking_token, orders.tracking_token),
           customer_name = excluded.customer_name,
           customer_phone = excluded.customer_phone,
           status = excluded.status,
           data_json = excluded.data_json`,
      )
      .run(
        order.id,
        order.userId ?? null,
        order.idempotencyKey ?? null,
        order.trackingToken ?? null,
        order.customerName,
        order.customerPhone,
        order.status,
        order.createdAt,
        JSON.stringify(order),
      );
    this.ordersVersion += 1;
  }

  static readonly SOFT_STOCK_HOLD_TTL_MS = 2 * 60 * 60 * 1000;

  static normalizePaymentReference(raw: string): string {
    return String(raw ?? '')
      .trim()
      .toUpperCase()
      .replace(/[\s\-_/.]+/g, '');
  }

  getActiveSoftStockHolds(
    nowMs: number = Date.now(),
    ordersSnapshot?: StoredOrder[],
  ): Map<string, number> {
    const holdCutoffMs = nowMs - BelikaStoreDatabase.SOFT_STOCK_HOLD_TTL_MS;
    const orders = ordersSnapshot ?? this.getOrders(2000);
    const reservedByVariant = new Map<string, number>();
    for (const existingOrder of orders) {
      if (existingOrder.status !== 'requested') continue;
      const createdMs = Date.parse(existingOrder.createdAt);
      if (!Number.isFinite(createdMs) || createdMs <= holdCutoffMs) continue;
      for (const existingLine of existingOrder.items) {
        const vKey = `${existingLine.productId}::${existingLine.variantId}`;
        reservedByVariant.set(
          vKey,
          (reservedByVariant.get(vKey) ?? 0) + Math.max(0, Number(existingLine.quantity) || 0),
        );
      }
    }
    return reservedByVariant;
  }

  getActiveHeldQtyForVariant(
    productId: string,
    variantId: string,
    nowMs: number = Date.now(),
  ): number {
    const holds = this.getActiveSoftStockHolds(nowMs);
    return holds.get(`${productId}::${variantId}`) ?? 0;
  }

  findPaymentVerification(
    paymentMethod: string,
    referenceNormalized: string,
  ): StoredPaymentVerification | null {
    const normMethod = paymentMethod.trim().toLowerCase();
    const canonicalRef = BelikaStoreDatabase.normalizePaymentReference(referenceNormalized);
    if (!canonicalRef) return null;
    const row = this.db
      .prepare(
        `SELECT * FROM payment_verifications
         WHERE payment_method = ?
           AND REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(UPPER(TRIM(reference_normalized)), ' ', ''), '-', ''), '_', ''), '/', ''), '.', '') = ?
         LIMIT 1`,
      )
      .get(normMethod, canonicalRef) as
      | Record<string, unknown>
      | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      paymentMethod: String(row.payment_method),
      referenceNormalized: String(row.reference_normalized),
      orderId: String(row.order_id),
      userId: String(row.user_id),
      expectedAmount: Number(row.expected_amount),
      status: String(row.status) as StoredPaymentVerification['status'],
      gatewayTxId: row.gateway_tx_id ? String(row.gateway_tx_id) : undefined,
      verifiedBy: row.verified_by ? String(row.verified_by) : undefined,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  findDuplicatePaymentReference(
    rawReference: string,
    excludeOrderId?: string,
  ): { orderId: string; paymentMethod: string; status: string } | null {
    const canonicalRef = BelikaStoreDatabase.normalizePaymentReference(rawReference);
    if (!canonicalRef || canonicalRef.length < 4) return null;
    const excluded = (excludeOrderId ?? '').trim();

    // 1. Check payment_verifications across all non-COD methods (blocks same-bank and cross-bank reuse)
    const pvRow = this.db
      .prepare(
        `SELECT order_id, payment_method, status FROM payment_verifications
         WHERE REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(UPPER(TRIM(reference_normalized)), ' ', ''), '-', ''), '_', ''), '/', ''), '.', '') = ?
           AND status NOT IN ('cancelled', 'rejected')
           AND (? = '' OR order_id != ?)
         LIMIT 1`,
      )
      .get(canonicalRef, excluded, excluded) as
      | { order_id?: unknown; payment_method?: unknown; status?: unknown }
      | undefined;
    if (pvRow?.order_id) {
      return {
        orderId: String(pvRow.order_id),
        paymentMethod: String(pvRow.payment_method ?? ''),
        status: String(pvRow.status ?? ''),
      };
    }

    // 2. Fallback scan of non-cancelled/non-rejected orders (covers legacy orders missing a payment_verifications row)
    const existingOrders = this.getOrders(5000);
    for (const ord of existingOrders) {
      if (excluded && ord.id === excluded) continue;
      if (ord.status === 'cancelled' || ord.paymentStatus === 'rejected') continue;
      if (!ord.paymentReference || ord.paymentMethod === 'cod') continue;
      if (BelikaStoreDatabase.normalizePaymentReference(ord.paymentReference) === canonicalRef) {
        return {
          orderId: ord.id,
          paymentMethod: String(ord.paymentMethod),
          status: String(ord.paymentStatus ?? 'pending_merchant_review'),
        };
      }
    }
    return null;
  }

  reserveOrUpdatePaymentVerification(entry: Omit<StoredPaymentVerification, 'id' | 'createdAt' | 'updatedAt'>) {
    const now = new Date().toISOString();
    const normMethod = entry.paymentMethod.trim().toLowerCase();
    const normRef = BelikaStoreDatabase.normalizePaymentReference(entry.referenceNormalized);
    const duplicate = this.findDuplicatePaymentReference(normRef, entry.orderId);
    if (duplicate) {
      return {
        ok: false as const,
        conflictOrderId: duplicate.orderId,
        conflictMethod: duplicate.paymentMethod,
      };
    }
    const existing = this.findPaymentVerification(normMethod, normRef);
    const id = existing?.id || `pv-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const createdAt = existing?.createdAt || now;
    const storedRef = existing?.referenceNormalized || normRef;
    this.db
      .prepare(
        `INSERT INTO payment_verifications
           (id, payment_method, reference_normalized, order_id, user_id, expected_amount, status, gateway_tx_id, verified_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(payment_method, reference_normalized) DO UPDATE SET
           order_id = excluded.order_id,
           user_id = excluded.user_id,
           expected_amount = excluded.expected_amount,
           status = excluded.status,
           gateway_tx_id = COALESCE(excluded.gateway_tx_id, payment_verifications.gateway_tx_id),
           verified_by = COALESCE(excluded.verified_by, payment_verifications.verified_by),
           updated_at = excluded.updated_at`,
      )
      .run(
        id,
        normMethod,
        storedRef,
        entry.orderId,
        entry.userId,
        entry.expectedAmount,
        entry.status,
        entry.gatewayTxId ?? null,
        entry.verifiedBy ?? null,
        createdAt,
        now,
      );
    return { ok: true as const };
  }

  updatePaymentVerificationByOrder(
    orderId: string,
    status: StoredPaymentVerification['status'],
    verifiedBy?: string,
  ) {
    this.db
      .prepare(
        `UPDATE payment_verifications
         SET status = ?, verified_by = COALESCE(?, verified_by), updated_at = ?
         WHERE order_id = ?`,
      )
      .run(status, verifiedBy ?? null, new Date().toISOString(), orderId);
  }

  // Waitlist
  getWaitlist(): StoredWaitlist[] {
    const rows = this.db
      .prepare('SELECT data_json FROM waitlist ORDER BY created_at DESC LIMIT 500')
      .all() as Array<{ data_json: string }>;
    return rows
      .map((r) => {
        try {
          return JSON.parse(r.data_json) as StoredWaitlist;
        } catch {
          return null;
        }
      })
      .filter((w): w is StoredWaitlist => w !== null);
  }

  getWaitlistById(id: string): StoredWaitlist | null {
    const row = this.db
      .prepare('SELECT data_json FROM waitlist WHERE id = ?')
      .get(id) as { data_json?: string } | undefined;
    if (!row?.data_json) return null;
    try {
      return JSON.parse(row.data_json) as StoredWaitlist;
    } catch {
      return null;
    }
  }

  upsertWaitlist(entry: StoredWaitlist) {
    this.db
      .prepare(
        `INSERT INTO waitlist (id, status, created_at, data_json)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           status = excluded.status,
           data_json = excluded.data_json`,
      )
      .run(entry.id, entry.status, entry.createdAt, JSON.stringify(entry));
  }

  deleteWaitlist(id: string) {
    this.db.prepare('DELETE FROM waitlist WHERE id = ?').run(id);
  }

  // Support Messages
  getSupportMessages(): StoredSupport[] {
    const rows = this.db
      .prepare('SELECT data_json FROM support_messages ORDER BY created_at DESC LIMIT 300')
      .all() as Array<{ data_json: string }>;
    return rows
      .map((r) => {
        try {
          return JSON.parse(r.data_json) as StoredSupport;
        } catch {
          return null;
        }
      })
      .filter((s): s is StoredSupport => s !== null);
  }

  getSupportMessageById(id: string): StoredSupport | null {
    const row = this.db
      .prepare('SELECT data_json FROM support_messages WHERE id = ?')
      .get(id) as { data_json?: string } | undefined;
    if (!row?.data_json) return null;
    try {
      return JSON.parse(row.data_json) as StoredSupport;
    } catch {
      return null;
    }
  }

  upsertSupport(msg: StoredSupport) {
    this.db
      .prepare(
        `INSERT INTO support_messages (id, contact, status, created_at, data_json)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           status = excluded.status,
           data_json = excluded.data_json`,
      )
      .run(msg.id, msg.contact, msg.status, msg.createdAt, JSON.stringify(msg));
  }

  resolveManualVerificationTicketsByOrder(
    orderId: string,
    verificationStatus: 'verified' | 'rejected',
    resolvedBy: string,
    replyText?: string,
  ): StoredSupport[] {
    const nowIso = new Date().toISOString();
    const updated: StoredSupport[] = [];
    for (const msg of this.getSupportMessages()) {
      if (
        msg.orderId === orderId &&
        msg.requestType === 'manual_verification' &&
        (msg.status === 'open' || msg.verificationStatus === 'pending')
      ) {
        const nextMsg: StoredSupport = {
          ...msg,
          verificationStatus,
          status: 'resolved',
          resolvedBy,
          resolvedAt: nowIso,
          ...(replyText ? { reply: replyText } : {}),
        };
        this.upsertSupport(nextMsg);
        updated.push(nextMsg);
      }
    }
    return updated;
  }

  // Walk-In Store Sales & Stock Deduction
  getShopSales(department?: Department, limit = 300): ShopSale[] {
    const rows =
      department && department !== 'All'
        ? (this.db
            .prepare('SELECT * FROM shop_sales WHERE department = ? ORDER BY created_at DESC, rowid DESC LIMIT ?')
            .all(department, limit) as Array<Record<string, unknown>>)
        : (this.db
            .prepare('SELECT * FROM shop_sales ORDER BY created_at DESC, rowid DESC LIMIT ?')
            .all(limit) as Array<Record<string, unknown>>);
    return rows.map((r) => ({
      id: String(r.id),
      productId: String(r.product_id),
      productName: String(r.product_name),
      variantId: String(r.variant_id),
      size: String(r.size),
      color: String(r.color),
      department: String(r.department) as BranchDepartment,
      quantity: Number(r.quantity),
      unitPrice: Number(r.unit_price),
      totalAmount: Number(r.total_amount),
      paymentMethod: String(r.payment_method) as PaymentMethod,
      customerNote: r.customer_note ? String(r.customer_note) : undefined,
      staffId: r.staff_id ? String(r.staff_id) : undefined,
      staffName: String(r.staff_name),
      createdAt: String(r.created_at),
      voided: Boolean(Number(r.voided ?? 0)),
      voidedAt: r.voided_at ? String(r.voided_at) : undefined,
      voidedBy: r.voided_by ? String(r.voided_by) : undefined,
      voidReason: r.void_reason ? String(r.void_reason) : undefined,
      clientSaleId: r.client_sale_id ? String(r.client_sale_id) : undefined,
      conflictFlagged: Boolean(Number(r.conflict_flagged ?? 0)),
    }));
  }

  getOwnerEmails(): string[] {
    const rows = this.db
      .prepare(
        `SELECT email, identifier FROM accounts
         WHERE role = 'owner' AND active = 1`,
      )
      .all() as Array<{ email?: string | null; identifier?: string | null }>;
    const emails = new Set<string>();
    for (const row of rows) {
      const candidate =
        (row.email && row.email.includes('@') ? row.email : null) ||
        (row.identifier && row.identifier.includes('@') ? row.identifier : null);
      if (candidate) {
        emails.add(candidate.trim().toLowerCase());
      }
    }
    return Array.from(emails);
  }

  recordShopSale(params: {
    productId: string;
    variantId: string;
    quantity: number;
    unitPrice?: number;
    paymentMethod: PaymentMethod;
    customerNote?: string;
    staffId?: string;
    staffName: string;
    assignedBranch?: Department;
    fallbackCatalog: Array<Record<string, unknown>>;
    clientSaleId?: string;
  }):
    | { ok: false; status: number; error: string }
    | {
        ok: true;
        sale: ShopSale;
        previousStock: number;
        newStock: number;
        movement: StockMovement;
        products: Array<Record<string, unknown>>;
        thumbnail?: string;
      } {
    return this.runInTransaction(() => {
      const currentCatalog = this.getProducts() ?? params.fallbackCatalog;
      if (params.clientSaleId) {
        const existingRow = this.db
          .prepare('SELECT * FROM shop_sales WHERE client_sale_id = ? LIMIT 1')
          .get(params.clientSaleId) as Record<string, unknown> | undefined;
        if (existingRow) {
          const existingSale: ShopSale = {
            id: String(existingRow.id),
            productId: String(existingRow.product_id),
            productName: String(existingRow.product_name),
            variantId: String(existingRow.variant_id),
            size: String(existingRow.size),
            color: String(existingRow.color),
            department: String(existingRow.department) as BranchDepartment,
            quantity: Number(existingRow.quantity),
            unitPrice: Number(existingRow.unit_price),
            totalAmount: Number(existingRow.total_amount),
            paymentMethod: String(existingRow.payment_method) as PaymentMethod,
            customerNote: existingRow.customer_note ? String(existingRow.customer_note) : undefined,
            staffId: existingRow.staff_id ? String(existingRow.staff_id) : undefined,
            staffName: String(existingRow.staff_name),
            createdAt: String(existingRow.created_at),
            clientSaleId: String(params.clientSaleId),
            voided: Boolean(Number(existingRow.voided ?? 0)),
            voidedAt: existingRow.voided_at ? String(existingRow.voided_at) : undefined,
            voidedBy: existingRow.voided_by ? String(existingRow.voided_by) : undefined,
            voidReason: existingRow.void_reason ? String(existingRow.void_reason) : undefined,
          };
          const dummyMovement: StockMovement = {
            id: `mov-${existingSale.id}`,
            productId: existingSale.productId,
            variantId: existingSale.variantId,
            kind: 'sale',
            quantity: -existingSale.quantity,
            previousStock: 0,
            newStock: 0,
            reason: `Walk-in POS sale #${existingSale.id} (already synced)`,
            staffLabel: existingSale.staffName,
            createdAt: existingSale.createdAt,
          };
          return {
            ok: true as const,
            sale: existingSale,
            previousStock: 0,
            newStock: 0,
            movement: dummyMovement,
            products: currentCatalog,
          };
        }
      }

      const qty = Math.max(1, Math.floor(params.quantity));
      const productIndex = currentCatalog.findIndex((p) => p.id === params.productId);
      if (productIndex < 0) {
        return { ok: false as const, status: 404, error: 'Product not found.' };
      }
      const targetProd = currentCatalog[productIndex];
      const dept = String(targetProd.department || 'Women') as BranchDepartment;
      if (
        params.assignedBranch &&
        params.assignedBranch !== 'All' &&
        dept !== params.assignedBranch
      ) {
        return {
          ok: false as const,
          status: 403,
          error: `Branch access denied. Assigned branch: ${params.assignedBranch}.`,
        };
      }

      const variants = Array.isArray((targetProd as { variants?: unknown[] }).variants)
        ? ((targetProd as { variants: Array<Record<string, unknown>> }).variants)
        : [];
      const variantIndex = variants.findIndex((v) => v.id === params.variantId);
      if (variantIndex < 0) {
        return { ok: false as const, status: 404, error: 'Selected size/color variant not found.' };
      }

      const targetVariant = variants[variantIndex];
      const previousStock = Number(targetVariant.stock ?? 0);
      const heldQty = this.getActiveHeldQtyForVariant(params.productId, params.variantId);
      const availableStock = Math.max(0, previousStock - heldQty);
      if (availableStock < qty) {
        const prodLabel = String(targetProd.name ?? params.productId);
        return {
          ok: false as const,
          status: 409,
          error:
            heldQty > 0 && previousStock >= qty
              ? `Insufficient available stock for ${prodLabel}: ${heldQty} of ${previousStock} unit(s) are temporarily reserved by pending online order(s) (2-hour hold).`
              : `Insufficient stock for ${prodLabel} (${previousStock} left).`,
        };
      }

      const nextStock = previousStock - qty;
      const updatedVariants = variants.map((v, idx) =>
        idx === variantIndex ? { ...v, stock: nextStock } : v,
      );
      const nextSoldCount = Number(targetProd.soldCount ?? 0) + qty;
      const updatedProducts = currentCatalog.map((p, idx) =>
        idx === productIndex
          ? { ...p, variants: updatedVariants, soldCount: nextSoldCount }
          : p,
      );
      this.saveProducts(updatedProducts);

      const unitPrice =
        typeof params.unitPrice === 'number' && Number.isFinite(params.unitPrice) && params.unitPrice > 0
          ? Math.round(params.unitPrice)
          : Math.max(0, Number(targetProd.price ?? 0));
      const totalAmount = Math.round(unitPrice * qty);
      const size = String(targetVariant.size ?? 'Standard');
      const color = String(targetVariant.color ?? 'Default');
      const productName = String(targetProd.name ?? params.productId);
      const nowIso = new Date().toISOString();
      const sale: ShopSale = {
        id: `POS-${nowIso.slice(2, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        productId: params.productId,
        productName,
        variantId: params.variantId,
        size,
        color,
        department: dept,
        quantity: qty,
        unitPrice,
        totalAmount,
        paymentMethod: params.paymentMethod,
        customerNote: params.customerNote?.trim().slice(0, 220) || undefined,
        staffId: params.staffId,
        staffName: params.staffName,
        createdAt: nowIso,
        clientSaleId: params.clientSaleId,
      };

      this.db
        .prepare(
          `INSERT INTO shop_sales (
             id, product_id, product_name, variant_id, size, color, department,
             quantity, unit_price, total_amount, payment_method, customer_note,
             staff_id, staff_name, created_at, client_sale_id
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          sale.id,
          sale.productId,
          sale.productName,
          sale.variantId,
          sale.size,
          sale.color,
          sale.department,
          sale.quantity,
          sale.unitPrice,
          sale.totalAmount,
          sale.paymentMethod,
          sale.customerNote ?? null,
          sale.staffId ?? null,
          sale.staffName,
          sale.createdAt,
          params.clientSaleId ?? null,
        );

      const movement = this.addStockMovement({
        productId: sale.productId,
        variantId: sale.variantId,
        kind: 'sale',
        quantity: -qty,
        previousStock,
        newStock: nextStock,
        reason: `Walk-in sale ${sale.id} (${size} · ${color})`,
        staffLabel: params.staffName,
        createdAt: nowIso,
      });

      const images = Array.isArray((targetProd as { images?: unknown[] }).images)
        ? ((targetProd as { images: unknown[] }).images)
        : [];
      const thumbnail = typeof images[0] === 'string' ? images[0] : undefined;

      return {
        ok: true as const,
        sale,
        previousStock,
        newStock: nextStock,
        movement,
        products: updatedProducts,
        thumbnail,
      };
    });
  }

  voidShopSale(params: {
    saleId: string;
    actorId: string;
    actorName: string;
    reason?: string;
    fallbackCatalog: Array<Record<string, unknown>>;
  }):
    | { ok: false; status: number; error: string }
    | {
        ok: true;
        sale: ShopSale;
        previousStock: number;
        newStock: number;
        movement: StockMovement;
        products: Array<Record<string, unknown>>;
      } {
    return this.runInTransaction(() => {
      const row = this.db
        .prepare('SELECT * FROM shop_sales WHERE id = ?')
        .get(params.saleId) as Record<string, unknown> | undefined;
      if (!row) {
        return { ok: false as const, status: 404, error: 'Walk-in sale not found.' };
      }
      if (Number(row.voided ?? 0) === 1) {
        return { ok: false as const, status: 409, error: 'This sale has already been voided.' };
      }

      const productId = String(row.product_id);
      const variantId = String(row.variant_id);
      const qty = Math.max(1, Number(row.quantity ?? 1));
      const dept = String(row.department || 'Women') as BranchDepartment;
      const nowIso = new Date().toISOString();
      const cleanReason = params.reason?.trim().slice(0, 180) || undefined;

      const currentCatalog = this.getProducts() ?? params.fallbackCatalog;
      let previousStock = 0;
      let newStock = qty;
      let updatedProducts = currentCatalog;

      const productIndex = currentCatalog.findIndex((p) => p.id === productId);
      if (productIndex >= 0) {
        const targetProd = currentCatalog[productIndex];
        const variants = Array.isArray((targetProd as { variants?: unknown[] }).variants)
          ? ((targetProd as { variants: Array<Record<string, unknown>> }).variants)
          : [];
        const variantIndex = variants.findIndex((v) => v.id === variantId);
        if (variantIndex >= 0) {
          previousStock = Number(variants[variantIndex].stock ?? 0);
          newStock = previousStock + qty;
          const updatedVariants = variants.map((v, idx) =>
            idx === variantIndex ? { ...v, stock: newStock } : v,
          );
          const nextSoldCount = Math.max(0, Number(targetProd.soldCount ?? 0) - qty);
          updatedProducts = currentCatalog.map((p, idx) =>
            idx === productIndex
              ? { ...p, variants: updatedVariants, soldCount: nextSoldCount }
              : p,
          );
          this.saveProducts(updatedProducts);
        }
      }

      this.db
        .prepare(
          `UPDATE shop_sales
           SET voided = 1, voided_at = ?, voided_by = ?, void_reason = ?
           WHERE id = ? AND COALESCE(voided, 0) = 0`,
        )
        .run(nowIso, params.actorName, cleanReason ?? null, params.saleId);

      const sale: ShopSale = {
        id: String(row.id),
        productId,
        productName: String(row.product_name),
        variantId,
        size: String(row.size),
        color: String(row.color),
        department: dept,
        quantity: qty,
        unitPrice: Number(row.unit_price),
        totalAmount: Number(row.total_amount),
        paymentMethod: String(row.payment_method) as PaymentMethod,
        customerNote: row.customer_note ? String(row.customer_note) : undefined,
        staffId: row.staff_id ? String(row.staff_id) : undefined,
        staffName: String(row.staff_name),
        createdAt: String(row.created_at),
        voided: true,
        voidedAt: nowIso,
        voidedBy: params.actorName,
        voidReason: cleanReason,
      };

      const movement = this.addStockMovement({
        productId: sale.productId,
        variantId: sale.variantId,
        kind: 'return',
        quantity: qty,
        previousStock,
        newStock,
        reason: `Voided walk-in sale ${sale.id}${cleanReason ? ` (${cleanReason})` : ''}`,
        staffLabel: params.actorName,
        createdAt: nowIso,
      });

      this.addWorkspaceAudit({
        actorId: params.actorId,
        actorName: params.actorName,
        actorRole: 'owner',
        department: 'Operations',
        action: 'Voided POS Sale',
        detail: `Voided ${sale.id} (${sale.quantity}× ${sale.productName} · ${sale.color}/${sale.size}, ETB ${sale.totalAmount.toLocaleString('en-US')}) — stock ${previousStock} → ${newStock}${cleanReason ? ` · Reason: ${cleanReason}` : ''}`,
        targetId: sale.id,
        createdAt: nowIso,
      });

      return {
        ok: true as const,
        sale,
        previousStock,
        newStock,
        movement,
        products: updatedProducts,
      };
    });
  }

  // In-app Notifications
  private rowToNotification(r: Record<string, unknown>): StoredNotification {
    let itemSummary: AppNotification['itemSummary'];
    if (r.item_summary_json) {
      try {
        itemSummary = JSON.parse(String(r.item_summary_json)) as AppNotification['itemSummary'];
      } catch {
        itemSummary = undefined;
      }
    }
    return {
      id: String(r.id),
      userId: r.user_id ? String(r.user_id) : undefined,
      contact: r.contact ? String(r.contact) : undefined,
      title: String(r.title),
      titleAm: String(r.title_am),
      body: String(r.body),
      bodyAm: String(r.body_am),
      kind: String(r.kind) as StoredNotification['kind'],
      orderId: r.order_id ? String(r.order_id) : undefined,
      productId: r.product_id ? String(r.product_id) : undefined,
      variantId: r.variant_id ? String(r.variant_id) : undefined,
      department: r.department ? (String(r.department) as Department) : undefined,
      targetRole: r.target_role ? (String(r.target_role) as AppNotification['targetRole']) : undefined,
      actionType: r.action_type ? (String(r.action_type) as AppNotification['actionType']) : undefined,
      itemSummary,
      isRead: Boolean(r.is_read),
      createdAt: String(r.created_at),
    };
  }

  createNotification(
    input: Omit<StoredNotification, 'id' | 'isRead' | 'createdAt'>,
  ): StoredNotification {
    const created: StoredNotification = {
      ...input,
      id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    this.db
      .prepare(
        `INSERT INTO notifications (
           id, user_id, contact, title, title_am, body, body_am, kind, order_id,
           product_id, variant_id, department, target_role, action_type, item_summary_json,
           is_read, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      )
      .run(
        created.id,
        created.userId ?? null,
        created.contact ? created.contact.trim().toLowerCase() : null,
        created.title,
        created.titleAm,
        created.body,
        created.bodyAm,
        created.kind,
        created.orderId ?? null,
        created.productId ?? null,
        created.variantId ?? null,
        created.department ?? null,
        created.targetRole ?? null,
        created.actionType ?? null,
        created.itemSummary ? JSON.stringify(created.itemSummary) : null,
        created.createdAt,
      );
    return created;
  }

  getNotificationsForAccount(acc: StoredAccount, limit = 50): StoredNotification[] {
    const cleanEmail = (acc.email ?? '').trim().toLowerCase();
    const cleanPhone = (acc.phone ?? '').trim().toLowerCase();
    const cleanIdent = acc.identifier.trim().toLowerCase();

    if (acc.role === 'owner') {
      const rows = this.db
        .prepare(
          `SELECT * FROM notifications
           WHERE user_id = ?
              OR (contact IS NOT NULL AND contact IN (?, ?, ?))
              OR target_role IN ('owner', 'staff', 'merchant')
           ORDER BY created_at DESC, rowid DESC
           LIMIT ?`,
        )
        .all(acc.id, cleanIdent, cleanEmail || cleanIdent, cleanPhone || cleanIdent, limit) as Array<
        Record<string, unknown>
      >;
      return rows.map((r) => this.rowToNotification(r));
    }

    if (acc.role === 'merchant') {
      const rows =
        acc.assignedBranch === 'All'
          ? (this.db
              .prepare(
                `SELECT * FROM notifications
                 WHERE user_id = ?
                    OR (contact IS NOT NULL AND contact IN (?, ?, ?))
                    OR target_role IN ('merchant', 'staff')
                 ORDER BY created_at DESC, rowid DESC
                 LIMIT ?`,
              )
              .all(acc.id, cleanIdent, cleanEmail || cleanIdent, cleanPhone || cleanIdent, limit) as Array<
              Record<string, unknown>
            >)
          : (this.db
              .prepare(
                `SELECT * FROM notifications
                 WHERE user_id = ?
                    OR (contact IS NOT NULL AND contact IN (?, ?, ?))
                    OR (
                      target_role IN ('merchant', 'staff')
                      AND department = ?
                    )
                 ORDER BY created_at DESC, rowid DESC
                 LIMIT ?`,
              )
              .all(
                acc.id,
                cleanIdent,
                cleanEmail || cleanIdent,
                cleanPhone || cleanIdent,
                acc.assignedBranch,
                limit,
              ) as Array<Record<string, unknown>>);
      return rows.map((r) => this.rowToNotification(r));
    }

    const rows = this.db
      .prepare(
        `SELECT * FROM notifications
         WHERE (
           user_id = ?
           OR (contact IS NOT NULL AND contact IN (?, ?, ?))
         )
         AND (target_role IS NULL OR target_role = 'customer')
         ORDER BY created_at DESC, rowid DESC
         LIMIT ?`,
      )
      .all(acc.id, cleanIdent, cleanEmail || cleanIdent, cleanPhone || cleanIdent, limit) as Array<
      Record<string, unknown>
    >;
    return rows.map((r) => this.rowToNotification(r));
  }

  markNotificationsRead(acc: StoredAccount, notificationId?: string) {
    const cleanEmail = (acc.email ?? '').trim().toLowerCase();
    const cleanPhone = (acc.phone ?? '').trim().toLowerCase();
    const cleanIdent = acc.identifier.trim().toLowerCase();

    const scopeClause =
      acc.role === 'owner'
        ? `(user_id = ? OR (contact IS NOT NULL AND contact IN (?, ?, ?)) OR target_role IN ('owner', 'staff', 'merchant'))`
        : acc.role === 'merchant'
          ? acc.assignedBranch === 'All'
            ? `(user_id = ? OR (contact IS NOT NULL AND contact IN (?, ?, ?)) OR target_role IN ('merchant', 'staff'))`
            : `(user_id = ? OR (contact IS NOT NULL AND contact IN (?, ?, ?)) OR (target_role IN ('merchant', 'staff') AND department = ?))`
          : `(user_id = ? OR (contact IS NOT NULL AND contact IN (?, ?, ?)))`;

    const baseParams: Array<string> = [
      acc.id,
      cleanIdent,
      cleanEmail || cleanIdent,
      cleanPhone || cleanIdent,
    ];
    if (acc.role === 'merchant' && acc.assignedBranch !== 'All') {
      baseParams.push(acc.assignedBranch);
    }

    if (notificationId) {
      this.db
        .prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND ${scopeClause}`)
        .run(notificationId, ...baseParams);
      return;
    }
    this.db
      .prepare(`UPDATE notifications SET is_read = 1 WHERE ${scopeClause}`)
      .run(...baseParams);
  }

  // Workspace Tasks, Audit Feed & Department Permission Matrix
  getWorkspaceTasks(limit = 200): WorkspaceTask[] {
    const rows = this.db
      .prepare('SELECT data_json FROM workspace_tasks ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<{ data_json: string }>;
    return rows
      .map((r) => {
        try {
          return JSON.parse(r.data_json) as WorkspaceTask;
        } catch {
          return null;
        }
      })
      .filter((item): item is WorkspaceTask => item !== null);
  }

  getWorkspaceTaskById(taskId: string): WorkspaceTask | null {
    const row = this.db
      .prepare('SELECT data_json FROM workspace_tasks WHERE id = ?')
      .get(taskId) as { data_json?: string } | undefined;
    if (!row?.data_json) return null;
    try {
      return JSON.parse(row.data_json) as WorkspaceTask;
    } catch {
      return null;
    }
  }

  upsertWorkspaceTask(task: WorkspaceTask) {
    this.db
      .prepare(
        `INSERT INTO workspace_tasks (id, status, department, priority, created_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           status = excluded.status,
           department = excluded.department,
           priority = excluded.priority,
           data_json = excluded.data_json`,
      )
      .run(
        task.id,
        task.status,
        task.department,
        task.priority,
        task.createdAt,
        JSON.stringify(task),
      );
  }

  deleteWorkspaceTask(taskId: string) {
    this.db.prepare('DELETE FROM workspace_tasks WHERE id = ?').run(taskId);
  }

  getWorkspaceAudit(limit = 80): WorkspaceActivityItem[] {
    const rows = this.db
      .prepare('SELECT data_json FROM workspace_audit ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<{ data_json: string }>;
    return rows
      .map((r) => {
        try {
          return JSON.parse(r.data_json) as WorkspaceActivityItem;
        } catch {
          return null;
        }
      })
      .filter((item): item is WorkspaceActivityItem => item !== null);
  }

  addWorkspaceAudit(
    entry: Omit<WorkspaceActivityItem, 'id' | 'createdAt'> & { id?: string; createdAt?: string },
  ): WorkspaceActivityItem {
    const item: WorkspaceActivityItem = {
      id: entry.id || `aud-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      actorId: entry.actorId,
      actorName: entry.actorName,
      actorRole: entry.actorRole,
      department: entry.department,
      action: entry.action,
      detail: entry.detail,
      targetId: entry.targetId,
      createdAt: entry.createdAt || new Date().toISOString(),
    };
    this.db
      .prepare(
        `INSERT INTO workspace_audit (id, department, created_at, data_json)
         VALUES (?, ?, ?, ?)`,
      )
      .run(item.id, item.department, item.createdAt, JSON.stringify(item));
    return item;
  }

  getDepartmentPermissions(): Record<StaffDepartment, StaffPermissionMatrix> {
    const saved = this.getKv<Partial<Record<StaffDepartment, Partial<StaffPermissionMatrix>>>>(
      'department_permissions',
      {},
    );
    return {
      Operations: { ...DEFAULT_DEPARTMENT_PERMISSIONS.Operations, ...(saved.Operations ?? {}) },
      Support: { ...DEFAULT_DEPARTMENT_PERMISSIONS.Support, ...(saved.Support ?? {}) },
      Inventory: { ...DEFAULT_DEPARTMENT_PERMISSIONS.Inventory, ...(saved.Inventory ?? {}) },
      Finance: { ...DEFAULT_DEPARTMENT_PERMISSIONS.Finance, ...(saved.Finance ?? {}) },
      Marketing: { ...DEFAULT_DEPARTMENT_PERMISSIONS.Marketing, ...(saved.Marketing ?? {}) },
    };
  }

  saveDepartmentPermissions(next: Record<StaffDepartment, StaffPermissionMatrix>) {
    this.setKv('department_permissions', next);
  }

  // Customer Saved Addresses (Phase 2 — transactional default enforcement)
  private rowToCustomerAddress(row: Record<string, unknown> | undefined): CustomerAddress | null {
    if (!row) return null;
    let coords: { lat: number; lng: number } | undefined;
    if (typeof row.coords_json === 'string' && row.coords_json.trim()) {
      try {
        const parsed = JSON.parse(row.coords_json) as { lat?: unknown; lng?: unknown };
        if (
          typeof parsed.lat === 'number' &&
          typeof parsed.lng === 'number' &&
          Number.isFinite(parsed.lat) &&
          Number.isFinite(parsed.lng)
        ) {
          coords = { lat: parsed.lat, lng: parsed.lng };
        }
      } catch {
        coords = undefined;
      }
    }
    return {
      id: String(row.id),
      userId: String(row.user_id),
      label: String(row.label),
      recipientName: row.recipient_name ? String(row.recipient_name) : undefined,
      recipientPhone: row.recipient_phone ? String(row.recipient_phone) : undefined,
      city: String(row.city),
      subcity: row.subcity ? String(row.subcity) : undefined,
      address: String(row.address),
      landmark: row.landmark ? String(row.landmark) : undefined,
      zone: row.zone ? String(row.zone) : undefined,
      coords,
      isDefault: Boolean(row.is_default),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  getCustomerAddresses(userId: string): CustomerAddress[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM customer_addresses WHERE user_id = ? ORDER BY is_default DESC, updated_at DESC, created_at DESC',
      )
      .all(userId) as Array<Record<string, unknown>>;
    return rows.map((r) => this.rowToCustomerAddress(r)!).filter(Boolean);
  }

  getCustomerAddressById(id: string): CustomerAddress | null {
    const row = this.db
      .prepare('SELECT * FROM customer_addresses WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return this.rowToCustomerAddress(row);
  }

  createCustomerAddress(input: {
    userId: string;
    label: string;
    recipientName?: string;
    recipientPhone?: string;
    city: string;
    subcity?: string;
    address: string;
    landmark?: string;
    zone?: string;
    coords?: { lat: number; lng: number };
    isDefault?: boolean;
  }): CustomerAddress {
    return this.runInTransaction(() => {
      const now = new Date().toISOString();
      const countRow = this.db
        .prepare('SELECT COUNT(1) as cnt FROM customer_addresses WHERE user_id = ?')
        .get(input.userId) as { cnt?: number } | undefined;
      const existingCount = Number(countRow?.cnt ?? 0);
      const shouldBeDefault = Boolean(input.isDefault) || existingCount === 0;

      if (shouldBeDefault) {
        this.db
          .prepare('UPDATE customer_addresses SET is_default = 0 WHERE user_id = ? AND is_default = 1')
          .run(input.userId);
      }

      const id = `addr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      this.db
        .prepare(
          `INSERT INTO customer_addresses (
             id, user_id, label, recipient_name, recipient_phone,
             city, subcity, address, landmark, zone, coords_json,
             is_default, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          input.userId,
          input.label,
          input.recipientName ?? null,
          input.recipientPhone ?? null,
          input.city,
          input.subcity ?? null,
          input.address,
          input.landmark ?? null,
          input.zone ?? null,
          input.coords ? JSON.stringify(input.coords) : null,
          shouldBeDefault ? 1 : 0,
          now,
          now,
        );

      return this.getCustomerAddressById(id)!;
    });
  }

  updateCustomerAddress(
    id: string,
    userId: string,
    patch: {
      label?: string;
      recipientName?: string | null;
      recipientPhone?: string | null;
      city?: string;
      subcity?: string | null;
      address?: string;
      landmark?: string | null;
      zone?: string | null;
      coords?: { lat: number; lng: number } | null;
      isDefault?: boolean;
    },
  ): { status: 'ok'; address: CustomerAddress } | { status: 'not_found' } | { status: 'forbidden' } {
    return this.runInTransaction(() => {
      const existing = this.getCustomerAddressById(id);
      if (!existing) return { status: 'not_found' };
      if (existing.userId !== userId) return { status: 'forbidden' };

      const now = new Date().toISOString();
      let nextIsDefault = existing.isDefault;

      if (patch.isDefault === true) {
        this.db
          .prepare('UPDATE customer_addresses SET is_default = 0 WHERE user_id = ? AND id != ? AND is_default = 1')
          .run(userId, id);
        nextIsDefault = true;
      } else if (patch.isDefault === false && existing.isDefault) {
        const replacement = this.db
          .prepare(
            'SELECT id FROM customer_addresses WHERE user_id = ? AND id != ? ORDER BY updated_at DESC, created_at DESC LIMIT 1',
          )
          .get(userId, id) as { id?: string } | undefined;
        if (replacement?.id) {
          this.db
            .prepare('UPDATE customer_addresses SET is_default = 0 WHERE id = ? AND user_id = ?')
            .run(id, userId);
          this.db
            .prepare('UPDATE customer_addresses SET is_default = 1, updated_at = ? WHERE id = ? AND user_id = ?')
            .run(now, replacement.id, userId);
          nextIsDefault = false;
        } else {
          // Keep the only remaining address as default
          nextIsDefault = true;
        }
      }

      const nextCoords =
        patch.coords === undefined ? existing.coords : patch.coords === null ? undefined : patch.coords;

      this.db
        .prepare(
          `UPDATE customer_addresses SET
             label = ?,
             recipient_name = ?,
             recipient_phone = ?,
             city = ?,
             subcity = ?,
             address = ?,
             landmark = ?,
             zone = ?,
             coords_json = ?,
             is_default = ?,
             updated_at = ?
           WHERE id = ? AND user_id = ?`,
        )
        .run(
          patch.label !== undefined ? patch.label : existing.label,
          patch.recipientName !== undefined ? patch.recipientName : (existing.recipientName ?? null),
          patch.recipientPhone !== undefined ? patch.recipientPhone : (existing.recipientPhone ?? null),
          patch.city !== undefined ? patch.city : existing.city,
          patch.subcity !== undefined ? patch.subcity : (existing.subcity ?? null),
          patch.address !== undefined ? patch.address : existing.address,
          patch.landmark !== undefined ? patch.landmark : (existing.landmark ?? null),
          patch.zone !== undefined ? patch.zone : (existing.zone ?? null),
          nextCoords ? JSON.stringify(nextCoords) : null,
          nextIsDefault ? 1 : 0,
          now,
          id,
          userId,
        );

      return { status: 'ok', address: this.getCustomerAddressById(id)! };
    });
  }

  deleteCustomerAddress(
    id: string,
    userId: string,
  ): { status: 'ok'; promotedDefaultId?: string } | { status: 'not_found' } | { status: 'forbidden' } {
    return this.runInTransaction(() => {
      const existing = this.getCustomerAddressById(id);
      if (!existing) return { status: 'not_found' };
      if (existing.userId !== userId) return { status: 'forbidden' };

      this.db.prepare('DELETE FROM customer_addresses WHERE id = ? AND user_id = ?').run(id, userId);

      let promotedDefaultId: string | undefined;
      if (existing.isDefault) {
        const nextRow = this.db
          .prepare(
            'SELECT id FROM customer_addresses WHERE user_id = ? ORDER BY updated_at DESC, created_at DESC LIMIT 1',
          )
          .get(userId) as { id?: string } | undefined;
        if (nextRow?.id) {
          this.db
            .prepare('UPDATE customer_addresses SET is_default = 1, updated_at = ? WHERE id = ? AND user_id = ?')
            .run(new Date().toISOString(), nextRow.id, userId);
          promotedDefaultId = nextRow.id;
        }
      }

      return { status: 'ok', promotedDefaultId };
    });
  }

  // Customer Wishlist (Phase 2 — server-synchronized & idempotent)
  private rowToWishlistItem(row: Record<string, unknown> | undefined): CustomerWishlistItem | null {
    if (!row) return null;
    const rawVariant = String(row.variant_id ?? '').trim();
    return {
      id: String(row.id),
      userId: String(row.user_id),
      productId: String(row.product_id),
      variantId: rawVariant || undefined,
      createdAt: String(row.created_at),
    };
  }

  getCustomerWishlist(userId: string): CustomerWishlistItem[] {
    const rows = this.db
      .prepare('SELECT * FROM customer_wishlist WHERE user_id = ? ORDER BY created_at DESC, rowid DESC')
      .all(userId) as Array<Record<string, unknown>>;
    return rows.map((r) => this.rowToWishlistItem(r)!).filter(Boolean);
  }

  getWishlistItemById(id: string): CustomerWishlistItem | null {
    const row = this.db
      .prepare('SELECT * FROM customer_wishlist WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return this.rowToWishlistItem(row);
  }

  addCustomerWishlistItem(
    userId: string,
    productId: string,
    variantId?: string,
  ): { item: CustomerWishlistItem; created: boolean } {
    return this.runInTransaction(() => {
      const normVariant = (variantId ?? '').trim();
      const existing = this.db
        .prepare(
          'SELECT * FROM customer_wishlist WHERE user_id = ? AND product_id = ? AND variant_id = ?',
        )
        .get(userId, productId, normVariant) as Record<string, unknown> | undefined;
      if (existing) {
        return { item: this.rowToWishlistItem(existing)!, created: false };
      }

      const id = `wish-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const now = new Date().toISOString();
      this.db
        .prepare(
          `INSERT INTO customer_wishlist (id, user_id, product_id, variant_id, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .run(id, userId, productId, normVariant, now);

      return { item: this.getWishlistItemById(id)!, created: true };
    });
  }

  removeCustomerWishlistById(
    id: string,
    userId: string,
  ): 'ok' | 'not_found' | 'forbidden' {
    return this.runInTransaction(() => {
      const existing = this.getWishlistItemById(id);
      if (!existing) return 'not_found';
      if (existing.userId !== userId) return 'forbidden';
      this.db.prepare('DELETE FROM customer_wishlist WHERE id = ? AND user_id = ?').run(id, userId);
      return 'ok';
    });
  }

  removeCustomerWishlistByProduct(
    userId: string,
    productId: string,
    variantId?: string,
  ): number {
    return this.runInTransaction(() => {
      if (variantId !== undefined) {
        const res = this.db
          .prepare(
            'DELETE FROM customer_wishlist WHERE user_id = ? AND product_id = ? AND variant_id = ?',
          )
          .run(userId, productId, variantId.trim());
        return Number(res.changes ?? 0);
      }
      const res = this.db
        .prepare('DELETE FROM customer_wishlist WHERE user_id = ? AND product_id = ?')
        .run(userId, productId);
      return Number(res.changes ?? 0);
    });
  }

  // Return & Size Exchange Requests
  private rowToReturnRequest(row: Record<string, unknown> | undefined): ReturnRequest | null {
    if (!row || typeof row.data_json !== 'string') return null;
    try {
      const parsed = JSON.parse(row.data_json) as ReturnRequest;
      return {
        ...parsed,
        id: String(row.id),
        orderId: String(row.order_id),
        userId: String(row.user_id),
        status: String(row.status) as ReturnRequest['status'],
        restocked: Boolean(row.restocked) || Boolean(parsed.restocked),
        createdAt: String(row.created_at),
        updatedAt: String(row.updated_at),
      };
    } catch {
      return null;
    }
  }

  upsertReturnRequest(record: ReturnRequest) {
    this.db
      .prepare(
        `INSERT INTO return_requests (id, order_id, user_id, department, type, status, restocked, created_at, updated_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           department = excluded.department,
           type = excluded.type,
           status = excluded.status,
           restocked = excluded.restocked,
           updated_at = excluded.updated_at,
           data_json = excluded.data_json`,
      )
      .run(
        record.id,
        record.orderId,
        record.userId,
        record.department,
        record.type,
        record.status,
        record.restocked ? 1 : 0,
        record.createdAt,
        record.updatedAt,
        JSON.stringify(record),
      );
    this.checkpointWal();
  }

  getReturnRequestById(id: string): ReturnRequest | null {
    const row = this.db
      .prepare('SELECT * FROM return_requests WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return this.rowToReturnRequest(row);
  }

  getReturnRequests(limit = 300): ReturnRequest[] {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
    const rows = this.db
      .prepare('SELECT * FROM return_requests ORDER BY created_at DESC LIMIT ?')
      .all(safeLimit) as Array<Record<string, unknown>>;
    return rows.map((r) => this.rowToReturnRequest(r)!).filter(Boolean);
  }

  getReturnRequestsByUser(userId: string, limit = 100): ReturnRequest[] {
    const safeLimit = Math.max(1, Math.min(300, Math.floor(limit)));
    const rows = this.db
      .prepare('SELECT * FROM return_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
      .all(userId, safeLimit) as Array<Record<string, unknown>>;
    return rows.map((r) => this.rowToReturnRequest(r)!).filter(Boolean);
  }

  getReturnRequestsByOrder(orderId: string): ReturnRequest[] {
    const rows = this.db
      .prepare('SELECT * FROM return_requests WHERE order_id = ? ORDER BY created_at DESC')
      .all(orderId) as Array<Record<string, unknown>>;
    return rows.map((r) => this.rowToReturnRequest(r)!).filter(Boolean);
  }

  // ===== v2.5.0: Cross-device Cart Sync & Abandoned Carts =====
  getCustomerCart(userId: string): {
    items: SyncedCartItem[];
    subtotalEtb: number;
    updatedAt: string | null;
    reminderSentAt: string | null;
  } {
    const row = this.db
      .prepare('SELECT items_json, subtotal_etb, updated_at, reminder_sent_at FROM customer_carts WHERE user_id = ?')
      .get(userId) as
      | { items_json?: string; subtotal_etb?: number; updated_at?: string; reminder_sent_at?: string | null }
      | undefined;
    if (!row) {
      return { items: [], subtotalEtb: 0, updatedAt: null, reminderSentAt: null };
    }
    let items: SyncedCartItem[] = [];
    try {
      const parsed = JSON.parse(String(row.items_json || '[]'));
      if (Array.isArray(parsed)) items = parsed as SyncedCartItem[];
    } catch {
      items = [];
    }
    return {
      items,
      subtotalEtb: Number(row.subtotal_etb ?? 0),
      updatedAt: row.updated_at ? String(row.updated_at) : null,
      reminderSentAt: row.reminder_sent_at ? String(row.reminder_sent_at) : null,
    };
  }

  saveCustomerCart(userId: string, items: SyncedCartItem[], subtotalEtb: number): string {
    const now = new Date().toISOString();
    const cleanSubtotal = Math.max(0, Math.round(Number(subtotalEtb) || 0));
    this.db
      .prepare(
        `INSERT INTO customer_carts (user_id, items_json, subtotal_etb, updated_at, reminder_sent_at)
         VALUES (?, ?, ?, ?, NULL)
         ON CONFLICT(user_id) DO UPDATE SET
           items_json = excluded.items_json,
           subtotal_etb = excluded.subtotal_etb,
           updated_at = excluded.updated_at,
           reminder_sent_at = CASE WHEN excluded.subtotal_etb = 0 THEN NULL ELSE customer_carts.reminder_sent_at END`,
      )
      .run(userId, JSON.stringify(items.slice(0, 60)), cleanSubtotal, now);
    return now;
  }

  markCartRecoverySent(userId: string): string {
    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE customer_carts SET reminder_sent_at = ? WHERE user_id = ?')
      .run(now, userId);
    return now;
  }

  listAllCustomerCarts(limit = 200): Array<{
    userId: string;
    items: SyncedCartItem[];
    subtotalEtb: number;
    updatedAt: string;
    reminderSentAt?: string;
  }> {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
    const rows = this.db
      .prepare(
        'SELECT user_id, items_json, subtotal_etb, updated_at, reminder_sent_at FROM customer_carts WHERE subtotal_etb > 0 ORDER BY updated_at DESC LIMIT ?',
      )
      .all(safeLimit) as Array<Record<string, unknown>>;
    const out: Array<{
      userId: string;
      items: SyncedCartItem[];
      subtotalEtb: number;
      updatedAt: string;
      reminderSentAt?: string;
    }> = [];
    for (const r of rows) {
      let items: SyncedCartItem[] = [];
      try {
        const parsed = JSON.parse(String(r.items_json || '[]'));
        if (Array.isArray(parsed)) items = parsed as SyncedCartItem[];
      } catch {
        items = [];
      }
      if (items.length === 0) continue;
      out.push({
        userId: String(r.user_id),
        items,
        subtotalEtb: Number(r.subtotal_etb ?? 0),
        updatedAt: String(r.updated_at),
        reminderSentAt: r.reminder_sent_at ? String(r.reminder_sent_at) : undefined,
      });
    }
    return out;
  }

  // ===== v2.5.0: Recently Viewed Sync =====
  recordRecentlyViewed(userId: string, productId: string): string[] {
    const now = new Date().toISOString();
    const id = `rv-${crypto.randomBytes(6).toString('hex')}`;
    this.db
      .prepare(
        `INSERT INTO customer_recently_viewed (id, user_id, product_id, viewed_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(user_id, product_id) DO UPDATE SET viewed_at = excluded.viewed_at`,
      )
      .run(id, userId, productId, now);
    this.db
      .prepare(
        `DELETE FROM customer_recently_viewed
         WHERE user_id = ? AND id NOT IN (
           SELECT id FROM customer_recently_viewed WHERE user_id = ? ORDER BY viewed_at DESC LIMIT 24
         )`,
      )
      .run(userId, userId);
    return this.getRecentlyViewedProductIds(userId);
  }

  getRecentlyViewedProductIds(userId: string, limit = 24): string[] {
    const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
    const rows = this.db
      .prepare(
        'SELECT product_id FROM customer_recently_viewed WHERE user_id = ? ORDER BY viewed_at DESC LIMIT ?',
      )
      .all(userId, safeLimit) as Array<{ product_id: string }>;
    return rows.map((r) => String(r.product_id));
  }

  clearRecentlyViewed(userId: string): void {
    this.db.prepare('DELETE FROM customer_recently_viewed WHERE user_id = ?').run(userId);
  }

  // ===== v2.5.0: Price-Drop Alerts =====
  private rowToPriceAlert(r: Record<string, unknown>): PriceAlertRecord {
    return {
      id: String(r.id),
      userId: String(r.user_id),
      productId: String(r.product_id),
      targetPrice:
        r.target_price !== null && r.target_price !== undefined ? Number(r.target_price) : undefined,
      baselinePrice: Number(r.baseline_price ?? 0),
      lastNotifiedPrice:
        r.last_notified_price !== null && r.last_notified_price !== undefined
          ? Number(r.last_notified_price)
          : undefined,
      active: Number(r.active ?? 1) === 1,
      createdAt: String(r.created_at),
    };
  }

  getPriceAlertsByUser(userId: string): PriceAlertRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM price_alerts WHERE user_id = ? AND active = 1 ORDER BY created_at DESC')
      .all(userId) as Array<Record<string, unknown>>;
    return rows.map((r) => this.rowToPriceAlert(r));
  }

  upsertPriceAlert(input: {
    userId: string;
    productId: string;
    baselinePrice: number;
    targetPrice?: number;
  }): PriceAlertRecord {
    const now = new Date().toISOString();
    const id = `pa-${crypto.randomBytes(6).toString('hex')}`;
    const target =
      typeof input.targetPrice === 'number' && Number.isFinite(input.targetPrice) && input.targetPrice > 0
        ? Math.round(input.targetPrice)
        : null;
    this.db
      .prepare(
        `INSERT INTO price_alerts (id, user_id, product_id, target_price, baseline_price, last_notified_price, active, created_at)
         VALUES (?, ?, ?, ?, ?, NULL, 1, ?)
         ON CONFLICT(user_id, product_id) DO UPDATE SET
           target_price = excluded.target_price,
           baseline_price = excluded.baseline_price,
           last_notified_price = NULL,
           active = 1,
           created_at = excluded.created_at`,
      )
      .run(id, input.userId, input.productId, target, Math.round(input.baselinePrice), now);
    const row = this.db
      .prepare('SELECT * FROM price_alerts WHERE user_id = ? AND product_id = ?')
      .get(input.userId, input.productId) as Record<string, unknown>;
    return this.rowToPriceAlert(row);
  }

  deletePriceAlert(userId: string, productId: string): boolean {
    const res = this.db
      .prepare('DELETE FROM price_alerts WHERE user_id = ? AND product_id = ?')
      .run(userId, productId);
    return Number(res.changes ?? 0) > 0;
  }

  getActivePriceAlertsForProduct(productId: string): PriceAlertRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM price_alerts WHERE product_id = ? AND active = 1')
      .all(productId) as Array<Record<string, unknown>>;
    return rows.map((r) => this.rowToPriceAlert(r));
  }

  markPriceAlertNotified(id: string, notifiedPrice: number): void {
    this.db
      .prepare('UPDATE price_alerts SET last_notified_price = ?, baseline_price = ? WHERE id = ?')
      .run(Math.round(notifiedPrice), Math.round(notifiedPrice), id);
  }

  // ===== v2.5.0: Tokenized Shared Wishlists =====
  getSharedWishlistByUser(userId: string): { token: string; title: string; createdAt: string; updatedAt: string } | null {
    const row = this.db
      .prepare('SELECT token, title, created_at, updated_at FROM shared_wishlists WHERE user_id = ?')
      .get(userId) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      token: String(row.token),
      title: String(row.title),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  getSharedWishlistByToken(token: string): { token: string; userId: string; title: string; updatedAt: string } | null {
    const row = this.db
      .prepare('SELECT token, user_id, title, updated_at FROM shared_wishlists WHERE token = ?')
      .get(token) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      token: String(row.token),
      userId: String(row.user_id),
      title: String(row.title),
      updatedAt: String(row.updated_at),
    };
  }

  upsertSharedWishlist(userId: string, title: string, rotate = false): { token: string; title: string; createdAt: string; updatedAt: string } {
    const now = new Date().toISOString();
    const existing = this.getSharedWishlistByUser(userId);
    const cleanTitle = title.trim().slice(0, 80) || 'Belika Wishlist';
    if (existing && !rotate) {
      this.db
        .prepare('UPDATE shared_wishlists SET title = ?, updated_at = ? WHERE user_id = ?')
        .run(cleanTitle, now, userId);
      return { token: existing.token, title: cleanTitle, createdAt: existing.createdAt, updatedAt: now };
    }
    const token = crypto.randomBytes(16).toString('hex');
    this.db.prepare('DELETE FROM shared_wishlists WHERE user_id = ?').run(userId);
    this.db
      .prepare(
        'INSERT INTO shared_wishlists (token, user_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run(token, userId, cleanTitle, now, now);
    return { token, title: cleanTitle, createdAt: now, updatedAt: now };
  }

  revokeSharedWishlist(userId: string): boolean {
    const res = this.db.prepare('DELETE FROM shared_wishlists WHERE user_id = ?').run(userId);
    return Number(res.changes ?? 0) > 0;
  }

  getWishlistUserIds(): string[] {
    const rows = this.db
      .prepare('SELECT DISTINCT user_id FROM customer_wishlist')
      .all() as Array<{ user_id: string }>;
    return rows.map((r) => String(r.user_id));
  }

  // ===== v2.5.0: Loyalty Points & Referrals =====
  ensureAccountReferralCode(userId: string): string {
    const row = this.db
      .prepare('SELECT referral_code FROM accounts WHERE id = ?')
      .get(userId) as { referral_code?: string | null } | undefined;
    if (row?.referral_code) return String(row.referral_code);
    for (let attempt = 0; attempt < 8; attempt++) {
      const candidate = `BEL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const taken = this.db
        .prepare('SELECT id FROM accounts WHERE UPPER(referral_code) = ?')
        .get(candidate) as { id?: string } | undefined;
      if (!taken) {
        this.db.prepare('UPDATE accounts SET referral_code = ? WHERE id = ?').run(candidate, userId);
        return candidate;
      }
    }
    const fallback = `BEL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    this.db.prepare('UPDATE accounts SET referral_code = ? WHERE id = ?').run(fallback, userId);
    return fallback;
  }

  findAccountIdByReferralCode(code: string): string | null {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return null;
    const row = this.db
      .prepare('SELECT id FROM accounts WHERE UPPER(referral_code) = ?')
      .get(normalized) as { id?: string } | undefined;
    return row?.id ? String(row.id) : null;
  }

  getAccountLoyaltyState(userId: string): {
    points: number;
    lifetimePoints: number;
    referralCode: string;
    referredByUserId: string | null;
    referralsCount: number;
  } {
    const referralCode = this.ensureAccountReferralCode(userId);
    const row = this.db
      .prepare(
        'SELECT loyalty_points, lifetime_points, referred_by_user_id FROM accounts WHERE id = ?',
      )
      .get(userId) as
      | { loyalty_points?: number; lifetime_points?: number; referred_by_user_id?: string | null }
      | undefined;
    const refRow = this.db
      .prepare('SELECT COUNT(1) as cnt FROM accounts WHERE referred_by_user_id = ?')
      .get(userId) as { cnt?: number } | undefined;
    return {
      points: Math.max(0, Number(row?.loyalty_points ?? 0)),
      lifetimePoints: Math.max(0, Number(row?.lifetime_points ?? 0)),
      referralCode,
      referredByUserId: row?.referred_by_user_id ? String(row.referred_by_user_id) : null,
      referralsCount: Number(refRow?.cnt ?? 0),
    };
  }

  listAllAccountLoyaltyBalances(): Map<string, { points: number; lifetimePoints: number }> {
    const rows = this.db
      .prepare('SELECT id, loyalty_points, lifetime_points FROM accounts')
      .all() as Array<{ id: string; loyalty_points?: number; lifetime_points?: number }>;
    const map = new Map<string, { points: number; lifetimePoints: number }>();
    for (const r of rows) {
      map.set(String(r.id), {
        points: Math.max(0, Number(r.loyalty_points ?? 0)),
        lifetimePoints: Math.max(0, Number(r.lifetime_points ?? 0)),
      });
    }
    return map;
  }

  getLoyaltyLedger(userId: string, limit = 50): LoyaltyLedgerEntry[] {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    const rows = this.db
      .prepare('SELECT * FROM loyalty_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
      .all(userId, safeLimit) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      pointsDelta: Number(r.points_delta ?? 0),
      kind: String(r.kind) as LoyaltyLedgerEntry['kind'],
      refKey: r.ref_key ? String(r.ref_key) : undefined,
      description: String(r.description),
      descriptionAm: String(r.description_am),
      createdAt: String(r.created_at),
    }));
  }

  awardLoyaltyPointsIdempotent(input: {
    userId: string;
    points: number;
    kind: LoyaltyLedgerEntry['kind'];
    refKey: string;
    description: string;
    descriptionAm: string;
  }): { awarded: boolean; newBalance: number; newLifetime: number } {
    const pts = Math.floor(Number(input.points) || 0);
    if (pts <= 0) {
      const cur = this.getAccountLoyaltyState(input.userId);
      return { awarded: false, newBalance: cur.points, newLifetime: cur.lifetimePoints };
    }
    const existing = this.db
      .prepare('SELECT id FROM loyalty_ledger WHERE ref_key = ?')
      .get(input.refKey) as { id?: string } | undefined;
    if (existing) {
      const cur = this.getAccountLoyaltyState(input.userId);
      return { awarded: false, newBalance: cur.points, newLifetime: cur.lifetimePoints };
    }
    const now = new Date().toISOString();
    const id = `loy-${crypto.randomBytes(6).toString('hex')}`;
    this.db
      .prepare(
        `INSERT INTO loyalty_ledger (id, user_id, points_delta, kind, ref_key, description, description_am, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.userId, pts, input.kind, input.refKey, input.description, input.descriptionAm, now);
    this.db
      .prepare(
        'UPDATE accounts SET loyalty_points = COALESCE(loyalty_points, 0) + ?, lifetime_points = COALESCE(lifetime_points, 0) + ? WHERE id = ?',
      )
      .run(pts, pts, input.userId);
    const updated = this.getAccountLoyaltyState(input.userId);
    return { awarded: true, newBalance: updated.points, newLifetime: updated.lifetimePoints };
  }

  debitLoyaltyPointsAtomic(input: {
    userId: string;
    pointsCost: number;
    refKey: string;
    description: string;
    descriptionAm: string;
  }): { ok: true; newBalance: number } | { ok: false; error: string } {
    const cost = Math.floor(Number(input.pointsCost) || 0);
    if (cost <= 0) return { ok: false, error: 'Invalid points cost.' };
    const upd = this.db
      .prepare(
        'UPDATE accounts SET loyalty_points = loyalty_points - ? WHERE id = ? AND COALESCE(loyalty_points, 0) >= ?',
      )
      .run(cost, input.userId, cost);
    if (Number(upd.changes ?? 0) === 0) {
      return { ok: false, error: 'Insufficient reward points balance.' };
    }
    const now = new Date().toISOString();
    const id = `loy-${crypto.randomBytes(6).toString('hex')}`;
    this.db
      .prepare(
        `INSERT INTO loyalty_ledger (id, user_id, points_delta, kind, ref_key, description, description_am, created_at)
         VALUES (?, ?, ?, 'redeem', ?, ?, ?, ?)`,
      )
      .run(id, input.userId, -cost, input.refKey, input.description, input.descriptionAm, now);
    const updated = this.getAccountLoyaltyState(input.userId);
    return { ok: true, newBalance: updated.points };
  }

  setReferredByIfEmpty(userId: string, referrerId: string): boolean {
    const res = this.db
      .prepare('UPDATE accounts SET referred_by_user_id = ? WHERE id = ? AND referred_by_user_id IS NULL')
      .run(referrerId, userId);
    return Number(res.changes ?? 0) > 0;
  }

  // ===== v2.5.0: Inter-Branch Stock Transfers =====
  private rowToStockTransfer(r: Record<string, unknown>): StockTransferRecord {
    return {
      id: String(r.id),
      productId: String(r.product_id),
      variantId: String(r.variant_id),
      productName: String(r.product_name),
      variantLabel: String(r.variant_label),
      fromBranch: String(r.from_branch) as BranchDepartment,
      toBranch: String(r.to_branch) as BranchDepartment,
      quantity: Number(r.quantity ?? 0),
      status: String(r.status) as StockTransferStatus,
      note: r.note ? String(r.note) : undefined,
      requestedBy: String(r.requested_by),
      completedBy: r.completed_by ? String(r.completed_by) : undefined,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  listStockTransfers(limit = 150): StockTransferRecord[] {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
    const rows = this.db
      .prepare('SELECT * FROM stock_transfers ORDER BY created_at DESC LIMIT ?')
      .all(safeLimit) as Array<Record<string, unknown>>;
    return rows.map((r) => this.rowToStockTransfer(r));
  }

  getStockTransferById(id: string): StockTransferRecord | null {
    const row = this.db
      .prepare('SELECT * FROM stock_transfers WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.rowToStockTransfer(row) : null;
  }

  createStockTransfer(input: Omit<StockTransferRecord, 'id' | 'createdAt' | 'updatedAt'>): StockTransferRecord {
    const now = new Date().toISOString();
    const id = `TRF-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    this.db
      .prepare(
        `INSERT INTO stock_transfers (id, product_id, variant_id, product_name, variant_label, from_branch, to_branch, quantity, status, note, requested_by, completed_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.productId,
        input.variantId,
        input.productName,
        input.variantLabel,
        input.fromBranch,
        input.toBranch,
        input.quantity,
        input.status,
        input.note ?? null,
        input.requestedBy,
        input.completedBy ?? null,
        now,
        now,
      );
    return this.getStockTransferById(id)!;
  }

  updateStockTransferStatus(id: string, status: StockTransferStatus, completedBy?: string): StockTransferRecord | null {
    const now = new Date().toISOString();
    this.db
      .prepare(
        'UPDATE stock_transfers SET status = ?, completed_by = COALESCE(?, completed_by), updated_at = ? WHERE id = ?',
      )
      .run(status, completedBy ?? null, now, id);
    return this.getStockTransferById(id);
  }

  // ===== v2.5.0: Suppliers & Purchase Orders =====
  private rowToSupplier(r: Record<string, unknown>): SupplierRecord {
    return {
      id: String(r.id),
      name: String(r.name),
      contactName: r.contact_name ? String(r.contact_name) : undefined,
      phone: r.phone ? String(r.phone) : undefined,
      email: r.email ? String(r.email) : undefined,
      city: r.city ? String(r.city) : undefined,
      leadTimeDays: Number(r.lead_time_days ?? 7),
      notes: r.notes ? String(r.notes) : undefined,
      active: Number(r.active ?? 1) === 1,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  listSuppliers(): SupplierRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM suppliers ORDER BY active DESC, name ASC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.rowToSupplier(r));
  }

  getSupplierById(id: string): SupplierRecord | null {
    const row = this.db
      .prepare('SELECT * FROM suppliers WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.rowToSupplier(row) : null;
  }

  createSupplier(input: {
    name: string;
    contactName?: string;
    phone?: string;
    email?: string;
    city?: string;
    leadTimeDays?: number;
    notes?: string;
  }): SupplierRecord {
    const now = new Date().toISOString();
    const id = `SUP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const lead = Math.max(1, Math.min(180, Math.floor(Number(input.leadTimeDays) || 7)));
    this.db
      .prepare(
        `INSERT INTO suppliers (id, name, contact_name, phone, email, city, lead_time_days, notes, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      )
      .run(
        id,
        input.name,
        input.contactName ?? null,
        input.phone ?? null,
        input.email ?? null,
        input.city ?? null,
        lead,
        input.notes ?? null,
        now,
        now,
      );
    return this.getSupplierById(id)!;
  }

  updateSupplier(
    id: string,
    patch: Partial<{
      name: string;
      contactName: string;
      phone: string;
      email: string;
      city: string;
      leadTimeDays: number;
      notes: string;
      active: boolean;
    }>,
  ): SupplierRecord | null {
    const existing = this.getSupplierById(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE suppliers SET name = ?, contact_name = ?, phone = ?, email = ?, city = ?, lead_time_days = ?, notes = ?, active = ?, updated_at = ? WHERE id = ?`,
      )
      .run(
        patch.name !== undefined ? patch.name : existing.name,
        patch.contactName !== undefined ? patch.contactName || null : existing.contactName ?? null,
        patch.phone !== undefined ? patch.phone || null : existing.phone ?? null,
        patch.email !== undefined ? patch.email || null : existing.email ?? null,
        patch.city !== undefined ? patch.city || null : existing.city ?? null,
        patch.leadTimeDays !== undefined
          ? Math.max(1, Math.min(180, Math.floor(patch.leadTimeDays)))
          : existing.leadTimeDays,
        patch.notes !== undefined ? patch.notes || null : existing.notes ?? null,
        patch.active !== undefined ? (patch.active ? 1 : 0) : existing.active ? 1 : 0,
        now,
        id,
      );
    return this.getSupplierById(id);
  }

  private rowToPurchaseOrder(r: Record<string, unknown>): PurchaseOrderRecord {
    let items: PurchaseOrderItem[] = [];
    try {
      const parsed = JSON.parse(String(r.items_json || '[]'));
      if (Array.isArray(parsed)) items = parsed as PurchaseOrderItem[];
    } catch {
      items = [];
    }
    return {
      id: String(r.id),
      supplierId: String(r.supplier_id),
      supplierName: String(r.supplier_name),
      branch: String(r.branch) as BranchDepartment,
      status: String(r.status) as PurchaseOrderStatus,
      items,
      totalCostEtb: Number(r.total_cost_etb ?? 0),
      expectedAt: r.expected_at ? String(r.expected_at) : undefined,
      receivedAt: r.received_at ? String(r.received_at) : undefined,
      note: r.note ? String(r.note) : undefined,
      createdBy: String(r.created_by),
      receivedBy: r.received_by ? String(r.received_by) : undefined,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  listPurchaseOrders(limit = 150): PurchaseOrderRecord[] {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
    const rows = this.db
      .prepare('SELECT * FROM purchase_orders ORDER BY created_at DESC LIMIT ?')
      .all(safeLimit) as Array<Record<string, unknown>>;
    return rows.map((r) => this.rowToPurchaseOrder(r));
  }

  getPurchaseOrderById(id: string): PurchaseOrderRecord | null {
    const row = this.db
      .prepare('SELECT * FROM purchase_orders WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.rowToPurchaseOrder(row) : null;
  }

  createPurchaseOrder(input: {
    supplierId: string;
    supplierName: string;
    branch: BranchDepartment;
    status: PurchaseOrderStatus;
    items: PurchaseOrderItem[];
    totalCostEtb: number;
    expectedAt?: string;
    note?: string;
    createdBy: string;
  }): PurchaseOrderRecord {
    const now = new Date().toISOString();
    const id = `PO-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    this.db
      .prepare(
        `INSERT INTO purchase_orders (id, supplier_id, supplier_name, branch, status, items_json, total_cost_etb, expected_at, received_at, note, created_by, received_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, NULL, ?, ?)`,
      )
      .run(
        id,
        input.supplierId,
        input.supplierName,
        input.branch,
        input.status,
        JSON.stringify(input.items),
        Math.max(0, Math.round(input.totalCostEtb)),
        input.expectedAt ?? null,
        input.note ?? null,
        input.createdBy,
        now,
        now,
      );
    return this.getPurchaseOrderById(id)!;
  }

  updatePurchaseOrderStatus(
    id: string,
    status: PurchaseOrderStatus,
    receivedBy?: string,
  ): PurchaseOrderRecord | null {
    const now = new Date().toISOString();
    const recAt = status === 'received' ? now : null;
    this.db
      .prepare(
        `UPDATE purchase_orders
         SET status = ?, received_at = COALESCE(?, received_at), received_by = COALESCE(?, received_by), updated_at = ?
         WHERE id = ?`,
      )
      .run(status, recAt, receivedBy ?? null, now, id);
    return this.getPurchaseOrderById(id);
  }

  // ===== v2.5.0: Marketing Campaigns =====
  listMarketingCampaigns(limit = 100): MarketingCampaignRecord[] {
    const safeLimit = Math.max(1, Math.min(300, Math.floor(limit)));
    const rows = this.db
      .prepare('SELECT * FROM marketing_campaigns ORDER BY created_at DESC LIMIT ?')
      .all(safeLimit) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      titleAm: String(r.title_am),
      message: String(r.message),
      messageAm: String(r.message_am),
      segment: String(r.segment) as CustomerSegmentId,
      branch: String(r.branch) as Department,
      promoCode: r.promo_code ? String(r.promo_code) : undefined,
      recipientsCount: Number(r.recipients_count ?? 0),
      createdBy: String(r.created_by),
      createdAt: String(r.created_at),
    }));
  }

  createMarketingCampaign(input: Omit<MarketingCampaignRecord, 'id' | 'createdAt'>): MarketingCampaignRecord {
    const now = new Date().toISOString();
    const id = `CMP-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    this.db
      .prepare(
        `INSERT INTO marketing_campaigns (id, title, title_am, message, message_am, segment, branch, promo_code, recipients_count, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.title,
        input.titleAm,
        input.message,
        input.messageAm,
        input.segment,
        input.branch,
        input.promoCode ?? null,
        Math.max(0, Math.floor(input.recipientsCount)),
        input.createdBy,
        now,
      );
    return {
      id,
      ...input,
      createdAt: now,
    };
  }

  // ===== v2.5.0: Telegram Bot Auth, 2-Way Support & 3-Channel Sync =====
  getTelegramUpdateOffset(): number {
    return Number(this.getKv<number>('telegram_update_offset', 0)) || 0;
  }

  setTelegramUpdateOffset(offset: number): void {
    this.setKv('telegram_update_offset', Math.max(0, Math.floor(offset)));
  }

  saveTelegramAuthSession(input: {
    token: string;
    purpose: 'register' | 'link' | 'reset-password';
    code: string;
    payload: Record<string, unknown>;
    ttlMs?: number;
  }) {
    const { salt, hash } = hashOtpCode(input.code);
    const expiresAt = Date.now() + (input.ttlMs ?? 10 * 60 * 1000);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO telegram_auth_sessions
         (token, purpose, status, otp_code_hash, otp_salt, attempts, payload_json, expires_at, created_at)
         VALUES (?, ?, 'pending', ?, ?, 0, ?, ?, ?)
         ON CONFLICT(token) DO UPDATE SET
           purpose = excluded.purpose,
           status = 'pending',
           otp_code_hash = excluded.otp_code_hash,
           otp_salt = excluded.otp_salt,
           attempts = 0,
           payload_json = excluded.payload_json,
           expires_at = excluded.expires_at,
           created_at = excluded.created_at`,
      )
      .run(
        input.token,
        input.purpose,
        hash,
        salt,
        JSON.stringify(input.payload),
        expiresAt,
        now,
      );
    this.checkpointWal();
  }

  getTelegramAuthSession(token: string): {
    token: string;
    purpose: 'register' | 'link' | 'reset-password';
    status: string;
    chatId?: string;
    telegramUsername?: string;
    telegramName?: string;
    phone?: string;
    attempts: number;
    expiresAt: number;
    payload: Record<string, unknown>;
  } | null {
    const cleanToken = String(token ?? '').trim();
    if (!cleanToken) return null;
    const row = this.db
      .prepare('SELECT * FROM telegram_auth_sessions WHERE token = ?')
      .get(cleanToken) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (Date.now() > Number(row.expires_at ?? 0)) {
      this.db.prepare('DELETE FROM telegram_auth_sessions WHERE token = ?').run(cleanToken);
      return null;
    }
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(String(row.payload_json || '{}')) as Record<string, unknown>;
    } catch {
      payload = {};
    }
    return {
      token: String(row.token),
      purpose: String(row.purpose) as 'register' | 'link' | 'reset-password',
      status: String(row.status),
      chatId: row.chat_id ? String(row.chat_id) : undefined,
      telegramUsername: row.telegram_username ? String(row.telegram_username) : undefined,
      telegramName: row.telegram_name ? String(row.telegram_name) : undefined,
      phone: row.phone ? String(row.phone) : undefined,
      attempts: Number(row.attempts ?? 0),
      expiresAt: Number(row.expires_at ?? 0),
      payload,
    };
  }

  attachTelegramUserToAuthSession(
    token: string,
    info: {
      chatId: string;
      telegramUsername?: string;
      telegramName?: string;
      phone?: string;
      code?: string;
    },
  ): boolean {
    const sess = this.getTelegramAuthSession(token);
    if (!sess) return false;
    const otpOverride = info.code ? hashOtpCode(info.code) : null;
    if (otpOverride) {
      this.db
        .prepare(
          `UPDATE telegram_auth_sessions
           SET status = 'bot_started',
               chat_id = ?,
               telegram_username = COALESCE(?, telegram_username),
               telegram_name = COALESCE(?, telegram_name),
               phone = COALESCE(?, phone),
               otp_code_hash = ?,
               otp_salt = ?,
               attempts = 0
           WHERE token = ?`,
        )
        .run(
          info.chatId,
          info.telegramUsername ?? null,
          info.telegramName ?? null,
          info.phone ?? null,
          otpOverride.hash,
          otpOverride.salt,
          token,
        );
    } else {
      this.db
        .prepare(
          `UPDATE telegram_auth_sessions
           SET status = 'bot_started',
               chat_id = ?,
               telegram_username = COALESCE(?, telegram_username),
               telegram_name = COALESCE(?, telegram_name),
               phone = COALESCE(?, phone)
           WHERE token = ?`,
        )
        .run(
          info.chatId,
          info.telegramUsername ?? null,
          info.telegramName ?? null,
          info.phone ?? null,
          token,
        );
    }
    this.checkpointWal();
    return true;
  }

  attachTelegramContactPhoneByChatId(chatId: string, phone: string): string | null {
    const cleanChat = String(chatId ?? '').trim();
    const cleanPhone = String(phone ?? '').trim().slice(0, 32);
    if (!cleanChat || !cleanPhone) return null;
    const row = this.db
      .prepare(
        `SELECT token FROM telegram_auth_sessions
         WHERE chat_id = ? AND expires_at >= ?
         ORDER BY created_at DESC LIMIT 1`,
      )
      .get(cleanChat, Date.now()) as { token?: string } | undefined;
    if (!row?.token) return null;
    this.db
      .prepare('UPDATE telegram_auth_sessions SET phone = ? WHERE token = ?')
      .run(cleanPhone, row.token);
    this.checkpointWal();
    return row.token;
  }

  verifyAndConsumeTelegramAuthSession(
    token: string,
    code: string,
    expectedPurpose?: 'register' | 'link' | 'reset-password',
  ):
    | {
        ok: true;
        purpose: 'register' | 'link' | 'reset-password';
        chatId?: string;
        telegramUsername?: string;
        telegramName?: string;
        phone?: string;
        payload: Record<string, unknown>;
      }
    | { ok: false; error: string } {
    const cleanToken = String(token ?? '').trim();
    const row = this.db
      .prepare('SELECT * FROM telegram_auth_sessions WHERE token = ?')
      .get(cleanToken) as Record<string, unknown> | undefined;

    if (!row || Date.now() > Number(row.expires_at ?? 0)) {
      if (cleanToken) {
        this.db.prepare('DELETE FROM telegram_auth_sessions WHERE token = ?').run(cleanToken);
      }
      return {
        ok: false,
        error: 'Telegram verification session expired. Please request a new code.',
      };
    }

    if (expectedPurpose && String(row.purpose) !== expectedPurpose) {
      return { ok: false, error: 'Verification challenge purpose mismatch.' };
    }

    if (Number(row.attempts ?? 0) >= 5) {
      this.db.prepare('DELETE FROM telegram_auth_sessions WHERE token = ?').run(cleanToken);
      return {
        ok: false,
        error: 'Too many failed code attempts. Please start Telegram verification again.',
      };
    }

    if (!row.chat_id) {
      return {
        ok: false,
        error:
          'Tap "Open @Belikastore_bot" and press Start in Telegram first so our bot can send your 6-digit code.',
      };
    }

    const valid = verifyOtpCode(
      code.trim(),
      String(row.otp_salt),
      String(row.otp_code_hash),
    );
    if (!valid) {
      this.db
        .prepare('UPDATE telegram_auth_sessions SET attempts = attempts + 1 WHERE token = ?')
        .run(cleanToken);
      return {
        ok: false,
        error: 'Incorrect verification code. Check the 6-digit code sent by @Belikastore_bot.',
      };
    }

    this.db.prepare('DELETE FROM telegram_auth_sessions WHERE token = ?').run(cleanToken);
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(String(row.payload_json || '{}')) as Record<string, unknown>;
    } catch {
      payload = {};
    }
    this.checkpointWal();
    return {
      ok: true,
      purpose: String(row.purpose) as 'register' | 'link' | 'reset-password',
      chatId: row.chat_id ? String(row.chat_id) : undefined,
      telegramUsername: row.telegram_username ? String(row.telegram_username) : undefined,
      telegramName: row.telegram_name ? String(row.telegram_name) : undefined,
      phone: row.phone ? String(row.phone) : undefined,
      payload,
    };
  }

  saveTelegramSupportLink(input: {
    staffChatId: string;
    staffMessageId: number;
    customerChatId: string;
    customerName?: string;
    customerUsername?: string;
    supportId?: string;
    department?: string;
  }) {
    if (!input.staffChatId || !Number.isFinite(input.staffMessageId)) return;
    this.db
      .prepare(
        `INSERT INTO telegram_support_map
         (staff_chat_id, staff_message_id, customer_chat_id, customer_name, customer_username, support_id, department, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(staff_chat_id, staff_message_id) DO UPDATE SET
           customer_chat_id = excluded.customer_chat_id,
           support_id = COALESCE(excluded.support_id, telegram_support_map.support_id)`,
      )
      .run(
        String(input.staffChatId),
        Math.floor(input.staffMessageId),
        String(input.customerChatId || ''),
        input.customerName ?? null,
        input.customerUsername ?? null,
        input.supportId ?? null,
        input.department ?? null,
        new Date().toISOString(),
      );
  }

  findTelegramSupportLink(staffChatId: string, staffMessageId: number): {
    customerChatId: string;
    customerName?: string;
    customerUsername?: string;
    supportId?: string;
    department?: string;
  } | null {
    const row = this.db
      .prepare('SELECT * FROM telegram_support_map WHERE staff_chat_id = ? AND staff_message_id = ?')
      .get(String(staffChatId), Math.floor(staffMessageId)) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      customerChatId: String(row.customer_chat_id || ''),
      customerName: row.customer_name ? String(row.customer_name) : undefined,
      customerUsername: row.customer_username ? String(row.customer_username) : undefined,
      supportId: row.support_id ? String(row.support_id) : undefined,
      department: row.department ? String(row.department) : undefined,
    };
  }

  findLatestSupportMessageByTelegramChatId(chatId: string): StoredSupport | null {
    const clean = String(chatId ?? '').trim();
    if (!clean) return null;
    const rows = this.getSupportMessages();
    return rows.find((m) => m.telegramChatId === clean) ?? null;
  }

  hasTelegramChannelImport(channelId: string, messageId: number): boolean {
    const row = this.db
      .prepare('SELECT product_id FROM telegram_channel_imports WHERE channel_id = ? AND message_id = ?')
      .get(String(channelId), Math.floor(messageId)) as { product_id?: string } | undefined;
    return Boolean(row?.product_id);
  }

  findProductIdByTelegramMediaGroup(channelId: string, mediaGroupId: string): string | null {
    if (!mediaGroupId) return null;
    const row = this.db
      .prepare(
        `SELECT product_id FROM telegram_channel_imports
         WHERE channel_id = ? AND media_group_id = ?
         ORDER BY created_at DESC LIMIT 1`,
      )
      .get(String(channelId), String(mediaGroupId)) as { product_id?: string } | undefined;
    return row?.product_id ? String(row.product_id) : null;
  }

  recordTelegramChannelImport(input: {
    channelId: string;
    messageId: number;
    mediaGroupId?: string;
    productId: string;
    status: string;
  }) {
    this.db
      .prepare(
        `INSERT INTO telegram_channel_imports (channel_id, message_id, media_group_id, product_id, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(channel_id, message_id) DO NOTHING`,
      )
      .run(
        String(input.channelId),
        Math.floor(input.messageId),
        input.mediaGroupId ?? null,
        input.productId,
        input.status,
        new Date().toISOString(),
      );
    this.checkpointWal();
  }

  getAllTableCounts() {
    const countOf = (table: string) => {
      const row = this.db.prepare(`SELECT COUNT(1) as cnt FROM ${table}`).get() as
        | { cnt?: number }
        | undefined;
      return Number(row?.cnt ?? 0);
    };
    return {
      accounts: countOf('accounts'),
      sessions: countOf('sessions'),
      pendingOtps: countOf('pending_otps'),
      orders: countOf('orders'),
      paymentVerifications: countOf('payment_verifications'),
      waitlist: countOf('waitlist'),
      supportMessages: countOf('support_messages'),
      notifications: countOf('notifications'),
      storeKv: countOf('store_kv'),
      categories: countOf('categories'),
      stockMovements: countOf('stock_movements'),
      productReviews: countOf('product_reviews'),
      shopSales: countOf('shop_sales'),
      products: countOf('products'),
      productVariants: countOf('product_variants'),
      workspaceTasks: countOf('workspace_tasks'),
      workspaceAudit: countOf('workspace_audit'),
      rateLimits: countOf('rate_limits'),
      authLockouts: countOf('auth_lockouts'),
      changeJournal: countOf('change_journal'),
      customerAddresses: countOf('customer_addresses'),
      customerWishlist: countOf('customer_wishlist'),
      returnRequests: countOf('return_requests'),
      customerCarts: countOf('customer_carts'),
      customerRecentlyViewed: countOf('customer_recently_viewed'),
      priceAlerts: countOf('price_alerts'),
      sharedWishlists: countOf('shared_wishlists'),
      loyaltyLedger: countOf('loyalty_ledger'),
      stockTransfers: countOf('stock_transfers'),
      suppliers: countOf('suppliers'),
      purchaseOrders: countOf('purchase_orders'),
      marketingCampaigns: countOf('marketing_campaigns'),
    };
  }

  getStorageStats() {
    let dbBytes = 0;
    try {
      dbBytes = fs.statSync(this.dbFilePath).size;
      const walPath = `${this.dbFilePath}-wal`;
      if (fs.existsSync(walPath)) dbBytes += fs.statSync(walPath).size;
    } catch {
      dbBytes = 0;
    }
    return {
      engine: 'Node 22 Built-in SQLite (WAL)',
      dbSizeBytes: dbBytes,
      dbSizeKb: Math.round((dbBytes / 1024) * 10) / 10,
      counts: this.getAllTableCounts(),
    };
  }
}
