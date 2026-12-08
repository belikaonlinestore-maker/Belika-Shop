/**
 * Canonical domain bridge for Belika Expo Mobile App.
 * Imports directly from shared/belikaDomain.ts (single source of truth across Web, Backend & Expo).
 * Note: /api/export-expo.zip automatically bundles a copy at ./shared/belikaDomain.ts and rewrites
 * the specifier below so standalone Termux/ZIP exports work without a parent directory.
 */
import {
  DEFAULT_BRANCHES,
  DEFAULT_MEGENAGNA_STORE_LOCATION,
  PAYMENT_CATALOG,
  calculateDeliveryFeeDetail,
  createDefaultBankAccounts,
  getPaymentAccountName,
  getPaymentAccountNumber,
  isPaymentMethodActive,
  type BranchDepartment,
  type BranchInfo,
  type EthiopianBankId,
  type Language,
  type PaymentMethod,
  type Product,
  type StoreBranchLocation,
  type UserRole,
  type WorkspaceTaskPriority,
  type WorkspaceTaskStatus,
  type Department,
} from '../../shared/belikaDomain';

export {
  ADDIS_SUBCITIES,
  BELIKA_SHOP_COORDS,
  DEFAULT_ADDIS_DELIVERY_FEE,
  DEFAULT_BRANCHES,
  DEFAULT_CATEGORIES,
  DEFAULT_DELIVERY_PRICING,
  DEFAULT_DEPARTMENT_PERMISSIONS,
  DEFAULT_HERO_PROMO_CARDS,
  DEFAULT_LOW_STOCK_LIMIT,
  DEFAULT_MEGENAGNA_STORE_LOCATION,
  DEFAULT_PROMO_CODES,
  DEFAULT_REGIONAL_DELIVERY_FEE,
  DEFAULT_STOREFRONT_ANNOUNCEMENT,
  DELIVERY_PROVIDERS,
  ETHIOPIAN_BANKS,
  ETHIOPIA_REGIONAL_CITIES,
  FREE_DELIVERY_THRESHOLD,
  LOYALTY_REWARD_OPTIONS,
  LOYALTY_TIERS,
  PAYMENT_CATALOG,
  REFERRAL_BONUS_REFEREE,
  REFERRAL_BONUS_REFERRER,
  SEED_PRODUCT_IDS,
  SIZE_GUIDE_CHARTS,
  SIZE_PRESETS,
  STAFF_DEPARTMENTS as ROLE_PERMISSION_DEPARTMENTS,
  STAFF_ROLE_PRESETS,
  VALID_PAYMENT_METHODS,
  branchServesDepartment,
  calculateDeliveryFee,
  calculateDeliveryFeeDetail,
  colorSwatchHex,
  computeDistanceKm,
  computeLoyaltyTier,
  createDefaultBankAccounts,
  deriveLegacyBranchLocation,
  estimateAddisDeliveryFee,
  estimateOrderLoyaltyPoints,
  formatFooterBranchLines,
  formatPaymentMethodLabel,
  formatShopNumberLabel,
  getContextualSizes,
  getPaymentAccountName,
  getPaymentAccountNumber,
  getPaymentMethodEntry,
  getPopulatedCategories,
  getPopulatedSubcategories,
  getProductThumbnail,
  isMockupProduct,
  isPaymentMethodActive,
  isProductPubliclyApproved,
  isPromoExpired,
  isValidEthiopianBankId,
  isValidPaymentMethod,
  isWithinScheduleWindow,
  matchesCategoryFilter,
  normalizeCategoryKey,
  normalizeHeroPromoCards,
  normalizeStoreLocations,
  normalizeStorefrontAnnouncement,
  paymentMethodRequiresAccount,
  resolveFooterStoreBranches,
  resolveImageIndexForColor,
  sanitizeBankAccountsMap,
  sanitizePaymentAccountNamesMap,
  sanitizePaymentAccountsMap,
  sanitizePaymentActiveMap,
  sanitizePaymentLogosMap,
  sanitizeRealBranchField,
  sanitizeScheduleDate,
} from '../../shared/belikaDomain';

export type {
  ActiveSessionInfo,
  AppNotification,
  ApprovalStatus,
  AuthUser,
  BranchDeliveryPricing,
  BranchDepartment,
  BranchInfo,
  CartItem,
  ColorSwatch,
  CustomerAddress,
  CustomerProfile,
  CustomerSegmentId,
  CustomerWishlistItem,
  DeliveryCoordinates,
  DeliveryProvider,
  Department,
  EthiopianBankId,
  Language,
  LoyaltyAccountSummary,
  LoyaltyLedgerEntry,
  LoyaltyRewardOption,
  LoyaltyTierDefinition,
  LoyaltyTierId,
  MarketingCampaignRecord,
  OrderStatus,
  OrderTimelineEvent,
  PaymentCatalogEntry,
  PaymentMethod,
  PaymentVerificationStatus,
  PriceAlertRecord,
  PriceBand,
  Product,
  ProductReview,
  ProductVariant,
  PromoCode,
  PurchaseOrderItem,
  PurchaseOrderRecord,
  PurchaseOrderStatus,
  ReturnRequest,
  ReturnRequestItem,
  ReturnRequestStatus,
  ReturnRequestType,
  ShopSale,
  SortOption,
  StaffDepartment as DomainStaffDepartment,
  StaffPermissionKey,
  StaffPermissionMatrix,
  StaffRolePresetKey,
  StockMovement,
  StockTransferRecord,
  StockTransferStatus,
  StoreBranchLocation,
  StoreCategory,
  StoreOrder,
  SupplierRecord,
  SupportMessage,
  SyncedCartItem,
  UserPreferences,
  UserRole,
  WaitlistEntry,
  WorkspaceTaskPriority,
  WorkspaceTaskStatus,
} from '../../shared/belikaDomain';

// Expo UI navigation & Studio types
export type CustomerTab = 'shop' | 'wishlist' | 'cart';

export type StaffSection =
  | 'hub'
  | 'workspace'
  | 'orders'
  | 'catalog'
  | 'stock'
  | 'sales'
  | 'categories'
  | 'waitlist'
  | 'promos'
  | 'customers'
  | 'staff'
  | 'store'
  | 'audit'
  | 'profile';

export type StaffDepartment =
  | 'Operations'
  | 'Customer Support'
  | 'Support'
  | 'Inventory'
  | 'Finance'
  | 'Marketing';

export const STAFF_DEPARTMENTS: StaffDepartment[] = [
  'Operations',
  'Customer Support',
  'Inventory',
  'Finance',
  'Marketing',
];

export type WorkspaceTask = {
  id: string;
  title: string;
  description?: string;
  department: StaffDepartment;
  priority: WorkspaceTaskPriority;
  status: WorkspaceTaskStatus;
  assigneeId?: string;
  assigneeName?: string;
  branch?: Department;
  dueAt?: string;
  createdById?: string;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceActivityItem = {
  id: string;
  actorId?: string;
  actorName: string;
  actorRole?: UserRole;
  department: StaffDepartment;
  action: string;
  detail?: string;
  targetId?: string;
  createdAt: string;
};

export type SystemCapacityPayload = {
  sqliteBytes: number;
  accountsCount: number;
  ordersCount: number;
  productsCount: number;
  notificationsCount: number;
  supportCount: number;
  waitlistCount: number;
  counts?: { shopSales?: number };
  freeResources?: { database?: string; emailConfigured?: boolean; pushNotifications?: string };
};

export type NotificationItemSummary = {
  productName: string;
  thumbnail?: string;
  color?: string;
  size?: string;
  quantity?: number;
  price?: number;
};

export type HeroPromoSlide = {
  id: string;
  department: Department;
  badgeEn: string;
  badgeAm: string;
  titleEn: string;
  titleAm: string;
  subtitleEn: string;
  subtitleAm: string;
  ctaEn: string;
  ctaAm: string;
  image: any;
  accentHex: string;
  featuredProduct?: Product;
};

export type MatrixRow = {
  color: string;
  size: string;
  stock: number;
};

export type CandidateKind = 'product' | 'possible-duplicate' | 'restock';
export type CandidateStatus =
  | 'pending'
  | 'prepared'
  | 'drafted'
  | 'duplicate'
  | 'kept'
  | 'restock-reviewed'
  | 'ignored';
export type CandidateFilter = 'pending' | 'all' | 'matches' | 'restocks';

export type TelegramCandidate = {
  id: string;
  department: Exclude<Department, 'All'>;
  name: string;
  price: number;
  sizeSpec: string;
  postedAt: string;
  channel: string;
  postUrl: string;
  kind: CandidateKind;
  groupId?: string;
  note?: string;
  status?: CandidateStatus;
};

export type VisualSearchResult = {
  detectedItem: string;
  detectedItemAm: string;
  department: Department;
  category: string;
  colors: Array<{ name: string; nameAm: string; hex: string }>;
  styleKeywords: string[];
  matches: Array<{ id: string; score: number; reason: string; reasonAm: string }>;
};

export type ActivePaymentMethodOption = {
  id: PaymentMethod;
  shortLabel: string;
  label: string;
  account: string;
  accountName: string;
  badgeBg: string;
  badgeAccent: string;
  badgeLabel: string;
  badgeSublabel: string;
  customLogoUrl?: string;
};

export const DEFAULT_STORE_LOCATIONS: StoreBranchLocation[] = [
  DEFAULT_MEGENAGNA_STORE_LOCATION,
];

export function getBankAccountNumber(branch: BranchInfo, bankId: EthiopianBankId): string {
  const fromMap = (branch.bankAccounts?.[bankId] ?? '').trim();
  if (fromMap) return fromMap;
  if (bankId === 'cbe') return (branch.cbeAccount ?? '').trim();
  return '';
}

export function getActivePaymentMethods(
  branch: BranchInfo,
  language: Language,
  chapaConfigured = true,
): ActivePaymentMethodOption[] {
  const methods: ActivePaymentMethodOption[] = [];
  for (const entry of PAYMENT_CATALOG) {
    const id = entry.id;
    if (!isPaymentMethodActive(branch, id)) continue;
    const account = getPaymentAccountNumber(branch, id);
    const accountName = getPaymentAccountName(branch, id);
    const customLogoUrl = branch.paymentLogos?.[id];

    if (id !== 'cod' && id !== 'chapa' && !account) continue;

    if (id === 'cod') {
      methods.push({
        id: 'cod',
        shortLabel: entry.shortName,
        label: language === 'en' ? 'Cash on Delivery' : 'በጥሬ ገንዘብ',
        account: '',
        accountName: '',
        badgeBg: entry.badgeBg,
        badgeAccent: entry.badgeAccent,
        badgeLabel: entry.badgeLabel,
        badgeSublabel: entry.badgeSublabel,
        customLogoUrl,
      });
    } else if (id === 'chapa') {
      if (chapaConfigured) {
        methods.push({
          id: 'chapa',
          shortLabel: entry.shortName,
          label: language === 'en' ? 'Chapa (Telebirr / CBE / Cards)' : 'ቻፓ (ቴሌብር / ባንክ)',
          account: '',
          accountName,
          badgeBg: entry.badgeBg,
          badgeAccent: entry.badgeAccent,
          badgeLabel: entry.badgeLabel,
          badgeSublabel: entry.badgeSublabel,
          customLogoUrl,
        });
      }
    } else {
      methods.push({
        id,
        shortLabel: entry.shortName,
        label: language === 'en' ? entry.name : entry.nameAm,
        account,
        accountName,
        badgeBg: entry.badgeBg,
        badgeAccent: entry.badgeAccent,
        badgeLabel: entry.badgeLabel,
        badgeSublabel: entry.badgeSublabel,
        customLogoUrl,
      });
    }
  }
  return methods;
}

export function normalizeBranchMap(
  raw: Partial<Record<BranchDepartment, Partial<BranchInfo>>> | null | undefined,
): Record<BranchDepartment, BranchInfo> {
  const depts: BranchDepartment[] = ['Women', 'Men', 'Kids'];
  const out = {} as Record<BranchDepartment, BranchInfo>;
  for (const dep of depts) {
    const def = DEFAULT_BRANCHES[dep];
    const inc = raw?.[dep];
    const defaultBanks = createDefaultBankAccounts();
    const mergedBanks = { ...defaultBanks, ...(inc?.bankAccounts ?? {}) };
    if (inc?.cbeAccount !== undefined && inc?.bankAccounts?.cbe === undefined) {
      mergedBanks.cbe = inc.cbeAccount;
    }
    const heroTrendingIds = Array.isArray(inc?.heroTrendingIds)
      ? inc.heroTrendingIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : def.heroTrendingIds;
    const heroPairingIds = Array.isArray(inc?.heroPairingIds)
      ? inc.heroPairingIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : def.heroPairingIds;
    const storeLocations =
      Array.isArray(inc?.storeLocations) && inc.storeLocations.length > 0
        ? inc.storeLocations
        : def.storeLocations;

    out[dep] = {
      ...def,
      ...(inc ?? {}),
      department: dep,
      coords: inc?.coords?.lat && inc?.coords?.lng ? inc.coords : def.coords,
      tiktokUrl: typeof inc?.tiktokUrl === 'string' ? inc.tiktokUrl.trim() : def.tiktokUrl,
      heroTrendingIds,
      heroPairingIds,
      storeLocations,
      bankAccounts: mergedBanks,
      cbeAccount: typeof mergedBanks.cbe === 'string' ? mergedBanks.cbe : def.cbeAccount,
    };
  }
  return out;
}

/** Delegates directly to canonical shared/belikaDomain.ts calculateDeliveryFeeDetail. */
export function calculateExpoDeliveryFeeDetail(params: {
  fulfillment: 'pickup' | 'delivery';
  deliveryCity?: string;
  deliverySubcity?: string;
  deliveryAddress?: string;
  deliveryDistanceKm?: number;
  discountedSubtotal: number;
  branch?: BranchInfo;
}): { fee: number; isExact: boolean } {
  const detail = calculateDeliveryFeeDetail({
    fulfillment: params.fulfillment,
    deliveryCity: params.deliveryCity,
    deliverySubcity: params.deliverySubcity,
    deliveryAddress: params.deliveryAddress,
    deliveryDistanceKm: params.deliveryDistanceKm,
    discountedSubtotal: params.discountedSubtotal,
    branch: params.branch,
  });
  return { fee: detail.fee, isExact: detail.isExact };
}
