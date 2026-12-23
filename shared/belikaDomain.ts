export type Department = 'All' | 'Men' | 'Women' | 'Kids';
export type BranchDepartment = Exclude<Department, 'All'>;

export function normalizeBranchDepartment(value: unknown): BranchDepartment | '' {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (normalized === 'men') return 'Men';
  if (normalized === 'women') return 'Women';
  if (normalized === 'kids') return 'Kids';
  return '';
}
export type Language = 'en' | 'am';
export type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'rating' | 'newest' | 'bestselling';
export type PriceBand = 'all' | 'under-2500' | 'under-5000' | '2500-5000' | 'over-5000';
export type EthiopianBankId = 'cbe' | 'boa' | 'apollo' | 'awash' | 'dashen';

export type PaymentMethod = 'telebirr' | EthiopianBankId | 'chapa' | 'cod';
export type DeliveryProvider = 'mela' | 'addis-courier' | 'regional-parcel' | 'pickup';
export type UserRole = 'customer' | 'merchant' | 'owner';

export type PaymentCatalogEntry = {
  id: PaymentMethod;
  kind: 'wallet' | 'bank' | 'gateway' | 'cash';
  shortName: string;
  name: string;
  nameAm: string;
  badgeBg: string;
  badgeBorder: string;
  badgeAccent: string;
  badgeText: string;
  badgeLabel: string;
  badgeSublabel: string;
};

// Single source of truth for Belika accepted payment methods (8 methods only)
export const PAYMENT_CATALOG: readonly PaymentCatalogEntry[] = [
  {
    id: 'telebirr',
    kind: 'wallet',
    shortName: 'Telebirr',
    name: 'Telebirr',
    nameAm: 'ቴሌብር (Telebirr)',
    badgeBg: '#0072CE',
    badgeBorder: '#005BB5',
    badgeAccent: '#10B981',
    badgeText: '#FFFFFF',
    badgeLabel: 'telebirr',
    badgeSublabel: 'PAY',
  },
  {
    id: 'cbe',
    kind: 'bank',
    shortName: 'CBE',
    name: 'Commercial Bank of Ethiopia (CBE)',
    nameAm: 'የኢትዮጵያ ንግድ ባንክ (CBE)',
    badgeBg: '#5B21B6',
    badgeBorder: '#4C1D95',
    badgeAccent: '#F59E0B',
    badgeText: '#FFFFFF',
    badgeLabel: 'CBE',
    badgeSublabel: 'BANK',
  },
  {
    id: 'boa',
    kind: 'bank',
    shortName: 'BOA',
    name: 'Bank of Abyssinia (BOA)',
    nameAm: 'አቢሲኒያ ባንክ (BOA)',
    badgeBg: '#881337',
    badgeBorder: '#700D2B',
    badgeAccent: '#FBBF24',
    badgeText: '#FFFFFF',
    badgeLabel: 'BOA',
    badgeSublabel: 'BANK',
  },
  {
    id: 'apollo',
    kind: 'bank',
    shortName: 'Apollo',
    name: 'Apollo',
    nameAm: 'አፖሎ (Apollo)',
    badgeBg: '#0F172A',
    badgeBorder: '#1E293B',
    badgeAccent: '#F97316',
    badgeText: '#FFFFFF',
    badgeLabel: 'APOLLO',
    badgeSublabel: 'BANK',
  },
  {
    id: 'awash',
    kind: 'bank',
    shortName: 'Awash',
    name: 'Awash Bank',
    nameAm: 'አዋሽ ባንክ',
    badgeBg: '#1D4ED8',
    badgeBorder: '#1E40AF',
    badgeAccent: '#F59E0B',
    badgeText: '#FFFFFF',
    badgeLabel: 'AWASH',
    badgeSublabel: 'BANK',
  },
  {
    id: 'dashen',
    kind: 'bank',
    shortName: 'Dashen',
    name: 'Dashen Bank',
    nameAm: 'ዳሽን ባንክ',
    badgeBg: '#0F172A',
    badgeBorder: '#020617',
    badgeAccent: '#38BDF8',
    badgeText: '#FFFFFF',
    badgeLabel: 'DASHEN',
    badgeSublabel: 'BANK',
  },
  {
    id: 'chapa',
    kind: 'gateway',
    shortName: 'Chapa',
    name: 'Chapa',
    nameAm: 'ቻፓ (Chapa)',
    badgeBg: '#0D9488',
    badgeBorder: '#0F766E',
    badgeAccent: '#A7F3D0',
    badgeText: '#FFFFFF',
    badgeLabel: 'CHAPA',
    badgeSublabel: 'PAY',
  },
  {
    id: 'cod',
    kind: 'cash',
    shortName: 'COD',
    name: 'Cash on Delivery (COD)',
    nameAm: 'በጥሬ ገንዘብ (COD)',
    badgeBg: '#166534',
    badgeBorder: '#14532D',
    badgeAccent: '#BBF7D0',
    badgeText: '#FFFFFF',
    badgeLabel: 'COD',
    badgeSublabel: 'ETB',
  },
] as const;

export const VALID_PAYMENT_METHODS: readonly PaymentMethod[] = PAYMENT_CATALOG.map((p) => p.id);

export const ETHIOPIAN_BANKS: Array<{
  id: EthiopianBankId;
  shortName: string;
  name: string;
  nameAm: string;
}> = PAYMENT_CATALOG.filter((p) => p.kind === 'bank').map((p) => ({
  id: p.id as EthiopianBankId,
  shortName: p.shortName,
  name: p.name,
  nameAm: p.nameAm,
}));

export function isValidPaymentMethod(method: unknown): method is PaymentMethod {
  return (
    typeof method === 'string' &&
    (VALID_PAYMENT_METHODS as readonly string[]).includes(method.trim().toLowerCase())
  );
}

export function isValidEthiopianBankId(bankId: unknown): bankId is EthiopianBankId {
  return (
    typeof bankId === 'string' &&
    ETHIOPIAN_BANKS.some((b) => b.id === bankId.trim().toLowerCase())
  );
}

export function getPaymentMethodEntry(method: unknown): PaymentCatalogEntry | undefined {
  if (typeof method !== 'string') return undefined;
  const key = method.trim().toLowerCase();
  return PAYMENT_CATALOG.find((p) => p.id === key);
}

export type ColorSwatch = {
  name: string;
  nameAm?: string;
  hex: string;
};

export type DeliveryCoordinates = {
  lat: number;
  lng: number;
};

export type CustomerAddress = {
  id: string;
  userId: string;
  label: string;
  recipientName?: string;
  recipientPhone?: string;
  city: string;
  subcity?: string;
  address: string;
  landmark?: string;
  zone?: string;
  coords?: DeliveryCoordinates;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CustomerWishlistItem = {
  id: string;
  userId: string;
  productId: string;
  variantId?: string;
  createdAt: string;
};

export type StoreBranchLocation = {
  id: string;
  name: string;
  nameAm?: string;
  buildingFloor: string;
  shopNumber: string;
  cityArea: string;
  mapsUrl: string;
  phone: string;
  coords?: DeliveryCoordinates;
  departments?: BranchDepartment[];
};

export type BranchInfo = {
  department: BranchDepartment;
  title: string;
  titleAm: string;
  address: string;
  addressAm: string;
  landmark: string;
  landmarkAm: string;
  salesPhone: string;
  supportPhone: string;
  telegramChannel: string;
  telegramChannelId?: string;
  telegramSupport: string;
  tiktokUrl: string;
  mapsUrl: string;
  coords: DeliveryCoordinates;
  hours: string;
  hoursAm: string;
  telebirrAccount: string;
  cbeAccount: string;
  bankAccounts?: Partial<Record<EthiopianBankId, string>>;
  paymentLogos?: Partial<Record<PaymentMethod, string>>;
  paymentActive?: Partial<Record<PaymentMethod, boolean>>;
  paymentAccounts?: Partial<Record<PaymentMethod, string>>;
  paymentAccountNames?: Partial<Record<PaymentMethod, string>>;
  heroFeaturedProductId?: string;
  heroTrendingIds?: string[];
  heroPairingIds?: string[];
  storefrontAnnouncement?: StorefrontAnnouncementConfig;
  heroPromoCards?: StorefrontPromoCardConfig[];
  storeLocations?: StoreBranchLocation[];
  deliveryPricing?: BranchDeliveryPricing;
  monthlyTargetEtb?: number;
  tagline?: string;
  taglineAm?: string;
  featuredCategory?: string;
};

export type StorefrontAnnouncementConfig = {
  enabled: boolean;
  textEn: string;
  textAm: string;
  mobileTextEn: string;
  mobileTextAm: string;
  promoCode: string;
  startDate?: string;
  endDate?: string;
  hideDemoProducts?: boolean;
};

export type StorefrontPromoCardId = 'sale' | 'free-delivery' | 'promo-code';

export type StorefrontPromoCardConfig = {
  id: StorefrontPromoCardId;
  enabled: boolean;
  titleEn: string;
  titleAm: string;
  subtitleEn: string;
  subtitleAm: string;
  promoCode?: string;
  startDate?: string;
  endDate?: string;
};

export const DEFAULT_LOW_STOCK_LIMIT = 2;

export const DEFAULT_STOREFRONT_ANNOUNCEMENT: StorefrontAnnouncementConfig = {
  enabled: true,
  textEn: 'Free Addis Ababa delivery on orders ETB 5,000+ · Use code BELIKA10 for 10% off',
  textAm: 'ከ5,000 ብር በላይ ነጻ የአዲስ አበባ ማድረስ · በBELIKA10 10% ቅናሽ ያግኙ',
  mobileTextEn: 'Free Addis delivery 5,000+ · 10% off',
  mobileTextAm: 'ከ5,000 ብር ነጻ ማድረስ · 10% ቅናሽ',
  promoCode: 'BELIKA10',
  startDate: '',
  endDate: '',
  hideDemoProducts: false,
};

export const DEFAULT_HERO_PROMO_CARDS: StorefrontPromoCardConfig[] = [
  {
    id: 'sale',
    enabled: true,
    titleEn: 'Sale',
    titleAm: 'ቅናሽ',
    subtitleEn: 'Seasonal offers',
    subtitleAm: 'የወቅቱ ቅናሾች',
    startDate: '',
    endDate: '',
  },
  {
    id: 'free-delivery',
    enabled: true,
    titleEn: 'Free delivery',
    titleAm: 'ነጻ ማድረስ',
    subtitleEn: 'Over ETB 5,000',
    subtitleAm: 'ከ5,000 ብር በላይ',
    startDate: '',
    endDate: '',
  },
  {
    id: 'promo-code',
    enabled: true,
    titleEn: 'BELIKA10',
    titleAm: 'BELIKA10',
    subtitleEn: '10% off first order',
    subtitleAm: 'ለመጀመሪያ 10% ቅናሽ',
    promoCode: 'BELIKA10',
    startDate: '',
    endDate: '',
  },
];

const ISO_DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function sanitizeScheduleDate(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return '';
  if (!ISO_DATE_ONLY_RE.test(raw)) return '';
  const parsed = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw) return '';
  return raw;
}

export function isWithinScheduleWindow(
  startDate?: string,
  endDate?: string,
  now: Date = new Date(),
): boolean {
  const start = sanitizeScheduleDate(startDate);
  const end = sanitizeScheduleDate(endDate);
  if (!start && !end) return true;
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const today = `${year}-${month}-${day}`;
  if (start && today < start) return false;
  if (end && today > end) return false;
  return true;
}

export function normalizeStorefrontAnnouncement(
  raw: unknown,
): StorefrontAnnouncementConfig {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const textEn =
    typeof src.textEn === 'string' && src.textEn.trim()
      ? src.textEn.trim().slice(0, 180)
      : DEFAULT_STOREFRONT_ANNOUNCEMENT.textEn;
  const textAm =
    typeof src.textAm === 'string' && src.textAm.trim()
      ? src.textAm.trim().slice(0, 180)
      : DEFAULT_STOREFRONT_ANNOUNCEMENT.textAm;
  const mobileTextEn =
    typeof src.mobileTextEn === 'string' && src.mobileTextEn.trim()
      ? src.mobileTextEn.trim().slice(0, 100)
      : DEFAULT_STOREFRONT_ANNOUNCEMENT.mobileTextEn;
  const mobileTextAm =
    typeof src.mobileTextAm === 'string' && src.mobileTextAm.trim()
      ? src.mobileTextAm.trim().slice(0, 100)
      : DEFAULT_STOREFRONT_ANNOUNCEMENT.mobileTextAm;
  const promoCode =
    typeof src.promoCode === 'string'
      ? src.promoCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24)
      : DEFAULT_STOREFRONT_ANNOUNCEMENT.promoCode;
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : true,
    textEn,
    textAm,
    mobileTextEn,
    mobileTextAm,
    promoCode,
    startDate: sanitizeScheduleDate(src.startDate),
    endDate: sanitizeScheduleDate(src.endDate),
    hideDemoProducts: src.hideDemoProducts === true,
  };
}

export function normalizeHeroPromoCards(raw: unknown): StorefrontPromoCardConfig[] {
  const list = Array.isArray(raw) ? raw : [];
  const byId = new Map<string, Record<string, unknown>>();
  for (const item of list) {
    if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      if (typeof rec.id === 'string') byId.set(rec.id, rec);
    }
  }
  return DEFAULT_HERO_PROMO_CARDS.map((def) => {
    const src = byId.get(def.id);
    if (!src) return { ...def };
    const titleEn =
      typeof src.titleEn === 'string' && src.titleEn.trim()
        ? src.titleEn.trim().slice(0, 48)
        : def.titleEn;
    const titleAm =
      typeof src.titleAm === 'string' && src.titleAm.trim()
        ? src.titleAm.trim().slice(0, 48)
        : def.titleAm;
    const subtitleEn =
      typeof src.subtitleEn === 'string' && src.subtitleEn.trim()
        ? src.subtitleEn.trim().slice(0, 80)
        : def.subtitleEn;
    const subtitleAm =
      typeof src.subtitleAm === 'string' && src.subtitleAm.trim()
        ? src.subtitleAm.trim().slice(0, 80)
        : def.subtitleAm;
    const promoCode =
      def.id === 'promo-code'
        ? typeof src.promoCode === 'string' && src.promoCode.trim()
          ? src.promoCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24)
          : def.promoCode
        : undefined;
    return {
      id: def.id,
      enabled: typeof src.enabled === 'boolean' ? src.enabled : true,
      titleEn,
      titleAm,
      subtitleEn,
      subtitleAm,
      ...(promoCode ? { promoCode } : {}),
      startDate: sanitizeScheduleDate(src.startDate),
      endDate: sanitizeScheduleDate(src.endDate),
    };
  });
}

export type BranchDeliveryPricing = {
  flatRate: number;
  freeThreshold: number;
  areaRates: Record<string, number>;
};

const PLACEHOLDER_BRANCH_RE =
  /^\s*(?:\[.*?\]|<.*?>|n\/a|na|none|null|undefined|tbd|insert\s+your.*|shop\s*no\.?\s*#|shop\s*#)\s*$/i;

export function sanitizeRealBranchField(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return '';
  if (PLACEHOLDER_BRANCH_RE.test(raw)) return '';
  const withoutBrackets = raw.replace(/\[[^\]]*\]/g, '').replace(/<[^>]*>/g, '').trim();
  const cleaned = withoutBrackets
    .replace(/\bShop\s*No\.?\s*(?=($|[·,|/\-]))/gi, '')
    .replace(/^[·,|\-/\s]+|[·,|\-/\s]+$/g, '')
    .replace(/\s*[·]\s*[·]+\s*/g, ' · ')
    .trim();
  if (!cleaned || PLACEHOLDER_BRANCH_RE.test(cleaned)) return '';
  return cleaned;
}

export function formatShopNumberLabel(rawShopNumber: unknown): string {
  const clean = sanitizeRealBranchField(rawShopNumber);
  if (!clean) return '';
  if (/^(?:shop|suite|unit|room|#)/i.test(clean)) return clean;
  return `Shop No. ${clean}`;
}

export function deriveLegacyBranchLocation(branch: BranchInfo, fallbackId = 'megenagna'): StoreBranchLocation {
  const rawAddress = sanitizeRealBranchField(branch.address);
  const rawLandmark = sanitizeRealBranchField(branch.landmark);
  const isDefaultMegenagna =
    !rawAddress ||
    rawAddress === 'Megenagna · Genet Commercial Center, 2nd Floor' ||
    rawAddress === 'Megenagna · Genet Commercial Ctr, 2F' ||
    rawAddress === 'Genet Commercial Ctr, 2F';

  const buildingFloor = isDefaultMegenagna ? 'Genet Commercial Ctr, 2F' : rawAddress;
  const isDefaultArea =
    !rawLandmark ||
    rawLandmark.startsWith('Megenagna Square') ||
    rawLandmark === 'Megenagna · Addis Ababa, Ethiopia';
  const cityArea = isDefaultArea ? 'Addis Ababa' : rawLandmark;

  const inferredName = isDefaultMegenagna
    ? 'Megenagna Branch'
    : sanitizeRealBranchField(branch.title) || 'Main Branch';

  return {
    id: fallbackId,
    name: inferredName,
    nameAm: isDefaultMegenagna ? 'መገናኛ ቅርንጫፍ' : sanitizeRealBranchField(branch.titleAm) || undefined,
    buildingFloor,
    shopNumber: '',
    cityArea,
    mapsUrl: sanitizeRealBranchField(branch.mapsUrl),
    phone: sanitizeRealBranchField(branch.salesPhone),
    coords: branch.coords,
  };
}

export function normalizeStoreLocations(
  rawList: unknown,
  fallbackBranch?: BranchInfo,
): StoreBranchLocation[] {
  if (Array.isArray(rawList)) {
    const seenIds = new Set<string>();
    return rawList
      .slice(0, 12)
      .map((item, idx) => {
        const src = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const baseId =
          sanitizeRealBranchField(src.id)
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, '-')
            .replace(/-+/g, '-')
            .replace(/^-|-$/g, '') || `branch-${idx + 1}`;
        let uniqueId = baseId;
        let suffix = 2;
        while (seenIds.has(uniqueId)) {
          uniqueId = `${baseId}-${suffix++}`;
        }
        seenIds.add(uniqueId);

        const rawCoords = src.coords as Record<string, unknown> | undefined;
        const coords =
          rawCoords &&
          Number.isFinite(Number(rawCoords.lat)) &&
          Number.isFinite(Number(rawCoords.lng))
            ? { lat: Number(rawCoords.lat), lng: Number(rawCoords.lng) }
            : undefined;

        const nameAm = sanitizeRealBranchField(src.nameAm);
        const rawDepartments = Array.isArray(src.departments)
          ? Array.from(
              new Set(
                src.departments.filter(
                  (d): d is BranchDepartment => d === 'Women' || d === 'Men' || d === 'Kids',
                ),
              ),
            )
          : undefined;
        const departments =
          rawDepartments && rawDepartments.length > 0 && rawDepartments.length < 3
            ? rawDepartments
            : undefined;
        return {
          id: uniqueId,
          name: sanitizeRealBranchField(src.name),
          ...(nameAm ? { nameAm } : {}),
          buildingFloor: sanitizeRealBranchField(src.buildingFloor),
          shopNumber: sanitizeRealBranchField(src.shopNumber),
          cityArea: sanitizeRealBranchField(src.cityArea),
          mapsUrl: sanitizeRealBranchField(src.mapsUrl),
          phone: sanitizeRealBranchField(src.phone),
          ...(coords ? { coords } : {}),
          ...(departments ? { departments } : {}),
        };
      })
      .filter((loc) =>
        Boolean(loc.name || loc.buildingFloor || loc.shopNumber || loc.cityArea || loc.mapsUrl || loc.phone),
      );
  }

  return fallbackBranch ? [deriveLegacyBranchLocation(fallbackBranch)] : [];
}

export function resolveFooterStoreBranches(
  branches: Record<BranchDepartment, BranchInfo>,
  activeBranchInfo: BranchInfo,
): StoreBranchLocation[] {
  if (Array.isArray(activeBranchInfo.storeLocations)) {
    return normalizeStoreLocations(activeBranchInfo.storeLocations, activeBranchInfo);
  }
  if (Array.isArray(branches.Women?.storeLocations)) {
    return normalizeStoreLocations(branches.Women.storeLocations, activeBranchInfo);
  }
  const seen = new Set<string>();
  const collected: StoreBranchLocation[] = [];
  for (const dep of ['Women', 'Men', 'Kids'] as const) {
    const derived = deriveLegacyBranchLocation(branches[dep], dep.toLowerCase());
    const key = `${derived.name}|${derived.buildingFloor}|${derived.cityArea}|${derived.mapsUrl}`;
    if (!seen.has(key)) {
      seen.add(key);
      collected.push(derived);
    }
  }
  return collected;
}

export function branchServesDepartment(
  loc: StoreBranchLocation,
  department: 'All' | BranchDepartment,
): boolean {
  if (department === 'All') return true;
  if (!loc.departments || loc.departments.length === 0) return true;
  return loc.departments.includes(department);
}

const GOOGLE_PLUS_CODE_PREFIX_RE =
  /^[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,}(?:[\s,]|$)/i;

export function isGooglePlusCodeAddress(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return GOOGLE_PLUS_CODE_PREFIX_RE.test(trimmed);
}

export function formatFooterBranchLines(loc: StoreBranchLocation, language: Language) {
  const nameEn = sanitizeRealBranchField(loc.name);
  const nameAm = sanitizeRealBranchField(loc.nameAm);
  const branchName = language === 'am' ? nameAm || nameEn : nameEn;
  const rawBuilding = sanitizeRealBranchField(loc.buildingFloor);
  const buildingLine = isGooglePlusCodeAddress(rawBuilding) ? '' : rawBuilding;
  const shopLabel = formatShopNumberLabel(loc.shopNumber);
  const cityArea = sanitizeRealBranchField(loc.cityArea);
  const secondaryLine = [shopLabel, cityArea].filter(Boolean).join(' · ');
  const rawMaps = sanitizeRealBranchField(loc.mapsUrl);
  const mapsUrl = /^https?:\/\//i.test(rawMaps) ? rawMaps : '';
  const phone = sanitizeRealBranchField(loc.phone);
  return {
    branchName,
    buildingLine,
    secondaryLine,
    mapsUrl,
    phone,
  };
}

export function createDefaultBankAccounts(): Record<EthiopianBankId, string> {
  return {
    cbe: '',
    boa: '150114877',
    apollo: '',
    awash: '',
    dashen: '',
  };
}

export function sanitizeBankAccountsMap(
  raw: unknown,
  legacyCbeAccount?: string,
): Record<EthiopianBankId, string> {
  const clean = createDefaultBankAccounts();
  if (raw && typeof raw === 'object') {
    const src = raw as Record<string, unknown>;
    for (const bank of ETHIOPIAN_BANKS) {
      const v = src[bank.id];
      if (typeof v === 'string') {
        clean[bank.id] = v;
      }
    }
  }
  if (!clean.cbe && typeof legacyCbeAccount === 'string' && legacyCbeAccount.trim()) {
    clean.cbe = legacyCbeAccount.trim();
  }
  return clean;
}

export function sanitizePaymentLogosMap(raw: unknown): Partial<Record<PaymentMethod, string>> {
  const clean: Partial<Record<PaymentMethod, string>> = {};
  if (!raw || typeof raw !== 'object') return clean;
  const src = raw as Record<string, unknown>;
  for (const entry of PAYMENT_CATALOG) {
    const v = src[entry.id];
    if (typeof v === 'string' && v.trim()) {
      clean[entry.id] = v.trim();
    }
  }
  return clean;
}

export function paymentMethodRequiresAccount(method: PaymentMethod): boolean {
  return method !== 'cod';
}

export function sanitizePaymentAccountsMap(
  raw: unknown,
): Partial<Record<PaymentMethod, string>> {
  const clean: Partial<Record<PaymentMethod, string>> = {};
  if (!raw || typeof raw !== 'object') return clean;
  const src = raw as Record<string, unknown>;
  for (const entry of PAYMENT_CATALOG) {
    const v = src[entry.id];
    if (typeof v === 'string') {
      clean[entry.id] = v.trim().slice(0, 60);
    }
  }
  return clean;
}

export function sanitizePaymentAccountNamesMap(
  raw: unknown,
): Partial<Record<PaymentMethod, string>> {
  const clean: Partial<Record<PaymentMethod, string>> = {};
  if (!raw || typeof raw !== 'object') return clean;
  const src = raw as Record<string, unknown>;
  for (const entry of PAYMENT_CATALOG) {
    const v = src[entry.id];
    if (typeof v === 'string') {
      clean[entry.id] = v.trim().slice(0, 100);
    }
  }
  return clean;
}

export function getPaymentAccountNumber(branch: Partial<BranchInfo>, method: PaymentMethod): string {
  const custom = branch.paymentAccounts?.[method];
  if (custom !== undefined) return custom.trim();
  if (method === 'telebirr') return (branch.telebirrAccount ?? '').trim();
  if (method === 'cbe') return ((branch.bankAccounts?.cbe ?? '') || (branch.cbeAccount ?? '')).trim();
  if (branch.bankAccounts?.[method as EthiopianBankId]) return (branch.bankAccounts[method as EthiopianBankId] ?? '').trim();
  return '';
}

export function getPaymentAccountName(branch: Partial<BranchInfo>, method: PaymentMethod): string {
  return (branch.paymentAccountNames?.[method] ?? '').trim() || 'Belika Online Store PLC';
}

export function sanitizePaymentActiveMap(
  branch: Partial<BranchInfo>,
  rawActive?: unknown,
): Partial<Record<PaymentMethod, boolean>> {
  const src =
    rawActive && typeof rawActive === 'object'
      ? (rawActive as Record<string, unknown>)
      : branch.paymentActive && typeof branch.paymentActive === 'object'
        ? (branch.paymentActive as Record<string, unknown>)
        : {};
  const clean: Partial<Record<PaymentMethod, boolean>> = {};
  for (const entry of PAYMENT_CATALOG) {
    const id = entry.id;
    const account = getPaymentAccountNumber(branch, id);
    if (paymentMethodRequiresAccount(id) && !account) {
      clean[id] = false;
    } else if (typeof src[id] === 'boolean') {
      clean[id] = src[id] as boolean;
    } else {
      clean[id] = id === 'cod' || Boolean(account);
    }
  }
  return clean;
}

export function isPaymentMethodActive(branch: BranchInfo, method: PaymentMethod): boolean {
  if (paymentMethodRequiresAccount(method) && !getPaymentAccountNumber(branch, method)) {
    return false;
  }
  const activeMap = branch.paymentActive;
  if (activeMap && activeMap[method] !== undefined) {
    return Boolean(activeMap[method]);
  }
  return true;
}

export function getActivePaymentMethods(
  branch: BranchInfo,
  language: Language,
  _chapaConfigured = true,
): Array<{ id: PaymentMethod; shortLabel: string; label: string; account: string; accountName: string }> {
  const methods: Array<{ id: PaymentMethod; shortLabel: string; label: string; account: string; accountName: string }> = [];
  for (const entry of PAYMENT_CATALOG) {
    const id = entry.id;
    const account = getPaymentAccountNumber(branch, id);
    const active = isPaymentMethodActive(branch, id);
    const accountName = getPaymentAccountName(branch, id);

    if (!active) continue;
    if (paymentMethodRequiresAccount(id) && !account) {
      continue;
    }

    if (id === 'cod') {
      methods.push({
        id: 'cod',
        shortLabel: entry.shortName,
        label: COPY[language].payCod,
        account: '',
        accountName: '',
      });
    } else if (id === 'chapa') {
      methods.push({
        id: 'chapa',
        shortLabel: entry.shortName,
        label: language === 'en' ? 'Chapa (Telebirr / CBE / Cards)' : 'ቻፓ (ቴሌብር / ባንክ)',
        account,
        accountName,
      });
    } else {
      methods.push({
        id,
        shortLabel: entry.shortName,
        label: language === 'en' ? entry.name : entry.nameAm,
        account,
        accountName,
      });
    }
  }
  return methods;
}

export function formatPaymentMethodLabel(
  method: string | undefined,
  language: Language = 'en',
): string {
  if (!method || method === 'cod') return COPY[language].payCod;
  if (method === 'chapa') return language === 'en' ? 'Chapa Online Checkout' : 'ቻፓ ኦንላይን ክፍያ';
  if (method === 'telebirr') return COPY[language].payTelebirr;
  const entry = getPaymentMethodEntry(method);
  if (entry) return language === 'en' ? entry.name : entry.nameAm;
  return method.toUpperCase();
}

export type StaffDepartment = 'Operations' | 'Support' | 'Inventory' | 'Finance' | 'Marketing';

export const STAFF_DEPARTMENTS: StaffDepartment[] = [
  'Operations',
  'Support',
  'Inventory',
  'Finance',
  'Marketing',
];

export type StaffPermissionKey =
  | 'approve_products'
  | 'verify_payments'
  | 'manage_orders'
  | 'adjust_stock'
  | 'manage_promos'
  | 'reply_support'
  | 'manage_staff';

export type StaffPermissionMatrix = Record<StaffPermissionKey, boolean>;

export const DEFAULT_DEPARTMENT_PERMISSIONS: Record<StaffDepartment, StaffPermissionMatrix> = {
  Operations: {
    approve_products: true,
    verify_payments: false,
    manage_orders: true,
    adjust_stock: true,
    manage_promos: false,
    reply_support: true,
    manage_staff: false,
  },
  Support: {
    approve_products: false,
    verify_payments: false,
    manage_orders: true,
    adjust_stock: false,
    manage_promos: false,
    reply_support: true,
    manage_staff: false,
  },
  Inventory: {
    approve_products: true,
    verify_payments: false,
    manage_orders: false,
    adjust_stock: true,
    manage_promos: false,
    reply_support: false,
    manage_staff: false,
  },
  Finance: {
    approve_products: false,
    verify_payments: true,
    manage_orders: true,
    adjust_stock: false,
    manage_promos: true,
    reply_support: false,
    manage_staff: false,
  },
  Marketing: {
    approve_products: false,
    verify_payments: false,
    manage_orders: false,
    adjust_stock: false,
    manage_promos: true,
    reply_support: true,
    manage_staff: false,
  },
};

export type StaffRolePresetKey = 'cashier' | 'inventory' | 'support';

export const STAFF_ROLE_PRESETS: Array<{
  key: StaffRolePresetKey;
  label: string;
  description: string;
  defaultDepartment: StaffDepartment;
  defaultJobTitle: string;
  permissions: StaffPermissionMatrix;
}> = [
  {
    key: 'cashier',
    label: 'Cashier',
    description: 'Orders, POS sales & transfer verification',
    defaultDepartment: 'Finance',
    defaultJobTitle: 'Cashier',
    permissions: {
      approve_products: false,
      verify_payments: true,
      manage_orders: true,
      adjust_stock: false,
      manage_promos: false,
      reply_support: false,
      manage_staff: false,
    },
  },
  {
    key: 'inventory',
    label: 'Inventory',
    description: 'Catalog products, categories & stock counts',
    defaultDepartment: 'Inventory',
    defaultJobTitle: 'Inventory Specialist',
    permissions: {
      approve_products: true,
      verify_payments: false,
      manage_orders: false,
      adjust_stock: true,
      manage_promos: false,
      reply_support: false,
      manage_staff: false,
    },
  },
  {
    key: 'support',
    label: 'Support',
    description: 'Customer messages, waitlist & order help',
    defaultDepartment: 'Support',
    defaultJobTitle: 'Support Specialist',
    permissions: {
      approve_products: false,
      verify_payments: false,
      manage_orders: true,
      adjust_stock: false,
      manage_promos: false,
      reply_support: true,
      manage_staff: false,
    },
  },
];

export type WorkspaceTaskStatus = 'todo' | 'in_progress' | 'urgent' | 'completed';
export type WorkspaceTaskPriority = 'low' | 'medium' | 'high' | 'urgent';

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
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceActivityItem = {
  id: string;
  actorId?: string;
  actorName: string;
  actorRole?: string;
  department: StaffDepartment;
  action: string;
  detail?: string;
  targetId?: string;
  createdAt: string;
};

export type UserPreferences = {
  language?: Language;
  orderAlerts?: boolean;
  promoAlerts?: boolean;
  restockAlerts?: boolean;
};

export type ActiveSessionInfo = {
  id: string;
  deviceLabel: string;
  createdAt: string;
  lastSeenAt?: string;
  expiresAt: number;
  isCurrent: boolean;
};

export type AuthUser = {
  id: string;
  name: string;
  identifier: string;
  username?: string;
  phone?: string;
  email?: string;
  role: UserRole;
  assignedBranch: Department;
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
  createdAt: string;
};

export type SupportMessage = {
  id: string;
  orderId?: string;
  customerName: string;
  contact: string;
  telegramChatId?: string;
  telegramUsername?: string;
  telegramMessageId?: number;
  department?: Department;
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

export type AppNotification = {
  id: string;
  userId?: string;
  contact?: string;
  title: string;
  titleAm: string;
  body: string;
  bodyAm: string;
  kind: 'order' | 'support' | 'waitlist' | 'system' | 'approval' | 'sale' | 'stock';
  orderId?: string;
  productId?: string;
  variantId?: string;
  department?: Department;
  targetRole?: 'customer' | 'merchant' | 'owner' | 'staff';
  actionType?: 'order' | 'payment' | 'support' | 'approval' | 'product' | 'sale';
  itemSummary?: {
    productName?: string;
    thumbnail?: string;
    color?: string;
    size?: string;
    quantity?: number;
    price?: number;
  };
  isRead: boolean;
  createdAt: string;
};

export type StoreCategory = {
  id: string;
  name: string;
  nameAm: string;
  department: Department;
  subcategories: string[];
  accentColor: string;
  isCustom?: boolean;
};

export type ProductReview = {
  id: string;
  author: string;
  rating: number;
  fit: 'runs-small' | 'true-to-size' | 'runs-large';
  comment: string;
  verifiedPurchase?: boolean;
  createdAt: string;
};

export type ProductVariant = {
  id: string;
  size: string;
  color: string;
  stock: number;
};

export type ApprovalStatus = 'pending_approval' | 'approved' | 'rejected';

export type Product = {
  id: string;
  department: Exclude<Department, 'All'>;
  category: string;
  subcategory?: string;
  name: string;
  nameAm: string;
  brand?: string;
  price: number;
  compareAtPrice?: number;
  badge?: 'Trending' | 'Flash Drop' | 'New' | 'Handmade' | 'Staple';
  sizes: string;
  sizeGuidance: string;
  sizeGuidanceAm: string;
  fabric?: string;
  pattern?: string;
  description?: string;
  descriptionAm?: string;
  careInstructions?: string;
  soldCount?: number;
  styleTags?: string[];
  colorSwatches?: ColorSwatch[];
  customizable?: boolean;
  measurements?: string;
  rating?: number;
  reviewCount?: number;
  reviews?: ProductReview[];
  tint: string;
  images?: string[];
  thumbnail?: string;
  thumbnails?: string[];
  imageLabels?: string[];
  imageLabelsAm?: string[];
  /** Optional index inside `images` for the all-in-one/group cover photo shown on Hero banners (never counted as a color swatch). */
  bannerImageIndex?: number;
  /** Optional index inside `images` for the best single-color photo shown on Product Cards and catalog shelves. */
  cardImageIndex?: number;
  variants?: ProductVariant[];
  status?: 'draft' | 'published';
  approvalStatus?: ApprovalStatus;
  approvalNote?: string;
  approvedBy?: string;
  approvedAt?: string;
  submittedBy?: string;
  isSample?: boolean;
  isNew?: boolean;
  emoji?: string;
  costPrice?: number;
  branchStock?: Partial<Record<BranchDepartment, number>>;
  createdAt?: string;
  sourceUrl?: string;
  sourceDepartment?: BranchDepartment;
  classification?: 'Women' | 'Men' | 'Kids' | 'Unisex';
  targetDepartments?: BranchDepartment[];
  classificationStatus?: 'ai_suggested' | 'needs_review' | 'staff_confirmed';
  telegramPublishedAt?: string;
  sourceChannel?: string;
  sourceDate?: string;
};

export function isCompositeImageLabel(raw?: string | null): boolean {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return false;
  if (s.includes('/')) return true;
  return /\b(all[\s-]?in[\s-]?one|all\s*colors?|group|lineup|assortment|collection|banner|cover|collage)\b/.test(
    s,
  );
}

/** Picks the best single-color photo index for Product Cards & shelves (falls back past all-in-one group covers). */
export function getProductCardImageIndex(
  product: Pick<Product, 'images' | 'imageLabels' | 'cardImageIndex' | 'bannerImageIndex'> | null | undefined,
): number {
  const images = product?.images ?? [];
  if (images.length === 0) return 0;
  if (
    typeof product?.cardImageIndex === 'number' &&
    Number.isInteger(product.cardImageIndex) &&
    product.cardImageIndex >= 0 &&
    product.cardImageIndex < images.length
  ) {
    return product.cardImageIndex;
  }
  const labels = product?.imageLabels ?? [];
  const bannerIdx =
    typeof product?.bannerImageIndex === 'number' ? product.bannerImageIndex : -1;
  // If index 0 is explicitly the banner or has a composite multi-color label, prefer the first clean single-color photo
  if (bannerIdx === 0 || isCompositeImageLabel(labels[0])) {
    const cleanSingleIdx = images.findIndex(
      (_, i) => i !== bannerIdx && i !== 0 && !isCompositeImageLabel(labels[i]),
    );
    if (cleanSingleIdx >= 0) return cleanSingleIdx;
  }
  return 0;
}

/** Picks the best all-in-one / cover photo index for Hero Banners (prefers explicit bannerImageIndex or composite label). */
export function getProductBannerImageIndex(
  product: Pick<Product, 'images' | 'imageLabels' | 'bannerImageIndex'> | null | undefined,
): number {
  const images = product?.images ?? [];
  if (images.length === 0) return 0;
  if (
    typeof product?.bannerImageIndex === 'number' &&
    Number.isInteger(product.bannerImageIndex) &&
    product.bannerImageIndex >= 0 &&
    product.bannerImageIndex < images.length
  ) {
    return product.bannerImageIndex;
  }
  const labels = product?.imageLabels ?? [];
  const compositeIdx = labels.findIndex((lbl, i) => i < images.length && isCompositeImageLabel(lbl));
  if (compositeIdx >= 0) return compositeIdx;
  return 0;
}

export function getProductThumbnail(
  product: Pick<Product, 'images' | 'thumbnail' | 'thumbnails'> | null | undefined,
  index = 0,
): string | undefined {
  if (!product) return undefined;
  if (index === 0) {
    return product.thumbnails?.[0] || product.thumbnail || product.images?.[0];
  }
  return product.thumbnails?.[index] || product.images?.[index];
}

export function isProductPubliclyApproved(
  product: Pick<Product, 'status' | 'approvalStatus'>,
): boolean {
  return product.status !== 'draft' && (product.approvalStatus ?? 'approved') === 'approved';
}

export const SEED_PRODUCT_IDS: ReadonlySet<string> = new Set([
  'kemis',
  'womens-linen-jumpsuit',
  'comfort-flats',
  'polo',
  'mens-tailored-suit',
  'diplomat-jacket',
  'cotton-tee',
  'cargo',
  'jeans-shirt',
  'kids-sneakers-sample',
  'womens-ribbed-coord',
  'womens-pleated-skirt',
  'kids-tracksuit-set',
  'womens-satin-blouse',
  'womens-tailored-trousers',
  'womens-active-lounge-set',
  'womens-structured-satchel',
  'mens-fleece-hoodie',
  'mens-leather-court-sneakers',
  'mens-canvas-weekender',
  'kids-baby-waffle-romper',
  'kids-girls-tiered-dress',
  'kids-school-backpack',
]);

export function isMockupProduct(productOrId: { id?: string; isSample?: boolean } | string | null | undefined): boolean {
  if (!productOrId) return false;
  if (typeof productOrId === 'object' && productOrId.isSample === true) return true;
  const id = typeof productOrId === 'string' ? productOrId : String(productOrId.id ?? '');
  return SEED_PRODUCT_IDS.has(id);
}

export type CartItem = {
  id: string;
  productId: string;
  variantId: string;
  size: string;
  color: string;
  quantity: number;
  customNote?: string;
};

export type OrderStatus = 'requested' | 'confirmed' | 'out-for-delivery' | 'completed' | 'cancelled';

export type WaitlistEntry = {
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

export type PromoCode = {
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

export function isPromoExpired(
  promo: Pick<PromoCode, 'expiresAt'> | null | undefined,
  nowMs = Date.now(),
): boolean {
  const raw = promo?.expiresAt?.trim();
  if (!raw) return false;
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T23:59:59.999Z` : raw;
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return false;
  return nowMs > parsed;
}

export type CustomerProfile = {
  name: string;
  phone: string;
  email?: string;
  preferredCity?: string;
  preferredSubcity?: string;
  preferredAddress?: string;
  preferredLandmark?: string;
  preferredCoords?: DeliveryCoordinates;
  preferredZone?: string;
  preferredDistanceKm?: number;
  preferredFee?: number;
};

export type PaymentVerificationStatus =
  | 'cod'
  | 'pending_merchant_review'
  | 'gateway_verified'
  | 'merchant_verified'
  | 'rejected';

export type StoreOrder = {
  id: string;
  userId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  fulfillment: 'pickup' | 'delivery';
  deliveryProvider?: DeliveryProvider;
  deliveryCity?: string;
  deliverySubcity?: string;
  paymentMethod?: PaymentMethod;
  paymentReference?: string;
  paymentProofImage?: string;
  paymentStatus?: PaymentVerificationStatus;
  paymentVerifiedAt?: string;
  paymentVerifiedBy?: string;
  promoCode?: string;
  discountAmount?: number;
  deliveryAddress?: string;
  deliveryLandmark?: string;
  deliveryCoords?: DeliveryCoordinates;
  deliveryZone?: string;
  deliveryDistanceKm?: number;
  estimatedDeliveryFee?: number;
  items: CartItem[];
  subtotal: number;
  total: number;
  status: OrderStatus;
  deliveryRiderName?: string;
  deliveryRiderPhone?: string;
  deliveryPinRequired?: boolean;
  deliveryPin?: string;
  deliveryPinVerifiedAt?: string;
  deliveryPinVerifiedBy?: string;
  cancellationReason?: string;
  note?: string;
  createdAt: string;
  statusUpdatedAt?: string;
};

export type ReturnRequestType = 'return' | 'exchange';
export type ReturnRequestStatus = 'requested' | 'approved' | 'rejected' | 'completed';

export type ReturnRequestItem = {
  productId: string;
  variantId: string;
  productName: string;
  size: string;
  color: string;
  quantity: number;
  unitPrice: number;
  requestedSize?: string;
  requestedColor?: string;
};

export type ReturnRequest = {
  id: string;
  orderId: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  department: Department;
  type: ReturnRequestType;
  reason: string;
  note?: string;
  proofImage?: string;
  items: ReturnRequestItem[];
  refundAmount: number;
  status: ReturnRequestStatus;
  resolutionNote?: string;
  restocked?: boolean;
  restockedAt?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type StockMovement = {
  id: string;
  productId: string;
  variantId: string;
  kind: 'restock' | 'sale' | 'order' | 'return';
  quantity: number;
  previousStock?: number;
  newStock?: number;
  reason?: string;
  staffLabel?: string;
  createdAt: string;
};

export type ShopSale = {
  id: string;
  productId: string;
  productName: string;
  variantId: string;
  size: string;
  color: string;
  department: BranchDepartment;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  customerNote?: string;
  staffId?: string;
  staffName: string;
  createdAt: string;
  voided?: boolean;
  voidedAt?: string;
  voidedBy?: string;
  voidReason?: string;
  clientSaleId?: string;
  conflictFlagged?: boolean;
};

export type AiSourceInfo = {
  id: string;
  label: string;
  switchedFrom?: string[];
};

export type AiOnlineMatch = {
  title: string;
  uri: string;
  source?: 'SHEIN' | 'Shopify' | 'Web';
  brand?: string;
  priceText?: string;
  snippet?: string;
};

export type AiCreatedCategory = {
  name: string;
  nameAm: string;
  department: Exclude<Department, 'All'>;
  subcategory?: string;
  isNewCategory: boolean;
};

export type AiProductGroup = {
  photoIndices: number[];
  box2d?: [number, number, number, number];
  name: string;
  nameAm: string;
  brand: string;
  department: Exclude<Department, 'All'>;
  category: string;
  categoryAm?: string;
  subcategory: string;
  subcategoryAm?: string;
  colors: Array<{ name: string; nameAm: string; hex: string }>;
  perImageColors: string[];
  allInOnePhotoIndex?: number;
  bestCardPhotoIndex?: number;
  pattern: string;
  fabric: string;
  recommendedSizes: string[];
  sizeGuidance: string;
  sizeGuidanceAm: string;
  styleTags: string[];
  customizable: boolean;
  description: string;
  descriptionAm?: string;
};

export type AiGarmentAnalysis = {
  name: string;
  nameAm: string;
  brand: string;
  department: Exclude<Department, 'All'>;
  category: string;
  categoryAm?: string;
  subcategory: string;
  subcategoryAm?: string;
  colors: Array<{ name: string; nameAm: string; hex: string }>;
  perImageColors?: string[];
  allInOnePhotoIndex?: number;
  bestCardPhotoIndex?: number;
  pattern: string;
  fabric: string;
  suggestedPriceEtb: number;
  recommendedSizes: string[];
  sizeGuidance: string;
  sizeGuidanceAm: string;
  styleTags: string[];
  customizable: boolean;
  description: string;
  descriptionAm?: string;
  productGroups?: AiProductGroup[];
  aiSource?: AiSourceInfo;
  onlineMatches?: AiOnlineMatch[];
  webComparisonSummary?: string;
  webComparisonSummaryAm?: string;
  webDetectedBrand?: string;
  createdCategories?: AiCreatedCategory[];
  categories?: StoreCategory[];
};

export type AiVisualSearchResult = {
  detectedItem: string;
  detectedItemAm: string;
  department: Department;
  category: string;
  colors: Array<{ name: string; nameAm: string; hex: string }>;
  styleKeywords: string[];
  matches: Array<{
    id: string;
    score: number;
    reason: string;
    reasonAm: string;
  }>;
  aiSource?: AiSourceInfo;
  filtersApplied?: {
    department: string;
    maxPrice: number | null;
    candidatesSearched: number;
  };
};

export const FREE_DELIVERY_THRESHOLD = 5000;
export const DEFAULT_ADDIS_DELIVERY_FEE = 220;
export const DEFAULT_REGIONAL_DELIVERY_FEE = 380;

export const BELIKA_SHOP_COORDS: DeliveryCoordinates = {
  lat: 9.0205,
  lng: 38.8022, // Megenagna · Genet Commercial Center, Addis Ababa
};

export function computeDistanceKm(c1: DeliveryCoordinates, c2: DeliveryCoordinates): number {
  const R = 6371;
  const dLat = ((c2.lat - c1.lat) * Math.PI) / 180;
  const dLng = ((c2.lng - c1.lng) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((c1.lat * Math.PI) / 180) *
      Math.cos((c2.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function estimateAddisDeliveryFee(distanceKm: number): number {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return DEFAULT_ADDIS_DELIVERY_FEE;
  if (distanceKm <= 3) return 140;
  if (distanceKm <= 7) return 180;
  if (distanceKm <= 12) return 220;
  return 280;
}

export const ADDIS_SUBCITIES: Array<{
  id: string;
  label: string;
  labelAm: string;
  en: string;
  am: string;
  feeEtb: number;
  coords: DeliveryCoordinates;
}> = [
  { id: 'bole', label: 'Bole Subcity', labelAm: 'ቦሌ ክፍለ ከተማ', en: 'Bole Subcity', am: 'ቦሌ ክፍለ ከተማ', feeEtb: 140, coords: { lat: 8.9974, lng: 38.7868 } },
  { id: 'kirkos', label: 'Kirkos Subcity', labelAm: 'ቂርቆስ ክፍለ ከተማ', en: 'Kirkos Subcity', am: 'ቂርቆስ ክፍለ ከተማ', feeEtb: 150, coords: { lat: 9.0102, lng: 38.7612 } },
  { id: 'yeka', label: 'Yeka Subcity', labelAm: 'የካ ክፍለ ከተማ', en: 'Yeka Subcity', am: 'የካ ክፍለ ከተማ', feeEtb: 180, coords: { lat: 9.0321, lng: 38.7901 } },
  { id: 'arada', label: 'Arada Subcity', labelAm: 'አራዳ ክፍለ ከተማ', en: 'Arada Subcity', am: 'አራዳ ክፍለ ከተማ', feeEtb: 180, coords: { lat: 9.0301, lng: 38.7521 } },
  { id: 'lideta', label: 'Lideta Subcity', labelAm: 'ልደታ ክፍለ ከተማ', en: 'Lideta Subcity', am: 'ልደታ ክፍለ ከተማ', feeEtb: 180, coords: { lat: 9.0081, lng: 38.7392 } },
  { id: 'addis-ketema', label: 'Addis Ketema Subcity', labelAm: 'አዲስ ከተማ ክፍለ ከተማ', en: 'Addis Ketema Subcity', am: 'አዲስ ከተማ ክፍለ ከተማ', feeEtb: 200, coords: { lat: 9.0274, lng: 38.7365 } },
  { id: 'nifas-silk', label: 'Nifas Silk-Lafto', labelAm: 'ንፋስ ስልክ ላፍቶ', en: 'Nifas Silk-Lafto', am: 'ንፋስ ስልክ ላፍቶ', feeEtb: 220, coords: { lat: 8.9754, lng: 38.7281 } },
  { id: 'kolfe', label: 'Kolfe Keranio', labelAm: 'ኮልፌ ቀራኒዮ', en: 'Kolfe Keranio', am: 'ኮልፌ ቀራኒዮ', feeEtb: 240, coords: { lat: 9.0154, lng: 38.7052 } },
  { id: 'gulele', label: 'Gulele Subcity', labelAm: 'ጉለሌ ክፍለ ከተማ', en: 'Gulele Subcity', am: 'ጉለሌ ክፍለ ከተማ', feeEtb: 240, coords: { lat: 9.0554, lng: 38.7382 } },
  { id: 'lemi-kura', label: 'Lemi Kura Subcity', labelAm: 'ለሚ ኩራ ክፍለ ከተማ', en: 'Lemi Kura Subcity', am: 'ለሚ ኩራ ክፍለ ከተማ', feeEtb: 240, coords: { lat: 9.0254, lng: 38.8521 } },
  { id: 'akaky', label: 'Akaky Kaliti', labelAm: 'አቃቂ ቃሊቲ', en: 'Akaky Kaliti', am: 'አቃቂ ቃሊቲ', feeEtb: 280, coords: { lat: 8.8754, lng: 38.7852 } },
];

export const ETHIOPIA_REGIONAL_CITIES: Array<{
  id: string;
  label: string;
  labelAm: string;
  en: string;
  am: string;
  feeEtb: number;
}> = [
  { id: 'adama', label: 'Adama / Nazret', labelAm: 'አዳማ / ናዝሬት', en: 'Adama / Nazret', am: 'አዳማ / ናዝሬት', feeEtb: 380 },
  { id: 'bishoftu', label: 'Bishoftu / Debre Zeit', labelAm: 'ቢሾፍቱ / ደብረ ዘይት', en: 'Bishoftu / Debre Zeit', am: 'ቢሾፍቱ / ደብረ ዘይት', feeEtb: 320 },
  { id: 'hawassa', label: 'Hawassa', labelAm: 'ሐዋሳ', en: 'Hawassa', am: 'ሐዋሳ', feeEtb: 450 },
  { id: 'bahir-dar', label: 'Bahir Dar', labelAm: 'ባሕር ዳር', en: 'Bahir Dar', am: 'ባሕር ዳር', feeEtb: 480 },
  { id: 'dire-dawa', label: 'Dire Dawa', labelAm: 'ድሬዳዋ', en: 'Dire Dawa', am: 'ድሬዳዋ', feeEtb: 480 },
  { id: 'mekelle', label: 'Mekelle', labelAm: 'መቀሌ', en: 'Mekelle', am: 'መቀሌ', feeEtb: 520 },
  { id: 'gondar', label: 'Gondar', labelAm: 'ጎንደር', en: 'Gondar', am: 'ጎንደር', feeEtb: 520 },
  { id: 'jimma', label: 'Jimma', labelAm: 'ጅማ', en: 'Jimma', am: 'ጅማ', feeEtb: 450 },
  { id: 'dessie', label: 'Dessie', labelAm: 'ደሴ', en: 'Dessie', am: 'ደሴ', feeEtb: 450 },
  { id: 'shashamane', label: 'Shashamane', labelAm: 'ሻሸመኔ', en: 'Shashamane', am: 'ሻሸመኔ', feeEtb: 420 },
  { id: 'harar', label: 'Harar', labelAm: 'ሐረር', en: 'Harar', am: 'ሐረር', feeEtb: 490 },
  { id: 'arba-minch', label: 'Arba Minch', labelAm: 'አርባ ምንጭ', en: 'Arba Minch', am: 'አርባ ምንጭ', feeEtb: 490 },
  { id: 'other-city', label: 'Other Ethiopian City', labelAm: 'ሌላ ከተማ', en: 'Other Ethiopian City', am: 'ሌላ ከተማ', feeEtb: 450 },
];

export function calculateDeliveryFeeDetail(params: {
  fulfillment: 'pickup' | 'delivery';
  deliveryCity?: string;
  deliverySubcity?: string;
  deliveryAddress?: string;
  deliveryDistanceKm?: number;
  discountedSubtotal: number;
  branch?: BranchInfo;
}): { fee: number; isExact: boolean } {
  if (params.fulfillment === 'pickup') return { fee: 0, isExact: true };
  const city = (params.deliveryCity || 'Addis Ababa').trim();
  const isAddis = !city || city.toLowerCase() === 'addis ababa';

  const pricing = params.branch?.deliveryPricing;
  const freeThreshold = pricing?.freeThreshold ?? FREE_DELIVERY_THRESHOLD;
  if (params.discountedSubtotal >= freeThreshold) {
    return { fee: 0, isExact: true };
  }

  if (isAddis) {
    const query = `${params.deliveryAddress || ''} ${params.deliverySubcity || ''}`.trim().toLowerCase();
    const areaRates = pricing?.areaRates ?? {
      'jemo': 150,
      'moon star': 150,
      'bole': 120,
      'cmc': 180,
      'ayat': 180,
      'kazanchis': 100,
      'sarbet': 120,
      'piassa': 100,
    };

    const sortedAreaRates = Object.entries(areaRates).sort(
      ([a], [b]) => b.length - a.length,
    );
    for (const [area, rate] of sortedAreaRates) {
      if (query && query.includes(area.toLowerCase().trim())) {
        return { fee: rate, isExact: true };
      }
    }

    if (pricing?.flatRate !== undefined && pricing.flatRate >= 0) {
      return { fee: pricing.flatRate, isExact: true };
    }

    const rawSub = (params.deliverySubcity || '').trim().toLowerCase();
    if (rawSub) {
      const matchedSub = ADDIS_SUBCITIES.find(
        (s) =>
          s.id.toLowerCase() === rawSub ||
          s.label.toLowerCase() === rawSub ||
          s.en.toLowerCase() === rawSub ||
          s.am.toLowerCase() === rawSub ||
          rawSub.includes(s.id.toLowerCase()) ||
          s.en.toLowerCase().includes(rawSub),
      );
      if (matchedSub) return { fee: matchedSub.feeEtb, isExact: true };
    }

    if (
      typeof params.deliveryDistanceKm === 'number' &&
      Number.isFinite(params.deliveryDistanceKm) &&
      params.deliveryDistanceKm > 0
    ) {
      return { fee: estimateAddisDeliveryFee(params.deliveryDistanceKm), isExact: false };
    }

    return { fee: pricing?.flatRate ?? DEFAULT_ADDIS_DELIVERY_FEE, isExact: true };
  }

  const cityLower = city.toLowerCase();
  const matchedRegional = ETHIOPIA_REGIONAL_CITIES.find(
    (rc) =>
      rc.id.toLowerCase() === cityLower ||
      rc.label.toLowerCase() === cityLower ||
      rc.en.toLowerCase() === cityLower ||
      rc.am.toLowerCase() === cityLower,
  );
  if (matchedRegional) return { fee: matchedRegional.feeEtb, isExact: true };

  return { fee: DEFAULT_REGIONAL_DELIVERY_FEE, isExact: false };
}

export function calculateDeliveryFee(params: {
  fulfillment: 'pickup' | 'delivery';
  deliveryCity?: string;
  deliverySubcity?: string;
  deliveryAddress?: string;
  deliveryDistanceKm?: number;
  discountedSubtotal: number;
  branch?: BranchInfo;
}): number {
  return calculateDeliveryFeeDetail(params).fee;
}

export const DELIVERY_PROVIDERS: Array<{
  id: DeliveryProvider;
  label: string;
  labelAm: string;
  en: string;
  am: string;
  note: string;
  noteAm: string;
  eta: string;
  etaAm: string;
}> = [
  { id: 'mela', label: 'Mela Delivery', labelAm: 'መላ ዴሊቨሪ (Mela)', en: 'Mela Delivery', am: 'መላ ዴሊቨሪ (Mela)', note: 'Same-day Addis doorstep', noteAm: 'በዚያው ቀን ቤትዎ ድረስ', eta: 'Same-day Addis doorstep', etaAm: 'በዚያው ቀን ቤትዎ ድረስ' },
  { id: 'addis-courier', label: 'Addis Bike Courier', labelAm: 'አዲስ ሞተር ኩሪየር', en: 'Addis Bike Courier', am: 'አዲስ ሞተር ኩሪየር', note: '2–4 hrs in Addis', noteAm: '2–4 ሰዓት በአዲስ አበባ', eta: '2–4 hrs in Addis', etaAm: '2–4 ሰዓት በአዲስ አበባ' },
  { id: 'regional-parcel', label: 'Regional Parcel / Bus', labelAm: 'የክልል ፓርሴል / አውቶብስ', en: 'Regional Parcel / Bus', am: 'የክልል ፓርሴል / አውቶብስ', note: '1–2 days nationwide', noteAm: '1–2 ቀናት ወደ ክልል', eta: '1–2 days nationwide', etaAm: '1–2 ቀናት ወደ ክልል' },
  { id: 'pickup', label: 'In-Store Pickup', labelAm: 'ከሱቅ መውሰድ', en: 'In-Store Pickup', am: 'ከሱቅ መውሰድ', note: 'Ready in 30 mins', noteAm: 'በ30 ደቂቃ ዝግጁ', eta: 'Ready in 30 mins', etaAm: 'በ30 ደቂቃ ዝግጁ' },
];

export const DEFAULT_MEGENAGNA_STORE_LOCATION: StoreBranchLocation = {
  id: 'megenagna',
  name: 'Megenagna Branch',
  nameAm: 'መገናኛ ቅርንጫፍ',
  buildingFloor: 'Genet Commercial Ctr, 2F',
  shopNumber: '',
  cityArea: 'Addis Ababa',
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=9.0205,38.8022',
  phone: '0917229698',
  coords: { lat: 9.0205, lng: 38.8022 },
};

export const DEFAULT_DELIVERY_PRICING: BranchDeliveryPricing = {
  flatRate: 150,
  freeThreshold: 5000,
  areaRates: {
    'Jemo': 150,
    'Moon Star': 150,
    'Bole': 120,
    'CMC': 180,
    'Ayat': 180,
    'Kazanchis': 100,
  },
};

export const BELIKA_TELEGRAM_BOT_USERNAME = 'Belikastore_bot';
export const BELIKA_TELEGRAM_BOT_URL = 'https://t.me/Belikastore_bot';

export const DEFAULT_BRANCHES: Record<BranchDepartment, BranchInfo> = {
  Women: {
    department: 'Women',
    title: 'Belika Women Boutique',
    titleAm: 'ቤሊካ ሴቶች ቡቲክ',
    address: 'Megenagna · Genet Commercial Center, 2nd Floor',
    addressAm: 'መገናኛ · ገነት ኮሜርሻል ሴንተር፣ 2ኛ ፎቅ',
    landmark: 'Megenagna Square · Genet Commercial Center',
    landmarkAm: 'መገናኛ አደባባይ · ገነት ኮሜርሻል ሴንተር',
    salesPhone: '0917229698',
    supportPhone: '',
    telegramChannel: 'https://t.me/Belikawoman',
    telegramChannelId: '-1005605023729',
    telegramSupport: 'https://t.me/Belikastore_bot?start=support_women',
    tiktokUrl: 'https://www.tiktok.com/@belikawomen',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=9.0205,38.8022',
    coords: { lat: 9.0205, lng: 38.8022 },
    hours: 'Mon–Sat 9:00 AM – 8:00 PM',
    hoursAm: 'ሰኞ–ቅዳሜ 3:00–2:00',
    telebirrAccount: '0917229698',
    cbeAccount: '',
    bankAccounts: createDefaultBankAccounts(),
    heroFeaturedProductId: '',
    heroTrendingIds: [],
    heroPairingIds: [],
    storeLocations: [{ ...DEFAULT_MEGENAGNA_STORE_LOCATION }],
    deliveryPricing: { ...DEFAULT_DELIVERY_PRICING },
  },
  Men: {
    department: 'Men',
    title: 'Belika Man Flagship',
    titleAm: 'ቤሊካ ወንዶች መደብር',
    address: 'Megenagna · Genet Commercial Center, 2nd Floor',
    addressAm: 'መገናኛ · ገነት ኮሜርሻል ሴንተር፣ 2ኛ ፎቅ',
    landmark: 'Megenagna Square · Genet Commercial Center',
    landmarkAm: 'መገናኛ አደባባይ · ገነት ኮሜርሻል ሴንተር',
    salesPhone: '0917229698',
    supportPhone: '',
    telegramChannel: 'https://t.me/Belikaman',
    telegramChannelId: '-1005608603954',
    telegramSupport: 'https://t.me/Belikastore_bot?start=support_men',
    tiktokUrl: 'https://www.tiktok.com/@belikaman',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=9.0205,38.8022',
    coords: { lat: 9.0205, lng: 38.8022 },
    hours: 'Mon–Sat 9:00 AM – 8:30 PM',
    hoursAm: 'ሰኞ–ቅዳሜ 3:00–2:30',
    telebirrAccount: '0917229698',
    cbeAccount: '',
    bankAccounts: createDefaultBankAccounts(),
    heroFeaturedProductId: '',
    heroTrendingIds: [],
    heroPairingIds: [],
    storeLocations: [{ ...DEFAULT_MEGENAGNA_STORE_LOCATION }],
    deliveryPricing: { ...DEFAULT_DELIVERY_PRICING },
  },
  Kids: {
    department: 'Kids',
    title: 'Belika Kids Corner',
    titleAm: 'ቤሊካ ልጆች ክፍል',
    address: 'Megenagna · Genet Commercial Center, 2nd Floor',
    addressAm: 'መገናኛ · ገነት ኮሜርሻል ሴንተር፣ 2ኛ ፎቅ',
    landmark: 'Megenagna Square · Genet Commercial Center',
    landmarkAm: 'መገናኛ አደባባይ · ገነት ኮሜርሻል ሴንተር',
    salesPhone: '0917229698',
    supportPhone: '',
    telegramChannel: 'https://t.me/Belikakids',
    telegramChannelId: '-1005933077120',
    telegramSupport: 'https://t.me/Belikastore_bot?start=support_kids',
    tiktokUrl: 'https://www.tiktok.com/@belikakids',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=9.0205,38.8022',
    coords: { lat: 9.0205, lng: 38.8022 },
    hours: 'Mon–Sat 9:30 AM – 7:30 PM',
    hoursAm: 'ሰኞ–ቅዳሜ 3:30–1:30',
    telebirrAccount: '0917229698',
    cbeAccount: '',
    bankAccounts: createDefaultBankAccounts(),
    heroFeaturedProductId: '',
    heroTrendingIds: [],
    heroPairingIds: [],
    storeLocations: [{ ...DEFAULT_MEGENAGNA_STORE_LOCATION }],
    deliveryPricing: { ...DEFAULT_DELIVERY_PRICING },
  },
};

export const SIZE_PRESETS = {
  apparel: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'],
  kidsApparel: ['2Y', '4Y', '6Y', '8Y', '10Y', '12Y'],
  shoes: ['28', '30', '32', '34', '35', '36', '37', '38', '39', '40', '41', '42', '43'],
  free: ['Free size'],
};

const CATEGORY_ALIAS_MAP: Record<string, string> = {
  'tops & crops': 'tops & blouses',
  'skirts & tights': 'skirts & shorts',
  'jumpsuits & sets': 'jumpsuits & co-ord sets',
  'outerwear & jackets': 'outerwear & knitwear',
  'tops & polos': 'tops, polos & shirts',
  'trousers & denim': 'trousers & jeans',
  'suits & sets': 'suits & traditional sets',
  'kids dresses & sets': 'girls & dresses',
  'kids tops & bottoms': 'boys tops & bottoms',
  'kids outerwear': 'kids outerwear & hoodies',
};

export function normalizeCategoryKey(category: string): string {
  const clean = category.trim().toLowerCase();
  return CATEGORY_ALIAS_MAP[clean] ?? clean;
}

export function matchesCategoryFilter(productCategory: string, selectedCategory: string): boolean {
  if (!selectedCategory || selectedCategory === 'All') return true;
  return normalizeCategoryKey(productCategory) === normalizeCategoryKey(selectedCategory);
}

export function getPopulatedCategories(
  categories: StoreCategory[],
  products: Product[],
  department: Department,
  options?: { includeEmpty?: boolean; searchQuery?: string },
): Array<StoreCategory & { productCount: number }> {
  const q = (options?.searchQuery ?? '').trim().toLowerCase();
  const visibleProducts = products.filter(
    (p) =>
      p.status !== 'draft' &&
      isProductPubliclyApproved(p) &&
      (department === 'All' || p.department === department),
  );

  const deptMatched = categories.filter(
    (cat) => department === 'All' || cat.department === 'All' || cat.department === department,
  );

  let mergedCats: StoreCategory[];
  if (department === 'All') {
    const byKey = new Map<string, StoreCategory>();
    for (const cat of deptMatched) {
      const key = normalizeCategoryKey(cat.name);
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, {
          ...cat,
          department: 'All',
          subcategories: [...cat.subcategories],
        });
      } else {
        const subs = new Set([...existing.subcategories, ...cat.subcategories]);
        existing.subcategories = Array.from(subs);
      }
    }
    mergedCats = Array.from(byKey.values());
  } else {
    mergedCats = deptMatched;
  }

  return mergedCats
    .map((cat) => {
      const matchingProducts = visibleProducts.filter((p) =>
        matchesCategoryFilter(p.category, cat.name),
      );
      return { ...cat, productCount: matchingProducts.length };
    })
    .filter((cat) => {
      if (!options?.includeEmpty && cat.productCount === 0) return false;
      if (!q) return true;
      return (
        cat.name.toLowerCase().includes(q) ||
        cat.nameAm.toLowerCase().includes(q) ||
        cat.subcategories.some((sub) => sub.toLowerCase().includes(q))
      );
    });
}

export function getPopulatedSubcategories(
  category: StoreCategory | undefined,
  products: Product[],
  department: Department,
): string[] {
  if (!category) return [];
  const matchingProducts = products.filter(
    (p) =>
      p.status !== 'draft' &&
      isProductPubliclyApproved(p) &&
      (department === 'All' || p.department === department) &&
      matchesCategoryFilter(p.category, category.name),
  );
  const subCounts = new Map<string, string>();
  for (const p of matchingProducts) {
    const sub = (p.subcategory ?? '').trim();
    if (!sub) continue;
    const key = sub.toLowerCase();
    if (!subCounts.has(key)) subCounts.set(key, sub);
  }
  const ordered: string[] = [];
  const seen = new Set<string>();
  for (const configured of category.subcategories) {
    const key = configured.trim().toLowerCase();
    if (subCounts.has(key) && !seen.has(key)) {
      ordered.push(configured);
      seen.add(key);
    }
  }
  for (const [key, rawLabel] of subCounts.entries()) {
    if (!seen.has(key)) {
      ordered.push(rawLabel);
      seen.add(key);
    }
  }
  return ordered;
}

export function getContextualSizes(
  products: Product[],
  department: Department,
  selectedCategory: string,
  selectedSubcategory: string,
  query: string,
): string[] {
  const q = query.trim().toLowerCase();
  const shoeKeywords = ['shoe', 'shoes', 'sneaker', 'flat', 'heel', 'sandal', 'boot', 'ጫማ', 'ስኒከር'];
  const searchingShoes = shoeKeywords.some((kw) => q.includes(kw)) || selectedCategory.toLowerCase().includes('shoe');
  const searchingApparel = ['shirt', 'tee', 'polo', 'top', 'dress', 'kemis', 'suit', 'jacket', 'pant', 'cargo', 'trouser', 'skirt', 'jumpsuit', 'ቲሸርት', 'ቀሚስ', 'ሱሪ'].some((kw) => q.includes(kw));

  const contextMatches = products.filter((product) => {
    if (product.status === 'draft') return false;
    const inDept = department === 'All' || product.department === department;
    const inCat = matchesCategoryFilter(product.category, selectedCategory);
    const inSub =
      selectedSubcategory === 'All' ||
      (product.subcategory ?? '').toLowerCase() === selectedSubcategory.toLowerCase();
    const matchesQ =
      !q ||
      product.name.toLowerCase().includes(q) ||
      product.nameAm.includes(query.trim()) ||
      (product.brand ?? '').toLowerCase().includes(q) ||
      product.category.toLowerCase().includes(q) ||
      (product.subcategory ?? '').toLowerCase().includes(q) ||
      (product.styleTags ?? []).some((tag) => tag.toLowerCase().includes(q));
    return inDept && inCat && inSub && matchesQ;
  });

  const sizes: string[] = [];
  for (const p of contextMatches) {
    const isShoeItem = p.category.toLowerCase().includes('shoe');
    if (searchingShoes && !isShoeItem) continue;
    if (searchingApparel && !searchingShoes && isShoeItem) continue;
    for (const v of p.variants ?? []) {
      if (v.size && v.size !== 'Unspecified' && !sizes.includes(v.size)) {
        sizes.push(v.size);
      }
    }
  }
  return sizes.slice(0, 14);
}

export function resolveImageIndexForColor(product: Product, colorName: string): number {
  const labels = product.imageLabels ?? [];
  const imagesLen = product.images?.length ?? 0;
  if (!labels.length || !colorName || imagesLen === 0) return 0;
  const target = colorName.trim().toLowerCase();
  const exactIdx = labels.findIndex((lbl) => lbl.trim().toLowerCase() === target);
  if (exactIdx >= 0 && exactIdx < imagesLen) return exactIdx;
  const partialIdx = labels.findIndex((lbl) => {
    const clean = lbl.trim().toLowerCase();
    return (
      clean.length > 0 &&
      !isCompositeImageLabel(clean) &&
      (clean.includes(target) || target.includes(clean))
    );
  });
  if (partialIdx >= 0 && partialIdx < imagesLen) return partialIdx;
  const swatchIdx = (product.colorSwatches ?? []).findIndex(
    (s) => s.name.trim().toLowerCase() === target,
  );
  if (swatchIdx >= 0 && swatchIdx < imagesLen) {
    const zeroIsCover = product.bannerImageIndex === 0 || isCompositeImageLabel(labels[0]);
    const candidateIdx = zeroIsCover && swatchIdx + 1 < imagesLen ? swatchIdx + 1 : swatchIdx;
    return candidateIdx;
  }
  return 0;
}

export const DEFAULT_PROMO_CODES: PromoCode[] = [
  {
    code: 'BELIKA10',
    type: 'percent',
    value: 10,
    minSubtotal: 1500,
    label: '10% off orders over ETB 1,500',
    labelAm: 'ከ1,500 ብር በላይ 10% ቅናሽ',
    active: true,
  },
  {
    code: 'ADDIS500',
    type: 'fixed',
    value: 500,
    minSubtotal: 4000,
    label: 'ETB 500 off orders over ETB 4,000',
    labelAm: 'ከ4,000 ብር በላይ 500 ብር ቅናሽ',
    active: true,
  },
  {
    code: 'KEMIS15',
    type: 'percent',
    value: 15,
    minSubtotal: 3000,
    label: '15% off Habesha & Boutique sets (ETB 3,000+)',
    labelAm: 'ከ3,000 ብር በላይ 15% ቅናሽ',
    active: true,
  },
];

export const SIZE_GUIDE_CHARTS = {
  apparel: [
    { size: 'S', chestCm: '90–95', waistCm: '74–79', lengthCm: '68' },
    { size: 'M', chestCm: '96–104', waistCm: '80–85', lengthCm: '71' },
    { size: 'L', chestCm: '105–111', waistCm: '86–92', lengthCm: '73' },
    { size: 'XL', chestCm: '112–118', waistCm: '93–99', lengthCm: '75' },
    { size: 'XXL', chestCm: '119–125', waistCm: '100–106', lengthCm: '77' },
    { size: '3XL', chestCm: '126–132', waistCm: '107–114', lengthCm: '79' },
  ],
  shoes: [
    { eu: '36', cm: '23.0', uk: '3.5', usW: '6' },
    { eu: '37', cm: '23.5', uk: '4', usW: '6.5' },
    { eu: '38', cm: '24.2', uk: '5', usW: '7.5' },
    { eu: '39', cm: '25.0', uk: '6', usW: '8.5' },
    { eu: '40', cm: '25.6', uk: '6.5', usW: '9' },
    { eu: '41', cm: '26.3', uk: '7.5', usW: '10' },
  ],
  freeSize: [
    { size: 'Free size', bustCm: '84–112', waistCm: '66–98', drapeCm: '140–148' },
  ],
  kidsApparel: [
    { size: '4Y', age: '3–4 yrs', heightCm: '98–104', chestCm: '54–56', waistCm: '51–53' },
    { size: '6Y', age: '5–6 yrs', heightCm: '110–116', chestCm: '58–61', waistCm: '54–56' },
    { size: '8Y', age: '7–8 yrs', heightCm: '122–128', chestCm: '64–67', waistCm: '57–59' },
    { size: '10Y', age: '9–10 yrs', heightCm: '134–140', chestCm: '70–74', waistCm: '60–63' },
    { size: '12Y', age: '11–12 yrs', heightCm: '146–152', chestCm: '76–80', waistCm: '64–67' },
  ],
  adultShoes: [
    { eu: '36', cm: '23.0', uk: '3.5', us: '6W' },
    { eu: '37', cm: '23.5', uk: '4', us: '6.5W' },
    { eu: '38', cm: '24.2', uk: '5', us: '7.5W' },
    { eu: '39', cm: '25.0', uk: '6', us: '8.5W / 7M' },
    { eu: '40', cm: '25.6', uk: '6.5', us: '9W / 7.5M' },
    { eu: '41', cm: '26.3', uk: '7.5', us: '10W / 8.5M' },
    { eu: '42', cm: '27.0', uk: '8', us: '9M' },
    { eu: '43', cm: '27.6', uk: '9', us: '10M' },
    { eu: '44', cm: '28.3', uk: '9.5', us: '10.5M' },
  ],
  kidsShoes: [
    { eu: '28', cm: '17.6', uk: '10', us: '11K' },
    { eu: '29', cm: '18.3', uk: '11', us: '11.5K' },
    { eu: '30', cm: '19.0', uk: '11.5', us: '12.5K' },
    { eu: '31', cm: '19.6', uk: '12.5', us: '13.5K' },
    { eu: '32', cm: '20.3', uk: '13', us: '1Y' },
    { eu: '33', cm: '21.0', uk: '1', us: '2Y' },
    { eu: '34', cm: '21.6', uk: '2', us: '3Y' },
    { eu: '35', cm: '22.3', uk: '2.5', us: '3.5Y' },
  ],
};

export const DEFAULT_CATEGORIES: StoreCategory[] = [
  // Belika Women (9 categories)
  {
    id: 'cat-w-kemis',
    name: 'Dresses & Kemis',
    nameAm: 'ቀሚሶች እና ባህላዊ',
    department: 'Women',
    subcategories: ['Kemis Dress', 'Evening & Party', 'Casual Dresses', 'Two-Piece Sets', 'Modest & Maxi Dresses'],
    accentColor: '#D9741F',
  },
  {
    id: 'cat-w-tops',
    name: 'Tops & Blouses',
    nameAm: 'ቲሸርቶች እና ብላውዝ',
    department: 'Women',
    subcategories: ['Crop Tops', 'Blouses & Shirts', 'Cotton Tees', 'Tank Tops', 'Bodysuits'],
    accentColor: '#F5A25A',
  },
  {
    id: 'cat-w-trousers',
    name: 'Trousers & Jeans',
    nameAm: 'ሱሪዎች እና ጂንስ',
    department: 'Women',
    subcategories: ['Jeans & Denim', 'Wide-Leg & Sweatpants', 'Tailored Trousers', 'Cargo Pants', 'Leggings & Tights'],
    accentColor: '#24242C',
  },
  {
    id: 'cat-w-bottoms',
    name: 'Skirts & Shorts',
    nameAm: 'ቀሚስ እና ቁምጣ',
    department: 'Women',
    subcategories: ['Midi & Maxi Skirts', 'Mini Skirts', 'Denim Shorts', 'Tailored Shorts'],
    accentColor: '#24242C',
  },
  {
    id: 'cat-w-jumpsuits',
    name: 'Jumpsuits & Co-ord Sets',
    nameAm: 'ጃምፕሱት እና ሰቶች',
    department: 'Women',
    subcategories: ['Jumpsuits', 'Rompers', 'Linen & Matching Sets'],
    accentColor: '#D9741F',
  },
  {
    id: 'cat-w-active',
    name: 'Activewear & Loungewear',
    nameAm: 'የስፖርት እና ቤት ልብስ',
    department: 'Women',
    subcategories: ['Gym & Yoga Sets', 'Hoodies & Sweatshirts', 'Tracksuits', 'Pajamas & Loungewear'],
    accentColor: '#1F7A4D',
  },
  {
    id: 'cat-w-outerwear',
    name: 'Outerwear & Knitwear',
    nameAm: 'ጃኬቶች እና ሹራብ',
    department: 'Women',
    subcategories: ['Blazers', 'Cardigans & Sweaters', 'Leather & Denim Jackets', 'Coats & Trench'],
    accentColor: '#24242C',
  },
  {
    id: 'cat-w-shoes',
    name: 'Women Shoes',
    nameAm: 'የሴቶች ጫማዎች',
    department: 'Women',
    subcategories: ['Sneakers', 'Heels & Pumps', 'Flats & Loafers', 'Sandals & Slides', 'Boots'],
    accentColor: '#27272A',
  },
  {
    id: 'cat-w-bags',
    name: 'Women Bags & Accessories',
    nameAm: 'ቦርሳዎች እና ጌጣጌጥ',
    department: 'Women',
    subcategories: ['Handbags & Crossbody', 'Tote & Shoulder Bags', 'Clutches & Evening Bags', 'Jewelry & Watches', 'Scarves & Netela', 'Sunglasses & Belts'],
    accentColor: '#D9741F',
  },

  // Belika Men (7 categories)
  {
    id: 'cat-m-polos',
    name: 'Tops, Polos & Shirts',
    nameAm: 'ፖሎ፣ ሸሚዝ እና ቲሸርት',
    department: 'Men',
    subcategories: ['Pique Polo', 'Cotton Tees', 'Dress & Shemiz Shirts', 'Casual Overshirts', 'Tank Tops'],
    accentColor: '#D9741F',
  },
  {
    id: 'cat-m-trousers',
    name: 'Trousers & Jeans',
    nameAm: 'ሱሪዎች እና ጂንስ',
    department: 'Men',
    subcategories: ['Jeans & Denim', 'Cargo Pants', 'Chinos', 'Dress Trousers', 'Cherki Suri', 'Sweatpants & Shorts'],
    accentColor: '#24242C',
  },
  {
    id: 'cat-m-suits',
    name: 'Suits & Traditional Sets',
    nameAm: 'ሱት እና ባህላዊ ሰቶች',
    department: 'Men',
    subcategories: ['Complete Suits', 'Blazers & Tuxedos', 'Traditional Sets', 'Two-Piece Matching Sets'],
    accentColor: '#24242C',
  },
  {
    id: 'cat-m-active',
    name: 'Activewear & Hoodies',
    nameAm: 'የስፖርት ልብስ እና ሆዲ',
    department: 'Men',
    subcategories: ['Hoodies & Sweatshirts', 'Tracksuits & Joggers', 'Gym Tees & Shorts'],
    accentColor: '#1F7A4D',
  },
  {
    id: 'cat-m-outerwear',
    name: 'Jackets & Outerwear',
    nameAm: 'ጃኬቶች እና ኮቶች',
    department: 'Men',
    subcategories: ['Diplomat Jacket', 'Denim & Bomber Jackets', 'Leather Jackets', 'Knitwear & Sweaters'],
    accentColor: '#24242C',
  },
  {
    id: 'cat-m-shoes',
    name: 'Men Shoes',
    nameAm: 'የወንዶች ጫማዎች',
    department: 'Men',
    subcategories: ['Sneakers', 'Formal & Dress Shoes', 'Loafers & Moccasins', 'Boots', 'Sandals & Slides'],
    accentColor: '#3F3F46',
  },
  {
    id: 'cat-m-bags',
    name: 'Men Bags & Accessories',
    nameAm: 'ቦርሳዎች እና መለዋወጫዎች',
    department: 'Men',
    subcategories: ['Backpacks & Messenger Bags', 'Wallets & Cardholders', 'Belts', 'Caps & Beanies', 'Watches & Sunglasses', 'Socks'],
    accentColor: '#D9741F',
  },

  // Belika Kids (6 categories)
  {
    id: 'cat-k-baby',
    name: 'Baby & Toddler (0–24M)',
    nameAm: 'ሕፃናት (0–24 ወር)',
    department: 'Kids',
    subcategories: ['Bodysuits & Onesies', 'Baby Sets & Rompers', 'Soft Booties & Hats'],
    accentColor: '#F5A25A',
  },
  {
    id: 'cat-k-dresses',
    name: 'Girls & Dresses',
    nameAm: 'የሴት ልጆች እና ቀሚስ',
    department: 'Kids',
    subcategories: ['Party & Traditional Dresses', 'Casual Dresses', 'Jumpsuits & Rompers', 'Skirts & Leggings'],
    accentColor: '#D9741F',
  },
  {
    id: 'cat-k-playwear',
    name: 'Boys Tops & Bottoms',
    nameAm: 'የወንድ ልጆች ቲሸርት እና ሱሪ',
    department: 'Kids',
    subcategories: ['Tees & Polos', 'Shirts', 'Jeans & Trousers', 'Shorts & Sweatpants', 'Two-Piece Sets'],
    accentColor: '#D9741F',
  },
  {
    id: 'cat-k-outerwear',
    name: 'Kids Outerwear & Hoodies',
    nameAm: 'የልጆች ጃኬቶች እና ሆዲ',
    department: 'Kids',
    subcategories: ['Hoodies & Sweatshirts', 'Light Jackets', 'Sweaters & Cardigans'],
    accentColor: '#24242C',
  },
  {
    id: 'cat-k-shoes',
    name: 'Kids Shoes',
    nameAm: 'የልጆች ጫማዎች',
    department: 'Kids',
    subcategories: ['Sneakers', 'School Shoes', 'Flats & Party Shoes', 'Sandals & Crocs', 'Boots'],
    accentColor: '#24242C',
  },
  {
    id: 'cat-k-bags',
    name: 'Kids Bags & Accessories',
    nameAm: 'የልጆች ቦርሳ እና መለዋወጫዎች',
    department: 'Kids',
    subcategories: ['School Backpacks', 'Lunch & Mini Bags', 'Hair Accessories', 'Caps, Socks & Belts'],
    accentColor: '#1F7A4D',
  },
];

export function colorSwatchHex(color: string): string {
  const key = color.trim().toLowerCase();
  if (key.includes('tan') || key.includes('sand') || key.includes('camel') || key.includes('beige')) return '#C8A57B';
  if (key.includes('white') || key.includes('ivory') || key.includes('cream')) return '#F5F2EB';
  if (key.includes('grey') || key.includes('gray') || key.includes('silver')) return '#B8BDC0';
  if (key.includes('forest') || key.includes('olive') || key.includes('green') || key.includes('sage')) return '#2E5A44';
  if (key.includes('navy') || key.includes('blue') || key.includes('denim')) return '#2B425B';
  if (key.includes('black') || key.includes('charcoal') || key.includes('onyx')) return '#1E1E1C';
  if (key.includes('brown') || key.includes('terracotta') || key.includes('rust')) return '#9E3B2B';
  if (key.includes('gold') || key.includes('mustard') || key.includes('yellow')) return '#C5A059';
  if (key.includes('red') || key.includes('burgundy') || key.includes('wine')) return '#8F2D2D';
  if (key.includes('pink') || key.includes('blush') || key.includes('rose')) return '#D48A92';
  return '#B8AEA0';
}

export const COPY = {
  en: {
    shop: 'Shop',
    wishlist: 'Wishlist',
    bag: 'Bag',
    staff: 'Staff Studio',
    search: 'Search outfits, Kemis, colors, brands, or Amharic…',
    cameraSearch: 'Camera Search',
    departments: 'Our Shops',
    categories: 'Categories',
    allCategories: 'All Categories',
    featured: 'Curated Boutique Feed',
    flashDrops: 'Seasonal Picks',
    recentlyViewed: 'Recently Viewed',
    newArrivals: 'New arrivals & staples',
    all: 'All Shops',
    men: 'Belika Man',
    women: 'Belika Women',
    kids: 'Belika Kids',
    bannerKicker: 'Addis Ababa, Ethiopia · Belika Online Store',
    bannerTitle: 'Modern Ethiopian fashion, smartly curated.',
    bannerText:
      'Snap any outfit to find matching colors & styles, check exact garment sizing, or pin your Addis Ababa delivery spot on Google Maps.',
    bannerButton: 'Explore collection',
    sizes: 'Sizes',
    demoNotice: 'Ready-to-wear boutique catalog · check live stock and exact sizing with Belika.',
    samplePhoto: 'Studio preview',
    empty: 'No matching pieces found with current filters.',
    kidsSoon: 'Kids catalog items will appear here once verified Belika kids stock is added.',
    wishlistEmpty: 'Your wishlist is empty. Tap the heart on any item to save it here.',
    viewDetails: 'View',
    details: 'Item Details',
    chooseSize: 'Select size',
    sizeGuidanceTitle: 'Fit & Fabric Details',
    sizeHelp: 'Listed sizes follow the boutique inventory. Confirm exact fit availability with Belika staff.',
    photoHelp: 'Colors are matched from studio photos; confirm exact shade with the shop.',
    customFitLabel: 'Gift / Delivery Note (optional)',
    customFitPlaceholder: 'e.g., Gift wrap or delivery note…',
    addToCart: 'Add to bag',
    buyNow: 'Buy now',
    quickAdd: 'Quick Add',
    cartTitle: 'Shopping Bag & Delivery',
    emptyCart: 'Your bag is empty.',
    subtotal: 'Items Subtotal',
    checkoutNote: 'Orders save securely with your payment proof, promo savings, and pinned Addis delivery address.',
    remove: 'Remove',
    staffTitle: 'Belika Merchant Studio',
    staffNotice: 'Authoritative SQLite store inventory · AI photo analysis runs securely via server.',
    productName: 'Product name (English)',
    productNameAm: 'Amharic name (አማርኛ)',
    priceETB: 'Price (ETB)',
    department: 'Department',
    categoryLabel: 'Category',
    subcategoryLabel: 'Subcategory (optional)',
    colors: 'Colors',
    sizesInput: 'Sizes (comma separated)',
    colorsInput: 'Colors (comma separated)',
    addDraft: 'Save as draft',
    publishNow: 'Publish immediately',
    draft: 'Draft',
    published: 'Published',
    verifyPublish: 'Verify & publish',
    stock: 'Stock',
    orders: 'Orders & Dispatch',
    noOrders: 'No order requests recorded yet.',
    orderRequest: 'Checkout, Payment & Delivery',
    customerName: 'Full name',
    customerPhone: 'Phone number',
    fulfillment: 'Receiving method',
    pickup: 'Shop pickup (Megenagna · Genet Commercial Center)',
    delivery: 'Addis delivery',
    deliveryAddress: 'Delivery address / Sub-city & street',
    deliveryLandmark: 'Nearby landmark / floor / gate code',
    deliveryFeeNote: 'Free Addis delivery on orders ETB 5,000+. Otherwise fee follows your Addis subcity (ETB 140–280) or regional courier rate.',
    deliveryAddressRequired: 'Please select or enter a delivery address.',
    orderSummary: 'Order summary',
    submitRequest: 'Place Order',
    requested: 'Requested',
    confirmed: 'Confirmed',
    outForDelivery: 'Out for Delivery',
    completed: 'Completed',
    cancelled: 'Cancelled',
    confirmOrder: 'Confirm & reserve stock',
    dispatchOrder: 'Mark out for delivery',
    completeOrder: 'Mark completed',
    cancelOrder: 'Cancel',
    stockError: 'Not enough stock remaining for this variant.',
    chooseVariant: 'Select a size and color to continue.',
    remaining: 'in stock',
    outOfStock: 'Out of stock',
    orderSaved: 'Order saved! Track status below.',
    contactRequired: 'Enter your name and phone number.',
    sampleWarning: 'Variant inventory counts are persisted in SQLite and logged on the stock ledger.',
    total: 'Total',
    inventoryHistory: 'Stock movement log',
    noMovements: 'No stock movements logged yet.',
    addProductHelp: 'Upload garment photos and tap "AI Recognize & Detect Colors" to auto-fill details.',
    productFieldsRequired: 'Enter product name, a valid ETB price, and at least one size and color.',
    zoomHint: 'Use zoom controls or pinch on mobile to inspect fabric texture.',
    backToShop: 'Back to shop',
    filters: 'Filters',
    clearFilters: 'Reset filters',
    colorFilter: 'Color',
    sizeFilter: 'Size',
    priceFilter: 'Price',
    sortBy: 'Sort',
    myOrders: 'Track My Orders',
    uploadPhotos: 'Upload Item Photos',
    analyzeWithAi: 'AI Recognize & Detect Colors',
    categoryManager: 'Categories & Promos',
    compare: 'Compare',
    compareTitle: 'Side-by-Side Product Comparison',
    compareMax: 'Select up to 3 products to compare specs, fabric & value',
    compareEmpty: 'No products selected for comparison. Click "Compare" on up to three product cards.',
    compareNow: 'Compare Now',
    promoPlaceholder: 'Promo code (e.g. BELIKA10)',
    applyPromo: 'Apply',
    paymentMethodLabel: 'Payment Method',
    payCod: 'Cash on Delivery / Pickup',
    payTelebirr: 'Telebirr Mobile Money',
    payCbe: 'Bank Transfer',
    announcementText: 'Free Addis Ababa delivery on orders ETB 5,000+ · Use code BELIKA10 for 10% off',
  },
  am: {
    shop: 'መደብር',
    wishlist: 'የምወዳቸው',
    bag: 'ጋሪ',
    staff: 'የነጋዴ ክፍል',
    search: 'ልብሶችን፣ ቀሚስን፣ ቀለምን ይፈልጉ…',
    cameraSearch: 'በካሜራ ፈልግ',
    departments: 'ክፍሎቻችን',
    categories: 'ምድቦች',
    allCategories: 'ሁሉም ምድቦች',
    featured: 'የተመረጡ ምርቶች',
    flashDrops: 'የወቅቱ ምርጫዎች',
    recentlyViewed: 'በቅርብ የታዩ',
    newArrivals: 'አዲስ እና ተወዳጅ',
    all: 'ሁሉም ሱቆች',
    men: 'ቤሊካ ወንዶች',
    women: 'ቤሊካ ሴቶች',
    kids: 'ቤሊካ ልጆች',
    bannerKicker: 'አዲስ አበባ፣ ኢትዮጵያ · ቤሊካ ኦንላይን ስቶር',
    bannerTitle: 'ዘመናዊ የኢትዮጵያ ፋሽን እና ብልህ ግዢ።',
    bannerText: 'በካሜራ ፎቶ አንስተው ተመሳሳይ ልብሶችንና ቀለሞችን ይፈልጉ፣ ልክዎን ያስተካክሉ፣ እና በGoogle Maps አድራሻ ይምረጡ።',
    bannerButton: 'ስብስቡን ይመልከቱ',
    sizes: 'መጠን',
    demoNotice: 'የተመረጠ ካታሎግ · ትክክለኛውን ዋጋ፣ መጠንና ክምችት ከሱቁ ጋር ያረጋግጡ።',
    samplePhoto: 'የናሙና ምስል',
    empty: 'በተመረጡት ማጣሪያዎች የሚዛመድ ምርት አልተገኘም።',
    kidsSoon: 'የተረጋገጡ የልጆች ምርቶች ሲጨመሩ እዚህ ይታያሉ።',
    wishlistEmpty: 'የምወዳቸው ዝርዝር ባዶ ነው። ለማስቀመጥ የልብ ምልክቱን ይንኩ።',
    viewDetails: 'ዝርዝር',
    details: 'የምርት ዝርዝር',
    chooseSize: 'መጠን ይምረጡ',
    sizeGuidanceTitle: 'የመጠን እና የጨርቅ መረጃ',
    sizeHelp: 'መጠኖቹ ከሱቁ ክምችት የተወሰዱ ናቸው፤ ትክክለኛውን ልክ ከቤሊካ ሰራተኞች ጋር ያረጋግጡ።',
    photoHelp: 'ቀለሞቹ ከፎቶዎቹ የተለዩ ናቸው፤ ትክክለኛውን ቀለም ከሱቁ ጋር ያረጋግጡ።',
    customFitLabel: 'የማድረሻ / የስጦታ ማስታወሻ (አማራጭ)',
    customFitPlaceholder: 'ለምሳሌ፦ የስጦታ ማሸጊያ…',
    addToCart: 'ወደ ጋሪ ጨምር',
    buyNow: 'አሁን ግዛ',
    quickAdd: 'በፍጥነት ጨምር',
    cartTitle: 'የግዢ ጋሪ እና ማድረሻ',
    emptyCart: 'ጋሪዎ ባዶ ነው።',
    subtotal: 'የእቃዎች ድምር',
    checkoutNote: 'ትዕዛዝዎ ከክፍያ ማረጋገጫ፣ ከቅናሽ ኮድ እና ከማድረሻ አድራሻ ጋር በሰርቨር ይቀመጣል።',
    remove: 'አስወግድ',
    staffTitle: 'የቤሊካ ነጋዴ መቆጣጠሪያ',
    staffNotice: 'ዋና የSQLite ዳታቤዝ · የAI የፎቶ ትንተና በደህንነቱ የተጠበቀ ሰርቨር ይሰራል።',
    productName: 'የምርት ስም (እንግሊዝኛ)',
    productNameAm: 'የአማርኛ ስም',
    priceETB: 'ዋጋ በብር',
    department: 'ክፍል',
    categoryLabel: 'ምድብ',
    subcategoryLabel: 'ንዑስ ምድብ (አማራጭ)',
    colors: 'ቀለሞች',
    sizesInput: 'መጠኖች (በኮማ ይለዩ)',
    colorsInput: 'ቀለሞች (በኮማ ይለዩ)',
    addDraft: 'እንደ ረቂቅ አስቀምጥ',
    publishNow: 'ወዲያውኑ አትም',
    draft: 'ረቂቅ',
    published: 'ታትሟል',
    verifyPublish: 'አረጋግጥ እና አትም',
    stock: 'ክምችት',
    orders: 'ትዕዛዞች እና አቅርቦት',
    noOrders: 'ገና የትዕዛዝ ጥያቄ የለም።',
    orderRequest: 'አድራሻ፣ ክፍያ እና ትዕዛዝ',
    customerName: 'ሙሉ ስም',
    customerPhone: 'ስልክ ቁጥር',
    fulfillment: 'የመቀበያ መንገድ',
    pickup: 'ከሱቅ መውሰድ (መገናኛ · ገነት ኮሜርሻል ሴንተር)',
    delivery: 'አዲስ አበባ ማድረስ',
    deliveryAddress: 'የማድረሻ አድራሻ / ክፍለ ከተማ እና ሰፈር',
    deliveryLandmark: 'የቅርብ ምልክት / ፎቅ / በር',
    deliveryFeeNote: 'ከ5,000 ብር በላይ ለአዲስ አበባ ማድረስ ነጻ ነው። ካልሆነ እንደ አዲስ አበባ ክፍለ ከተማ (140–280 ብር) ወይም የክልል ዋጋ ይሰላል።',
    deliveryAddressRequired: 'እባክዎ የማድረሻ አድራሻ ይምረጡ ወይም ያስገቡ።',
    orderSummary: 'የትዕዛዝ ማጠቃለያ',
    submitRequest: 'ትዕዛዝ አስገባ',
    requested: 'ተጠይቋል',
    confirmed: 'ተረጋግጧል',
    outForDelivery: 'በመንገድ ላይ ነው',
    completed: 'ተጠናቋል',
    cancelled: 'ተሰርዟል',
    confirmOrder: 'አረጋግጥ እና ክምችት ያዝ',
    dispatchOrder: 'ለማድረስ ወጥቷል በል',
    completeOrder: 'ተጠናቋል በል',
    cancelOrder: 'ሰርዝ',
    stockError: 'ለዚህ ምርት በቂ ክምችት የለም።',
    chooseVariant: 'መጠን እና ቀለም ይምረጡ።',
    remaining: 'ቀሪ',
    outOfStock: 'ከክምችት ውጪ',
    orderSaved: 'ትዕዛዝዎ ተቀምጧል! ሁኔታውን ከታች ይከታተሉ።',
    contactRequired: 'ስምዎን እና ስልክ ቁጥርዎን ያስገቡ።',
    sampleWarning: 'የክምችት ቁጥሮች በSQLite ዳታቤዝ ይቀመጣሉ እና በክምችት መዝገብ ይመዘገባሉ።',
    total: 'ጠቅላላ',
    inventoryHistory: 'የክምችት ለውጥ መዝገብ',
    noMovements: 'ገና የክምችት ለውጥ አልተመዘገበም።',
    addProductHelp: 'የልብስ ፎቶ ይጫኑ እና "AI ምስሉን ይለይ" የሚለውን ይጫኑ።',
    productFieldsRequired: 'የምርት ስም፣ ትክክለኛ ዋጋ፣ እና ቢያንስ አንድ መጠንና ቀለም ያስገቡ።',
    zoomHint: 'የጨርቁን ጥራት ለማየት ማጉያውን ይጠቀሙ።',
    backToShop: 'ወደ መደብር ተመለስ',
    filters: 'ማጣሪያ',
    clearFilters: 'ማጣሪያ አጽዳ',
    colorFilter: 'ቀለም',
    sizeFilter: 'መጠን',
    priceFilter: 'ዋጋ',
    sortBy: 'ደርድር',
    myOrders: 'የትዕዛዝ ክትትል',
    uploadPhotos: 'ፎቶዎችን ይጫኑ',
    analyzeWithAi: 'AI ምስሉንና ቀለሞችን ይለይ',
    categoryManager: 'ምድቦች እና ቅናሾች',
    compare: 'አወዳድር',
    compareTitle: 'ጎን ለጎን የምርት ንጽጽር',
    compareMax: 'ለማወዳደር እስከ 3 ምርቶችን ይምረጡ',
    compareEmpty: 'ለንጽጽር የተመረጡ ምርቶች የሉም። እስከ ሦስት ምርቶች ላይ "አወዳድር" ይጫኑ።',
    compareNow: 'አሁን አወዳድር',
    promoPlaceholder: 'የቅናሽ ኮድ (ለምሳሌ BELIKA10)',
    applyPromo: 'ተግብር',
    paymentMethodLabel: 'የክፍያ ዘዴ',
    payCod: 'በጥሬ ገንዘብ (ሲደርስ / በሱቅ)',
    payTelebirr: 'ቴሌብር (Telebirr)',
    payCbe: 'በባንክ ማስተላለፍ',
    announcementText: 'ከ5,000 ብር በላይ ነጻ የአዲስ አበባ ማድረስ · በBELIKA10 10% ቅናሽ ያግኙ',
  },
};

// ===== v2.5.0 ADVANCED E-COMMERCE DOMAIN RULES & TYPES =====

export type LoyaltyTierId = 'bronze' | 'silver' | 'gold' | 'platinum';

export type LoyaltyTierDefinition = {
  id: LoyaltyTierId;
  name: string;
  nameAm: string;
  minLifetimePoints: number;
  earnMultiplier: number;
  accentHex: string;
  perk: string;
  perkAm: string;
};

export const LOYALTY_TIERS: readonly LoyaltyTierDefinition[] = [
  {
    id: 'bronze',
    name: 'Bronze',
    nameAm: 'ብሮንዝ',
    minLifetimePoints: 0,
    earnMultiplier: 1,
    accentHex: '#8A5A2B',
    perk: 'Earn 1 pt per ETB 100 on delivered orders',
    perkAm: 'ለእያንዳንዱ 100 ብር 1 ነጥብ ያግኙ',
  },
  {
    id: 'silver',
    name: 'Silver',
    nameAm: 'ሲልቨር',
    minLifetimePoints: 500,
    earnMultiplier: 1.25,
    accentHex: '#52525B',
    perk: '1.25× points on every order + priority restock alerts',
    perkAm: '1.25× ነጥብ እና ቅድሚያ የክምችት ማሳወቂያ',
  },
  {
    id: 'gold',
    name: 'Gold',
    nameAm: 'ጎልድ',
    minLifetimePoints: 1500,
    earnMultiplier: 1.5,
    accentHex: '#D9741F',
    perk: '1.5× points + exclusive member vouchers',
    perkAm: '1.5× ነጥብ እና ልዩ የአባላት ቫውቸሮች',
  },
  {
    id: 'platinum',
    name: 'Platinum',
    nameAm: 'ፕላቲኒየም',
    minLifetimePoints: 3500,
    earnMultiplier: 2,
    accentHex: '#24242C',
    perk: '2× points + VIP styling & early collection access',
    perkAm: '2× ነጥብ እና ቀድሞ የአዲስ ስብስብ መዳረሻ',
  },
] as const;

export type LoyaltyRewardOption = {
  id: string;
  pointsCost: number;
  discountType: 'fixed' | 'percent';
  discountValue: number;
  minSubtotal: number;
  label: string;
  labelAm: string;
};

export const LOYALTY_REWARD_OPTIONS: readonly LoyaltyRewardOption[] = [
  {
    id: 'voucher-100',
    pointsCost: 100,
    discountType: 'fixed',
    discountValue: 150,
    minSubtotal: 1000,
    label: 'ETB 150 off (orders ETB 1,000+)',
    labelAm: '150 ብር ቅናሽ (ከ1,000 ብር በላይ)',
  },
  {
    id: 'voucher-250',
    pointsCost: 250,
    discountType: 'fixed',
    discountValue: 450,
    minSubtotal: 2500,
    label: 'ETB 450 off (orders ETB 2,500+)',
    labelAm: '450 ብር ቅናሽ (ከ2,500 ብር በላይ)',
  },
  {
    id: 'voucher-500',
    pointsCost: 500,
    discountType: 'percent',
    discountValue: 15,
    minSubtotal: 3000,
    label: '15% VIP voucher (orders ETB 3,000+)',
    labelAm: '15% ልዩ ቅናሽ ቫውቸር (ከ3,000 ብር በላይ)',
  },
] as const;

export const REFERRAL_BONUS_REFERRER = 150;
export const REFERRAL_BONUS_REFEREE = 100;

export function computeLoyaltyTier(lifetimePoints: number): {
  current: LoyaltyTierDefinition;
  next: LoyaltyTierDefinition | null;
  pointsToNext: number;
  progressPercent: number;
} {
  const safePts = Math.max(0, Math.floor(Number(lifetimePoints) || 0));
  let current = LOYALTY_TIERS[0];
  let next: LoyaltyTierDefinition | null = LOYALTY_TIERS[1] ?? null;
  for (let i = LOYALTY_TIERS.length - 1; i >= 0; i--) {
    if (safePts >= LOYALTY_TIERS[i].minLifetimePoints) {
      current = LOYALTY_TIERS[i];
      next = LOYALTY_TIERS[i + 1] ?? null;
      break;
    }
  }
  if (!next) {
    return { current, next: null, pointsToNext: 0, progressPercent: 100 };
  }
  const span = Math.max(1, next.minLifetimePoints - current.minLifetimePoints);
  const gained = Math.max(0, safePts - current.minLifetimePoints);
  return {
    current,
    next,
    pointsToNext: Math.max(0, next.minLifetimePoints - safePts),
    progressPercent: Math.min(100, Math.round((gained / span) * 100)),
  };
}

export function estimateOrderLoyaltyPoints(orderTotalEtb: number, lifetimePoints = 0): number {
  const safeTotal = Math.max(0, Number(orderTotalEtb) || 0);
  if (safeTotal <= 0) return 0;
  const { current } = computeLoyaltyTier(lifetimePoints);
  const base = Math.max(5, Math.floor(safeTotal / 100));
  return Math.max(5, Math.round(base * current.earnMultiplier));
}

export type LoyaltyLedgerEntry = {
  id: string;
  userId: string;
  pointsDelta: number;
  kind: 'order_earn' | 'redeem' | 'referral_bonus' | 'welcome_referral' | 'admin_adjust';
  refKey?: string;
  description: string;
  descriptionAm: string;
  createdAt: string;
};

export type LoyaltyAccountSummary = {
  points: number;
  lifetimePoints: number;
  tier: LoyaltyTierDefinition;
  nextTier: LoyaltyTierDefinition | null;
  pointsToNext: number;
  progressPercent: number;
  referralCode: string;
  referredByApplied: boolean;
  referralsCount: number;
  personalVouchers: PromoCode[];
  rewardOptions: readonly LoyaltyRewardOption[];
  history: LoyaltyLedgerEntry[];
};

export type PriceAlertRecord = {
  id: string;
  userId: string;
  productId: string;
  targetPrice?: number;
  baselinePrice: number;
  lastNotifiedPrice?: number;
  active: boolean;
  createdAt: string;
};

export type SyncedCartItem = {
  id: string;
  productId: string;
  variantId?: string;
  size: string;
  color: string;
  quantity: number;
  customNote?: string;
};

export type StockTransferStatus = 'pending' | 'in_transit' | 'completed' | 'cancelled';

export type StockTransferRecord = {
  id: string;
  productId: string;
  variantId: string;
  productName: string;
  variantLabel: string;
  fromBranch: BranchDepartment;
  toBranch: BranchDepartment;
  quantity: number;
  status: StockTransferStatus;
  note?: string;
  requestedBy: string;
  completedBy?: string;
  createdAt: string;
  updatedAt: string;
};

export type SupplierRecord = {
  id: string;
  name: string;
  contactName?: string;
  phone?: string;
  email?: string;
  city?: string;
  leadTimeDays: number;
  notes?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type PurchaseOrderItem = {
  productId: string;
  variantId: string;
  productName: string;
  variantLabel: string;
  quantity: number;
  unitCostEtb: number;
};

export type PurchaseOrderStatus = 'draft' | 'ordered' | 'received' | 'cancelled';

export type PurchaseOrderRecord = {
  id: string;
  supplierId: string;
  supplierName: string;
  branch: BranchDepartment;
  status: PurchaseOrderStatus;
  items: PurchaseOrderItem[];
  totalCostEtb: number;
  expectedAt?: string;
  receivedAt?: string;
  note?: string;
  createdBy: string;
  receivedBy?: string;
  createdAt: string;
  updatedAt: string;
};

export type CustomerSegmentId =
  | 'all_customers'
  | 'vip_gold_plus'
  | 'repeat_buyers'
  | 'new_customers'
  | 'at_risk_30d'
  | 'wishlist_active';

export type MarketingCampaignRecord = {
  id: string;
  title: string;
  titleAm: string;
  message: string;
  messageAm: string;
  segment: CustomerSegmentId;
  branch: Department;
  promoCode?: string;
  recipientsCount: number;
  createdBy: string;
  createdAt: string;
};

export type OrderTimelineEvent = {
  id: string;
  kind:
    | 'placed'
    | 'payment'
    | 'confirmed'
    | 'dispatched'
    | 'pin_verified'
    | 'completed'
    | 'cancelled'
    | 'return'
    | 'support';
  title: string;
  titleAm: string;
  detail?: string;
  timestamp: string;
  status: 'done' | 'active' | 'warning' | 'pending';
};

