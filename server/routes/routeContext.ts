import type express from 'express';
import type { BelikaStoreDatabase, StoredAccount, StoredOrder, StoredSupport } from '../../serverDb.ts';
import type { BelikaMediaStore } from '../../serverMedia.ts';
import type {
  ApprovalStatus,
  Department,
  StaffDepartment,
  StaffPermissionKey,
  StaffPermissionMatrix,
} from '../../shared/belikaDomain.ts';

export type ServerRouteContext = {
  app: express.Express;
  db: BelikaStoreDatabase;
  mediaStore: BelikaMediaStore;
  rootDir: string;
  resolvedDbPath: string | undefined;
  VALID_PAYMENT_METHODS: Set<string>;
  DEFAULT_SERVER_BRANCHES: Record<string, Record<string, unknown>>;
  ALLOWED_IMAGE_MIME: Set<string>;
  MAX_BASE64_LENGTH: number;
  checkRateLimit: (bucketKey: string, maxRequests: number, windowMs: number) => boolean;
  getClientIp: (req: express.Request) => string;
  normalizeIdentifier: (raw: unknown) => string;
  normalizePhoneDigits: (raw: unknown) => string;
  hashSecret: (secret: string, salt?: string) => Promise<{ salt: string; hash: string }>;
  normalizeStaffDepartment: (raw: unknown) => StaffDepartment;
  sanitizePermissionsPatch: (raw: unknown) => Partial<StaffPermissionMatrix> | undefined;
  requireStaffPermission: (acc: StoredAccount, permission: StaffPermissionKey) => boolean;
  requireAnyStaffPermission: (acc: StoredAccount, permissions: StaffPermissionKey[]) => boolean;
  toPublicUser: (acc: StoredAccount) => Record<string, unknown>;
  computePromoUsageCounts: (orders: StoredOrder[]) => Map<string, number>;
  sanitizeReturnProofImage: (raw: unknown) => string | undefined;
  sanitizeAvatarUrl: (raw: unknown) => string | undefined;
  sanitizeHttpUrl: (raw: unknown, fallback: string) => string;
  sanitizeOptionalHttpUrl: (raw: unknown, fallback: string) => string;
  getAuthAccount: (req: express.Request) => StoredAccount | null;
  normalizeApprovalStatus: (raw: unknown) => ApprovalStatus;
  getCatalogForServer: () => Array<Record<string, unknown>>;
  ensureCatalogFreshFromCloud: (force?: boolean) => Promise<boolean>;
  saveProductsAndSyncCloud: (
    nextProducts: Array<Record<string, unknown>>,
    previousProducts?: Array<Record<string, unknown>>,
  ) => Promise<{ ok: true; synced: boolean } | { ok: false; error: string }>;
  buildItemSummaryFromProduct: (
    prod: Record<string, unknown> | undefined,
    extra?: {
      productName?: string;
      thumbnail?: string;
      color?: string;
      size?: string;
      quantity?: number;
      price?: number;
    },
  ) =>
    | {
        productName?: string;
        thumbnail?: string;
        color?: string;
        size?: string;
        quantity?: number;
        price?: number;
      }
    | undefined;
  resolveOrderDepartments: (order: StoredOrder, catalog?: Array<Record<string, unknown>>) => Set<Department>;
  accountOwnsOrManagesOrder: (acc: StoredAccount, order: StoredOrder) => boolean;
  merchantCanAccessOrder: (acc: StoredAccount, order: StoredOrder) => boolean;
  merchantCanAccessProduct: (acc: StoredAccount, prod: Record<string, unknown> | undefined) => boolean;
  merchantCanAccessSupport: (acc: StoredAccount, msg: StoredSupport) => boolean;
  parsePagination: (
    req: express.Request,
    defaultLimit?: number,
    maxLimit?: number,
  ) => { page: number; limit: number; offset: number };
  buildPaginationMeta: (
    page: number,
    limit: number,
    total: number,
    returnedCount: number,
  ) => {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasMore: boolean;
  };
  isSafeProductImageRef: (val: unknown) => val is string;
  getUsableMapsApiKey: () => string;
  parseImagePayload: (
    rawData: unknown,
    rawMimeType?: unknown,
  ) => { ok: true; data: string; mimeType: string } | { ok: false; error: string };
  normalizeColors: (colors: unknown) => Array<{ name: string; nameAm: string; hex: string }>;
  sendCachedPublicJson: (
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
  ) => void;
};
