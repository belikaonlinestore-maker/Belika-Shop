import {
  DEFAULT_BRANCHES,
  DEFAULT_PRODUCTS,
  createDefaultBankAccounts,
  normalizeHeroPromoCards,
  normalizeStoreLocations,
  normalizeStorefrontAnnouncement,
  sanitizePaymentAccountNamesMap,
  sanitizePaymentAccountsMap,
  sanitizePaymentActiveMap,
  type BranchDepartment,
  type BranchInfo,
  type Product,
} from "../data/belikaCatalog";

export function evaluateOpenStatusFromHours(hoursText: string, nowMs: number): boolean | null {
  const clean = hoursText.trim();
  if (!clean) return null;
  const match = clean.match(
    /(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*(?:–|—|-|to)\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i,
  );
  if (!match) return null;
  const toMinutes = (hStr: string, mStr: string | undefined, period: string) => {
    let h = Number(hStr) % 12;
    if (period.toUpperCase() === 'PM') h += 12;
    return h * 60 + Number(mStr ?? 0);
  };
  const openMin = toMinutes(match[1], match[2], match[3]);
  const closeMin = toMinutes(match[4], match[5], match[6]);
  const eat = new Date(nowMs + 3 * 60 * 60 * 1000);
  const eatDay = eat.getUTCDay(); // 0 = Sun, 6 = Sat
  if (/mon\s*(?:–|—|-|to)\s*sat/i.test(clean) && eatDay === 0) return false;
  if (/mon\s*(?:–|—|-|to)\s*fri/i.test(clean) && (eatDay === 0 || eatDay === 6)) return false;
  const nowMin = eat.getUTCHours() * 60 + eat.getUTCMinutes();
  if (closeMin <= openMin) return nowMin >= openMin || nowMin < closeMin;
  return nowMin >= openMin && nowMin < closeMin;
}

export type CustomerView = 'shop' | 'wishlist' | 'cart';

export const BRANCHES_MIGRATION_FLAG = 'belika:v7:branches-step1-sync';
export const CACHE_KEYS = {
  branches: 'belika:v5:branches',
  products: 'belika:v9:products',
  categories: 'belika:v2:categories',
  promos: 'belika:v2:promos',
  orders: 'belika:v2:orders',
  movements: 'belika:v2:movements',
  supportMessages: 'belika:v2:supportMessages',
  shopSales: 'belika:v1:shopSales',
};

export function mergeServerProducts(serverProducts: Product[]): Product[] {
  const defaultsById = new Map(DEFAULT_PRODUCTS.map((p) => [p.id, p]));
  return serverProducts.map((p) => {
    const def = defaultsById.get(p.id);
    if (!def) return p;
    return {
      ...p,
      images: p.images && p.images.length > 0 ? p.images : def.images,
      imageLabels: p.imageLabels && p.imageLabels.length > 0 ? p.imageLabels : def.imageLabels,
      imageLabelsAm:
        p.imageLabelsAm && p.imageLabelsAm.length > 0 ? p.imageLabelsAm : def.imageLabelsAm,
    };
  });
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
    const hasExplicitTiktok = typeof inc?.tiktokUrl === 'string';
    const rawTiktok = hasExplicitTiktok ? inc!.tiktokUrl!.trim() : def.tiktokUrl;
    const heroFeaturedProductId =
      typeof inc?.heroFeaturedProductId === 'string'
        ? inc.heroFeaturedProductId.trim()
        : def.heroFeaturedProductId ?? '';
    const heroTrendingIds = Array.isArray(inc?.heroTrendingIds)
      ? Array.from(
          new Set(
            inc.heroTrendingIds.filter(
              (id): id is string => typeof id === 'string' && id.trim().length > 0,
            ),
          ),
        )
      : [...(def.heroTrendingIds ?? [])];
    const heroPairingIds = Array.isArray(inc?.heroPairingIds)
      ? Array.from(
          new Set(
            inc.heroPairingIds.filter(
              (id): id is string => typeof id === 'string' && id.trim().length > 0,
            ),
          ),
        )
      : [...(def.heroPairingIds ?? [])];

    const storeLocations =
      inc?.storeLocations !== undefined
        ? normalizeStoreLocations(inc.storeLocations)
        : def.storeLocations
          ? normalizeStoreLocations(def.storeLocations)
          : normalizeStoreLocations(undefined, { ...def, ...(inc ?? {}) });

    const paymentAccounts = sanitizePaymentAccountsMap(
      inc?.paymentAccounts && typeof inc.paymentAccounts === 'object'
        ? inc.paymentAccounts
        : def.paymentAccounts,
    );
    const paymentAccountNames = sanitizePaymentAccountNamesMap(
      inc?.paymentAccountNames && typeof inc.paymentAccountNames === 'object'
        ? inc.paymentAccountNames
        : def.paymentAccountNames,
    );

    const mergedBranch: BranchInfo = {
      ...def,
      ...(inc ?? {}),
      department: dep,
      coords: inc?.coords?.lat && inc?.coords?.lng ? inc.coords : def.coords,
      tiktokUrl: rawTiktok,
      supportPhone: '',
      heroFeaturedProductId,
      heroTrendingIds,
      heroPairingIds,
      storeLocations,
      bankAccounts: mergedBanks,
      cbeAccount: typeof mergedBanks.cbe === 'string' ? mergedBanks.cbe : def.cbeAccount,
      paymentLogos:
        inc?.paymentLogos && typeof inc.paymentLogos === 'object'
          ? { ...inc.paymentLogos }
          : def.paymentLogos ?? {},
      paymentAccounts,
      paymentAccountNames,
      storefrontAnnouncement: normalizeStorefrontAnnouncement(
        inc?.storefrontAnnouncement ?? def.storefrontAnnouncement,
      ),
      heroPromoCards: normalizeHeroPromoCards(inc?.heroPromoCards ?? def.heroPromoCards),
      deliveryPricing:
        inc?.deliveryPricing && typeof inc.deliveryPricing === 'object'
          ? {
              flatRate: typeof inc.deliveryPricing.flatRate === 'number' ? inc.deliveryPricing.flatRate : def.deliveryPricing?.flatRate ?? 150,
              freeThreshold: typeof inc.deliveryPricing.freeThreshold === 'number' ? inc.deliveryPricing.freeThreshold : def.deliveryPricing?.freeThreshold ?? 5000,
              areaRates: inc.deliveryPricing.areaRates && typeof inc.deliveryPricing.areaRates === 'object'
                ? { ...inc.deliveryPricing.areaRates }
                : { ...(def.deliveryPricing?.areaRates ?? {}) },
            }
          : def.deliveryPricing ? { ...def.deliveryPricing } : undefined,
    };
    mergedBranch.paymentActive = sanitizePaymentActiveMap(
      mergedBranch,
      inc?.paymentActive && typeof inc.paymentActive === 'object'
        ? inc.paymentActive
        : def.paymentActive,
    );
    out[dep] = mergedBranch;
  }
  return out;
}

export function loadInitialBranches(): Record<BranchDepartment, BranchInfo> {
  const stored = safeLoad<Record<BranchDepartment, BranchInfo>>(
    CACHE_KEYS.branches,
    DEFAULT_BRANCHES,
  );
  const normalized = normalizeBranchMap(stored);
  try {
    const migrated = window.localStorage.getItem(BRANCHES_MIGRATION_FLAG);
    if (!migrated) {
      window.localStorage.setItem(BRANCHES_MIGRATION_FLAG, '1');
      window.localStorage.setItem(CACHE_KEYS.branches, JSON.stringify(normalized));
    }
  } catch {
    // Ignore storage access errors
  }
  return normalized;
}

export function safeLoad<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (Array.isArray(fallback)) {
      return Array.isArray(parsed) ? (parsed as T) : fallback;
    }
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

export function loadInitialProducts(): Product[] {
  const stored = safeLoad<Product[]>(CACHE_KEYS.products, DEFAULT_PRODUCTS);
  const defaultsById = new Map(DEFAULT_PRODUCTS.map((p) => [p.id, p]));
  const normalizedStored = stored.map((p) => {
    const def = defaultsById.get(p.id);
    if (!def) return p;
    return {
      ...p,
      nameAm: def.nameAm || p.nameAm,
      sizeGuidanceAm: def.sizeGuidanceAm || p.sizeGuidanceAm,
      name: def.name || p.name,
      category: def.category || p.category,
      subcategory: def.subcategory || p.subcategory,
      brand: def.brand || p.brand,
      images: def.images && def.images.length > 0 ? def.images : p.images,
      isSample: false,
      price: def.price !== undefined ? def.price : p.price,
    };
  });
  if (!Array.isArray(normalizedStored) || normalizedStored.length === 0) {
    return DEFAULT_PRODUCTS;
  }
  const existingIds = new Set(normalizedStored.map((p) => p.id));
  const missingSamples = DEFAULT_PRODUCTS.filter((p) => !existingIds.has(p.id));
  if (missingSamples.length > 0) {
    return [...normalizedStored, ...missingSamples];
  }
  return normalizedStored;
}

