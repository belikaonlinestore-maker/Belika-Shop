import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Flame,
  Heart,
  LayoutGrid,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  Scale,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store,
  Truck,
  User,
  X,
} from 'lucide-react';
import expoAppSource from '../expo/App.tsx?raw';
import handoffGuideSource from '../HANDOFF_SETUP.md?raw';
import {
  AppNotification,
  AuthUser,
  BELIKA_SHOP_COORDS,
  BranchDepartment,
  BranchInfo,
  branchServesDepartment,
  calculateDeliveryFeeDetail,
  CartItem,
  CATEGORY_THUMBNAILS,
  colorSwatchHex,
  computeDistanceKm,
  COPY,
  createDefaultBankAccounts,
  CustomerAddress,
  CustomerProfile,
  DEFAULT_BRANCHES,
  DEFAULT_CATEGORIES,
  DEFAULT_PRODUCTS,
  DEFAULT_PROMO_CODES,
  DeliveryCoordinates,
  DeliveryProvider,
  Department,
  estimateAddisDeliveryFee,
  formatFooterBranchLines,
  FREE_DELIVERY_THRESHOLD,
  getActivePaymentMethods,
  getContextualSizes,
  HERO_PROMO_SLIDES,
  HeroPromoSlide,
  isProductPubliclyApproved,
  Language,
  matchesCategoryFilter,
  normalizeCategoryKey,
  normalizeStoreLocations,
  OrderStatus,
  PaymentMethod,
  PriceBand,
  Product,
  ProductReview,
  PromoCode,
  resolveFooterStoreBranches,
  sanitizeRealBranchField,
  ShopSale,
  SortOption,
  StockMovement,
  STORAGE_KEYS,
  StoreCategory,
  StoreOrder,
  SupportMessage,
} from './data/belikaCatalog';
import { StaffConsole } from './components/StaffConsole';
import { WaitlistManager, WaitlistProvider } from './components/WaitlistManager';
import { CameraSearchModal } from './components/CameraSearchModal';
import { SelectedDeliveryLocation } from './components/DeliveryAddressMap';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { BagDrawer } from './components/BagDrawer';
import { CategoryDrawer } from './components/CategoryDrawer';
import { FilterDrawer } from './components/FilterDrawer';
import { CompareModal } from './components/CompareModal';
import { CheckoutView } from './components/CheckoutView';
import { PaymentLogoBadge } from './components/PaymentLogoBadge';
import {
  AuthAccountModal,
  ExpoExportModal,
  SupportModal,
  TrackingReceiptModal,
  TrackOrderLookupModal,
} from './components/AccountAndSupportModals';
import { fileToOptimizedDataUrl } from './utils/imageHelper';
import belikaLogoTransparent from './assets/belika_logo_transparent.png';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { BelikaWordmark, TelegramIcon, TikTokIcon } from './components/BrandIcons';

type CustomerView = 'shop' | 'wishlist' | 'cart';

const BRANCHES_MIGRATION_FLAG = 'belika:v7:branches-step1-sync';
const CACHE_KEYS = {
  branches: 'belika:v5:branches',
  products: 'belika:v8:products',
  categories: 'belika:v2:categories',
  promos: 'belika:v2:promos',
  orders: 'belika:v2:orders',
  movements: 'belika:v2:movements',
  supportMessages: 'belika:v2:supportMessages',
  shopSales: 'belika:v1:shopSales',
};

function mergeServerProducts(serverProducts: Product[]): Product[] {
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

function normalizeBranchMap(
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

    out[dep] = {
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
      paymentActive:
        inc?.paymentActive && typeof inc.paymentActive === 'object'
          ? { ...inc.paymentActive }
          : def.paymentActive ?? {},
      paymentAccounts:
        inc?.paymentAccounts && typeof inc.paymentAccounts === 'object'
          ? { ...inc.paymentAccounts }
          : def.paymentAccounts ?? {},
      paymentAccountNames:
        inc?.paymentAccountNames && typeof inc.paymentAccountNames === 'object'
          ? { ...inc.paymentAccountNames }
          : def.paymentAccountNames ?? {},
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
  }
  return out;
}

function loadInitialBranches(): Record<BranchDepartment, BranchInfo> {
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

function safeLoad<T>(key: string, fallback: T): T {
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

function loadInitialProducts(): Product[] {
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

// Storefront quick-discovery pills are rendered directly below search & filters

export default function App() {
  const [language, setLanguage] = useState<Language>('en');
  const [view, setView] = useState<CustomerView>('shop');
  const [department, setDepartment] = useState<Department>(() => {
    try {
      const dept = new URLSearchParams(window.location.search).get('dept');
      if (dept === 'Men' || dept === 'Women' || dept === 'Kids' || dept === 'All') return dept;
    } catch {
      // ignore URL error
    }
    return 'All';
  });
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('All');
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [showAnnouncement, setShowAnnouncement] = useState(true);

  // Filters & Grid Density
  const [showFilters, setShowFilters] = useState(false);
  const [colorFilter, setColorFilter] = useState<string>('All');
  const [sizeFilter, setSizeFilter] = useState<string>('All');
  const [priceBand, setPriceBand] = useState<PriceBand>('all');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [dealsOnly, setDealsOnly] = useState(false);
  const [trendingOnly, setTrendingOnly] = useState(false);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [gridColumns, setGridColumns] = useState<3 | 4>(4);

  // Persisted Store State
  const [products, setProducts] = useState<Product[]>(loadInitialProducts);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(true);
  const [categories, setCategories] = useState<StoreCategory[]>(() =>
    safeLoad<StoreCategory[]>(CACHE_KEYS.categories, DEFAULT_CATEGORIES),
  );
  const [promos, setPromos] = useState<PromoCode[]>(() =>
    safeLoad<PromoCode[]>(CACHE_KEYS.promos, DEFAULT_PROMO_CODES),
  );
  const [favorites, setFavorites] = useState<string[]>(() =>
    safeLoad<string[]>(STORAGE_KEYS.favorites, []),
  );
  const favoritesRef = useRef<string[]>(favorites);
  favoritesRef.current = favorites;
  const syncedWishlistUserIdRef = useRef<string | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<CustomerAddress[]>([]);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() =>
    safeLoad<string[]>(STORAGE_KEYS.recentlyViewed, []),
  );
  const [cartItems, setCartItems] = useState<CartItem[]>(() =>
    safeLoad<CartItem[]>(STORAGE_KEYS.cart, []),
  );
  const [orders, setOrders] = useState<StoreOrder[]>(() =>
    safeLoad<StoreOrder[]>(CACHE_KEYS.orders, []),
  );
  const [movements, setMovements] = useState<StockMovement[]>(() =>
    safeLoad<StockMovement[]>(CACHE_KEYS.movements, []),
  );
  const [shopSales, setShopSales] = useState<ShopSale[]>(() =>
    safeLoad<ShopSale[]>(CACHE_KEYS.shopSales, []),
  );
  const [customerProfile, setCustomerProfile] = useState<CustomerProfile>(() =>
    safeLoad<CustomerProfile>(STORAGE_KEYS.profile, { name: '', phone: '' }),
  );
  const [branches, setBranches] = useState<Record<BranchDepartment, BranchInfo>>(
    loadInitialBranches,
  );
  const activeBranchInfo = department === 'All' ? branches.Women : branches[department];
  const [supportMessages, setSupportMessages] = useState<SupportMessage[]>(() =>
    safeLoad<SupportMessage[]>(CACHE_KEYS.supportMessages, []),
  );

  // Role-based Auth State
  const [authToken, setAuthToken] = useState<string>(() => {
    try {
      return window.sessionStorage.getItem('belika_session_token_v1') || '';
    } catch {
      return '';
    }
  });
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authStatus, setAuthStatus] = useState<{
    hasOwner: boolean;
    ownerIdentifier?: string | null;
    passcodeRequired: boolean;
    chapaConfigured?: boolean;
  }>({
    hasOwner: true,
    ownerIdentifier: null,
    passcodeRequired: false,
    chapaConfigured: false,
  });
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'claim-owner'>('signin');
  const [authName, setAuthName] = useState('');
  const [authIdentifier, setAuthIdentifier] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirmPassword, setAuthConfirmPassword] = useState('');
  const [authPasscode, setAuthPasscode] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showOtpStep, setShowOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [pendingOtpEmail, setPendingOtpEmail] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [resetStep, setResetStep] = useState<'request' | 'verify' | 'passcode' | null>(null);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetOwnerPasscode, setResetOwnerPasscode] = useState('');
  const [devResetHint, setDevResetHint] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);

  // Interactive Storefront & Modals State
  const [activeHeroIdx, setActiveHeroIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [heroImageErrorId, setHeroImageErrorId] = useState<string | null>(null);
  const heroTouchStartXRef = useRef<number | null>(null);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [expandedFooterChannel, setExpandedFooterChannel] = useState<'telegram' | 'tiktok' | null>(null);
  const [showFooterDeptMenu, setShowFooterDeptMenu] = useState(false);
  const [selectedFooterBranchId, setSelectedFooterBranchId] = useState<string>('megenagna');
  const [showFooterBranchMenu, setShowFooterBranchMenu] = useState(false);
  const [showBranchDrawer, setShowBranchDrawer] = useState(false);
  const [branchDrawerFilter, setBranchDrawerFilter] = useState<'All' | BranchDepartment>('All');
  const [expandedDrawerBranchId, setExpandedDrawerBranchId] = useState<string | null>(null);
  const [showBagDrawer, setShowBagDrawer] = useState(false);
  const [showCategoryDrawer, setShowCategoryDrawer] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);

  // Product Detail Modal Selection
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [detailInitialColor, setDetailInitialColor] = useState<string | null>(null);
  const [detailInitialSize, setDetailInitialSize] = useState<string | null>(null);

  // Daily Seasonal Offer Countdown anchored to real Addis Ababa (EAT, UTC+3) midnight
  const computeEatDayRemaining = () => {
    const eatOffsetMs = 3 * 60 * 60 * 1000;
    const nowEat = Date.now() + eatOffsetMs;
    const msPerDay = 24 * 60 * 60 * 1000;
    const remainingSec = Math.max(0, Math.floor((msPerDay - (nowEat % msPerDay)) / 1000));
    return {
      hours: Math.floor(remainingSec / 3600),
      minutes: Math.floor((remainingSec % 3600) / 60),
      seconds: remainingSec % 60,
    };
  };
  const [flashTime, setFlashTime] = useState(computeEatDayRemaining);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setFlashTime(computeEatDayRemaining());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Checkout, Promos, Payments, Delivery State
  const [customerName, setCustomerName] = useState(() => customerProfile.name || '');
  const [customerPhone, setCustomerPhone] = useState(() => customerProfile.phone || '');
  const [customerEmail, setCustomerEmail] = useState(() => customerProfile.email || '');
  const [saveProfileInfo, setSaveProfileInfo] = useState(true);
  const [fulfillment, setFulfillment] = useState<'pickup' | 'delivery'>('delivery');
  const [deliveryProvider, setDeliveryProvider] = useState<DeliveryProvider>('mela');
  const [deliveryCity, setDeliveryCity] = useState<string>(
    () => customerProfile.preferredCity || 'Addis Ababa',
  );
  const [customCityInput, setCustomCityInput] = useState('');
  const [deliverySubcity, setDeliverySubcity] = useState<string>(
    () => customerProfile.preferredSubcity || 'Bole Subcity',
  );
  const [gpsLoading, setGpsLoading] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentProofImage, setPaymentProofImage] = useState<string | null>(null);
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null);
  const [deliveryAddress, setDeliveryAddress] = useState(
    () => customerProfile.preferredAddress || '',
  );
  const [deliveryLandmark, setDeliveryLandmark] = useState(
    () => customerProfile.preferredLandmark || '',
  );
  const [deliveryCoords, setDeliveryCoords] = useState<DeliveryCoordinates | undefined>(
    () => customerProfile.preferredCoords,
  );
  const [deliveryZone, setDeliveryZone] = useState<string | undefined>(
    () => customerProfile.preferredZone,
  );
  const [deliveryDistanceKm, setDeliveryDistanceKm] = useState<number | undefined>(
    () => customerProfile.preferredDistanceKm,
  );
  const [estimatedDeliveryFee, setEstimatedDeliveryFee] = useState<number>(
    () => customerProfile.preferredFee || 0,
  );

  // Customer Support Modal
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [supportOrderId, setSupportOrderId] = useState<string | undefined>(undefined);
  const [supportDepartment, setSupportDepartment] = useState<Department>('Women');
  const [supportTopic, setSupportTopic] = useState('Check Payment');
  const [supportBody, setSupportBody] = useState('');
  const [supportContact, setSupportContact] = useState(() => customerProfile.phone || '');
  const [supportSending, setSupportSending] = useState(false);

  // Utility Modals & Feedback
  const [trackingOrder, setTrackingOrder] = useState<StoreOrder | null>(null);
  const [showTrackLookupModal, setShowTrackLookupModal] = useState(false);
  const [trackLookupOrderId, setTrackLookupOrderId] = useState<string | undefined>(undefined);
  const [orderNotice, setOrderNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [showExpoModal, setShowExpoModal] = useState(false);
  const [downloadTab, setDownloadTab] = useState<'expo' | 'handoff'>('expo');
  const [downloadingZip, setDownloadingZip] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [showCameraSearch, setShowCameraSearch] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const catalogRef = useRef<HTMLDivElement>(null);
  const newArrivalsRailRef = useRef<HTMLDivElement>(null);
  const flashRailRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  const footerDeptMenuRef = useRef<HTMLDivElement>(null);
  const footerBranchMenuRef = useRef<HTMLDivElement>(null);
  const t = COPY[language];

  useEffect(() => {
    if (!showFooterDeptMenu && !showFooterBranchMenu && !showBranchDrawer) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (
        showFooterDeptMenu &&
        footerDeptMenuRef.current &&
        !footerDeptMenuRef.current.contains(target)
      ) {
        setShowFooterDeptMenu(false);
      }
      if (
        showFooterBranchMenu &&
        footerBranchMenuRef.current &&
        !footerBranchMenuRef.current.contains(target)
      ) {
        setShowFooterBranchMenu(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowFooterDeptMenu(false);
        setShowFooterBranchMenu(false);
        setShowBranchDrawer(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showFooterDeptMenu, showFooterBranchMenu, showBranchDrawer]);
  const isStaffUser = currentUser?.role === 'merchant' || currentUser?.role === 'owner';

  const buildAuthHeaders = (includeJson = false): Record<string, string> => {
    const headers: Record<string, string> = {
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (includeJson) headers['Content-Type'] = 'application/json';
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    return headers;
  };

  const scrollToCatalog = () => {
    catalogRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleRefreshToHome = () => {
    setView('shop');
    setDepartment('All');
    setSelectedCategory('All');
    setSelectedSubcategory('All');
    setQuery('');
    setSearchFocused(false);
    setColorFilter('All');
    setSizeFilter('All');
    setPriceBand('all');
    setSortBy('featured');
    setDealsOnly(false);
    setTrendingOnly(false);
    setInStockOnly(false);
    setActiveHeroIdx(0);
    setExpandedFooterChannel(null);
    setShowFooterDeptMenu(false);
    setShowFooterBranchMenu(false);
    setShowAnnouncement(true);
    setShowBagDrawer(false);
    setShowCategoryDrawer(false);
    setShowFilters(false);
    setShowCameraSearch(false);
    setShowCompareModal(false);
    setShowAuthModal(false);
    setSelectedProduct(null);
    setTrackingOrder(null);
    setShowSupportModal(false);
    setShowExpoModal(false);
    setShowAdminModal(false);

    window.scrollTo({ top: 0, behavior: 'smooth' });

    fetch('/api/store/branches')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.branches) {
          setBranches(normalizeBranchMap(data.branches));
        }
      })
      .catch(() => {});

    fetch('/api/products')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.products) && data.products.length > 0) {
          setProducts(mergeServerProducts(data.products as Product[]));
        }
      })
      .catch(() => {});

    fetch('/api/categories')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.categories) && data.categories.length > 0) {
          setCategories(data.categories as StoreCategory[]);
        }
      })
      .catch(() => {});

    fetch('/api/promos')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.promos)) {
          setPromos(data.promos as PromoCode[]);
        }
      })
      .catch(() => {});

    if (currentUser) {
      fetch('/api/orders', { credentials: 'include', headers: buildAuthHeaders() })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (Array.isArray(data?.orders)) {
            const serverOrders = data.orders as StoreOrder[];
            const serverIds = new Set(serverOrders.map((o) => o.id));
            setOrders((prev) => [
              ...serverOrders,
              ...prev.filter((o) => !serverIds.has(o.id)),
            ]);
          }
        })
        .catch(() => {});

      fetch('/api/notifications', { credentials: 'include', headers: buildAuthHeaders() })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (Array.isArray(data?.notifications)) {
            setNotifications(data.notifications as AppNotification[]);
            setUnreadNotificationCount(Number(data.unreadCount) || 0);
          }
        })
        .catch(() => {});
    }

    if (isStaffUser) {
      fetch('/api/admin/products', { credentials: 'include', headers: buildAuthHeaders() })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (Array.isArray(data?.products)) {
            setProducts(mergeServerProducts(data.products as Product[]));
          }
        })
        .catch(() => {});

      fetch('/api/stock-movements', { credentials: 'include', headers: buildAuthHeaders() })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (Array.isArray(data?.movements)) {
            setMovements(data.movements as StockMovement[]);
          }
        })
        .catch(() => {});

      fetch('/api/admin/shop-sales', { credentials: 'include', headers: buildAuthHeaders() })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (Array.isArray(data?.sales)) {
            setShopSales(data.sales as ShopSale[]);
          }
        })
        .catch(() => {});

      fetch('/api/support', { credentials: 'include', headers: buildAuthHeaders() })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (Array.isArray(data?.messages)) {
            setSupportMessages(data.messages);
          }
        })
        .catch(() => {});
    }
  };

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/store/branches')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.branches) {
          setBranches(normalizeBranchMap(data.branches));
        }
      })
      .catch(() => {});

    fetch('/api/products')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.products) && data.products.length > 0) {
          setProducts(mergeServerProducts(data.products as Product[]));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCatalogLoading(false);
      });

    fetch('/api/categories')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.categories) && data.categories.length > 0) {
          setCategories(data.categories as StoreCategory[]);
        }
      })
      .catch(() => {});

    fetch('/api/promos')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.promos)) {
          setPromos(data.promos as PromoCode[]);
        }
      })
      .catch(() => {});

    fetch('/api/auth/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setAuthStatus({
            hasOwner: Boolean(data.hasOwner),
            ownerIdentifier: typeof data.ownerIdentifier === 'string' ? data.ownerIdentifier : null,
            passcodeRequired: Boolean(data.passcodeRequired),
            chapaConfigured: Boolean(data.chapaConfigured),
          });
        }
      })
      .catch(() => {});

    const meHeaders: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
    if (authToken) meHeaders.Authorization = `Bearer ${authToken}`;
    fetch('/api/auth/me', { credentials: 'include', headers: meHeaders })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.user) {
          const restored = data.user as AuthUser;
          setCurrentUser(restored);
          if (typeof data.token === 'string' && data.token.trim()) {
            setAuthToken(data.token.trim());
            try {
              window.sessionStorage.setItem('belika_session_token_v1', data.token.trim());
            } catch {
              // ignore storage quota errors
            }
          }
          if (restored.name) setCustomerName((prev) => prev || restored.name);
          if (restored.phone) setCustomerPhone((prev) => prev || restored.phone || '');
          if (restored.email) setCustomerEmail((prev) => prev || restored.email || '');
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;

    fetch('/api/orders', { credentials: 'include', headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.orders)) {
          const serverOrders = data.orders as StoreOrder[];
          const serverIds = new Set(serverOrders.map((o) => o.id));
          setOrders((prev) => [
            ...serverOrders,
            ...prev.filter((o) => !serverIds.has(o.id)),
          ]);
        }
      })
      .catch(() => {});

    fetch('/api/notifications', { credentials: 'include', headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.notifications)) {
          setNotifications(data.notifications as AppNotification[]);
          setUnreadNotificationCount(Number(data.unreadCount) || 0);
        }
      })
      .catch(() => {});

    fetch('/api/customer/addresses', { credentials: 'include', headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.addresses)) {
          const list = data.addresses as CustomerAddress[];
          setSavedAddresses(list);
          const defAddr = list.find((a) => a.isDefault) ?? list[0];
          if (defAddr) {
            setDeliveryAddress((prev) => {
              if (prev.trim()) return prev;
              setDeliveryCity(defAddr.city);
              if (defAddr.subcity) setDeliverySubcity(defAddr.subcity);
              if (defAddr.landmark) setDeliveryLandmark(defAddr.landmark);
              if (defAddr.coords) setDeliveryCoords(defAddr.coords);
              return defAddr.address;
            });
          }
        }
      })
      .catch(() => {});

    if (syncedWishlistUserIdRef.current !== currentUser.id) {
      syncedWishlistUserIdRef.current = currentUser.id;
      const localDraftIds = favoritesRef.current.slice(0, 50);
      const wishlistReq =
        localDraftIds.length > 0
          ? fetch('/api/customer/wishlist/sync', {
              method: 'POST',
              credentials: 'include',
              headers: { ...headers, 'Content-Type': 'application/json' },
              body: JSON.stringify({ productIds: localDraftIds }),
            })
          : fetch('/api/customer/wishlist', { credentials: 'include', headers });
      wishlistReq
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (Array.isArray(data?.productIds)) {
            setFavorites(data.productIds as string[]);
          }
        })
        .catch(() => {});
    }

    if (!isStaffUser) return;
    fetch('/api/admin/products', { credentials: 'include', headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.products)) {
          setProducts(mergeServerProducts(data.products as Product[]));
        }
      })
      .catch(() => {});

    fetch('/api/stock-movements', { credentials: 'include', headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.movements)) {
          setMovements(data.movements as StockMovement[]);
        }
      })
      .catch(() => {});

    fetch('/api/admin/shop-sales', { credentials: 'include', headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.sales)) {
          setShopSales(data.sales as ShopSale[]);
        }
      })
      .catch(() => {});

    fetch('/api/support', { credentials: 'include', headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.messages)) {
          setSupportMessages(data.messages);
        }
      })
      .catch(() => {});
  }, [currentUser, authToken, isStaffUser]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CACHE_KEYS.products, JSON.stringify(products));
      window.localStorage.setItem(CACHE_KEYS.categories, JSON.stringify(categories));
      window.localStorage.setItem(CACHE_KEYS.promos, JSON.stringify(promos));
      window.localStorage.setItem(STORAGE_KEYS.favorites, JSON.stringify(favorites));
      window.localStorage.setItem(
        STORAGE_KEYS.recentlyViewed,
        JSON.stringify(recentlyViewedIds),
      );
      window.localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(cartItems));
      const slimOrders = orders.map(({ paymentProofImage: _proof, ...rest }) => rest);
      window.localStorage.setItem(CACHE_KEYS.orders, JSON.stringify(slimOrders));
      window.localStorage.setItem(CACHE_KEYS.movements, JSON.stringify(movements));
      window.localStorage.setItem(CACHE_KEYS.shopSales, JSON.stringify(shopSales));
      window.localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(customerProfile));
      window.localStorage.setItem(CACHE_KEYS.branches, JSON.stringify(branches));
      window.localStorage.setItem(CACHE_KEYS.supportMessages, JSON.stringify(supportMessages));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    products,
    categories,
    promos,
    favorites,
    recentlyViewedIds,
    cartItems,
    orders,
    movements,
    shopSales,
    customerProfile,
    branches,
    supportMessages,
  ]);

  const publishedProducts = useMemo(
    () => products.filter((product) => isProductPubliclyApproved(product)),
    [products],
  );

  const dynamicHeroSlides = useMemo<HeroPromoSlide[]>(() => {
    const withPhotos = publishedProducts
      .filter((p) => Array.isArray(p.images) && p.images.length > 0)
      .slice()
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));

    const pickedIds = new Set<string>();

    const findForDept = (dept: 'Women' | 'Men' | 'Kids') => {
      const configuredId = branches[dept]?.heroFeaturedProductId?.trim();
      if (configuredId) {
        const configured = withPhotos.find((p) => p.department === dept && p.id === configuredId);
        if (configured) {
          pickedIds.add(configured.id);
          return configured;
        }
      }
      const uploaded = withPhotos.find(
        (p) => p.department === dept && p.isSample !== true && !pickedIds.has(p.id),
      );
      if (uploaded) {
        pickedIds.add(uploaded.id);
        return uploaded;
      }
      const fallbackDept = withPhotos.find((p) => p.department === dept && !pickedIds.has(p.id));
      if (fallbackDept) {
        pickedIds.add(fallbackDept.id);
        return fallbackDept;
      }
      return null;
    };

    const womenItem = findForDept('Women');
    const menItem = findForDept('Men');
    const kidsItem = findForDept('Kids');
    const dealOrNewestItem =
      withPhotos.find(
        (p) =>
          !pickedIds.has(p.id) &&
          ((p.compareAtPrice && p.compareAtPrice > p.price) || p.badge === 'Flash Drop'),
      ) ||
      withPhotos.find((p) => !pickedIds.has(p.id)) ||
      womenItem ||
      null;

    const buildSlide = (
      defaultSlide: HeroPromoSlide,
      product: Product | null,
    ): HeroPromoSlide => {
      if (!product || !product.images || product.images.length === 0) {
        return defaultSlide;
      }
      const discountPct =
        product.compareAtPrice && product.compareAtPrice > product.price
          ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
          : null;

      const deptLabelEn =
        product.department === 'Women' ? 'WOMEN' : product.department === 'Men' ? 'MEN' : 'KIDS';
      const deptLabelAm =
        product.department === 'Women'
          ? 'ሴቶች'
          : product.department === 'Men'
            ? 'ወንዶች'
            : 'ልጆች';

      return {
        ...defaultSlide,
        id: `${defaultSlide.id}-${product.id}`,
        department: product.department,
        badgeEn: `BELIKA ${deptLabelEn} · NEW EDIT`,
        badgeAm: `ቤሊካ ${deptLabelAm} · አዲስ`,
        titleEn: product.name,
        titleAm: product.nameAm || product.name,
        subtitleEn: discountPct
          ? `ETB ${product.price.toLocaleString()} · Save ${discountPct}% · Code BELIKA10`
          : `ETB ${product.price.toLocaleString()} · Free Addis delivery 5,000+`,
        subtitleAm: discountPct
          ? `ETB ${product.price.toLocaleString()} · ${discountPct}% ቅናሽ · ኮድ BELIKA10`
          : `ETB ${product.price.toLocaleString()} · ከ5,000 ብር በላይ ነጻ ማድረስ`,
        ctaEn: 'Shop Look',
        ctaAm: 'አሁን ይግዙ',
        image: product.images[0],
        accentHex: defaultSlide.accentHex,
        featuredProduct: product,
      };
    };

    return [
      buildSlide(HERO_PROMO_SLIDES[0], womenItem),
      buildSlide(HERO_PROMO_SLIDES[1], menItem),
      buildSlide(HERO_PROMO_SLIDES[2], kidsItem),
      buildSlide(HERO_PROMO_SLIDES[3], dealOrNewestItem),
    ];
  }, [publishedProducts, branches]);

  useEffect(() => {
    if (heroPaused || view !== 'shop' || department !== 'All' || query.trim() || showAdminModal) return;
    const interval = window.setInterval(() => {
      setActiveHeroIdx((prev) => (prev + 1) % dynamicHeroSlides.length);
    }, 5200);
    return () => window.clearInterval(interval);
  }, [heroPaused, view, department, query, showAdminModal, dynamicHeroSlides.length]);

  useEffect(() => {
    if (!showAdminModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAdminModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showAdminModal]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const initialDeepLinkHandledRef = useRef(false);
  useEffect(() => {
    if (initialDeepLinkHandledRef.current) return;
    initialDeepLinkHandledRef.current = true;
    try {
      const params = new URLSearchParams(window.location.search);
      const trackParam = params.get('track');
      if (trackParam) {
        setTrackLookupOrderId(trackParam.toUpperCase());
        setShowTrackLookupModal(true);
      }
      const productIdParam = params.get('product');
      if (productIdParam) {
        const match = products.find((p) => p.id === productIdParam);
        if (match) {
          const prefColor = params.get('color') || undefined;
          const prefSize = params.get('size') || undefined;
          openProductDetails(match, prefColor, prefSize);
        }
      }
    } catch {
      // ignore URL parse errors
    }
  }, [products]);

  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (department !== 'All') {
        url.searchParams.set('dept', department);
      } else {
        url.searchParams.delete('dept');
      }
      if (selectedProduct) {
        url.searchParams.set('product', selectedProduct.id);
      } else {
        url.searchParams.delete('product');
        url.searchParams.delete('color');
        url.searchParams.delete('size');
      }
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // ignore history errors
    }
  }, [department, selectedProduct]);

  const downloadZipFromApi = async (endpoint: string, filename: string) => {
    const triggerDirectTicketDownload = async (): Promise<boolean> => {
      try {
        const kind = endpoint.includes('export-expo')
          ? 'expo'
          : endpoint.includes('audit-report.md')
            ? 'audit-md'
            : endpoint.includes('audit-report.pdf')
              ? 'audit-pdf'
              : 'project';
        const ticketRes = await fetch('/api/export/ticket', {
          method: 'POST',
          credentials: 'include',
          cache: 'no-store',
          headers: buildAuthHeaders(true),
          body: JSON.stringify({ kind }),
        });
        if (!ticketRes.ok) return false;
        const ticketData = (await ticketRes.json().catch(() => null)) as { ticket?: string } | null;
        if (!ticketData?.ticket) return false;
        const link = document.createElement('a');
        link.href = `${endpoint}?ticket=${encodeURIComponent(ticketData.ticket)}`;
        link.download = filename;
        link.rel = 'noopener';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setToast(`Started browser download for ${filename}`);
        return true;
      } catch {
        return false;
      }
    };

    try {
      setDownloadError(null);
      setDownloadingZip(filename);
      setToast(`Preparing ${filename}...`);
      const res = await fetch(endpoint, {
        credentials: 'include',
        cache: 'no-store',
        headers: buildAuthHeaders(),
      });
      if (!res.ok) {
        const rawText = await res.text().catch(() => '');
        let parsedError = '';
        try {
          const parsed = JSON.parse(rawText) as { error?: string };
          parsedError = parsed?.error || '';
        } catch {
          parsedError = '';
        }
        if (res.status !== 403 && (await triggerDirectTicketDownload())) {
          return;
        }
        throw new Error(parsedError || `Download failed (HTTP ${res.status})`);
      }
      const blob = await res.blob();
      if (!blob || blob.size === 0) {
        if (await triggerDirectTicketDownload()) {
          return;
        }
        throw new Error(`Received empty archive for ${filename}`);
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setToast(`Downloaded ${filename} (${(blob.size / (1024 * 1024)).toFixed(1)} MB)`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : `Could not download ${filename}`;
      if (
        !msg.toLowerCase().includes('owner') &&
        !msg.toLowerCase().includes('disabled') &&
        (await triggerDirectTicketDownload())
      ) {
        return;
      }
      setDownloadError(msg);
      setToast(msg);
    } finally {
      setDownloadingZip(null);
    }
  };

  const validCartItems = useMemo(
    () =>
      cartItems.filter((item) => {
        if (item.quantity <= 0) return false;
        const prod = products.find((candidate) => candidate.id === item.productId);
        return Boolean(
          prod &&
            prod.status !== 'draft' &&
            prod.price > 0 &&
            isProductPubliclyApproved(prod),
        );
      }),
    [cartItems, products],
  );

  useEffect(() => {
    if (!catalogLoading && products.length > 0 && validCartItems.length !== cartItems.length) {
      setCartItems(validCartItems);
    }
  }, [catalogLoading, products.length, validCartItems, cartItems.length]);

  const cartCount = useMemo(
    () => validCartItems.reduce((count, item) => count + item.quantity, 0),
    [validCartItems],
  );

  const cartSubtotal = useMemo(
    () =>
      validCartItems.reduce((total, item) => {
        const product = products.find((candidate) => candidate.id === item.productId);
        return total + (product?.price ?? 0) * item.quantity;
      }, 0),
    [validCartItems, products],
  );

  const activePromo = useMemo(() => {
    if (!appliedPromoCode) return null;
    const found = promos.find(
      (p) => p.active && p.code.toUpperCase() === appliedPromoCode.toUpperCase(),
    );
    if (!found) return null;
    if (found.minSubtotal && cartSubtotal < found.minSubtotal) return null;
    return found;
  }, [appliedPromoCode, promos, cartSubtotal]);

  const promoDiscountAmount = useMemo(() => {
    if (!activePromo || cartSubtotal <= 0) return 0;
    if (activePromo.type === 'percent') {
      return Math.round((cartSubtotal * activePromo.value) / 100);
    }
    return Math.min(cartSubtotal, activePromo.value);
  }, [activePromo, cartSubtotal]);

  const discountedSubtotal = Math.max(0, cartSubtotal - promoDiscountAmount);
  const deliveryFeeDetail = useMemo(() => {
    return calculateDeliveryFeeDetail({
      fulfillment,
      deliveryCity,
      deliverySubcity,
      deliveryAddress,
      deliveryDistanceKm,
      discountedSubtotal,
      branch: activeBranchInfo,
    });
  }, [
    fulfillment,
    deliveryCity,
    deliverySubcity,
    deliveryAddress,
    deliveryDistanceKm,
    discountedSubtotal,
    activeBranchInfo,
  ]);

  const effectiveDeliveryFee = deliveryFeeDetail.fee;
  const isDeliveryFeeExact = deliveryFeeDetail.isExact;
  const qualifiesFreeDelivery =
    effectiveDeliveryFee === 0 && fulfillment === 'delivery';

  const orderTotalWithDelivery = Math.max(
    0,
    cartSubtotal - promoDiscountAmount + effectiveDeliveryFee,
  );

  const freeDeliveryRemaining = Math.max(0, FREE_DELIVERY_THRESHOLD - cartSubtotal);
  const freeDeliveryProgressPct = Math.min(
    100,
    Math.round((cartSubtotal / FREE_DELIVERY_THRESHOLD) * 100),
  );

  const searchSuggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 1) return { categories: [], brands: [], products: [] };
    const cats = categories
      .filter((c) => c.name.toLowerCase().includes(q) || c.nameAm.toLowerCase().includes(q))
      .map((c) => c.name)
      .slice(0, 4);
    const brandsSet = new Set<string>();
    for (const p of publishedProducts) {
      if (p.brand && p.brand.toLowerCase().includes(q)) brandsSet.add(p.brand);
    }
    const brands = Array.from(brandsSet).slice(0, 4);
    const prods = publishedProducts
      .filter((p) => p.name.toLowerCase().includes(q) || p.nameAm.toLowerCase().includes(q))
      .slice(0, 4);
    return { categories: cats, brands, products: prods };
  }, [query, categories, publishedProducts]);

  const hasSearchSuggestions =
    query.trim().length > 0 &&
    (searchSuggestions.categories.length > 0 ||
      searchSuggestions.brands.length > 0 ||
      searchSuggestions.products.length > 0);

  const currentHeroSlide =
    department === 'All'
      ? dynamicHeroSlides[activeHeroIdx % dynamicHeroSlides.length]
      : dynamicHeroSlides.find((s) => s.department === department) ?? dynamicHeroSlides[0];

  const { newArrivalShelfItems, flashDealsShelfItems, shelfSpotlightIds } = useMemo(() => {
    const heroId = currentHeroSlide?.featuredProduct?.id;
    const deptPool = publishedProducts.filter(
      (p) => department === 'All' || p.department === department,
    );

    const newestPool = [...deptPool]
      .sort((a, b) => {
        const aNew = a.badge === 'New' ? 1 : 0;
        const bNew = b.badge === 'New' ? 1 : 0;
        const dateCmp = (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
        if (dateCmp !== 0) return dateCmp;
        return bNew - aNew;
      })
      .filter((p) => deptPool.length <= 4 || p.id !== heroId);
    const newArrivalShelfItems = newestPool.slice(0, 4);
    const newArrivalSet = new Set(newArrivalShelfItems.map((p) => p.id));

    const dealsPool = deptPool
      .filter((p) => (p.compareAtPrice && p.compareAtPrice > p.price) || p.badge === 'Flash Drop')
      .sort((a, b) => {
        const aPct =
          a.compareAtPrice && a.compareAtPrice > a.price
            ? (a.compareAtPrice - a.price) / a.compareAtPrice
            : 0;
        const bPct =
          b.compareAtPrice && b.compareAtPrice > b.price
            ? (b.compareAtPrice - b.price) / b.compareAtPrice
            : 0;
        return bPct - aPct;
      });

    const distinctDeals = dealsPool.filter(
      (p) => p.id !== heroId && !newArrivalSet.has(p.id),
    );
    const flashDealsShelfItems = (
      distinctDeals.length >= 2
        ? distinctDeals
        : dealsPool.filter((p) => !newArrivalSet.has(p.id))
    ).slice(0, 4);

    const shelfSpotlightIds = new Set<string>([
      ...(heroId ? [heroId] : []),
      ...newArrivalShelfItems.map((p) => p.id),
      ...flashDealsShelfItems.map((p) => p.id),
    ]);

    return { newArrivalShelfItems, flashDealsShelfItems, shelfSpotlightIds };
  }, [publishedProducts, department, currentHeroSlide?.featuredProduct?.id]);

  const recentlyViewedProducts = useMemo(
    () =>
      recentlyViewedIds
        .map((id) => publishedProducts.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p))
        .filter((p) => department === 'All' || p.department === department)
        .slice(0, 4),
    [recentlyViewedIds, publishedProducts, department],
  );

  const visibleCategories = useMemo(() => {
    const deptMatched = categories.filter(
      (cat) =>
        department === 'All' || cat.department === 'All' || cat.department === department,
    );
    if (department !== 'All') return deptMatched;
    const byKey = new Map<string, StoreCategory>();
    for (const cat of deptMatched) {
      const key = normalizeCategoryKey(cat.name);
      const existing = byKey.get(key);
      if (!existing || cat.name === 'Outerwear & Jackets') {
        byKey.set(key, cat);
      }
    }
    return Array.from(byKey.values());
  }, [categories, department]);

  const activeCategoryObj = useMemo(
    () =>
      selectedCategory === 'All'
        ? undefined
        : categories.find((c) => matchesCategoryFilter(c.name, selectedCategory)),
    [categories, selectedCategory],
  );

  const availableColors = useMemo(() => {
    const seen: Record<string, string> = {};
    for (const p of publishedProducts) {
      for (const sw of p.colorSwatches ?? []) {
        if (!seen[sw.name]) seen[sw.name] = sw.hex;
      }
      for (const v of p.variants ?? []) {
        if (v.color && v.color !== 'Unspecified' && !seen[v.color]) {
          seen[v.color] = colorSwatchHex(v.color);
        }
      }
    }
    return Object.entries(seen).map(([name, hex]) => ({ name, hex }));
  }, [publishedProducts]);

  const availableSizes = useMemo(
    () =>
      getContextualSizes(
        publishedProducts,
        department,
        selectedCategory,
        selectedSubcategory,
        query,
      ),
    [publishedProducts, department, selectedCategory, selectedSubcategory, query],
  );

  useEffect(() => {
    if (sizeFilter !== 'All' && !availableSizes.includes(sizeFilter)) {
      setSizeFilter('All');
    }
  }, [availableSizes, sizeFilter]);

  const activeFilterCount =
    (selectedCategory !== 'All' ? 1 : 0) +
    (selectedSubcategory !== 'All' ? 1 : 0) +
    (colorFilter !== 'All' ? 1 : 0) +
    (sizeFilter !== 'All' ? 1 : 0) +
    (priceBand !== 'all' ? 1 : 0) +
    (dealsOnly ? 1 : 0) +
    (trendingOnly ? 1 : 0) +
    (inStockOnly ? 1 : 0) +
    (sortBy !== 'featured' ? 1 : 0);

  const hasAnyDiscoveryFilter =
    department !== 'All' || activeFilterCount > 0 || query.trim().length > 0;

  const results = useMemo(() => {
    const search = query.trim().toLowerCase();
    const filtered = publishedProducts.filter((product) => {
      const inDepartment = department === 'All' || product.department === department;
      const inCategory =
        selectedCategory === 'All' ||
        matchesCategoryFilter(product.category, selectedCategory);
      const inSubcategory =
        selectedSubcategory === 'All' ||
        (product.subcategory ?? '').toLowerCase() === selectedSubcategory.toLowerCase();

      const matchesSearch =
        !search ||
        product.name.toLowerCase().includes(search) ||
        product.nameAm.includes(query.trim()) ||
        (product.brand ?? '').toLowerCase().includes(search) ||
        product.category.toLowerCase().includes(search) ||
        (product.subcategory ?? '').toLowerCase().includes(search) ||
        (product.styleTags ?? []).some((tag) => tag.toLowerCase().includes(search)) ||
        (product.colorSwatches ?? []).some((sw) => sw.name.toLowerCase().includes(search));

      const matchesColor =
        colorFilter === 'All' ||
        (product.colorSwatches ?? []).some((sw) =>
          sw.name.toLowerCase().includes(colorFilter.toLowerCase()),
        ) ||
        (product.variants ?? []).some((v) =>
          v.color.toLowerCase().includes(colorFilter.toLowerCase()),
        );

      const matchesSize =
        sizeFilter === 'All' ||
        (product.variants ?? []).some(
          (v) => v.size.toLowerCase() === sizeFilter.toLowerCase() && v.stock > 0,
        );

      const matchesPrice =
        priceBand === 'all' ||
        (priceBand === 'under-2500' && product.price < 2500) ||
        (priceBand === 'under-5000' && product.price < 5000) ||
        (priceBand === '2500-5000' && product.price >= 2500 && product.price <= 5000) ||
        (priceBand === 'over-5000' && product.price > 5000);

      const matchesDeal =
        !dealsOnly ||
        Boolean(product.compareAtPrice && product.compareAtPrice > product.price) ||
        product.badge === 'Flash Drop';

      const matchesTrending =
        !trendingOnly ||
        product.badge === 'Trending' ||
        (product.soldCount ?? 0) >= 85;

      const totalStock = (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0);
      const matchesStock = !inStockOnly || totalStock > 0;

      const isSaved = view !== 'wishlist' || favorites.includes(product.id);
      return (
        inDepartment &&
        inCategory &&
        inSubcategory &&
        matchesSearch &&
        matchesColor &&
        matchesSize &&
        matchesPrice &&
        matchesDeal &&
        matchesTrending &&
        matchesStock &&
        isSaved
      );
    });

    const sorted = [...filtered];
    if (sortBy === 'price-asc') sorted.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price-desc') sorted.sort((a, b) => b.price - a.price);
    else if (sortBy === 'rating') sorted.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    else if (sortBy === 'bestselling') {
      sorted.sort((a, b) => (b.soldCount ?? 0) - (a.soldCount ?? 0));
    } else if (sortBy === 'newest') {
      sorted.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
    } else if (trendingOnly) {
      sorted.sort((a, b) => (b.soldCount ?? 0) - (a.soldCount ?? 0));
    } else if (!hasAnyDiscoveryFilter && view === 'shop') {
      // Keep the catalog grid visually distinct at the top before repeating shelf spotlight items
      sorted.sort((a, b) => {
        const aSpot = shelfSpotlightIds.has(a.id) ? 1 : 0;
        const bSpot = shelfSpotlightIds.has(b.id) ? 1 : 0;
        return aSpot - bSpot;
      });
    }
    return sorted;
  }, [
    publishedProducts,
    department,
    selectedCategory,
    selectedSubcategory,
    query,
    colorFilter,
    sizeFilter,
    priceBand,
    dealsOnly,
    trendingOnly,
    inStockOnly,
    sortBy,
    view,
    favorites,
    hasAnyDiscoveryFilter,
    shelfSpotlightIds,
  ]);

  const sizeOptions = (product: Product): string[] => {
    if (product.variants?.length) {
      return [...new Set(product.variants.map((variant) => variant.size))];
    }
    return ['Unspecified'];
  };

  const colorOptions = (product: Product, size?: string | null): string[] => {
    const variants = product.variants ?? [];
    return [
      ...new Set(
        variants
          .filter((variant) => !size || variant.size === size)
          .map((variant) => variant.color),
      ),
    ];
  };

  const findVariant = (product: Product, size: string, color: string) =>
    product.variants?.find((variant) => variant.size === size && variant.color === color);

  const departmentLabel = (item: Department) =>
    ({ All: t.all, Men: t.men, Women: t.women, Kids: t.kids }[item]);

  const toggleFavorite = (id: string, variantId?: string) => {
    const wasSaved = favoritesRef.current.includes(id);
    const optimistic = wasSaved
      ? favoritesRef.current.filter((saved) => saved !== id)
      : [...favoritesRef.current, id];
    setFavorites(optimistic);

    if (!currentUser) return;
    const req = wasSaved
      ? fetch(
          `/api/customer/wishlist/${encodeURIComponent(id)}${
            variantId ? `?variantId=${encodeURIComponent(variantId)}` : ''
          }`,
          {
            method: 'DELETE',
            credentials: 'include',
            headers: buildAuthHeaders(),
          },
        )
      : fetch('/api/customer/wishlist', {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(true),
          body: JSON.stringify({ productId: id, ...(variantId ? { variantId } : {}) }),
        });

    void req
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          productIds?: string[];
          error?: string;
        };
        if (res.ok && Array.isArray(data.productIds)) {
          setFavorites(data.productIds);
        } else if (!res.ok) {
          setFavorites((curr) =>
            wasSaved ? (curr.includes(id) ? curr : [...curr, id]) : curr.filter((x) => x !== id),
          );
          if (data.error) setToast(data.error);
        }
      })
      .catch(() => {
        // Keep optimistic state if temporarily offline; next sync reconciles
      });
  };

  const handleSaveAddress = async (input: {
    id?: string;
    label: string;
    recipientName?: string;
    recipientPhone?: string;
    city: string;
    subcity?: string;
    address: string;
    landmark?: string;
    coords?: { lat: number; lng: number } | null;
    isDefault?: boolean;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Please sign in first.' };
    try {
      const isEdit = Boolean(input.id);
      const url = isEdit
        ? `/api/customer/addresses/${encodeURIComponent(input.id!)}`
        : '/api/customer/addresses';
      const { id: _ignored, ...payload } = input;
      const res = await fetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        addresses?: CustomerAddress[];
        error?: string;
      };
      if (!res.ok) {
        return { ok: false, error: data.error || 'Could not save address.' };
      }
      if (Array.isArray(data.addresses)) {
        setSavedAddresses(data.addresses);
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error while saving address.' };
    }
  };

  const handleSetDefaultAddress = async (id: string): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Please sign in first.' };
    try {
      const res = await fetch(`/api/customer/addresses/${encodeURIComponent(id)}/default`, {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(),
      });
      const data = (await res.json().catch(() => ({}))) as {
        addresses?: CustomerAddress[];
        error?: string;
      };
      if (!res.ok) {
        return { ok: false, error: data.error || 'Could not update default address.' };
      }
      if (Array.isArray(data.addresses)) {
        setSavedAddresses(data.addresses);
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error updating default address.' };
    }
  };

  const handleDeleteAddress = async (id: string): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Please sign in first.' };
    try {
      const res = await fetch(`/api/customer/addresses/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: buildAuthHeaders(),
      });
      const data = (await res.json().catch(() => ({}))) as {
        addresses?: CustomerAddress[];
        error?: string;
      };
      if (!res.ok) {
        return { ok: false, error: data.error || 'Could not delete address.' };
      }
      if (Array.isArray(data.addresses)) {
        setSavedAddresses(data.addresses);
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error deleting address.' };
    }
  };

  const handleUseAddressInCheckout = (addr: CustomerAddress) => {
    setFulfillment('delivery');
    if (addr.recipientName) setCustomerName(addr.recipientName);
    if (addr.recipientPhone) setCustomerPhone(addr.recipientPhone);
    setDeliveryCity(addr.city);
    setDeliverySubcity(addr.subcity || '');
    setDeliveryAddress(addr.address);
    setDeliveryLandmark(addr.landmark || '');
    setDeliveryCoords(addr.coords);
    setDeliveryZone(addr.zone);
    setDeliveryDistanceKm(
      addr.coords ? computeDistanceKm(activeBranchInfo.coords, addr.coords) : undefined,
    );
    setShowAuthModal(false);
    setView('cart');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setToast(
      language === 'en'
        ? `Using "${addr.label}" for delivery`
        : `"${addr.label}" ለማድረሻ ተመርጧል`,
    );
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[0], id];
      return [...prev, id];
    });
  };

  const openProductDetails = (
    product: Product,
    preferredColor?: string,
    preferredSize?: string,
  ) => {
    const sizes = sizeOptions(product);
    const defaultSize =
      preferredSize && sizes.includes(preferredSize) ? preferredSize : sizes[0] ?? null;
    const colors = colorOptions(product, defaultSize);
    const initColor =
      preferredColor && colors.includes(preferredColor)
        ? preferredColor
        : colors[0] ?? null;

    setSelectedProduct(product);
    setDetailInitialColor(initColor);
    setDetailInitialSize(defaultSize);
    setRecentlyViewedIds((prev) =>
      [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 8),
    );
  };

  const resetAllFilters = () => {
    setDepartment('All');
    setSelectedCategory('All');
    setSelectedSubcategory('All');
    setColorFilter('All');
    setSizeFilter('All');
    setPriceBand('all');
    setDealsOnly(false);
    setTrendingOnly(false);
    setInStockOnly(false);
    setSortBy('featured');
    setQuery('');
  };

  const addToCart = (
    product: Product,
    size: string | null,
    color: string | null,
    qty = 1,
    noteOverride = '',
  ) => {
    if (!size || !color) {
      setToast(t.chooseVariant);
      return false;
    }
    const variant = findVariant(product, size, color);
    if (!variant) {
      setToast(t.chooseVariant);
      return false;
    }
    const trimmedNote = noteOverride.trim();
    const itemId = `${product.id}::${variant.id}::${trimmedNote}`;
    const totalForVariant = validCartItems
      .filter((item) => item.productId === product.id && item.variantId === variant.id)
      .reduce((sum, item) => sum + item.quantity, 0);

    if (variant.stock < totalForVariant + qty) {
      setToast(t.stockError);
      return false;
    }

    setCartItems((current) => {
      const existing = current.find((item) => item.id === itemId);
      if (existing) {
        return current.map((item) =>
          item.id === itemId ? { ...item, quantity: item.quantity + qty } : item,
        );
      }
      return [
        ...current,
        {
          id: itemId,
          productId: product.id,
          variantId: variant.id,
          size,
          color,
          quantity: qty,
          customNote: trimmedNote || undefined,
        },
      ];
    });
    setToast(
      language === 'en'
        ? `Added ${qty}× ${product.name} (${size} · ${color}) to bag`
        : `${product.nameAm} (${size} · ${color}) ወደ ጋሪ ተጨምሯል`,
    );
    return true;
  };

  const handleQuickAddRecommendation = (product: Product) => {
    const firstInStock = product.variants?.find((v) => v.stock > 0);
    if (!firstInStock) {
      setToast(t.outOfStock);
      return;
    }
    addToCart(product, firstInStock.size, firstInStock.color, 1);
  };

  const handleMoveToWishlist = (item: CartItem) => {
    setFavorites((prev) => (prev.includes(item.productId) ? prev : [...prev, item.productId]));
    setCartItems((current) => current.filter((c) => c.id !== item.id));
    setToast(
      language === 'en' ? 'Saved to your wishlist' : 'ወደ ምወዳቸው ዝርዝር ተቀምጧል',
    );
  };

  const handleReorder = (order: StoreOrder) => {
    let addedCount = 0;
    for (const line of order.items) {
      const prod = products.find((p) => p.id === line.productId && isProductPubliclyApproved(p));
      if (!prod) continue;
      const variant = prod.variants?.find(
        (v) => v.id === line.variantId || (v.size === line.size && v.color === line.color),
      );
      if (!variant || variant.stock <= 0) continue;
      const qtyToAdd = Math.min(line.quantity, variant.stock);
      if (addToCart(prod, variant.size, variant.color, qtyToAdd, line.customNote || '')) {
        addedCount += qtyToAdd;
      }
    }
    if (addedCount > 0) {
      setShowBagDrawer(true);
    } else {
      setToast(
        language === 'en'
          ? 'Items from this order are currently out of stock.'
          : 'የዚህ ትዕዛዝ እቃዎች አሁን ከክምችት አልቀዋል።',
      );
    }
  };

  const changeCartQuantity = (itemId: string, difference: number) => {
    const item = cartItems.find((candidate) => candidate.id === itemId);
    if (!item) return;
    const product = products.find((candidate) => candidate.id === item.productId);
    const variant = product?.variants?.find((candidate) => candidate.id === item.variantId);
    if (difference > 0 && variant && item.quantity >= variant.stock) {
      setOrderNotice({ type: 'error', text: t.stockError });
      setToast(t.stockError);
      return;
    }
    setCartItems((current) =>
      current.map((entry) =>
        entry.id === itemId
          ? { ...entry, quantity: Math.max(1, entry.quantity + difference) }
          : entry,
      ),
    );
  };

  const removeCartItem = (itemId: string) => {
    setCartItems((current) => current.filter((item) => item.id !== itemId));
  };

  const handleApplyPromoCode = (rawCode?: string) => {
    const code = (rawCode ?? promoInput).trim().toUpperCase();
    if (!code) return;
    const found = promos.find((p) => p.active && p.code.toUpperCase() === code);
    if (!found) {
      setToast(
        language === 'en'
          ? `Code "${code}" is invalid or paused.`
          : `ኮድ "${code}" ትክክል አይደለም።`,
      );
      return;
    }
    if (found.minSubtotal && cartSubtotal < found.minSubtotal) {
      setAppliedPromoCode(found.code);
      setPromoInput(found.code);
      setToast(
        language === 'en'
          ? `Code ${found.code} saved — add ETB ${(found.minSubtotal - cartSubtotal).toLocaleString('en-US')} more to activate.`
          : `ኮድ ${found.code} ተይዟል፤ ለመጠቀም ETB ${found.minSubtotal} ይሙሉ።`,
      );
      return;
    }
    setAppliedPromoCode(found.code);
    setPromoInput(found.code);
    setToast(
      language === 'en' ? `Promo ${found.code} applied!` : `የቅናሽ ኮድ ${found.code} ተተግብሯል!`,
    );
  };

  const handleShareProduct = async (product: Product) => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?dept=${encodeURIComponent(product.department)}&product=${encodeURIComponent(product.id)}`;
    const text = `${product.name} · ETB ${product.price.toLocaleString('en-US')} at Belika Online Store (Addis Ababa)`;
    try {
      if (navigator.share) {
        await navigator.share({ title: product.name, text, url: shareUrl });
      } else {
        await navigator.clipboard.writeText(`${text} — ${shareUrl}`);
        setToast(language === 'en' ? 'Product link copied to clipboard' : 'ሊንኩ ተቀድቷል');
      }
    } catch {
      // Ignore cancel
    }
  };

  const handleCopyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setToast(
        language === 'en' ? `Copied ${label} number: ${value}` : `${value} ተቀድቷል`,
      );
    } catch {
      setToast(value);
    }
  };

  const handleAddReview = (
    productId: string,
    review: Omit<ProductReview, 'id' | 'createdAt'>,
  ) => {
    const nextReview: ProductReview = {
      id: `rev-${Date.now()}`,
      ...review,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setProducts((current) =>
      current.map((p) => {
        if (p.id !== productId) return p;
        const reviews = [nextReview, ...(p.reviews ?? [])];
        const count = (p.reviewCount ?? 0) + 1;
        const prevTotal = (p.rating ?? 4.8) * (p.reviewCount ?? 0);
        const nextAvg = Number(((prevTotal + review.rating) / count).toFixed(1));
        const updated = { ...p, reviews, reviewCount: count, rating: nextAvg };
        setSelectedProduct((prevSel) => (prevSel?.id === productId ? updated : prevSel));
        return updated;
      }),
    );
    if (currentUser) {
      fetch(`/api/products/${encodeURIComponent(productId)}/reviews`, {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify(review),
      }).catch(() => {});
    }
    setToast(language === 'en' ? 'Review saved' : 'ግምገማዎ ተቀምጧል');
  };

  const syncProductsToServer = (nextProducts: Product[]) => {
    if (!isStaffUser || !currentUser) return;
    const isBranchScoped =
      currentUser.role === 'merchant' && currentUser.assignedBranch !== 'All';
    const payloadProducts = isBranchScoped
      ? nextProducts.filter((p) => p.department === currentUser.assignedBranch)
      : nextProducts;
    fetch('/api/admin/products', {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders(true),
      body: JSON.stringify({ products: payloadProducts }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setToast(data?.error || 'Could not sync products to server.');
          return;
        }
        if (Array.isArray(data?.products)) {
          setProducts(mergeServerProducts(data.products as Product[]));
        }
      })
      .catch(() => {});
  };

  const handleApproveProduct = async (
    productId: string,
    decision: 'approved' | 'rejected',
    note?: string,
  ): Promise<{ ok: boolean; message?: string }> => {
    if (currentUser?.role !== 'owner') {
      return { ok: false, message: 'Owner Admin access required.' };
    }
    try {
      const res = await fetch(`/api/admin/products/${encodeURIComponent(productId)}/approval`, {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ decision, note }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.product) {
        return { ok: false, message: data?.error || 'Could not update approval status.' };
      }
      if (Array.isArray(data.products)) {
        setProducts(mergeServerProducts(data.products as Product[]));
      } else {
        setProducts((prev) =>
          prev.map((p) => (p.id === productId ? (data.product as Product) : p)),
        );
      }
      setToast(
        decision === 'approved'
          ? language === 'en'
            ? 'Item approved & published to customer catalog.'
            : 'ምርቱ ጸድቆ ለደንበኞች ታትሟል።'
          : language === 'en'
            ? 'Item marked rejected.'
            : 'ምርቱ ውድቅ ተደርጓል።',
      );
      return { ok: true };
    } catch {
      return { ok: false, message: 'Network error updating approval.' };
    }
  };

  const handleRecordShopSale = async (payload: {
    productId: string;
    variantId: string;
    quantity: number;
    paymentMethod?: string;
    note?: string;
  }): Promise<{ ok: boolean; message?: string; lowStockAlert?: boolean }> => {
    if (!isStaffUser) {
      return { ok: false, message: 'Merchant or Owner session required.' };
    }
    try {
      const res = await fetch('/api/admin/shop-sales', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.sale) {
        return { ok: false, message: data?.error || 'Could not record shop sale.' };
      }
      if (Array.isArray(data.products)) {
        setProducts(mergeServerProducts(data.products as Product[]));
      }
      if (data.movement) {
        setMovements((prev) => [data.movement as StockMovement, ...prev].slice(0, 200));
      }
      setShopSales((prev) => [data.sale as ShopSale, ...prev].slice(0, 200));
      fetch('/api/notifications', { credentials: 'include', headers: buildAuthHeaders() })
        .then((r) => (r.ok ? r.json() : null))
        .then((nData) => {
          if (Array.isArray(nData?.notifications)) {
            setNotifications(nData.notifications as AppNotification[]);
            setUnreadNotificationCount(Number(nData.unreadCount) || 0);
          }
        })
        .catch(() => {});
      return {
        ok: true,
        lowStockAlert: Boolean(data.lowStockAlert),
        message: data.lowStockAlert
          ? `Walk-in sale recorded (${data.previousStock} → ${data.newStock}). Low stock alert triggered!`
          : `Walk-in sale recorded (${data.previousStock} → ${data.newStock} remaining).`,
      };
    } catch {
      return { ok: false, message: 'Network error recording walk-in sale.' };
    }
  };

  const handleCreateCategory = async (category: StoreCategory) => {
    setCategories((prev) => [...prev, category]);
    if (!isStaffUser) return;
    fetch('/api/categories', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(true),
      body: JSON.stringify(category),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.categories)) {
          setCategories(data.categories as StoreCategory[]);
        }
      })
      .catch(() => {});
  };

  const handleDeleteCategory = async (categoryId: string) => {
    setCategories((prev) => prev.filter((item) => item.id !== categoryId));
    if (!isStaffUser) return;
    fetch(`/api/categories/${encodeURIComponent(categoryId)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }).catch(() => {});
  };

  const syncPromosToServer = (nextPromos: PromoCode[]) => {
    if (!isStaffUser) return;
    fetch('/api/admin/promos', {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders(true),
      body: JSON.stringify({ promos: nextPromos }),
    }).catch(() => {});
  };

  const handleStaffSetPromos: React.Dispatch<React.SetStateAction<PromoCode[]>> = (updater) => {
    setPromos((current) => {
      const next = typeof updater === 'function' ? updater(current) : updater;
      syncPromosToServer(next);
      return next;
    });
  };

  const handleStaffSetProducts: React.Dispatch<React.SetStateAction<Product[]>> = (updater) => {
    setProducts((current) => {
      const next = typeof updater === 'function' ? updater(current) : updater;
      syncProductsToServer(next);
      return next;
    });
  };

  const handleAdjustStock = (
    productId: string,
    variantId: string,
    difference: number,
    kind: StockMovement['kind'],
  ) => {
    const product = products.find((item) => item.id === productId);
    const variant = product?.variants?.find((item) => item.id === variantId);
    if (!variant) return { ok: false, message: 'Variant not found.' };
    if (difference < 0 && variant.stock < Math.abs(difference)) {
      return { ok: false, message: t.outOfStock };
    }
    setProducts((current) => {
      const next = current.map((item) =>
        item.id !== productId
          ? item
          : {
              ...item,
              variants: item.variants?.map((entry) =>
                entry.id === variantId
                  ? { ...entry, stock: Math.max(0, entry.stock + difference) }
                  : entry,
              ),
            },
      );
      syncProductsToServer(next);
      return next;
    });
    setMovements((current) =>
      [
        {
          id: `move-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          productId,
          variantId,
          kind,
          quantity: difference,
          createdAt: new Date().toISOString(),
        },
        ...current,
      ].slice(0, 200),
    );
    return { ok: true };
  };

  const handleUpdateProfile = async (
    updated: Partial<AuthUser> & { currentPassword?: string; newPassword?: string },
  ) => {
    if (!currentUser) return { ok: false, message: 'Not signed in' };
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify(updated),
      });
      const raw = await res.text();
      let parsed: { ok?: boolean; user?: AuthUser; error?: string } = {};
      try {
        parsed = JSON.parse(raw);
      } catch {
        // ignore parse error
      }
      if (!res.ok) {
        return { ok: false, message: parsed.error || `Failed to update profile (${res.status}).` };
      }
      const nextUser = parsed.user ?? { ...currentUser, ...updated };
      setCurrentUser(nextUser);
      return { ok: true, message: 'Profile saved to database.' };
    } catch {
      return { ok: false, message: 'Network error updating profile.' };
    }
  };

  const applyAuthenticatedUser = (user: AuthUser, token: string) => {
    setCurrentUser(user);
    setAuthToken(token);
    try {
      if (token) {
        window.sessionStorage.setItem('belika_session_token_v1', token);
      }
    } catch {
      // ignore storage errors
    }
    if (user.name && !customerName) setCustomerName(user.name);
    if (user.phone && !customerPhone) setCustomerPhone(user.phone);
    if (user.email && !customerEmail) setCustomerEmail(user.email);
    setShowAuthModal(false);
    setShowOtpStep(false);
    setOtpCode('');
    setDevOtpHint(null);
    setPendingOtpEmail('');
    setAuthPassword('');
    setAuthPasscode('');
    setAuthError(null);

    setNotifications((prev) => [
      {
        id: `welcome-${Date.now()}`,
        userId: user.id,
        contact: user.identifier,
        title: language === 'en' ? `Welcome to Belika, ${user.name}!` : `እንኳን ደህና መጡ ${user.name}!`,
        titleAm: `እንኳን ደህና መጡ ${user.name}!`,
        body: language === 'en' ? 'Your account is active. Explore Addis flagship boutiques and new drops.' : 'መለያዎ ገብቷል። አዳዲስ ምርቶችን ያስሱ።',
        bodyAm: 'መለያዎ ገብቷል። አዳዲስ ምርቶችን ያስሱ።',
        kind: 'system',
        isRead: false,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);

    if (user.role === 'merchant' || user.role === 'owner') {
      setShowAdminModal(true);
      setToast(
        language === 'en'
          ? `Signed in as ${user.name} (${user.role === 'owner' ? 'Owner Admin' : 'Merchant'})`
          : `${user.name} በነጋዴ መለያ ገብተዋል`,
      );
    } else {
      setToast(language === 'en' ? `Welcome, ${user.name}!` : `እንኳን ደህና መጡ ${user.name}!`);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!authIdentifier.trim() || !authPassword) {
      setAuthError(
        language === 'en'
          ? 'Enter your phone or email and password.'
          : 'ስልክ ወይም ኢሜይል እና የይለፍ ቃል ያስገቡ።',
      );
      return;
    }
    if (authMode === 'signup' && authPassword !== authConfirmPassword) {
      setAuthError(
        language === 'en'
          ? 'Passwords do not match.'
          : 'የይለፍ ቃሎቹ አይዛመዱም።',
      );
      return;
    }

    const parseJsonOrProxyError = async (res: Response) => {
      const rawText = await res.text();
      if (rawText.trim().startsWith('<')) {
        throw new Error(
          language === 'en'
            ? 'Preview session refreshed or server restarted. Please reload the Preview tab and try again.'
            : 'የገጹ ግንኙነት ታድሷል። እባክዎ ገጹን እንደገና ጭነው (Reload) ይሞክሩ።',
        );
      }
      try {
        return JSON.parse(rawText) as Record<string, any>;
      } catch {
        throw new Error('Unexpected response from server. Please reload and try again.');
      }
    };

    const emailInput = authIdentifier.trim().toLowerCase();
    const isEmailRegistration = (authMode === 'signup' || authMode === 'claim-owner') && emailInput.includes('@');

    setAuthLoading(true);
    try {
      if (isEmailRegistration && !showOtpStep) {
        const res = await fetch('/api/auth/send-otp', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
          body: JSON.stringify({
            email: emailInput,
            name: authName.trim() || (authMode === 'claim-owner' ? 'Belika Owner' : 'Customer'),
            identifier: emailInput,
            password: authPassword,
            isOwner: authMode === 'claim-owner',
            passcode: authMode === 'claim-owner' ? authPasscode.trim() || undefined : undefined,
          }),
        });
        const data = await parseJsonOrProxyError(res);
        if (!res.ok) {
          throw new Error(data?.error || 'Failed to send verification code.');
        }
        setPendingOtpEmail(emailInput);
        if (data?.devCode) setDevOtpHint(data.devCode);
        setShowOtpStep(true);
        return;
      }

      const endpoint =
        authMode === 'claim-owner'
          ? '/api/auth/claim-owner'
          : authMode === 'signup'
            ? '/api/auth/register'
            : '/api/auth/login';
      const payload =
        authMode === 'claim-owner'
          ? {
              name: authName.trim() || 'Belika Owner',
              identifier: authIdentifier.trim(),
              password: authPassword,
              passcode: authPasscode.trim() || undefined,
            }
          : authMode === 'signup'
            ? {
                name: authName.trim(),
                identifier: authIdentifier.trim(),
                password: authPassword,
              }
            : {
                identifier: authIdentifier.trim(),
                password: authPassword,
              };
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify(payload),
      });
      const data = await parseJsonOrProxyError(res);
      if (!res.ok) {
        throw new Error(data?.error || 'Authentication failed.');
      }
      if (authMode === 'claim-owner') {
        setAuthStatus((prev) => ({ ...prev, hasOwner: true }));
      }
      applyAuthenticatedUser(data.user, data.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    setAuthError(null);
    const cleanCode = otpCode.trim();
    if (!cleanCode || cleanCode.length !== 6) {
      setAuthError(
        language === 'en'
          ? 'Enter the 6-digit verification code sent to your email.'
          : 'የ6 አሃዝ ማረጋገጫ ኮድ ያስገቡ።',
      );
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch('/api/auth/verify-and-register', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({
          email: pendingOtpEmail,
          code: cleanCode,
        }),
      });
      const rawText = await res.text();
      if (rawText.trim().startsWith('<')) {
        throw new Error(
          language === 'en'
            ? 'Preview session refreshed or server restarted. Please reload the Preview tab and try again.'
            : 'የገጹ ግንኙነት ታድሷል። እባክዎ ገጹን እንደገና ጭነው (Reload) ይሞክሩ።',
        );
      }
      const data = JSON.parse(rawText) as { user?: AuthUser; token?: string; error?: string };
      if (!res.ok || !data.user || !data.token) {
        throw new Error(data?.error || 'Failed to verify code.');
      }
      if (data.user.role === 'owner') {
        setAuthStatus((prev) => ({ ...prev, hasOwner: true }));
      }
      applyAuthenticatedUser(data.user, data.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCancelOtp = () => {
    setShowOtpStep(false);
    setOtpCode('');
    setDevOtpHint(null);
    setAuthError(null);
  };

  const handleStartForgotPassword = () => {
    setAuthError(null);
    setResetIdentifier(authIdentifier);
    setResetCode('');
    setResetNewPassword('');
    setDevResetHint(null);
    setResetStep('request');
  };

  const handleRequestResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const clean = resetIdentifier.trim().toLowerCase();
    if (!clean) {
      setAuthError(
        language === 'en'
          ? 'Enter your registered email or phone number.'
          : 'የተመዘገበ ኢሜይል ወይም ስልክ ያስገቡ።',
      );
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ identifier: clean }),
      });
      const rawText = await res.text();
      if (rawText.trim().startsWith('<')) {
        throw new Error('Preview session refreshed. Please reload the page and try again.');
      }
      const data = JSON.parse(rawText) as {
        email?: string;
        devCode?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data?.error || 'Could not send password reset code.');
      }
      setResetEmail((data.email || clean).trim().toLowerCase());
      setDevResetHint(data.devCode || null);
      setResetStep('verify');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCompleteResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (resetCode.trim().length !== 6 || resetNewPassword.length < 6) {
      setAuthError(
        language === 'en'
          ? 'Enter the 6-digit code and a new password (6+ chars).'
          : 'የ6 አሃዝ ኮድ እና አዲስ የይለፍ ቃል (6+) ያስገቡ።',
      );
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({
          email: resetEmail.trim().toLowerCase(),
          code: resetCode.trim(),
          newPassword: resetNewPassword,
        }),
      });
      const rawText = await res.text();
      if (rawText.trim().startsWith('<')) {
        throw new Error('Preview session refreshed. Please reload the page and try again.');
      }
      const data = JSON.parse(rawText) as { user?: AuthUser; token?: string; error?: string };
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to reset password.');
      }
      setResetStep(null);
      setResetCode('');
      setResetNewPassword('');
      setDevResetHint(null);
      if (data.user && data.token) {
        applyAuthenticatedUser(data.user, data.token);
      }
      setToast(
        language === 'en'
          ? 'Password updated and signed in!'
          : 'የይለፍ ቃል ተቀይሯል!',
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCompleteOwnerPasscodeReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!resetOwnerPasscode.trim() || resetNewPassword.length < 6) {
      setAuthError(
        language === 'en'
          ? 'Enter your Admin Setup Passcode and a new password (6+ chars).'
          : 'የአስተዳዳሪ ሚስጥር ቃል እና አዲስ የይለፍ ቃል (6+) ያስገቡ።',
      );
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch('/api/auth/recover-owner-password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({
          identifier: (resetIdentifier || authStatus.ownerIdentifier || '').trim(),
          passcode: resetOwnerPasscode.trim(),
          newPassword: resetNewPassword,
        }),
      });
      const rawText = await res.text();
      if (rawText.trim().startsWith('<')) {
        throw new Error('Preview session refreshed. Please reload the page and try again.');
      }
      const data = JSON.parse(rawText) as { user?: AuthUser; token?: string; error?: string };
      if (!res.ok) {
        throw new Error(data?.error || 'Could not reset owner password.');
      }
      setResetStep(null);
      setResetOwnerPasscode('');
      setResetNewPassword('');
      setDevResetHint(null);
      if (data.user && data.token) {
        applyAuthenticatedUser(data.user, data.token);
      }
      setToast(
        language === 'en'
          ? 'Owner password updated and signed in!'
          : 'የባለቤት የይለፍ ቃል ተቀይሯል!',
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Owner password reset failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCancelReset = () => {
    setResetStep(null);
    setResetCode('');
    setResetNewPassword('');
    setResetOwnerPasscode('');
    setDevResetHint(null);
    setAuthError(null);
  };

  const handleMarkNotificationsRead = (id?: string) => {
    setNotifications((prev) => {
      const next = prev.map((n) => (!id || n.id === id ? { ...n, isRead: true } : n));
      setUnreadNotificationCount(next.filter((n) => !n.isRead).length);
      return next;
    });
    if (currentUser) {
      fetch('/api/notifications/read', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify(id ? { id } : {}),
      }).catch(() => {});
    }
  };

  const handleSignOut = async () => {
    fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }).catch(() => {});
    setAuthToken('');
    setCurrentUser(null);
    syncedWishlistUserIdRef.current = null;
    setSavedAddresses([]);
    setFavorites([]);
    setCustomerProfile({ name: '', phone: '' });
    setDeliveryAddress('');
    setDeliveryLandmark('');
    setDeliveryCoords(undefined);
    setDeliveryZone(undefined);
    setDeliveryDistanceKm(undefined);
    setNotifications([]);
    setUnreadNotificationCount(0);
    setShopSales([]);
    setOrders([]);
    setSupportMessages([]);
    setMovements([]);
    try {
      window.sessionStorage.removeItem('belika_session_token_v1');
      window.localStorage.removeItem(CACHE_KEYS.orders);
      window.localStorage.removeItem(CACHE_KEYS.supportMessages);
      window.localStorage.removeItem(CACHE_KEYS.movements);
      window.localStorage.removeItem(CACHE_KEYS.shopSales);
      window.localStorage.removeItem(STORAGE_KEYS.favorites);
      window.localStorage.removeItem(STORAGE_KEYS.profile);
    } catch {
      // ignore storage errors
    }
    fetch('/api/products')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.products)) {
          setProducts(mergeServerProducts(data.products as Product[]));
        }
      })
      .catch(() => {});
    setShowAdminModal(false);
    setToast(language === 'en' ? 'Signed out' : 'ወጥተዋል');
  };

  const handleSaveBranches = async (
    next: Record<BranchDepartment, BranchInfo>,
  ): Promise<{ ok: boolean; error?: string }> => {
    const normalized = normalizeBranchMap(next);
    setBranches(normalized);
    if (!isStaffUser) return { ok: true };
    try {
      const res = await fetch('/api/admin/branches', {
        method: 'PUT',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ branches: normalized }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data?.error || 'Could not sync branch settings.' };
      }
      if (data?.branches) {
        setBranches(normalizeBranchMap(data.branches));
      }
      setToast(
        language === 'en' ? 'Branch contacts & addresses updated' : 'የቅርንጫፍ አድራሻ ተቀምጧል',
      );
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  };

  const handleSubmitSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportBody.trim()) return;
    setSupportSending(true);
    try {
      const payload = {
        orderId: supportOrderId,
        customerName: customerName.trim() || currentUser?.name || 'Customer',
        contact:
          supportContact.trim() || customerPhone.trim() || currentUser?.identifier || 'Walk-in',
        department: supportDepartment,
        topic: supportTopic,
        message: supportBody.trim(),
      };
      const res = await fetch('/api/support', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      const created: SupportMessage = data?.supportMessage ?? {
        id: `sup-${Date.now()}`,
        ...payload,
        status: 'open',
        createdAt: new Date().toISOString(),
      };
      setSupportMessages((prev) => [created, ...prev]);
      setSupportBody('');
      setShowSupportModal(false);
      setToast(
        language === 'en'
          ? 'Support message sent! Belika staff will reply shortly.'
          : 'መልእክትዎ ተልኳል! የበሊካ የድጋፍ ቡድን በቅርቡ ይመልሳል።',
      );
    } finally {
      setSupportSending(false);
    }
  };

  const handleReplySupport = async (
    id: string,
    reply: string,
    status: 'open' | 'resolved',
  ): Promise<{ ok: boolean }> => {
    setSupportMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, reply, status } : m)),
    );
    if (!isStaffUser) return { ok: true };
    try {
      await fetch(`/api/support/${id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ reply, status }),
      });
      return { ok: true };
    } catch {
      return { ok: true };
    }
  };

  const handleShareMyGpsLocation = () => {
    if (!navigator.geolocation) {
      setToast('GPS location is unavailable on this browser.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const dist = computeDistanceKm(BELIKA_SHOP_COORDS, coords);
        const isAddis = deliveryCity === 'Addis Ababa';
        const fee = isAddis ? estimateAddisDeliveryFee(dist) : 280;
        const zoneLabel = isAddis
          ? `${deliverySubcity} (${dist.toFixed(1)} km GPS)`
          : `${deliveryCity === 'Other' ? customCityInput || 'Regional' : deliveryCity} GPS`;
        setDeliveryCoords(coords);
        setDeliveryDistanceKm(dist);
        setEstimatedDeliveryFee(fee);
        setDeliveryZone(zoneLabel);
        let resolvedAddress = `GPS Pin (${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}), ${
          isAddis ? `${deliverySubcity}, Addis Ababa` : deliveryCity
        }`;
        try {
          const res = await fetch(
            `/api/maps/reverse-geocode?lat=${coords.lat}&lng=${coords.lng}&language=${language}`,
          );
          if (res.ok) {
            const data = await res.json();
            if (data?.formattedAddress) resolvedAddress = data.formattedAddress;
          }
        } catch {
          // Keep coordinate fallback
        }
        setDeliveryAddress(resolvedAddress);
        setGpsLoading(false);
        setToast(
          language === 'en'
            ? 'Current GPS location attached for courier!'
            : 'የአሁኑ ቦታዎ (GPS) ተያይዟል!',
        );
      },
      () => {
        setGpsLoading(false);
        setToast(
          language === 'en'
            ? 'Could not read GPS. Pick subcity or tap the map.'
            : 'GPS ማንበብ አልተቻለም። ክፍለ ከተማ ወይም ካርታውን ይምረጡ።',
        );
      },
      { enableHighAccuracy: true, timeout: 9000 },
    );
  };

  const handlePaymentProofSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await fileToOptimizedDataUrl(file, 760, 0.65);
      setPaymentProofImage(dataUrl);
      setToast(
        language === 'en' ? 'Payment screenshot attached' : 'የክፍያ ማረጋገጫ ፎቶ ተያይዟል',
      );
    } catch {
      setToast('Could not read payment screenshot.');
    }
  };

  const handleDeliveryMapLocation = (loc: SelectedDeliveryLocation) => {
    setDeliveryAddress(loc.address);
    setDeliveryCoords(loc.coords);
    setDeliveryZone(loc.zone);
    setDeliveryDistanceKm(loc.distanceKm);
    setEstimatedDeliveryFee(loc.estimatedFeeEtb);
  };

  const handleRequestOrder = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validCartItems.length || submittingOrder) return;
    if (!currentUser) {
      setOrderNotice({
        type: 'error',
        text:
          language === 'en'
            ? 'Please sign in or create an account with your phone/email & password to submit your order.'
            : 'ትዕዛዝ ለማስገባት እባክዎ በስልክ ወይም ኢሜይል ይግቡ ወይም መለያ ይፍጠሩ።',
      });
      setAuthMode('signup');
      setShowAuthModal(true);
      return;
    }
    const resolvedCity =
      deliveryCity === 'Other'
        ? customCityInput.trim() || 'Regional Ethiopia'
        : deliveryCity;
    if (!customerName.trim() || !customerPhone.trim()) {
      setOrderNotice({ type: 'error', text: t.contactRequired });
      return;
    }
    if (fulfillment === 'delivery' && !deliveryAddress.trim()) {
      setOrderNotice({ type: 'error', text: t.deliveryAddressRequired });
      return;
    }

    if (saveProfileInfo) {
      setCustomerProfile({
        name: customerName.trim(),
        phone: customerPhone.trim(),
        email: customerEmail.trim() || currentUser.email,
        preferredCity: resolvedCity,
        preferredSubcity: deliveryCity === 'Addis Ababa' ? deliverySubcity : undefined,
        preferredAddress:
          fulfillment === 'delivery' ? deliveryAddress.trim() : customerProfile.preferredAddress,
        preferredLandmark:
          fulfillment === 'delivery'
            ? deliveryLandmark.trim()
            : customerProfile.preferredLandmark,
        preferredCoords:
          fulfillment === 'delivery' ? deliveryCoords : customerProfile.preferredCoords,
        preferredZone: fulfillment === 'delivery' ? deliveryZone : customerProfile.preferredZone,
        preferredDistanceKm:
          fulfillment === 'delivery' ? deliveryDistanceKm : customerProfile.preferredDistanceKm,
        preferredFee:
          fulfillment === 'delivery' ? estimatedDeliveryFee : customerProfile.preferredFee,
      });
    }

    const idempotencyKey = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const orderPayload = {
      idempotencyKey,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerEmail: customerEmail.trim() || currentUser.email,
      fulfillment,
      deliveryProvider: fulfillment === 'pickup' ? 'pickup' : deliveryProvider,
      deliveryCity: fulfillment === 'delivery' ? resolvedCity : undefined,
      deliverySubcity:
        fulfillment === 'delivery' && deliveryCity === 'Addis Ababa'
          ? deliverySubcity
          : undefined,
      paymentMethod,
      paymentReference: paymentReference.trim() || undefined,
      paymentProofImage: paymentMethod !== 'cod' ? paymentProofImage || undefined : undefined,
      promoCode: activePromo?.code,
      deliveryAddress: fulfillment === 'delivery' ? deliveryAddress.trim() : undefined,
      deliveryLandmark:
        fulfillment === 'delivery' && deliveryLandmark.trim()
          ? deliveryLandmark.trim()
          : undefined,
      deliveryCoords: fulfillment === 'delivery' ? deliveryCoords : undefined,
      deliveryZone: fulfillment === 'delivery' ? deliveryZone : undefined,
      deliveryDistanceKm: fulfillment === 'delivery' ? deliveryDistanceKm : undefined,
      items: validCartItems.map((item) => ({ ...item })),
    };

    setSubmittingOrder(true);
    setOrderNotice(null);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        credentials: 'include',
        headers: {
          ...buildAuthHeaders(true),
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(orderPayload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.order) {
        setOrderNotice({
          type: 'error',
          text:
            data?.error ||
            (language === 'en'
              ? 'Could not place order. Please check your details and try again.'
              : 'ትዕዛዝ ማስገባት አልተቻለም። እባክዎ ደግመው ይሞክሩ።'),
        });
        return;
      }

      const savedOrder = data.order as StoreOrder;
      setOrders((current) => [savedOrder, ...current.filter((o) => o.id !== savedOrder.id)]);
      setCartItems([]);
      setAppliedPromoCode(null);
      setPromoInput('');
      setPaymentReference('');
      setPaymentProofImage(null);
      setTrackingOrder(savedOrder);
      setOrderNotice({
        type: 'success',
        text: `${savedOrder.id} — ${t.orderSaved}`,
      });
    } catch {
      setOrderNotice({
        type: 'error',
        text:
          language === 'en'
            ? 'Network error while submitting your order. Your bag was preserved.'
            : 'የኔትወርክ ችግር ተፈጥሯል። ቦርሳዎ እንደተጠበቀ ነው።',
      });
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handlePaymentDecision = async (
    orderId: string,
    decision: 'verified' | 'rejected',
  ): Promise<{ ok: boolean; message?: string }> => {
    if (!isStaffUser) {
      return { ok: false, message: 'Merchant or Owner session required.' };
    }
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/payment-decision`, {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ decision }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.order) {
        return { ok: false, message: data?.error || 'Could not update payment status.' };
      }
      const updatedOrder = data.order as StoreOrder;
      setOrders((current) =>
        current.map((item) => (item.id === orderId ? updatedOrder : item)),
      );
      return {
        ok: true,
        message:
          decision === 'verified'
            ? `Payment confirmed for Order ${orderId}.`
            : `Payment rejected for Order ${orderId}.`,
      };
    } catch {
      return { ok: false, message: 'Network error updating payment status.' };
    }
  };

  const handleUpdateOrderStatus = async (
    orderId: string,
    nextStatus: OrderStatus,
    meta?: { riderName?: string; riderPhone?: string; reason?: string },
  ): Promise<{ ok: boolean; message?: string }> => {
    const order = orders.find((item) => item.id === orderId);
    if (!order) return { ok: false, message: 'Order not found.' };

    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify({
          status: nextStatus,
          deliveryRiderName: meta?.riderName,
          deliveryRiderPhone: meta?.riderPhone,
          cancellationReason: meta?.reason,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.order) {
        return { ok: false, message: data?.error || t.stockError };
      }

      const updatedOrder = data.order as StoreOrder;
      if (Array.isArray(data.products) && data.products.length > 0) {
        setProducts(mergeServerProducts(data.products as Product[]));
      }

      if (nextStatus === 'confirmed' && order.status === 'requested') {
        setMovements((current) =>
          [
            ...order.items.map((line) => ({
              id: `move-${Date.now()}-${line.id}`,
              productId: line.productId,
              variantId: line.variantId,
              kind: 'order' as const,
              quantity: -line.quantity,
              createdAt: new Date().toISOString(),
            })),
            ...current,
          ].slice(0, 200),
        );
      } else if (
        nextStatus === 'cancelled' &&
        (order.status === 'confirmed' || order.status === 'out-for-delivery')
      ) {
        setMovements((current) =>
          [
            ...order.items.map((line) => ({
              id: `return-${Date.now()}-${line.id}`,
              productId: line.productId,
              variantId: line.variantId,
              kind: 'return' as const,
              quantity: line.quantity,
              createdAt: new Date().toISOString(),
            })),
            ...current,
          ].slice(0, 200),
        );
      }

      setOrders((current) =>
        current.map((item) => (item.id === orderId ? updatedOrder : item)),
      );
      return { ok: true };
    } catch {
      return { ok: false, message: 'Network error updating order status.' };
    }
  };

  const handleCustomerCancelOrder = async (orderId: string, reason?: string) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, message: 'Order not found' };

    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ reason: reason || 'Customer requested cancellation' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.order) {
        const msg = data?.error || 'Could not cancel this order.';
        setToast(msg);
        return { ok: false, message: msg };
      }

      const cancelledOrder = data.order as StoreOrder;
      if (Array.isArray(data.products) && data.products.length > 0) {
        setProducts(mergeServerProducts(data.products as Product[]));
      }

      setOrders((current) =>
        current.map((item) => (item.id === orderId ? cancelledOrder : item)),
      );

      setToast(language === 'en' ? `Order ${orderId} cancelled.` : `ትዕዛዝ ${orderId} ተሰርዟል።`);
      return { ok: true };
    } catch {
      const msg = 'Network error cancelling order.';
      setToast(msg);
      return { ok: false, message: msg };
    }
  };

  const similarProducts = useMemo(() => {
    if (!selectedProduct) return [];
    return publishedProducts
      .filter(
        (p) =>
          p.id !== selectedProduct.id &&
          (p.category === selectedProduct.category || p.department === selectedProduct.department),
      )
      .slice(0, 4);
  }, [selectedProduct, publishedProducts]);

  const orderStatusLabel = (status: OrderStatus) => {
    if (status === 'requested') return t.requested;
    if (status === 'confirmed') return t.confirmed;
    if (status === 'out-for-delivery') return t.outForDelivery;
    if (status === 'completed') return t.completed;
    return t.cancelled;
  };

  const renderOrderStepper = (status: OrderStatus) => {
    if (status === 'cancelled') {
      return (
        <div className="mt-2 bg-[#FEF2F2] px-3 py-1.5 text-xs font-semibold text-[#DC2626] transition-all">
          {t.cancelled}
        </div>
      );
    }
    const steps: Array<{ id: OrderStatus; label: string }> = [
      { id: 'requested', label: t.requested },
      { id: 'confirmed', label: t.confirmed },
      { id: 'out-for-delivery', label: t.outForDelivery },
      { id: 'completed', label: t.completed },
    ];
    const currentIndex = Math.max(
      0,
      steps.findIndex((s) => s.id === status),
    );
    return (
      <div className="mt-3 space-y-2">
        <div className="grid grid-cols-4 gap-1.5">
          {steps.map((step, idx) => {
            const done = idx <= currentIndex;
            const isCurrent = idx === currentIndex;
            return (
              <div key={step.id} className="space-y-1.5">
                <div className="relative flex items-center">
                  <div
                    className={`h-2 w-full transition-all duration-500 ${
                      done ? 'bg-[#242024]' : 'bg-[#E5E7EB]'
                    }`}
                  />
                  <div
                    className={`absolute right-1/2 translate-x-1/2 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold transition-all duration-300 transform ${
                      done
                        ? 'bg-[#242024] text-white scale-100 shadow-md'
                        : 'bg-[#E5E7EB] text-[#52525B] scale-90'
                    } ${isCurrent ? 'ring-4 ring-[#70243A]/35 bg-[#70243A] text-white scale-110' : ''}`}
                  >
                    {idx < currentIndex ? '✓' : idx + 1}
                  </div>
                </div>
                <p
                  className={`text-center text-[10px] leading-tight font-semibold transition-colors duration-300 ${
                    done ? 'text-[#242024]' : 'text-[#71717A]'
                  }`}
                >
                  {step.label}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const pad2 = (n: number) => String(n).padStart(2, '0');

  return (
    <WaitlistProvider
      products={products}
      language={language}
      isStaffUser={isStaffUser}
      isSignedIn={Boolean(currentUser)}
      authToken={authToken}
      onNotifyToast={setToast}
    >
      <div className="min-h-screen bg-[#FAF7F2] text-[#242024]">
      {/* Slim Dismissible Top Promo Bar */}
      {showAnnouncement && (
        <div className="flex min-h-[32px] items-center justify-between gap-2 bg-[#242024] px-3 py-1 text-[11px] font-medium text-white sm:px-4">
          <div className="mx-auto flex min-w-0 items-center gap-2">
            <span className="sm:hidden whitespace-nowrap">
              {language === 'en'
                ? 'Free Addis delivery 5,000+ · 10% off'
                : 'ከ5,000 ብር ነጻ ማድረስ · 10% ቅናሽ'}
            </span>
            <span className="hidden truncate sm:inline">{t.announcementText}</span>
            <button
              type="button"
              onClick={() => {
                handleApplyPromoCode('BELIKA10');
                setShowBagDrawer(true);
              }}
              className="shrink-0 rounded-[2px] bg-[#70243A] px-2 py-0.5 text-[10px] font-bold tracking-wider text-white uppercase whitespace-nowrap transition-colors hover:bg-[#57192C]"
            >
              BELIKA10
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowAnnouncement(false)}
            aria-label="Dismiss announcement"
            className="shrink-0 text-white/70 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Strict Single-Row Gallery Top Header */}
      <header className="sticky top-0 z-40 border-b border-[#E7E1DA] bg-[#FFFFFF]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:h-16 sm:gap-8 sm:px-6 lg:px-8">
          {/* Zone 1: Single-Element Brand Wordmark */}
          <button
            type="button"
            onClick={handleRefreshToHome}
            className="flex min-w-0 shrink-0 items-center rounded-[2px] py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#70243A]"
            aria-label="Belika Online Store Home"
          >
            <BelikaWordmark variant="light" size="md" />
          </button>

          {/* Zone 2: Single-line Department & Primary Navigation */}
          <nav
            aria-label="Store departments"
            className="hidden items-center gap-7 md:flex"
          >
            {(
              [
                { id: 'All', label: language === 'en' ? 'Shop All' : 'ሁሉም' },
                { id: 'Women', label: t.women },
                { id: 'Men', label: t.men },
                { id: 'Kids', label: t.kids },
              ] as const
            ).map((navItem) => {
              const isActive = view === 'shop' && department === navItem.id;
              return (
                <button
                  key={navItem.id}
                  type="button"
                  onClick={() => {
                    setView('shop');
                    setDepartment(navItem.id);
                    setSelectedCategory('All');
                    setSelectedSubcategory('All');
                  }}
                  className={`relative py-1 text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'text-[#242024]'
                      : 'text-[#52525B] hover:text-[#242024]'
                  }`}
                >
                  {navItem.label}
                  {isActive && (
                    <span className="absolute right-0 -bottom-1 left-0 h-0.5 bg-[#70243A]" />
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setView('wishlist')}
              className={`relative inline-flex items-center gap-1 py-1 text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                view === 'wishlist' ? 'text-[#70243A]' : 'text-[#52525B] hover:text-[#242024]'
              }`}
            >
              <span>{t.wishlist}</span>
              {favorites.length > 0 && (
                <span className="font-sans text-[11px] font-bold tabular-nums lining-nums">
                  ({favorites.length})
                </span>
              )}
              {view === 'wishlist' && (
                <span className="absolute right-0 -bottom-1 left-0 h-0.5 bg-[#70243A]" />
              )}
            </button>

            {isStaffUser && (
              <button
                type="button"
                onClick={() => setShowAdminModal(true)}
                className={`relative py-1 text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  showAdminModal ? 'text-[#70243A]' : 'text-[#52525B] hover:text-[#242024]'
                }`}
              >
                {t.staff}
                {showAdminModal && (
                  <span className="absolute right-0 -bottom-1 left-0 h-0.5 bg-[#70243A]" />
                )}
              </button>
            )}
          </nav>

          {/* Zone 3: Language, Account, Primary Bag Action */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setLanguage((prev) => (prev === 'en' ? 'am' : 'en'))}
              className="flex h-8 items-center justify-center border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-[#242024] whitespace-nowrap shrink-0 transition-colors hover:border-[#242024] sm:h-9"
            >
              {language === 'en' ? 'አማ' : 'EN'}
            </button>

            <button
              type="button"
              onClick={() => {
                setAuthError(null);
                setShowAuthModal(true);
              }}
              aria-label="Account"
              className={`relative hidden h-9 items-center gap-1.5 border px-3 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors sm:inline-flex ${
                showAuthModal
                  ? 'border-[#242024] bg-[#242024] text-white'
                  : 'border-[#E5E7EB] bg-white text-[#242024] hover:border-[#242024]'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              <span className="max-w-[100px] truncate">
                {currentUser
                  ? currentUser.name.split(' ')[0]
                  : language === 'en'
                    ? 'Account'
                    : 'መለያ'}
              </span>
              {unreadNotificationCount > 0 && (
                <span className="ml-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#70243A] px-1 font-sans text-[10px] font-bold text-white tabular-nums lining-nums">
                  {unreadNotificationCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowBagDrawer(true)}
              className="inline-flex h-8 items-center gap-1.5 bg-[#70243A] px-3 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#57192C] sm:h-9 sm:px-3.5"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>
                {t.bag} <span className="font-sans font-bold tabular-nums lining-nums">({cartCount})</span>
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Top Department Bar (All / Women / Men / Kids) */}
        <nav
          aria-label="Mobile department tabs"
          className="grid grid-cols-4 border-t border-[#F0EAE2] bg-[#FFFFFF] px-2 md:hidden"
        >
          {(
            [
              { id: 'All', label: language === 'en' ? 'Shop All' : 'ሁሉም' },
              { id: 'Women', label: language === 'en' ? 'Women' : 'ሴቶች' },
              { id: 'Men', label: language === 'en' ? 'Men' : 'ወንዶች' },
              { id: 'Kids', label: language === 'en' ? 'Kids' : 'ልጆች' },
            ] as const
          ).map((depTab) => {
            const isActive = view === 'shop' && department === depTab.id;
            return (
              <button
                key={`mobile-dept-${depTab.id}`}
                type="button"
                aria-pressed={isActive}
                onClick={() => {
                  setView('shop');
                  setDepartment(depTab.id);
                  setSelectedCategory('All');
                  setSelectedSubcategory('All');
                }}
                className={`relative flex h-10 items-center justify-center text-[12px] font-semibold whitespace-nowrap transition-colors ${
                  isActive ? 'text-[#70243A]' : 'text-[#52525B] hover:text-[#242024]'
                }`}
              >
                <span>{depTab.label}</span>
                {isActive && (
                  <span className="absolute right-3 bottom-0 left-3 h-0.5 bg-[#70243A]" />
                )}
              </button>
            );
          })}
        </nav>
      </header>

      <OfflineIndicator />

      {/* Google Maps Quota Fallback Notice */}
      {mapsQuotaExceeded && (
        <div className="bg-[#F0E4E7] border-b border-[#E4CDD3] text-[#242024] px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <div className="mx-auto flex max-w-[1440px] items-center justify-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#DC2626]" />
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        </div>
      )}

      {/* Live Back-in-Stock Restock Alert Banner */}
      <WaitlistManager
        mode="banner"
        language={language}
        onOpenProduct={openProductDetails}
      />

      {/* Storefront Views: Shop & Wishlist */}
      {(view === 'shop' || view === 'wishlist') && (
        <main className="mx-auto max-w-[1440px] px-4 pt-3 pb-4 sm:px-6 sm:pt-4 sm:pb-6 lg:px-8">
          {/* Discovery Search, Filter Toolbar & Quick-Filter Pill Strip */}
          <section className="mb-4 sm:mb-5">
            <div className="flex items-center gap-2 lg:gap-3">
              {/* Search Bar with Integrated Camera Trigger + Instant Suggestions */}
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#52525B]" />
                <input
                  value={query}
                  type="search"
                  enterKeyHint="search"
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setSearchFocused(false);
                      (e.currentTarget as HTMLInputElement).blur();
                    }
                  }}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.search}
                  aria-label="Search Belika collection"
                  className="h-11 w-full rounded-[3px] border border-[#E7E1DA] bg-[#FFFFFF] pr-20 pl-10 text-xs text-[#242024] placeholder:text-[#71717A] transition-colors focus:border-[#70243A] focus:outline-none sm:text-sm"
                />
                <div className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-1">
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear search"
                      className="flex h-7 w-7 items-center justify-center text-[#52525B] hover:text-[#242024]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowCameraSearch(true)}
                    aria-label={t.cameraSearch}
                    title={t.cameraSearch}
                    className="flex h-7 w-8 items-center justify-center bg-[#70243A] text-white transition-colors hover:bg-[#57192C] lg:hidden"
                  >
                    <Camera className="h-3.5 w-3.5" />
                  </button>
                </div>

                {searchFocused && hasSearchSuggestions && (
                  <div className="absolute right-0 left-0 z-30 mt-1 border border-[#E5E7EB] bg-white p-3 shadow-xl">
                    {searchSuggestions.categories.length > 0 && (
                      <div className="mb-2.5">
                        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#52525B]">
                          {t.categories}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {searchSuggestions.categories.map((cat) => (
                            <button
                              key={`sug-cat-${cat}`}
                              type="button"
                              onMouseDown={() => {
                                setSelectedCategory(cat);
                                setSelectedSubcategory('All');
                                setQuery('');
                                setSearchFocused(false);
                              }}
                              className="border border-[#E5E7EB] bg-[#FAF7F2] px-2.5 py-1 text-xs font-semibold text-[#242024] hover:border-[#242024]"
                            >
                              {cat}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {searchSuggestions.brands.length > 0 && (
                      <div className="mb-2.5">
                        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#52525B]">
                          {language === 'en' ? 'Brands' : 'ብራንዶች'}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {searchSuggestions.brands.map((br) => (
                            <button
                              key={`sug-br-${br}`}
                              type="button"
                              onMouseDown={() => {
                                setQuery(br);
                                setSearchFocused(false);
                              }}
                              className="border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-semibold text-[#242024] hover:border-[#242024]"
                            >
                              {br}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {searchSuggestions.products.length > 0 && (
                      <div>
                        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#52525B]">
                          {language === 'en' ? 'Matching Items' : 'የተገኙ እቃዎች'}
                        </p>
                        <div className="divide-y divide-[#F0EAE2]">
                          {searchSuggestions.products.map((p) => (
                            <button
                              key={`sug-p-${p.id}`}
                              type="button"
                              onMouseDown={() => {
                                setSearchFocused(false);
                                openProductDetails(p);
                              }}
                              className="flex w-full items-center gap-3 rounded-[2px] px-1.5 py-2 text-left text-xs transition-colors hover:bg-[#FAF7F2]"
                            >
                              <div className="h-11 w-8 shrink-0 overflow-hidden rounded-[2px] border border-[#E7E1DA] bg-[#F4EFE8]">
                                {p.images?.[0] ? (
                                  <img
                                    src={p.images[0]}
                                    alt={language === 'en' ? p.name : p.nameAm}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover object-top"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center">
                                    <Store className="h-3.5 w-3.5 text-[#71717A]" />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <span className="line-clamp-1 block font-semibold text-[#242024]">
                                  {language === 'en' ? p.name : p.nameAm}
                                </span>
                                <span className="text-[10.5px] text-[#71717A]">
                                  {p.category}
                                </span>
                              </div>
                              <span className="ml-2 shrink-0 font-bold text-[#70243A] tabular-nums">
                                ETB {p.price.toLocaleString('en-US')}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Action Controls Cluster — Single Row */}
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCameraSearch(true)}
                  className="hidden h-11 items-center gap-2 rounded-[3px] border border-[#70243A] bg-[#70243A] px-4 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:border-[#57192C] hover:bg-[#57192C] lg:inline-flex"
                >
                  <Camera className="h-4 w-4" />
                  <span>{t.cameraSearch}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowFilters(true)}
                  className="inline-flex h-11 items-center gap-1.5 rounded-[3px] border border-[#E7E1DA] bg-white px-3.5 text-xs font-semibold text-[#242024] whitespace-nowrap shrink-0 transition-colors hover:border-[#70243A] sm:px-4"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#70243A]" />
                  <span>{t.filters}</span>
                  {activeFilterCount > 0 && (
                    <span className="rounded-[2px] bg-[#70243A] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Clean Single-Line Interactive Filter Bar */}
            <div className="-mx-4 mt-2.5 flex items-center gap-2 overflow-x-auto px-4 py-0.5 scroll-smooth scrollbar-none sm:mx-0 sm:px-0">
              {(() => {
                const isNewArrivalsTab = sortBy === 'newest';
                const isTrendingTab = trendingOnly;
                const isOffersTab = dealsOnly;
                const isUnder5kTab = priceBand === 'under-5000';

                const tabs: Array<{
                  id: string;
                  label: string;
                  active: boolean;
                  accent?: 'burgundy';
                  onClick: () => void;
                }> = [
                  {
                    id: 'new',
                    label: language === 'en' ? 'New Arrivals' : 'አዲስ የገቡ',
                    active: isNewArrivalsTab,
                    onClick: () => {
                      setView('shop');
                      setSortBy(isNewArrivalsTab ? 'featured' : 'newest');
                    },
                  },
                  {
                    id: 'trending',
                    label: language === 'en' ? 'Most Wanted' : 'ተወዳጅ',
                    active: isTrendingTab,
                    onClick: () => {
                      setView('shop');
                      setTrendingOnly((prev) => !prev);
                    },
                  },
                  {
                    id: 'deals',
                    label: language === 'en' ? 'Seasonal Offers' : 'ቅናሾች',
                    active: isOffersTab,
                    accent: 'burgundy',
                    onClick: () => {
                      setView('shop');
                      setDealsOnly((prev) => !prev);
                    },
                  },
                  {
                    id: 'under5k',
                    label: language === 'en' ? 'Under ETB 5,000' : 'ከ5,000 ብር በታች',
                    active: isUnder5kTab,
                    onClick: () => {
                      setView('shop');
                      setPriceBand(isUnder5kTab ? 'all' : 'under-5000');
                    },
                  },
                  {
                    id: 'instock',
                    label: language === 'en' ? 'In Stock' : 'በክምችት ያሉ',
                    active: inStockOnly,
                    onClick: () => {
                      setView('shop');
                      setInStockOnly((prev) => !prev);
                    },
                  },
                ];

                return tabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={tab.onClick}
                    aria-pressed={tab.active}
                    className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-[3px] border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      tab.active
                        ? tab.accent === 'burgundy'
                          ? 'border-[#70243A] bg-[#70243A] text-white'
                          : 'border-[#242024] bg-[#242024] text-white'
                        : 'border-[#E7E1DA] bg-[#FFFFFF] text-[#242024] hover:border-[#70243A] hover:text-[#70243A]'
                    }`}
                  >
                    <span>{tab.label}</span>
                  </button>
                ));
              })()}
              <span className="w-2 shrink-0 sm:hidden" aria-hidden="true" />
            </div>

            {/* Individually Removable Active Filter Bar */}
            {hasAnyDiscoveryFilter && (
              <div className="mt-2.5 flex items-center justify-between gap-2.5 rounded-[3px] border border-[#E4CDD3] bg-[#F0E4E7]/55 px-3 py-2 text-xs">
                <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto scrollbar-none">
                  <span className="mr-1 shrink-0 font-bold whitespace-nowrap text-[#242024] tabular-nums">
                    {results.length}{' '}
                    {language === 'en' ? (results.length === 1 ? 'piece' : 'pieces') : 'ምርቶች'}
                  </span>
                  {(() => {
                    const activeItems: Array<{ key: string; label: string; onClear: () => void }> = [];
                    if (department !== 'All') {
                      activeItems.push({
                        key: 'dept',
                        label:
                          language === 'en'
                            ? department
                            : department === 'Women'
                              ? 'ሴቶች'
                              : department === 'Men'
                                ? 'ወንዶች'
                                : 'ልጆች',
                        onClear: () => setDepartment('All'),
                      });
                    }
                    if (selectedCategory !== 'All') {
                      const catMatch = categories.find((c) => c.name === selectedCategory);
                      activeItems.push({
                        key: 'cat',
                        label: language === 'en' ? selectedCategory : catMatch?.nameAm || selectedCategory,
                        onClear: () => {
                          setSelectedCategory('All');
                          setSelectedSubcategory('All');
                        },
                      });
                    }
                    if (selectedSubcategory !== 'All') {
                      activeItems.push({
                        key: 'subcat',
                        label: selectedSubcategory,
                        onClear: () => setSelectedSubcategory('All'),
                      });
                    }
                    if (sortBy === 'newest') {
                      activeItems.push({
                        key: 'sort',
                        label: language === 'en' ? 'New Arrivals' : 'አዲስ የገቡ',
                        onClear: () => setSortBy('featured'),
                      });
                    } else if (sortBy !== 'featured') {
                      activeItems.push({
                        key: 'sort',
                        label: sortBy,
                        onClear: () => setSortBy('featured'),
                      });
                    }
                    if (trendingOnly) {
                      activeItems.push({
                        key: 'trending',
                        label: language === 'en' ? 'Most Wanted' : 'ተወዳጅ',
                        onClear: () => setTrendingOnly(false),
                      });
                    }
                    if (dealsOnly) {
                      activeItems.push({
                        key: 'deals',
                        label: language === 'en' ? 'Seasonal Offers' : 'ቅናሾች',
                        onClear: () => setDealsOnly(false),
                      });
                    }
                    if (priceBand !== 'all') {
                      activeItems.push({
                        key: 'price',
                        label:
                          priceBand === 'under-5000'
                            ? language === 'en'
                              ? 'Under ETB 5,000'
                              : 'ከ5,000 በታች'
                            : priceBand,
                        onClear: () => setPriceBand('all'),
                      });
                    }
                    if (colorFilter !== 'All') {
                      activeItems.push({
                        key: 'color',
                        label: colorFilter,
                        onClear: () => setColorFilter('All'),
                      });
                    }
                    if (sizeFilter !== 'All') {
                      activeItems.push({
                        key: 'size',
                        label: `${language === 'en' ? 'Size' : 'መጠን'} ${sizeFilter}`,
                        onClear: () => setSizeFilter('All'),
                      });
                    }
                    if (inStockOnly) {
                      activeItems.push({
                        key: 'stock',
                        label: language === 'en' ? 'In Stock' : 'በክምችት',
                        onClear: () => setInStockOnly(false),
                      });
                    }
                    if (query.trim()) {
                      activeItems.push({
                        key: 'query',
                        label: `“${query.trim()}”`,
                        onClear: () => setQuery(''),
                      });
                    }
                    return activeItems.map((item) => (
                      <button
                        key={`active-tag-${item.key}`}
                        type="button"
                        onClick={item.onClear}
                        aria-label={`Remove ${item.label} filter`}
                        className="inline-flex min-h-[26px] shrink-0 items-center gap-1 rounded-[2px] border border-[#E4CDD3] bg-[#FFFFFF] px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-[#242024] transition-colors hover:border-[#70243A] hover:text-[#70243A]"
                      >
                        <span>{item.label}</span>
                        <X className="h-3 w-3 shrink-0 text-[#71717A]" />
                      </button>
                    ));
                  })()}
                </div>
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex min-h-[30px] shrink-0 items-center gap-1 px-1.5 text-[11.5px] font-semibold text-[#70243A] whitespace-nowrap hover:underline"
                >
                  <RefreshCw className="h-3 w-3 shrink-0" />
                  <span>{language === 'en' ? 'Reset' : 'አጽዳ'}</span>
                </button>
              </div>
            )}
          </section>

          {/* Wishlist Banner */}
          {view === 'wishlist' && (
            <section className="mb-6 flex flex-wrap items-center justify-between gap-3 border border-[#E5E7EB] bg-[#FAF7F2] p-5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#70243A]">
                  {t.wishlist}
                </p>
                <h1 className="mt-1 font-display text-2xl font-semibold text-[#242024] sm:text-3xl">
                  {language === 'en' ? 'Saved Pieces' : 'የተመረጡ ምርቶች'}{' '}
                  <span className="font-sans text-xl font-bold tabular-nums lining-nums">({favorites.length})</span>
                </h1>
              </div>
              <button
                type="button"
                onClick={() => setView('shop')}
                className="border border-[#242024] bg-white px-4 py-2 text-xs font-semibold text-[#242024] hover:bg-[#242024] hover:text-white"
              >
                {t.backToShop}
              </button>
            </section>
          )}

          {/* Editorial Fashion-House Campaign Hero (Swipeable on Mobile, Asymmetric Split on Desktop) */}
          {view === 'shop' &&
            !query.trim() &&
            selectedCategory === 'All' &&
            !dealsOnly &&
            !trendingOnly &&
            sortBy === 'featured' &&
            colorFilter === 'All' &&
            sizeFilter === 'All' &&
            priceBand === 'all' &&
            !inStockOnly && (
              <section
                className="mb-7 sm:mb-10"
                onMouseEnter={() => setHeroPaused(true)}
                onMouseLeave={() => setHeroPaused(false)}
                onTouchStart={(e) => {
                  heroTouchStartXRef.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  if (heroTouchStartXRef.current === null || department !== 'All') return;
                  const delta = (e.changedTouches[0]?.clientX ?? 0) - heroTouchStartXRef.current;
                  heroTouchStartXRef.current = null;
                  if (Math.abs(delta) > 42) {
                    setActiveHeroIdx((prev) =>
                      delta < 0
                        ? (prev + 1) % dynamicHeroSlides.length
                        : (prev - 1 + dynamicHeroSlides.length) % dynamicHeroSlides.length,
                    );
                  }
                }}
              >
                {/* Mobile Full-Bleed Portrait Campaign Card (< sm) */}
                <div className="relative overflow-hidden rounded-[4px] border border-[#E7E1DA] bg-[#242024] sm:hidden">
                  <div className="relative h-[370px] w-full overflow-hidden">
                    {heroImageErrorId === currentHeroSlide.id ? (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#70243A] to-[#242024]">
                        <BelikaWordmark variant="dark" size="lg" />
                      </div>
                    ) : (
                      <img
                        key={`mob-${currentHeroSlide.id}-${currentHeroSlide.image}`}
                        src={currentHeroSlide.image}
                        alt={language === 'en' ? currentHeroSlide.titleEn : currentHeroSlide.titleAm}
                        referrerPolicy="no-referrer"
                        onError={() => setHeroImageErrorId(currentHeroSlide.id)}
                        className="h-full w-full object-cover object-top"
                      />
                    )}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#242024]/92 via-[#242024]/48 to-[#242024]/10"
                    />
                  </div>

                  <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                    <span className="mb-2 block h-[1.5px] w-9 bg-[#C5A46D]" aria-hidden="true" />
                    <p className="text-[10.5px] font-semibold tracking-[0.14em] text-[#F0E4E7] uppercase">
                      {language === 'en' ? currentHeroSlide.badgeEn : currentHeroSlide.badgeAm}
                    </p>
                    <h1 className="mt-1.5 font-display text-[1.9rem] leading-[1.08] font-semibold tracking-tight text-white">
                      {language === 'en' ? currentHeroSlide.titleEn : currentHeroSlide.titleAm}
                    </h1>
                    <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-white/85">
                      {language === 'en' ? currentHeroSlide.subtitleEn : currentHeroSlide.subtitleAm}
                    </p>

                    <div className="mt-4 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (currentHeroSlide.featuredProduct) {
                            openProductDetails(currentHeroSlide.featuredProduct);
                          } else {
                            setDepartment(currentHeroSlide.department);
                            setSelectedCategory('All');
                            setSelectedSubcategory('All');
                            scrollToCatalog();
                          }
                        }}
                        className="inline-flex h-10 items-center gap-2 rounded-[2px] bg-[#70243A] px-5 text-xs font-semibold tracking-[0.08em] text-white uppercase whitespace-nowrap shadow-sm transition-colors hover:bg-[#57192C] active:scale-[0.98]"
                      >
                        <span>
                          {language === 'en' ? currentHeroSlide.ctaEn : currentHeroSlide.ctaAm}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                      </button>

                      {department === 'All' && (
                        <div className="flex items-center gap-1.5">
                          {dynamicHeroSlides.map((sl, idx) => {
                            const isActive = idx === activeHeroIdx % dynamicHeroSlides.length;
                            return (
                              <button
                                key={`mob-dot-${sl.id}`}
                                type="button"
                                onClick={() => setActiveHeroIdx(idx)}
                                aria-label={`Slide ${idx + 1}`}
                                className="flex h-7 items-center px-0.5"
                              >
                                <span
                                  className={`block h-[2px] transition-all duration-200 ${
                                    isActive ? 'w-5 bg-[#C5A46D]' : 'w-2.5 bg-white/40'
                                  }`}
                                />
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Tablet & Desktop Asymmetric Split Campaign Hero (sm+) */}
                <div className="hidden overflow-hidden rounded-[4px] border border-[#E7E1DA] bg-[#FFFFFF] sm:grid sm:grid-cols-12 sm:items-stretch">
                  {/* Editorial Copy Column */}
                  <div
                    className={`relative col-span-6 flex flex-col bg-gradient-to-br from-[#FFFFFF] via-[#FAF7F2] to-[#F0E4E7]/45 p-7 lg:col-span-5 lg:p-11 ${
                      department === 'All' ? 'justify-between' : 'justify-center'
                    }`}
                  >
                    <div className="my-auto py-2">
                      <span className="mb-3 block h-[1.5px] w-11 bg-[#C5A46D]" aria-hidden="true" />
                      <p className="text-[11px] font-semibold tracking-[0.15em] text-[#70243A] uppercase">
                        {language === 'en' ? currentHeroSlide.badgeEn : currentHeroSlide.badgeAm}
                      </p>

                      <h1 className="mt-3 font-display text-[2.25rem] leading-[1.05] font-semibold tracking-tight text-[#242024] lg:text-[3.15rem]">
                        {language === 'en' ? currentHeroSlide.titleEn : currentHeroSlide.titleAm}
                      </h1>

                      <p className="mt-3.5 max-w-md text-sm leading-relaxed text-[#52525B] lg:text-[15px]">
                        {language === 'en'
                          ? currentHeroSlide.subtitleEn
                          : currentHeroSlide.subtitleAm}
                      </p>

                      <div className="mt-7 flex flex-wrap items-center gap-4">
                        <button
                          type="button"
                          onClick={() => {
                            if (currentHeroSlide.featuredProduct) {
                              openProductDetails(currentHeroSlide.featuredProduct);
                            } else {
                              setDepartment(currentHeroSlide.department);
                              setSelectedCategory('All');
                              setSelectedSubcategory('All');
                              scrollToCatalog();
                            }
                          }}
                          className="inline-flex h-11 items-center gap-2 rounded-[2px] bg-[#70243A] px-6 text-xs font-semibold tracking-[0.1em] text-white uppercase whitespace-nowrap shrink-0 transition-colors hover:bg-[#57192C]"
                        >
                          <span>
                            {language === 'en' ? currentHeroSlide.ctaEn : currentHeroSlide.ctaAm}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                        </button>
                        <button
                          type="button"
                          onClick={scrollToCatalog}
                          className="inline-flex h-11 items-center border-b border-[#242024]/30 px-1 text-xs font-semibold tracking-[0.06em] text-[#242024] whitespace-nowrap transition-colors hover:border-[#70243A] hover:text-[#70243A]"
                        >
                          {language === 'en' ? 'Browse Collection' : 'ሁሉንም ይመልከቱ'}
                        </button>
                      </div>
                    </div>

                    {department === 'All' && (
                      <div className="mt-6 flex items-center justify-between gap-2 border-t border-[#E7E1DA] pt-4">
                        <div className="flex items-center gap-1.5">
                          {dynamicHeroSlides.map((sl, idx) => {
                            const isActive = idx === activeHeroIdx % dynamicHeroSlides.length;
                            return (
                              <button
                                key={sl.id}
                                type="button"
                                onClick={() => setActiveHeroIdx(idx)}
                                aria-label={`Slide ${idx + 1}`}
                                className="flex h-6 items-center px-0.5"
                              >
                                <span
                                  className={`block h-[2px] transition-all duration-200 ${
                                    isActive ? 'w-7 bg-[#70243A]' : 'w-3 bg-[#D6CFC6]'
                                  }`}
                                />
                              </button>
                            );
                          })}
                          <span className="ml-2 font-mono text-[11px] font-medium text-[#52525B] tabular-nums">
                            {String((activeHeroIdx % dynamicHeroSlides.length) + 1).padStart(2, '0')}/
                            {String(dynamicHeroSlides.length).padStart(2, '0')}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setActiveHeroIdx(
                                (prev) =>
                                  (prev - 1 + dynamicHeroSlides.length) % dynamicHeroSlides.length,
                              )
                            }
                            aria-label="Previous slide"
                            className="flex h-9 w-9 items-center justify-center rounded-[2px] border border-[#E7E1DA] bg-[#FFFFFF] text-[#242024] transition-colors hover:border-[#70243A] hover:text-[#70243A]"
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setActiveHeroIdx((prev) => (prev + 1) % dynamicHeroSlides.length)
                            }
                            aria-label="Next slide"
                            className="flex h-9 w-9 items-center justify-center rounded-[2px] border border-[#E7E1DA] bg-[#FFFFFF] text-[#242024] transition-colors hover:border-[#70243A] hover:text-[#70243A]"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Commanding Lookbook Photography Column */}
                  <div
                    onClick={() => {
                      if (currentHeroSlide.featuredProduct) {
                        openProductDetails(currentHeroSlide.featuredProduct);
                      }
                    }}
                    className={`group relative col-span-6 min-h-[380px] overflow-hidden border-l border-[#E7E1DA] bg-[#F4EFE8] lg:col-span-7 lg:min-h-[480px] ${
                      currentHeroSlide.featuredProduct ? 'cursor-pointer' : ''
                    }`}
                  >
                    {heroImageErrorId === currentHeroSlide.id ? (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F0E4E7] to-[#FAF7F2] p-6 text-center">
                        <BelikaWordmark variant="light" size="lg" />
                      </div>
                    ) : (
                      <>
                        <img
                          key={`${currentHeroSlide.id}-${currentHeroSlide.image}`}
                          src={currentHeroSlide.image}
                          alt={language === 'en' ? currentHeroSlide.titleEn : currentHeroSlide.titleAm}
                          referrerPolicy="no-referrer"
                          onError={() => setHeroImageErrorId(currentHeroSlide.id)}
                          className="h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#242024]/18 via-transparent to-transparent"
                        />
                      </>
                    )}
                  </div>
                </div>

                {/* Refined Boutique Service Bar */}
                <div className="-mx-4 mt-2.5 flex items-center gap-5 overflow-x-auto border-y border-[#E7E1DA] bg-[#FFFFFF] px-4 py-2.5 text-[11px] font-medium text-[#52525B] scrollbar-none sm:mx-0 sm:mt-0 sm:justify-between sm:border-x sm:border-t-0 sm:px-6">
                  <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap">
                    <Truck className="h-3.5 w-3.5 shrink-0 text-[#70243A]" strokeWidth={1.8} />
                    <span>
                      {language === 'en'
                        ? 'Complimentary Addis Delivery ETB 5,000+'
                        : 'ከ5,000 ብር በላይ ነጻ አዲስ አበባ ማድረስ'}
                    </span>
                  </span>
                  <span className="hidden h-3 w-px bg-[#E7E1DA] sm:block" aria-hidden="true" />
                  <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[#242024]">
                    <span className="font-semibold text-[#70243A]">BELIKA10</span>
                    <span aria-hidden="true" className="text-[#C5A46D]">·</span>
                    <span className="text-[#52525B]">
                      {language === 'en' ? '10% Off First Order' : '10% ቅናሽ'}
                    </span>
                  </span>
                  <span className="hidden h-3 w-px bg-[#E7E1DA] sm:block" aria-hidden="true" />
                  <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap">
                    <RefreshCw className="h-3.5 w-3.5 shrink-0 text-[#70243A]" strokeWidth={1.8} />
                    <span>{language === 'en' ? '7-Day Boutique Exchange' : 'የ7 ቀን መቀየሪያ'}</span>
                  </span>
                  <span className="hidden h-3 w-px bg-[#E7E1DA] sm:block" aria-hidden="true" />
                  <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#70243A]" strokeWidth={1.8} />
                    <span>
                      {getActivePaymentMethods(
                        activeBranchInfo,
                        language,
                        Boolean(authStatus.chapaConfigured),
                      )
                        .filter((m) => m.id !== 'cod')
                        .map((m) => m.shortLabel)
                        .concat(['COD'])
                        .join(' · ')}
                    </span>
                  </span>
                  <span className="w-2 shrink-0 sm:hidden" aria-hidden="true" />
                </div>
              </section>
            )}

          {/* Editorial Horizontal Lookbook Rail 1: New Arrivals */}
          {view === 'shop' &&
            !query.trim() &&
            selectedCategory === 'All' &&
            !dealsOnly &&
            !trendingOnly &&
            sortBy !== 'newest' &&
            newArrivalShelfItems.length > 0 && (
              <section className="mb-7 sm:mb-10">
                <div className="mb-3 flex items-end justify-between gap-2">
                  <div>
                    <p className="text-[10.5px] font-medium tracking-[0.14em] text-[#70243A] uppercase">
                      {language === 'en' ? 'Just In' : 'አዲስ ስብስብ'}
                    </p>
                    <h2 className="mt-0.5 font-display text-2xl font-semibold text-[#242024] sm:text-[28px]">
                      {language === 'en' ? 'New Arrivals' : 'አዲስ የገቡ'}
                    </h2>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setDealsOnly(false);
                        setTrendingOnly(false);
                        setSortBy('newest');
                        scrollToCatalog();
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#70243A] whitespace-nowrap hover:underline"
                    >
                      <span>{language === 'en' ? 'View All' : 'ሁሉንም እይ'}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                    </button>
                    <div className="hidden items-center gap-1 sm:inline-flex">
                      <button
                        type="button"
                        aria-label="Scroll new arrivals left"
                        onClick={() =>
                          newArrivalsRailRef.current?.scrollBy({ left: -260, behavior: 'smooth' })
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-[2px] border border-[#E7E1DA] bg-white text-[#242024] transition-colors hover:border-[#70243A]"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Scroll new arrivals right"
                        onClick={() =>
                          newArrivalsRailRef.current?.scrollBy({ left: 260, behavior: 'smooth' })
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-[2px] border border-[#E7E1DA] bg-white text-[#242024] transition-colors hover:border-[#70243A]"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div
                  ref={newArrivalsRailRef}
                  className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 scroll-smooth scrollbar-none sm:mx-0 sm:gap-4 sm:px-0"
                >
                  {newArrivalShelfItems.map((item) => {
                    const pct =
                      item.compareAtPrice && item.compareAtPrice > item.price
                        ? Math.round(
                            ((item.compareAtPrice - item.price) / item.compareAtPrice) * 100,
                          )
                        : null;
                    const saved = favorites.includes(item.id);
                    return (
                      <div
                        key={`new-shelf-${item.id}`}
                        className="group relative flex w-[43vw] min-w-[148px] max-w-[178px] shrink-0 snap-start flex-col overflow-hidden rounded-[4px] border border-[#E7E1DA] bg-white transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[#C5A46D] hover:shadow-[0_10px_24px_-14px_rgba(36,32,36,0.18)] sm:w-[204px] sm:max-w-none"
                      >
                        <button
                          type="button"
                          onClick={() => openProductDetails(item)}
                          className="relative aspect-[3/4] w-full overflow-hidden bg-[#F4EFE8] text-left"
                        >
                          {item.images?.[0] ? (
                            <img
                              src={item.images[0]}
                              alt={language === 'en' ? item.name : item.nameAm}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center">
                              <Store className="h-6 w-6 text-[#52525B]" />
                            </div>
                          )}
                          <span className="pointer-events-none absolute top-2 left-2 rounded-[2px] border border-[#E7E1DA] bg-[#FFFFFF]/92 px-1.5 py-0.5 text-[9.5px] font-semibold tracking-wider text-[#242024] uppercase">
                            {pct ? `−${pct}%` : language === 'en' ? 'New' : 'አዲስ'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleFavorite(item.id)}
                          aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
                          className="absolute top-2 right-2 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[#E7E1DA] bg-[#FFFFFF]/92 text-[#242024] transition-transform hover:scale-105 active:scale-95"
                        >
                          <Heart
                            className={`h-3.5 w-3.5 ${
                              saved ? 'fill-[#70243A] text-[#70243A]' : 'text-[#242024]'
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => openProductDetails(item)}
                          className="flex flex-1 flex-col justify-between p-2.5 text-left"
                        >
                          <div>
                            <p className="truncate text-[10px] text-[#71717A]">{item.category}</p>
                            <p className="mt-0.5 line-clamp-2 min-h-[2.4em] text-[12px] leading-snug font-medium text-[#242024] group-hover:text-[#70243A]">
                              {language === 'en' ? item.name : item.nameAm}
                            </p>
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                            <span
                              className={`text-[12.5px] font-bold whitespace-nowrap tabular-nums ${
                                pct ? 'text-[#70243A]' : 'text-[#242024]'
                              }`}
                            >
                              ETB {item.price.toLocaleString('en-US')}
                            </span>
                            {item.compareAtPrice && item.compareAtPrice > item.price && (
                              <span className="text-[10px] whitespace-nowrap text-[#71717A] line-through tabular-nums">
                                {item.compareAtPrice.toLocaleString('en-US')}
                              </span>
                            )}
                          </div>
                        </button>
                      </div>
                    );
                  })}
                  <span className="w-2 shrink-0 sm:hidden" aria-hidden="true" />
                </div>
              </section>
            )}

          {/* Editorial Horizontal Lookbook Rail 2: Seasonal Offers (Distinct Items) */}
          {view === 'shop' &&
            !query.trim() &&
            selectedCategory === 'All' &&
            !dealsOnly &&
            !trendingOnly &&
            flashDealsShelfItems.length > 0 && (
              <section className="mb-8 sm:mb-10">
                <div className="mb-3 flex items-end justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-[10.5px] font-medium tracking-[0.12em] text-[#70243A] uppercase">
                      <span>{language === 'en' ? 'Limited Time' : 'ውስን ጊዜ'}</span>
                      <span aria-hidden="true" className="text-[#C5A46D]">·</span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold tracking-normal text-[#242024] tabular-nums">
                        <Clock className="h-3 w-3 shrink-0 text-[#C5A46D]" />
                        {pad2(flashTime.hours)}:{pad2(flashTime.minutes)}:{pad2(flashTime.seconds)}
                      </span>
                    </div>
                    <h2 className="mt-0.5 font-display text-2xl font-semibold text-[#242024] sm:text-[28px]">
                      {language === 'en' ? 'Seasonal Offers' : 'ልዩ ቅናሾች'}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setDealsOnly(true);
                        scrollToCatalog();
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#70243A] whitespace-nowrap hover:underline"
                    >
                      <span>{language === 'en' ? 'View All' : 'ሁሉንም እይ'}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                    </button>
                    <div className="hidden items-center gap-1 sm:inline-flex">
                      <button
                        type="button"
                        aria-label="Scroll seasonal offers left"
                        onClick={() =>
                          flashRailRef.current?.scrollBy({ left: -260, behavior: 'smooth' })
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-[2px] border border-[#E7E1DA] bg-white text-[#242024] transition-colors hover:border-[#70243A]"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Scroll seasonal offers right"
                        onClick={() =>
                          flashRailRef.current?.scrollBy({ left: 260, behavior: 'smooth' })
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-[2px] border border-[#E7E1DA] bg-white text-[#242024] transition-colors hover:border-[#70243A]"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div
                  ref={flashRailRef}
                  className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 scroll-smooth scrollbar-none sm:mx-0 sm:gap-4 sm:px-0"
                >
                  {flashDealsShelfItems.map((item) => {
                    const pct =
                      item.compareAtPrice && item.compareAtPrice > item.price
                        ? Math.round(
                            ((item.compareAtPrice - item.price) / item.compareAtPrice) * 100,
                          )
                        : null;
                    const saved = favorites.includes(item.id);
                    return (
                      <div
                        key={`flash-${item.id}`}
                        className="group relative flex w-[43vw] min-w-[148px] max-w-[178px] shrink-0 snap-start flex-col overflow-hidden rounded-[4px] border border-[#E7E1DA] bg-white transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[#C5A46D] hover:shadow-[0_10px_24px_-14px_rgba(36,32,36,0.18)] sm:w-[204px] sm:max-w-none"
                      >
                        <button
                          type="button"
                          onClick={() => openProductDetails(item)}
                          className="relative aspect-[3/4] w-full overflow-hidden bg-[#F4EFE8] text-left"
                        >
                          {item.images?.[0] ? (
                            <img
                              src={item.images[0]}
                              alt={language === 'en' ? item.name : item.nameAm}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center">
                              <Store className="h-6 w-6 text-[#52525B]" />
                            </div>
                          )}
                          {pct && (
                            <span className="pointer-events-none absolute top-2 left-2 rounded-[2px] bg-[#70243A] px-1.5 py-0.5 text-[9.5px] font-bold text-white tabular-nums">
                              −{pct}%
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleFavorite(item.id)}
                          aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
                          className="absolute top-2 right-2 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[#E7E1DA] bg-[#FFFFFF]/92 text-[#242024] transition-transform hover:scale-105 active:scale-95"
                        >
                          <Heart
                            className={`h-3.5 w-3.5 ${
                              saved ? 'fill-[#70243A] text-[#70243A]' : 'text-[#242024]'
                            }`}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() => openProductDetails(item)}
                          className="flex flex-1 flex-col justify-between p-2.5 text-left"
                        >
                          <div>
                            <p className="truncate text-[10px] text-[#71717A]">{item.category}</p>
                            <p className="mt-0.5 line-clamp-2 min-h-[2.4em] text-[12px] leading-snug font-medium text-[#242024] group-hover:text-[#70243A]">
                              {language === 'en' ? item.name : item.nameAm}
                            </p>
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                            <span className="text-[12.5px] font-bold whitespace-nowrap text-[#70243A] tabular-nums">
                              ETB {item.price.toLocaleString('en-US')}
                            </span>
                            {item.compareAtPrice && item.compareAtPrice > item.price && (
                              <span className="text-[10px] whitespace-nowrap text-[#71717A] line-through tabular-nums">
                                {item.compareAtPrice.toLocaleString('en-US')}
                              </span>
                            )}
                          </div>
                        </button>
                      </div>
                    );
                  })}
                  <span className="w-2 shrink-0 sm:hidden" aria-hidden="true" />
                </div>
              </section>
            )}

          {/* Visual Category Story Strip */}
          {view === 'shop' && (
            <section className="mb-6">
              <div className="mb-2.5 flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-widest text-[#242024]">
                  {t.categories}
                </h2>
                {selectedCategory !== 'All' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('All');
                      setSelectedSubcategory('All');
                    }}
                    className="text-xs font-semibold text-[#70243A] hover:underline"
                  >
                    {t.allCategories}
                  </button>
                )}
              </div>

              <div className="-mx-4 flex gap-3.5 overflow-x-auto px-4 pb-1 scroll-smooth scrollbar-none sm:mx-0 sm:gap-4 sm:px-0">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('All');
                    setSelectedSubcategory('All');
                  }}
                  className="group flex w-[80px] shrink-0 flex-col items-center gap-2 text-center sm:w-[92px]"
                >
                  <div
                    className={`flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 transition-[transform,border-color,background-color] duration-200 group-hover:scale-105 sm:h-[74px] sm:w-[74px] ${
                      selectedCategory === 'All'
                        ? 'border-[#70243A] bg-[#70243A] text-white ring-2 ring-[#70243A]/20 ring-offset-2 ring-offset-[#FAF7F2]'
                        : 'border-[#E7E1DA] bg-[#FFFFFF] text-[#242024] group-hover:border-[#C5A46D]'
                    }`}
                  >
                    <LayoutGrid className="h-5 w-5" strokeWidth={1.8} />
                  </div>
                  <span
                    className={`line-clamp-2 text-center text-[11px] leading-tight font-semibold ${
                      selectedCategory === 'All' ? 'text-[#70243A]' : 'text-[#52525B]'
                    }`}
                  >
                    {language === 'en' ? 'All Styles' : 'ሁሉም'}
                  </span>
                </button>

                {visibleCategories.map((cat) => {
                  const isSelected =
                    selectedCategory !== 'All' &&
                    matchesCategoryFilter(cat.name, selectedCategory);
                  const thumb = CATEGORY_THUMBNAILS[cat.name];
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(isSelected ? 'All' : cat.name);
                        setSelectedSubcategory('All');
                      }}
                      className="group flex w-[82px] shrink-0 flex-col items-center gap-2 text-center sm:w-[94px]"
                    >
                      <div
                        className={`h-16 w-16 overflow-hidden rounded-full border-2 bg-[#F4EFE8] transition-[transform,border-color] duration-200 group-hover:scale-105 sm:h-[74px] sm:w-[74px] ${
                          isSelected
                            ? 'border-[#70243A] ring-2 ring-[#70243A]/25 ring-offset-2 ring-offset-[#FAF7F2]'
                            : 'border-[#E7E1DA] group-hover:border-[#C5A46D]'
                        }`}
                      >
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={cat.name}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Store className="h-5 w-5 text-[#52525B]" />
                          </div>
                        )}
                      </div>
                      <span
                        className={`line-clamp-2 text-center text-[11px] leading-tight font-semibold ${
                          isSelected ? 'text-[#70243A]' : 'text-[#242024]'
                        }`}
                      >
                        {language === 'en' ? cat.name : cat.nameAm}
                      </span>
                    </button>
                  );
                })}
                <span className="w-2 shrink-0 sm:hidden" aria-hidden="true" />
              </div>

              {/* Subcategory Filter Bar when Active Category has Subcategories */}
              {activeCategoryObj && activeCategoryObj.subcategories.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#E5E7EB] pt-3">
                  <button
                    type="button"
                    onClick={() => setSelectedSubcategory('All')}
                    className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                      selectedSubcategory === 'All'
                        ? 'border-[#242024] bg-[#242024] text-white'
                        : 'border-[#E5E7EB] bg-white text-[#52525B] hover:border-[#242024]'
                    }`}
                  >
                    {language === 'en' ? `All ${activeCategoryObj.name}` : 'ሁሉም'}
                  </button>
                  {activeCategoryObj.subcategories.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() =>
                        setSelectedSubcategory(selectedSubcategory === sub ? 'All' : sub)
                      }
                      className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                        selectedSubcategory === sub
                          ? 'border-[#242024] bg-[#242024] text-white'
                          : 'border-[#E5E7EB] bg-white text-[#52525B] hover:border-[#242024]'
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Curated Boutique Feed Header & Controls */}
          <div ref={catalogRef} className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#242024] sm:text-3xl">
                {view === 'wishlist'
                  ? language === 'en'
                    ? 'Wishlist Collection'
                    : 'የተመረጡ'
                  : selectedCategory !== 'All'
                    ? language === 'en'
                      ? selectedCategory
                      : categories.find((c) => c.name === selectedCategory)?.nameAm || selectedCategory
                    : trendingOnly
                      ? language === 'en'
                        ? 'Trending Picks'
                        : 'ተወዳጅ ምርቶች'
                      : dealsOnly
                        ? language === 'en'
                          ? 'Flash Deals'
                          : 'ቅናሾች'
                        : sortBy === 'newest'
                          ? language === 'en'
                            ? 'New Arrivals'
                            : 'አዲስ የገቡ'
                          : t.featured}
              </h2>
              <p className="mt-0.5 text-xs text-[#52525B] tabular-nums">
                {results.length} {language === 'en' ? 'pieces curated' : 'ምርቶች'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort catalog"
                className="h-9 border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#242024] focus:border-[#242024] focus:outline-none"
              >
                <option value="featured">{language === 'en' ? 'Featured' : 'የተመረጡ'}</option>
                <option value="bestselling">{language === 'en' ? 'Best Selling' : 'ተወዳጅ'}</option>
                <option value="newest">{language === 'en' ? 'Newest Drops' : 'አዲስ የገቡ'}</option>
                <option value="price-asc">{language === 'en' ? 'Price: Low–High' : 'ዋጋ፡ ዝቅ–ከፍ'}</option>
                <option value="price-desc">{language === 'en' ? 'Price: High–Low' : 'ዋጋ፡ ከፍ–ዝቅ'}</option>
                <option value="rating">{language === 'en' ? 'Top Rated' : 'ከፍተኛ ደረጃ'}</option>
              </select>

              <div className="hidden items-center border border-[#E5E7EB] bg-white lg:inline-flex">
                <button
                  type="button"
                  onClick={() => setGridColumns(3)}
                  aria-label="3 column grid"
                  className={`h-9 px-2.5 text-xs font-bold tabular-nums ${
                    gridColumns === 3 ? 'bg-[#242024] text-white' : 'text-[#52525B]'
                  }`}
                >
                  3×
                </button>
                <button
                  type="button"
                  onClick={() => setGridColumns(4)}
                  aria-label="4 column grid"
                  className={`h-9 px-2.5 text-xs font-bold tabular-nums ${
                    gridColumns === 4 ? 'bg-[#242024] text-white' : 'text-[#52525B]'
                  }`}
                >
                  4×
                </button>
              </div>
            </div>
          </div>

          {/* Product Catalog Grid (Balanced 2-Column Mobile Grid) */}
          {catalogLoading && results.length === 0 ? (
            <div
              aria-busy="true"
              aria-label="Loading Belika collection"
              className={`grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 ${
                gridColumns === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
              }`}
            >
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={`catalog-skeleton-${idx}`}
                  className="border border-[#E5E7EB] bg-[#FFFFFF]"
                >
                  <div className="aspect-[3/4] w-full bg-[#F4F4F5]" />
                  <div className="space-y-2 p-3">
                    <div className="h-3.5 w-4/5 bg-[#E5E7EB]" />
                    <div className="h-3.5 w-1/2 bg-[#F4F4F5]" />
                  </div>
                </div>
              ))}
            </div>
          ) : results.length === 0 ? (
            <div className="border border-[#E5E7EB] bg-[#FFFFFF] px-6 py-16 text-center">
              <Store className="mx-auto h-10 w-10 text-[#70243A]" />
              <p className="mx-auto mt-3 max-w-md text-sm text-[#52525B]">
                {view === 'wishlist' ? t.wishlistEmpty : t.empty}
              </p>
              <button
                type="button"
                onClick={() => {
                  resetAllFilters();
                  setView('shop');
                }}
                className="mt-5 min-h-[42px] bg-[#70243A] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-[#57192C]"
              >
                {t.clearFilters}
              </button>
            </div>
          ) : (
            <div
              className={`grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:gap-6 ${
                gridColumns === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
              }`}
            >
              {results.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  language={language}
                  isSaved={favorites.includes(product.id)}
                  isCompared={compareIds.includes(product.id)}
                  onOpenDetails={openProductDetails}
                  onToggleFavorite={toggleFavorite}
                  onToggleCompare={toggleCompare}
                />
              ))}

              {/* Pair odd catalog count in 2-column grid with a clean Browse All card */}
              {results.length % 2 === 1 && (
                <button
                  type="button"
                  onClick={() => {
                    if (hasAnyDiscoveryFilter || view === 'wishlist') {
                      resetAllFilters();
                      setView('shop');
                      scrollToCatalog();
                    } else {
                      setShowCategoryDrawer(true);
                    }
                  }}
                  className="group flex flex-col justify-between overflow-hidden rounded-[4px] border border-dashed border-[#D4D4D8] bg-[#FFFFFF] p-3 text-left transition-colors hover:border-[#242024] md:hidden"
                >
                  <div className="flex aspect-[3/4] w-full flex-col items-center justify-center rounded-[2px] bg-[#FAF7F2] p-4 text-center">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#242024] transition-colors group-hover:border-[#242024] group-hover:bg-[#242024] group-hover:text-white">
                      <LayoutGrid className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-xs font-semibold text-[#242024]">
                      {hasAnyDiscoveryFilter || view === 'wishlist'
                        ? language === 'en'
                          ? 'See Full Collection'
                          : 'ሙሉ ስብስቡን ይዩ'
                        : language === 'en'
                          ? 'Explore All Styles'
                          : 'ሁሉንም ምድቦች ይዩ'}
                    </p>
                    <p className="mt-1 text-[11px] leading-snug text-[#52525B]">
                      {language === 'en'
                        ? 'Women, Men & Kids'
                        : 'የሴቶች፣ የወንዶች እና የልጆች'}
                    </p>
                  </div>

                  <div className="mt-2 pt-2">
                    <span className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-[2px] bg-[#70243A] px-3 text-[11px] font-semibold text-white whitespace-nowrap transition-colors group-hover:bg-[#57192C]">
                      <span>{language === 'en' ? 'Browse All' : 'ሁሉንም ይዩ'}</span>
                      <ArrowRight className="h-3 w-3 shrink-0" />
                    </span>
                  </div>
                </button>
              )}
            </div>
          )}

          {/* Customer Restock Alert Subscriptions in Wishlist View */}
          {view === 'wishlist' && (
            <WaitlistManager
              mode="customer"
              language={language}
              onOpenProduct={openProductDetails}
            />
          )}

          {/* Recently Viewed Strip (Shown only after viewing items) */}
          {view === 'shop' && recentlyViewedProducts.length > 0 && (
            <section className="mt-8 border-t border-[#E5E7EB] pt-6">
              <h2 className="mb-3.5 font-display text-xl font-semibold text-[#242024] sm:text-2xl">
                {t.recentlyViewed}
              </h2>
              <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 scroll-smooth scrollbar-none sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-4 sm:px-0">
                {recentlyViewedProducts.map((p) => (
                  <button
                    key={`recent-${p.id}`}
                    type="button"
                    onClick={() => openProductDetails(p)}
                    className="group flex w-[220px] shrink-0 items-center gap-3 rounded-[4px] border border-[#E5E7EB] bg-white p-2.5 text-left transition-colors hover:border-[#242024] sm:w-auto"
                  >
                    <div className="h-16 w-12 shrink-0 overflow-hidden bg-[#FAF7F2]">
                      {p.images?.[0] && (
                        <img
                          src={p.images[0]}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-xs leading-snug font-semibold text-[#242024] group-hover:text-[#57192C]">
                        {language === 'en' ? p.name : p.nameAm}
                      </p>
                      <p className="mt-1 text-xs font-bold whitespace-nowrap text-[#242024] tabular-nums lining-nums">
                        ETB {p.price.toLocaleString('en-US')}
                      </p>
                    </div>
                  </button>
                ))}
                <span className="w-2 shrink-0 sm:hidden" aria-hidden="true" />
              </div>
            </section>
          )}
        </main>
      )}

      {/* Full Cart & Checkout View */}
      {view === 'cart' && (
        <CheckoutView
          language={language}
          currentUser={currentUser}
          authToken={authToken}
          submittingOrder={submittingOrder}
          cartItems={validCartItems}
          cartCount={cartCount}
          cartSubtotal={cartSubtotal}
          products={products}
          promos={promos}
          orders={orders}
          savedAddresses={savedAddresses}
          activeBranchInfo={activeBranchInfo}
          activePromo={activePromo}
          promoDiscountAmount={promoDiscountAmount}
          promoInput={promoInput}
          qualifiesFreeDelivery={qualifiesFreeDelivery}
          freeDeliveryRemaining={freeDeliveryRemaining}
          freeDeliveryProgressPct={freeDeliveryProgressPct}
          effectiveDeliveryFee={effectiveDeliveryFee}
          isDeliveryFeeExact={isDeliveryFeeExact}
          orderTotalWithDelivery={orderTotalWithDelivery}
          orderNotice={orderNotice}
          customerName={customerName}
          customerPhone={customerPhone}
          customerEmail={customerEmail}
          saveProfileInfo={saveProfileInfo}
          fulfillment={fulfillment}
          deliveryProvider={deliveryProvider}
          deliveryCity={deliveryCity}
          customCityInput={customCityInput}
          deliverySubcity={deliverySubcity}
          deliveryAddress={deliveryAddress}
          deliveryLandmark={deliveryLandmark}
          deliveryDistanceKm={deliveryDistanceKm}
          estimatedDeliveryFee={estimatedDeliveryFee}
          gpsLoading={gpsLoading}
          paymentMethod={paymentMethod}
          paymentReference={paymentReference}
          paymentProofImage={paymentProofImage}
          chapaConfigured={Boolean(authStatus.chapaConfigured)}
          onBackToShop={() => setView('shop')}
          onChangeQty={changeCartQuantity}
          onRemoveItem={removeCartItem}
          onOpenAuth={(mode) => {
            setAuthMode(mode);
            setAuthError(null);
            setShowAuthModal(true);
          }}
          onOpenSupport={(ordId) => {
            setSupportOrderId(ordId);
            setShowSupportModal(true);
          }}
          onSetCustomerName={setCustomerName}
          onSetCustomerPhone={setCustomerPhone}
          onSetCustomerEmail={setCustomerEmail}
          onSetSaveProfileInfo={setSaveProfileInfo}
          onSetFulfillment={setFulfillment}
          onSetDeliveryProvider={setDeliveryProvider}
          onSetDeliveryCity={setDeliveryCity}
          onSetCustomCityInput={setCustomCityInput}
          onSetDeliverySubcity={setDeliverySubcity}
          onSetDeliveryAddress={setDeliveryAddress}
          onSetDeliveryLandmark={setDeliveryLandmark}
          onSetDeliveryCoords={setDeliveryCoords}
          onSetDeliveryZone={setDeliveryZone}
          onSetDeliveryDistanceKm={setDeliveryDistanceKm}
          onSetEstimatedDeliveryFee={setEstimatedDeliveryFee}
          onShareGps={handleShareMyGpsLocation}
          onMapLocation={handleDeliveryMapLocation}
          onSetPaymentMethod={setPaymentMethod}
          onSetPaymentReference={setPaymentReference}
          onSelectPaymentProof={handlePaymentProofSelect}
          onClearPaymentProof={() => setPaymentProofImage(null)}
          onSetPromoInput={setPromoInput}
          onApplyPromo={handleApplyPromoCode}
          onSubmitOrder={handleRequestOrder}
          onViewOrderReceipt={setTrackingOrder}
          onReorder={handleReorder}
          onCopyText={handleCopyText}
          orderStatusLabel={orderStatusLabel}
          renderOrderStepper={renderOrderStepper}
        />
      )}

      {/* Admin Dashboard Modal (Live Sync to Storefront Mounted Underneath) */}
      {showAdminModal && isStaffUser && currentUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={language === 'en' ? 'Admin Dashboard' : 'የአስተዳዳሪ ዳሽቦርድ'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-0 backdrop-blur-xs sm:p-4"
          onClick={() => setShowAdminModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="h-full w-full max-w-[1440px] overflow-hidden border border-[#E5E7EB] bg-[#FAF7F2] shadow-2xl sm:h-[94vh] sm:rounded-2xl"
          >
            <StaffConsole
              isModal
              language={language}
              currentUser={currentUser}
              authToken={authToken}
              onSignOut={handleSignOut}
              products={products}
              setProducts={handleStaffSetProducts}
              categories={categories}
              setCategories={setCategories}
              onCreateCategory={handleCreateCategory}
              onDeleteCategory={handleDeleteCategory}
              promos={promos}
              setPromos={handleStaffSetPromos}
              branches={branches}
              onSaveBranches={handleSaveBranches}
              orders={orders}
              supportMessages={supportMessages}
              onReplySupport={handleReplySupport}
              movements={movements}
              shopSales={shopSales}
              notifications={notifications}
              onMarkNotificationsRead={handleMarkNotificationsRead}
              onApproveProduct={handleApproveProduct}
              onRecordShopSale={handleRecordShopSale}
              onUpdateOrderStatus={handleUpdateOrderStatus}
              onVerifyOrderPayment={handlePaymentDecision}
              onAdjustStock={handleAdjustStock}
              onBackToShop={() => setShowAdminModal(false)}
              onUpdateProfile={handleUpdateProfile}
              onOpenDownloads={() => {
                setDownloadError(null);
                setDownloadTab('expo');
                setShowExpoModal(true);
              }}
            />
          </div>
        </div>
      )}

      {/* Clean Dark Editorial Storefront Footer (Live-Synced with Admin Dashboard) */}
      <footer
        ref={footerRef}
        className={`border-t border-[#27272A] bg-[#242024] text-white md:pb-5 ${
          cartCount > 0 && cartSubtotal > 0 ? 'pb-32' : 'pb-20'
        }`}
      >
        {(() => {
          const branchDepts: BranchDepartment[] = ['Women', 'Men', 'Kids'];

          const defaultHoursMatch =
            !activeBranchInfo.hours ||
            activeBranchInfo.hours.startsWith('Mon–Sat 9:') ||
            activeBranchInfo.hours === 'Mon–Sun · 9 AM–9 PM';
          const footerHoursLabel =
            language === 'en'
              ? defaultHoursMatch
                ? 'Mon–Sun · 9 AM–9 PM'
                : activeBranchInfo.hours
              : defaultHoursMatch
                ? 'ሰኞ–እሁድ · 3:00–3:00'
                : activeBranchInfo.hoursAm;

          const allFooterBranches = resolveFooterStoreBranches(branches, activeBranchInfo);
          const deptFilteredBranches =
            department === 'All'
              ? allFooterBranches
              : allFooterBranches.filter((loc) => branchServesDepartment(loc, department));
          const footerBranches =
            deptFilteredBranches.length > 0 ? deptFilteredBranches : allFooterBranches;
          const showAllShopsDrawerMode = department === 'All' && allFooterBranches.length > 1;

          const activeStoreBranch =
            footerBranches.find((loc) => loc.id === selectedFooterBranchId) ??
            footerBranches[0] ??
            null;
          const activeBranchDisplay = activeStoreBranch
            ? formatFooterBranchLines(activeStoreBranch, language)
            : null;
          const footerCallPhone =
            activeBranchDisplay?.phone || sanitizeRealBranchField(activeBranchInfo.salesPhone);

          const rawPayments = getActivePaymentMethods(
            activeBranchInfo,
            language,
            Boolean(authStatus.chapaConfigured),
          );
          const paymentOrder = (id: string) => {
            if (id === 'telebirr') return 0;
            if (id === 'chapa') return 1;
            if (id === 'cod') return 99;
            return 2;
          };
          const footerPayments = [...rawPayments].sort(
            (a, b) => paymentOrder(a.id) - paymentOrder(b.id),
          );

          const tiktokBranches = branchDepts.filter((d) => Boolean(branches[d].tiktokUrl?.trim()));
          const telegramBranches = branchDepts.filter((d) =>
            Boolean(branches[d].telegramChannel?.trim()),
          );

          const footerDeptNavItems = [
            { id: 'All', labelEn: 'All Shops', labelAm: 'ሁሉም ሱቆች' },
            { id: 'Women', labelEn: 'Women', labelAm: 'የሴቶች' },
            { id: 'Men', labelEn: 'Men', labelAm: 'የወንዶች' },
            { id: 'Kids', labelEn: 'Kids', labelAm: 'የልጆች' },
          ] as const;

          const activeFooterDeptLabel =
            department === 'All'
              ? language === 'en'
                ? 'All Shops'
                : 'ሁሉም ሱቆች'
              : department;

          const drawerBranches = allFooterBranches.filter((loc) =>
            branchServesDepartment(loc, branchDrawerFilter),
          );

          return (
            <>
              <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8">
                {/* 1. Top Brand & Department Switcher Row (Left) + Two-Line Hours (Right) */}
                <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3.5">
                  <div className="flex min-w-0 items-center gap-2 sm:gap-3.5">
                    <button
                      type="button"
                      onClick={handleRefreshToHome}
                      aria-label="Belika Home"
                      className="inline-flex shrink-0 items-center focus-visible:outline-2 focus-visible:outline-[#C5A46D]"
                    >
                      <BelikaWordmark variant="dark" size="sm" />
                    </button>

                    <div ref={footerDeptMenuRef} className="relative shrink-0">
                      <button
                        type="button"
                        aria-haspopup="menu"
                        aria-expanded={showFooterDeptMenu}
                        onClick={() => setShowFooterDeptMenu((prev) => !prev)}
                        className={
                          department === 'All'
                            ? 'inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-white transition hover:border-[#C5A46D]/70 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#C5A46D] sm:px-3 sm:text-xs'
                            : 'inline-flex items-center gap-1 rounded-lg px-1 py-0.5 font-display text-lg font-bold tracking-tight whitespace-nowrap text-[#C5A46D] transition hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-[#C5A46D] sm:gap-1.5 sm:px-1.5 sm:text-2xl'
                        }
                      >
                        <span>{activeFooterDeptLabel}</span>
                        <ChevronDown
                          className={`shrink-0 transition-transform ${
                            department === 'All'
                              ? 'h-3 w-3 text-[#70243A]'
                              : 'h-4 w-4 text-[#70243A] sm:h-5 sm:w-5'
                          } ${showFooterDeptMenu ? 'rotate-180' : ''}`}
                        />
                      </button>

                      {showFooterDeptMenu && (
                        <div
                          role="menu"
                          aria-label="Switch department"
                          className="absolute top-full left-0 z-30 mt-2 min-w-[172px] rounded-xl border border-white/15 bg-[#242024] p-1.5 shadow-2xl"
                        >
                          {footerDeptNavItems.map((item) => {
                            const isCurrent = department === item.id;
                            return (
                              <button
                                key={`footer-menu-${item.id}`}
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setView('shop');
                                  setDepartment(item.id);
                                  setSelectedCategory('All');
                                  setSelectedSubcategory('All');
                                  setExpandedFooterChannel(null);
                                  setShowFooterDeptMenu(false);
                                  scrollToCatalog();
                                }}
                                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold transition ${
                                  isCurrent
                                    ? 'bg-[#70243A]/15 text-[#70243A]'
                                    : 'text-[#E4E4E7] hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <span>{language === 'en' ? item.labelEn : item.labelAm}</span>
                                {isCurrent && (
                                  <span className="h-1.5 w-1.5 rounded-full bg-[#70243A]" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 text-right leading-tight">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#70243A]">
                      {language === 'en' ? "We're Open" : 'ክፍት ሰዓት'}
                    </p>
                    <p className="mt-0.5 whitespace-nowrap text-[11px] font-semibold text-white sm:text-xs">
                      {footerHoursLabel}
                    </p>
                  </div>
                </div>

                {/* 2 & 3 & 4. Department-Aware Channels, Admin-Synced Branch Location Card, Call Store & Customer Support */}
                <div className="grid grid-cols-1 gap-4 border-b border-white/10 py-4 lg:grid-cols-12 lg:items-start lg:gap-6">
                  {/* 2. Department-Aware Channels Section */}
                  <div className="space-y-2.5 lg:col-span-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                        {department === 'All'
                          ? language === 'en'
                            ? 'Our Channels'
                            : 'የእኛ ቻናሎች'
                          : language === 'en'
                            ? `Our ${department} Channels`
                            : `የ${department} ቻናሎች`}
                      </h3>
                      <p className="text-xs text-[#A1A1AA]">
                        {department === 'All'
                          ? language === 'en'
                            ? 'Tap to unfold Women, Men & Kids'
                            : 'የሴቶች፣ የወንዶች እና የልጆች ለመክፈት ይንኩ'
                          : language === 'en'
                            ? `Direct ${department} links`
                            : `የ${department} ቀጥታ ሊንኮች`}
                      </p>
                    </div>

                    {department === 'All' ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            aria-expanded={expandedFooterChannel === 'tiktok'}
                            onClick={() =>
                              setExpandedFooterChannel((prev) =>
                                prev === 'tiktok' ? null : 'tiktok',
                              )
                            }
                            className={`inline-flex min-h-[38px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                              expandedFooterChannel === 'tiktok'
                                ? 'border-[#70243A] bg-white/15 text-white'
                                : 'border-white/15 bg-white/5 text-white hover:border-white/40 hover:bg-white/10'
                            }`}
                          >
                            <TikTokIcon className="h-3.5 w-3.5 text-white" />
                            <span>TikTok</span>
                          </button>
                          <button
                            type="button"
                            aria-expanded={expandedFooterChannel === 'telegram'}
                            onClick={() =>
                              setExpandedFooterChannel((prev) =>
                                prev === 'telegram' ? null : 'telegram',
                              )
                            }
                            className={`inline-flex min-h-[38px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                              expandedFooterChannel === 'telegram'
                                ? 'border-[#38bdf8] bg-[#0088cc]/25 text-white'
                                : 'border-white/15 bg-white/5 text-white hover:border-[#38bdf8] hover:bg-[#0088cc]/15'
                            }`}
                          >
                            <TelegramIcon className="h-3.5 w-3.5 text-[#38bdf8]" />
                            <span>Telegram</span>
                          </button>
                        </div>

                        {expandedFooterChannel && (
                          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                {expandedFooterChannel === 'tiktok' ? (
                                  tiktokBranches.length === 0 ? (
                                    <span className="text-xs text-[#A1A1AA]">
                                      {language === 'en'
                                        ? 'TikTok channels are being updated.'
                                        : 'የቲክቶክ ቻናሎች በቅርቡ ይዘመናሉ።'}
                                    </span>
                                  ) : (
                                    tiktokBranches.map((dep) => (
                                      <a
                                        key={`unfold-tt-${dep}`}
                                        href={branches[dep].tiktokUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-semibold text-white transition hover:border-[#70243A] hover:bg-white/20"
                                      >
                                        <TikTokIcon className="h-3 w-3" />
                                        <span>{dep}</span>
                                      </a>
                                    ))
                                  )
                                ) : telegramBranches.length === 0 ? (
                                  <span className="text-xs text-[#A1A1AA]">
                                    {language === 'en'
                                      ? 'Telegram channels are being updated.'
                                      : 'የቴሌግራም ቻናሎች በቅርቡ ይዘመናሉ።'}
                                  </span>
                                ) : (
                                  telegramBranches.map((dep) => (
                                    <a
                                      key={`unfold-tg-${dep}`}
                                      href={branches[dep].telegramChannel}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#38bdf8]/30 bg-[#0088cc]/20 px-2.5 py-1 text-xs font-semibold text-[#38bdf8] transition hover:bg-[#0088cc]/35"
                                    >
                                      <TelegramIcon className="h-3 w-3" />
                                      <span>{dep}</span>
                                    </a>
                                  ))
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => setExpandedFooterChannel(null)}
                                aria-label={language === 'en' ? 'Close channels' : 'ዝጋ'}
                                className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-[#D4D4D8] transition hover:border-white/40 hover:text-white"
                              >
                                <X className="h-3 w-3" />
                                <span>{language === 'en' ? 'Close' : 'ዝጋ'}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5">
                        {branches[department].tiktokUrl ? (
                          <a
                            href={branches[department].tiktokUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white transition hover:border-white/40 hover:bg-white/15"
                          >
                            <TikTokIcon className="h-3.5 w-3.5 text-white" />
                            <span>TikTok</span>
                          </a>
                        ) : null}
                        {branches[department].telegramChannel ? (
                          <a
                            href={branches[department].telegramChannel}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-xl border border-[#38bdf8]/30 bg-[#0088cc]/20 px-3 py-2 text-xs font-semibold text-[#38bdf8] transition hover:bg-[#0088cc]/30"
                          >
                            <TelegramIcon className="h-3.5 w-3.5 text-[#38bdf8]" />
                            <span>Telegram</span>
                          </a>
                        ) : null}
                      </div>
                    )}
                  </div>

                  {/* 3 & 4. Admin-Synced Branch Location Card + Call Store & Customer Support Row */}
                  <div className="space-y-2.5 lg:col-span-6">
                    {/* 3. Dynamic Branch Location Card */}
                    {showAllShopsDrawerMode ? (
                      /* All Shops with 2+ Branches: Single Compact Summary Card Opening Slide-Up Drawer */
                      <button
                        type="button"
                        onClick={() => {
                          setBranchDrawerFilter('All');
                          setExpandedDrawerBranchId(activeStoreBranch?.id ?? allFooterBranches[0]?.id ?? null);
                          setShowBranchDrawer(true);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-3 text-left transition hover:border-[#70243A]/60 hover:bg-white/[0.07]"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold tracking-wide text-white">
                              {activeBranchDisplay?.branchName ||
                                (language === 'en' ? 'Store Branches' : 'የመደብር ቅርንጫፎች')}
                            </span>
                            <span className="rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-[#E4CDD3]">
                              {language === 'en'
                                ? `${allFooterBranches.length} Branches`
                                : `${allFooterBranches.length} ቅርንጫፎች`}
                            </span>
                          </div>
                          {(activeBranchDisplay?.buildingLine || activeBranchDisplay?.secondaryLine) && (
                            <p className="truncate text-xs text-[#A1A1AA]">
                              {[activeBranchDisplay.buildingLine, activeBranchDisplay.secondaryLine]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#70243A] px-3 py-1.5 text-xs font-bold whitespace-nowrap text-white">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span>{language === 'en' ? 'Branches' : 'ቅርንጫፎች'}</span>
                          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                        </span>
                      </button>
                    ) : (
                      activeBranchDisplay && (
                        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
                          {(activeBranchDisplay.branchName || footerBranches.length > 1) && (
                            <div className="flex items-center justify-between gap-2">
                              {footerBranches.length > 1 ? (
                                <div ref={footerBranchMenuRef} className="relative">
                                  <button
                                    type="button"
                                    aria-haspopup="menu"
                                    aria-expanded={showFooterBranchMenu}
                                    onClick={() => setShowFooterBranchMenu((prev) => !prev)}
                                    className="inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-xs font-bold tracking-wide text-white transition hover:bg-white/10 hover:text-[#57192C] focus-visible:outline-2 focus-visible:outline-[#70243A]"
                                  >
                                    <span>
                                      {activeBranchDisplay.branchName ||
                                        (language === 'en' ? 'Select Branch' : 'ቅርንጫፍ ይምረጡ')}
                                    </span>
                                    <ChevronDown
                                      className={`h-3.5 w-3.5 shrink-0 text-[#70243A] transition-transform ${
                                        showFooterBranchMenu ? 'rotate-180' : ''
                                      }`}
                                    />
                                  </button>

                                  {showFooterBranchMenu && (
                                    <div
                                      role="menu"
                                      aria-label="Switch store branch"
                                      className="absolute top-full left-0 z-30 mt-1.5 min-w-[196px] rounded-xl border border-white/15 bg-[#242024] p-1.5 shadow-2xl"
                                    >
                                      {footerBranches.map((branchItem) => {
                                        const itemDisplay = formatFooterBranchLines(branchItem, language);
                                        const isSelected = branchItem.id === activeStoreBranch?.id;
                                        const label =
                                          itemDisplay.branchName ||
                                          itemDisplay.buildingLine ||
                                          itemDisplay.secondaryLine;
                                        if (!label) return null;
                                        return (
                                          <button
                                            key={`footer-branch-${branchItem.id}`}
                                            type="button"
                                            role="menuitem"
                                            onClick={() => {
                                              setSelectedFooterBranchId(branchItem.id);
                                              setShowFooterBranchMenu(false);
                                            }}
                                            className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition ${
                                              isSelected
                                                ? 'bg-[#70243A]/15 text-[#70243A]'
                                                : 'text-[#E4E4E7] hover:bg-white/10 hover:text-white'
                                            }`}
                                          >
                                            <span className="truncate">{label}</span>
                                            {isSelected && (
                                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#70243A]" />
                                            )}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <h3 className="text-xs font-bold tracking-wide text-white">
                                  {activeBranchDisplay.branchName}
                                </h3>
                              )}

                              {footerBranches.length > 1 && (
                                <span className="rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-[#E4CDD3]">
                                  {language === 'en'
                                    ? `${footerBranches.length} Branches`
                                    : `${footerBranches.length} ቅርንጫፎች`}
                                </span>
                              )}
                            </div>
                          )}

                          {(activeBranchDisplay.buildingLine ||
                            activeBranchDisplay.secondaryLine ||
                            activeBranchDisplay.mapsUrl) && (
                            <div
                              className={`flex items-center justify-between gap-3 ${
                                activeBranchDisplay.branchName || footerBranches.length > 1
                                  ? 'mt-1.5'
                                  : ''
                              }`}
                            >
                              {(activeBranchDisplay.buildingLine || activeBranchDisplay.secondaryLine) && (
                                <div className="min-w-0 space-y-0.5 text-xs">
                                  {activeBranchDisplay.buildingLine && (
                                    <p className="truncate font-semibold text-white">
                                      {activeBranchDisplay.buildingLine}
                                    </p>
                                  )}
                                  {activeBranchDisplay.secondaryLine && (
                                    <p className="text-[#A1A1AA]">{activeBranchDisplay.secondaryLine}</p>
                                  )}
                                </div>
                              )}

                              {activeBranchDisplay.mapsUrl && (
                                <a
                                  href={activeBranchDisplay.mapsUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-[#70243A] px-3.5 py-1.5 text-xs font-bold whitespace-nowrap text-white shadow-sm transition hover:bg-[#57192C]"
                                >
                                  <MapPin className="h-3.5 w-3.5 shrink-0 text-white" />
                                  <span>{language === 'en' ? 'Location' : 'አቅጣጫ'}</span>
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    )}

                    {/* 4. Call Store & Customer Support Buttons (Single-Line Side-by-Side) */}
                    <div className={footerCallPhone ? 'grid grid-cols-2 gap-2.5' : 'grid grid-cols-1'}>
                      {footerCallPhone && (
                        <a
                          href={`tel:${footerCallPhone}`}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-white px-2.5 py-2 text-xs font-bold whitespace-nowrap text-[#242024] transition hover:bg-[#F4F4F5] sm:gap-2 sm:px-3.5"
                        >
                          <Phone className="h-3.5 w-3.5 shrink-0 text-[#242024]" />
                          <span className="whitespace-nowrap">
                            {language === 'en' ? 'Call Store' : 'ወደ ሱቅ ይደውሉ'}
                          </span>
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setSupportOrderId(undefined);
                          setShowSupportModal(true);
                        }}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#242024] px-2.5 py-2 text-xs font-bold whitespace-nowrap text-white transition hover:border-[#70243A] hover:bg-white/10 sm:gap-2 sm:px-3.5"
                      >
                        <MessageCircle className="h-3.5 w-3.5 shrink-0 text-[#70243A]" />
                        <span className="whitespace-nowrap">
                          {language === 'en' ? 'Customer Support' : 'የደንበኛ ድጋፍ'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 5. Single-Line "WE ACCEPT" Row & Bottom Line */}
                <div className="flex flex-col items-center gap-2.5 pt-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex max-w-full flex-nowrap items-center justify-center gap-1.5 sm:justify-start">
                    <span className="shrink-0 whitespace-nowrap text-[10px] font-bold uppercase tracking-wider text-[#A1A1AA]">
                      {language === 'en' ? 'We Accept' : 'ክፍያ'}
                    </span>
                    <div className="flex flex-nowrap items-center gap-1 sm:gap-1.5">
                      {footerPayments.map((pm) => {
                        const customLogo = activeBranchInfo.paymentLogos?.[pm.id]?.trim();
                        return (
                          <div
                            key={`foot-pay-${pm.id}`}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] py-0.5 pr-2.5 pl-1 sm:py-1 sm:pr-3 sm:pl-1.5 transition-colors hover:border-white/30"
                          >
                            <PaymentLogoBadge
                              method={pm.id}
                              customLogoUrl={customLogo}
                              size="xs"
                              className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 rounded-[2px] shadow-none"
                            />
                            <span className="whitespace-nowrap text-[10px] font-semibold tracking-tight text-white sm:text-[11px]">
                              {pm.shortLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <p className="text-center text-[11px] text-[#71717A] sm:text-right">
                    © {new Date().getFullYear()} Belika Online Store · Same-Day Addis Ababa Delivery
                  </p>
                </div>
              </div>

              {/* All Shops Slide-Up Branch Selector Drawer (when 2+ branches exist) */}
              {showBranchDrawer && allFooterBranches.length > 1 && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={language === 'en' ? 'Store Branches' : 'የመደብር ቅርንጫፎች'}
                  onClick={() => setShowBranchDrawer(false)}
                  className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-[1px] sm:items-center sm:p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-lg rounded-t-2xl border border-white/15 bg-[#242024] p-4 pb-6 text-white shadow-2xl sm:rounded-2xl sm:p-5"
                  >
                    <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" />

                    <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-white">
                          {language === 'en' ? 'Store Branches' : 'የመደብር ቅርንጫፎች'}
                        </h3>
                        <span className="rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-[#E4CDD3]">
                          {allFooterBranches.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowBranchDrawer(false)}
                        aria-label={language === 'en' ? 'Close branches drawer' : 'ዝጋ'}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-[#D4D4D8] hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Department Filter Pills */}
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {(['All', 'Women', 'Men', 'Kids'] as const).map((depFilter) => {
                        const isActive = branchDrawerFilter === depFilter;
                        return (
                          <button
                            key={`drawer-filter-${depFilter}`}
                            type="button"
                            onClick={() => {
                              setBranchDrawerFilter(depFilter);
                              const matching = allFooterBranches.filter((loc) =>
                                branchServesDepartment(loc, depFilter),
                              );
                              if (matching.length > 0 && !matching.some((m) => m.id === expandedDrawerBranchId)) {
                                setExpandedDrawerBranchId(matching[0].id);
                              }
                            }}
                            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                              isActive
                                ? 'bg-[#70243A] text-white'
                                : 'border border-white/15 bg-white/5 text-[#D4D4D8] hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            {depFilter}
                          </button>
                        );
                      })}
                    </div>

                    {/* Compact Branch Rows (Tap to Expand Details) */}
                    <div className="mt-3 max-h-[55vh] space-y-2 overflow-y-auto pr-0.5">
                      {drawerBranches.length === 0 ? (
                        <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-4 text-center text-xs text-[#A1A1AA]">
                          {language === 'en'
                            ? `No branches assigned specifically to ${branchDrawerFilter}.`
                            : `ለ${branchDrawerFilter} የተመደበ ቅርንጫፍ የለም።`}
                        </p>
                      ) : (
                        drawerBranches.map((branchItem) => {
                          const display = formatFooterBranchLines(branchItem, language);
                          const rowTitle =
                            display.branchName || display.buildingLine || display.secondaryLine;
                          if (!rowTitle) return null;
                          const isExpanded = expandedDrawerBranchId === branchItem.id;
                          const isActiveBranch = activeStoreBranch?.id === branchItem.id;

                          return (
                            <div
                              key={`drawer-branch-${branchItem.id}`}
                              className={`overflow-hidden rounded-xl border transition ${
                                isExpanded
                                  ? 'border-[#70243A]/60 bg-white/[0.06]'
                                  : 'border-white/10 bg-white/[0.03]'
                              }`}
                            >
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() => {
                                  setSelectedFooterBranchId(branchItem.id);
                                  setExpandedDrawerBranchId(isExpanded ? null : branchItem.id);
                                }}
                                className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <span
                                    className={`h-2 w-2 shrink-0 rounded-full ${
                                      isActiveBranch ? 'bg-[#70243A]' : 'bg-white/25'
                                    }`}
                                  />
                                  <span className="truncate text-xs font-bold text-white sm:text-sm">
                                    {rowTitle}
                                  </span>
                                  {branchItem.departments &&
                                    branchItem.departments.length > 0 &&
                                    branchItem.departments.length < 3 && (
                                      <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-[#D4D4D8]">
                                        {branchItem.departments.join(' · ')}
                                      </span>
                                    )}
                                </div>
                                {isExpanded ? (
                                  <ChevronUp className="h-4 w-4 shrink-0 text-[#70243A]" />
                                ) : (
                                  <ChevronDown className="h-4 w-4 shrink-0 text-[#A1A1AA]" />
                                )}
                              </button>

                              {isExpanded && (
                                <div className="space-y-2.5 border-t border-white/10 px-3.5 py-3 text-xs">
                                  {(display.buildingLine || display.secondaryLine) && (
                                    <div className="space-y-0.5">
                                      {display.buildingLine && (
                                        <p className="font-semibold text-white">
                                          {display.buildingLine}
                                        </p>
                                      )}
                                      {display.secondaryLine && (
                                        <p className="text-[#A1A1AA]">{display.secondaryLine}</p>
                                      )}
                                    </div>
                                  )}

                                  {(display.phone || display.mapsUrl) && (
                                    <div className="flex flex-wrap items-center gap-2">
                                      {display.phone && (
                                        <a
                                          href={`tel:${display.phone}`}
                                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-[#242024] transition hover:bg-[#F4F4F5]"
                                        >
                                          <Phone className="h-3.5 w-3.5 shrink-0" />
                                          <span>
                                            {language === 'en' ? 'Call Store' : 'ይደውሉ'}
                                          </span>
                                        </a>
                                      )}
                                      {display.mapsUrl && (
                                        <a
                                          href={display.mapsUrl}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#70243A] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#57192C]"
                                        >
                                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                                          <span>{language === 'en' ? 'Location' : 'አቅጣጫ'}</span>
                                        </a>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          );
        })()}
      </footer>

      {/* Floating Compare Bar */}
      {compareIds.length > 0 && (
        <div
          className={`fixed right-4 left-4 z-40 mx-auto flex max-w-md items-center justify-between gap-3 border border-[#242024] bg-[#242024] px-4 py-2.5 text-white shadow-xl md:bottom-6 ${
            cartCount > 0 && cartSubtotal > 0 && view !== 'cart' && !selectedProduct && !showBagDrawer && !showCategoryDrawer
              ? 'bottom-[136px]'
              : 'bottom-[68px]'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-semibold tabular-nums">
            <Scale className="h-4 w-4 text-[#C5A46D]" />
            <span>
              {compareIds.length}/2 {t.compare}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-[11px] font-medium text-[#D4D4D8] hover:text-white"
            >
              {t.clearFilters}
            </button>
            <button
              type="button"
              onClick={() => setShowCompareModal(true)}
              className="rounded-[2px] bg-[#70243A] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#57192C]"
            >
              {t.compareNow}
            </button>
          </div>
        </div>
      )}

      {/* Sticky Mobile View Bag Summary Bar */}
      {cartCount > 0 &&
        cartSubtotal > 0 &&
        view !== 'cart' &&
        !selectedProduct &&
        !showBagDrawer &&
        !showCategoryDrawer && (
          <div className="fixed inset-x-3 bottom-[68px] z-30 md:hidden">
            <button
              type="button"
              onClick={() => setShowBagDrawer(true)}
              className="flex w-full items-center justify-between gap-3 rounded-[4px] border border-[#57192C] bg-[#242024] px-4 py-2.5 text-left text-white shadow-[0_8px_24px_rgba(36,32,36,0.28)] transition hover:bg-[#2E292E] active:scale-[0.99]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] bg-[#70243A] text-white">
                  <ShoppingBag className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs leading-snug font-bold tabular-nums">
                    {language === 'en'
                      ? `${cartCount} ${cartCount === 1 ? 'item' : 'items'} · ETB ${cartSubtotal.toLocaleString('en-US')}`
                      : `${cartCount} ዕቃ · ETB ${cartSubtotal.toLocaleString('en-US')}`}
                  </p>
                  <p className="truncate text-[10.5px] leading-tight text-[#E4CDD3]">
                    {cartSubtotal >= FREE_DELIVERY_THRESHOLD
                      ? language === 'en'
                        ? 'Complimentary Addis delivery unlocked'
                        : 'ነጻ የአዲስ አበባ መላኪያ ተከፍቷል'
                      : language === 'en'
                        ? `Add ETB ${(FREE_DELIVERY_THRESHOLD - cartSubtotal).toLocaleString('en-US')} for free delivery`
                        : `ለነጻ መላኪያ ETB ${(FREE_DELIVERY_THRESHOLD - cartSubtotal).toLocaleString('en-US')} ይጨምሩ`}
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-[2px] bg-[#70243A] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white">
                <span>{language === 'en' ? 'View Bag' : 'ቦርሳ እይ'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </button>
          </div>
        )}

      {/* Customer Mobile Bottom Navigation Bar (Android & iOS safe-area aware) */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed right-0 bottom-0 left-0 z-40 grid min-h-[58px] grid-cols-5 border-t border-[#E7E1DA] bg-[#FFFFFF]/96 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_18px_rgba(36,32,36,0.06)] backdrop-blur-md md:hidden"
      >
        <button
          type="button"
          aria-current={view === 'shop' && !showCategoryDrawer && selectedCategory === 'All' ? 'page' : undefined}
          onClick={() => {
            setShowCategoryDrawer(false);
            setView('shop');
          }}
          className={`relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[10.5px] transition-colors ${
            view === 'shop' && !showCategoryDrawer && selectedCategory === 'All'
              ? 'font-bold text-[#70243A]'
              : 'font-medium text-[#52525B]'
          }`}
        >
          {view === 'shop' && !showCategoryDrawer && selectedCategory === 'All' && (
            <span aria-hidden="true" className="absolute top-0 right-4 left-4 h-0.5 bg-[#70243A]" />
          )}
          <Store className="h-[19px] w-[19px]" strokeWidth={1.85} />
          <span>{t.shop}</span>
        </button>
        <button
          type="button"
          aria-current={showCategoryDrawer || (view === 'shop' && selectedCategory !== 'All') ? 'page' : undefined}
          onClick={() => setShowCategoryDrawer(true)}
          className={`relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[10.5px] transition-colors ${
            showCategoryDrawer || (view === 'shop' && selectedCategory !== 'All')
              ? 'font-bold text-[#70243A]'
              : 'font-medium text-[#52525B]'
          }`}
        >
          {(showCategoryDrawer || (view === 'shop' && selectedCategory !== 'All')) && (
            <span aria-hidden="true" className="absolute top-0 right-4 left-4 h-0.5 bg-[#70243A]" />
          )}
          <LayoutGrid className="h-[19px] w-[19px]" strokeWidth={1.85} />
          <span>{t.categories}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setShowCategoryDrawer(false);
            setShowCameraSearch(true);
          }}
          className="relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold text-[#70243A]"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F0E4E7] text-[#70243A]">
            <Camera className="h-4 w-4" strokeWidth={2} />
          </span>
          <span className="leading-none">{language === 'en' ? 'Visual' : 'ካሜራ'}</span>
        </button>
        <button
          type="button"
          aria-current={view === 'wishlist' ? 'page' : undefined}
          onClick={() => {
            setShowCategoryDrawer(false);
            setView('wishlist');
          }}
          className={`relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[10.5px] transition-colors ${
            view === 'wishlist' ? 'font-bold text-[#70243A]' : 'font-medium text-[#52525B]'
          }`}
        >
          {view === 'wishlist' && (
            <span aria-hidden="true" className="absolute top-0 right-4 left-4 h-0.5 bg-[#70243A]" />
          )}
          <span className="relative inline-flex">
            <Heart
              className={`h-[19px] w-[19px] ${view === 'wishlist' ? 'fill-[#70243A] text-[#70243A]' : ''}`}
              strokeWidth={1.85}
            />
            {favorites.length > 0 && (
              <span className="absolute -top-1.5 -right-2.5 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-[#70243A] px-1 text-[9px] font-bold text-white tabular-nums">
                {favorites.length > 99 ? '99+' : favorites.length}
              </span>
            )}
          </span>
          <span>{t.wishlist}</span>
        </button>
        <button
          type="button"
          aria-current={showAuthModal ? 'page' : undefined}
          onClick={() => {
            setShowCategoryDrawer(false);
            setAuthError(null);
            setShowAuthModal(true);
          }}
          className={`relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[10.5px] transition-colors ${
            showAuthModal ? 'font-bold text-[#70243A]' : 'font-medium text-[#52525B]'
          }`}
        >
          {showAuthModal && (
            <span aria-hidden="true" className="absolute top-0 right-4 left-4 h-0.5 bg-[#70243A]" />
          )}
          <span className="relative inline-flex">
            <User className="h-[19px] w-[19px]" strokeWidth={1.85} />
            {unreadNotificationCount > 0 && (
              <span className="absolute -top-1 -right-1.5 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[9px] font-bold text-white tabular-nums">
                {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
              </span>
            )}
          </span>
          <span className="max-w-[64px] truncate whitespace-nowrap">
            {currentUser ? currentUser.name.split(' ')[0] : language === 'en' ? 'Account' : 'መለያ'}
          </span>
        </button>
      </nav>

      {/* Modular Drawers & Modals */}
      {selectedProduct && (
        <ProductDetailModal
          key={`${selectedProduct.id}-${detailInitialColor ?? 'd'}-${detailInitialSize ?? 's'}`}
          product={selectedProduct}
          language={language}
          isFavorite={favorites.includes(selectedProduct.id)}
          similarProducts={similarProducts}
          initialColor={detailInitialColor}
          initialSize={detailInitialSize}
          departmentLabel={departmentLabel}
          onClose={() => setSelectedProduct(null)}
          onShare={handleShareProduct}
          onToggleFavorite={toggleFavorite}
          onSelectSimilar={(sim) => openProductDetails(sim)}
          onFindSimilarCategory={(cat, dep) => {
            setSelectedProduct(null);
            setView('shop');
            setDepartment(dep);
            setSelectedCategory(cat);
            setSelectedSubcategory('All');
            scrollToCatalog();
          }}
          onAddToCart={addToCart}
          onOpenBagDrawer={() => setShowBagDrawer(true)}
          onGoToCheckout={() => setView('cart')}
          onAddReview={handleAddReview}
        />
      )}

      <BagDrawer
        open={showBagDrawer}
        language={language}
        cartItems={validCartItems}
        products={products}
        promos={promos}
        promoInput={promoInput}
        activePromo={activePromo}
        promoDiscountAmount={promoDiscountAmount}
        cartSubtotal={cartSubtotal}
        cartCount={cartCount}
        ordersCount={orders.length}
        qualifiesFreeDelivery={qualifiesFreeDelivery}
        freeDeliveryRemaining={freeDeliveryRemaining}
        freeDeliveryProgressPct={freeDeliveryProgressPct}
        onClose={() => setShowBagDrawer(false)}
        onViewOrders={() => {
          setShowBagDrawer(false);
          setView('cart');
        }}
        onChangeQty={changeCartQuantity}
        onRemoveItem={removeCartItem}
        onMoveToWishlist={handleMoveToWishlist}
        onPromoInputChange={setPromoInput}
        onApplyPromo={handleApplyPromoCode}
        onQuickAddRecommendation={handleQuickAddRecommendation}
        onProceedToCheckout={() => {
          setShowBagDrawer(false);
          setView('cart');
        }}
      />

      <CategoryDrawer
        open={showCategoryDrawer}
        language={language}
        activeDepartment={department}
        selectedCategory={selectedCategory}
        categories={categories}
        products={publishedProducts}
        departmentLabel={departmentLabel}
        onClose={() => setShowCategoryDrawer(false)}
        onSelectCategory={(dep, category, subcategory = 'All') => {
          setView('shop');
          setDepartment(dep);
          setSelectedCategory(category);
          setSelectedSubcategory(subcategory);
          scrollToCatalog();
        }}
      />

      <FilterDrawer
        open={showFilters}
        language={language}
        department={department}
        availableColors={availableColors}
        availableSizes={availableSizes}
        colorFilter={colorFilter}
        sizeFilter={sizeFilter}
        priceBand={priceBand}
        sortBy={sortBy}
        dealsOnly={dealsOnly}
        inStockOnly={inStockOnly}
        resultCount={results.length}
        departmentLabel={departmentLabel}
        onClose={() => setShowFilters(false)}
        onSetDepartment={(dep) => {
          setDepartment(dep);
          setSelectedCategory('All');
          setSelectedSubcategory('All');
        }}
        onSetColor={setColorFilter}
        onSetSize={setSizeFilter}
        onSetPriceBand={setPriceBand}
        onSetSortBy={setSortBy}
        onSetDealsOnly={setDealsOnly}
        onSetInStockOnly={setInStockOnly}
        onResetAll={resetAllFilters}
      />

      <CompareModal
        open={showCompareModal}
        language={language}
        compareIds={compareIds}
        products={products}
        departmentLabel={departmentLabel}
        onClose={() => setShowCompareModal(false)}
        onRemoveCompare={toggleCompare}
        onViewProduct={(prod) => openProductDetails(prod)}
      />

      <TrackingReceiptModal
        order={trackingOrder}
        language={language}
        products={products}
        telegramUrl={activeBranchInfo.telegramSupport || activeBranchInfo.telegramChannel}
        onClose={() => setTrackingOrder(null)}
        onCancelOrder={handleCustomerCancelOrder}
        onMessageSupport={(orderId) => {
          setTrackingOrder(null);
          setSupportOrderId(orderId);
          setSupportTopic(`Order ${orderId}`);
          setShowSupportModal(true);
        }}
        onToast={setToast}
        orderStatusLabel={orderStatusLabel}
        renderOrderStepper={renderOrderStepper}
      />

      <TrackOrderLookupModal
        open={showTrackLookupModal}
        language={language}
        products={products}
        localOrders={orders}
        initialOrderId={trackLookupOrderId}
        telegramUrl={activeBranchInfo.telegramSupport || activeBranchInfo.telegramChannel}
        onClose={() => setShowTrackLookupModal(false)}
        onCancelOrder={handleCustomerCancelOrder}
        onMessageSupport={(orderId) => {
          setSupportOrderId(orderId);
          setSupportTopic(`Order ${orderId}`);
          setShowSupportModal(true);
        }}
        onToast={setToast}
        orderStatusLabel={orderStatusLabel}
        renderOrderStepper={renderOrderStepper}
      />

      <AuthAccountModal
        open={showAuthModal}
        language={language}
        logoSrc={belikaLogoTransparent}
        currentUser={currentUser}
        isStaffUser={isStaffUser}
        authMode={authMode}
        authStatus={authStatus}
        authName={authName}
        authIdentifier={authIdentifier}
        authPassword={authPassword}
        authConfirmPassword={authConfirmPassword}
        authPasscode={authPasscode}
        authLoading={authLoading}
        authError={authError}
        ordersCount={orders.length}
        favoritesCount={favorites.length}
        orders={orders}
        products={products}
        onCancelOrder={handleCustomerCancelOrder}
        orderStatusLabel={orderStatusLabel}
        renderOrderStepper={renderOrderStepper}
        onMessageSupport={(orderId) => {
          setShowAuthModal(false);
          setSupportOrderId(orderId);
          setSupportTopic(orderId ? `Order ${orderId}` : 'Customer Support');
          setShowSupportModal(true);
        }}
        showOtpStep={showOtpStep}
        otpCode={otpCode}
        pendingOtpEmail={pendingOtpEmail}
        devOtpHint={devOtpHint}
        resetStep={resetStep}
        resetIdentifier={resetIdentifier}
        resetEmail={resetEmail}
        resetCode={resetCode}
        resetNewPassword={resetNewPassword}
        resetOwnerPasscode={resetOwnerPasscode}
        devResetHint={devResetHint}
        notifications={notifications}
        unreadNotificationCount={unreadNotificationCount}
        onSetOtpCode={setOtpCode}
        onVerifyOtp={handleVerifyOtp}
        onCancelOtp={handleCancelOtp}
        onStartForgotPassword={handleStartForgotPassword}
        onSetResetIdentifier={setResetIdentifier}
        onSetResetCode={setResetCode}
        onSetResetNewPassword={setResetNewPassword}
        onSetResetOwnerPasscode={setResetOwnerPasscode}
        onSetResetStep={(step) => {
          setAuthError(null);
          if (step === 'passcode' && !resetIdentifier.trim() && authStatus.ownerIdentifier) {
            setResetIdentifier(authStatus.ownerIdentifier);
          }
          setResetStep(step);
        }}
        onRequestResetOtp={handleRequestResetOtp}
        onCompleteResetPassword={handleCompleteResetPassword}
        onCompleteOwnerPasscodeReset={handleCompleteOwnerPasscodeReset}
        onCancelReset={handleCancelReset}
        onMarkNotificationsRead={handleMarkNotificationsRead}
        onClose={() => {
          setShowAuthModal(false);
          setShowOtpStep(false);
          setOtpCode('');
          setDevOtpHint(null);
          setResetStep(null);
          setResetCode('');
          setResetNewPassword('');
          setResetOwnerPasscode('');
          setDevResetHint(null);
        }}
        onSetAuthMode={(mode) => {
          setAuthMode(mode);
          setAuthError(null);
          setShowOtpStep(false);
          setOtpCode('');
          setDevOtpHint(null);
          setResetStep(null);
        }}
        onSetAuthName={setAuthName}
        onSetAuthIdentifier={setAuthIdentifier}
        onSetAuthPassword={setAuthPassword}
        onSetAuthConfirmPassword={setAuthConfirmPassword}
        onSetAuthPasscode={setAuthPasscode}
        onSubmit={handleAuthSubmit}
        onSignOut={handleSignOut}
        onGoToStaff={() => {
          setShowAuthModal(false);
          setShowAdminModal(true);
        }}
        onGoToOrders={() => {
          setShowAuthModal(false);
          setView('cart');
        }}
        onGoToWishlist={() => {
          setShowAuthModal(false);
          setView('wishlist');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenTrackOrder={() => {
          setShowAuthModal(false);
          setTrackLookupOrderId(undefined);
          setShowTrackLookupModal(true);
        }}
        onOpenOrderById={(orderId) => {
          const found = orders.find((o) => o.id === orderId);
          setShowAuthModal(false);
          if (found) {
            setTrackingOrder(found);
          } else {
            setTrackLookupOrderId(orderId);
            setShowTrackLookupModal(true);
          }
        }}
        onOpenProductById={(productId, color, size) => {
          const prod = products.find((p) => p.id === productId);
          if (prod) {
            setShowAuthModal(false);
            openProductDetails(prod, color, size);
          }
        }}
        onOpenDownloads={() => {
          setShowAuthModal(false);
          setDownloadError(null);
          setDownloadTab('expo');
          setShowExpoModal(true);
        }}
        savedAddresses={savedAddresses}
        onSaveAddress={handleSaveAddress}
        onDeleteAddress={handleDeleteAddress}
        onSetDefaultAddress={handleSetDefaultAddress}
        onUseAddressInCheckout={handleUseAddressInCheckout}
        favoriteProductIds={favorites}
        onToggleFavorite={toggleFavorite}
        onUpdateProfile={handleUpdateProfile}
        onNavigateHome={() => {
          setShowAuthModal(false);
          setView('shop');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenCategories={() => {
          setShowAuthModal(false);
          setView('shop');
          setShowCategoryDrawer(true);
        }}
        onOpenSearch={() => {
          setShowAuthModal(false);
          setView('shop');
          window.scrollTo({ top: 0, behavior: 'smooth' });
          window.setTimeout(() => {
            const input = document.querySelector<HTMLInputElement>(
              'input[aria-label="Search Belika collection"], input[type="search"], input[placeholder*="Search"], input[placeholder*="ፈልግ"]',
            );
            input?.focus();
          }, 120);
        }}
        onAddSingleToBag={(prod) => {
          const available = prod.variants?.find((v) => {
            const inCart = validCartItems
              .filter((item) => item.productId === prod.id && item.variantId === v.id)
              .reduce((sum, item) => sum + item.quantity, 0);
            return v.stock > inCart;
          });
          if (!available) return false;
          return addToCart(prod, available.size, available.color, 1);
        }}
        onAddAllWishlistToBag={(ids) => {
          let added = 0;
          let skipped = 0;
          const pendingByVariant = new Map<string, number>();
          for (const pid of ids) {
            const prod = products.find((p) => p.id === pid);
            const available = prod?.variants?.find((v) => {
              const key = `${pid}::${v.id}`;
              const inCart = validCartItems
                .filter((item) => item.productId === pid && item.variantId === v.id)
                .reduce((sum, item) => sum + item.quantity, 0);
              const queued = pendingByVariant.get(key) ?? 0;
              return v.stock > inCart + queued;
            });
            if (!prod || !available) {
              skipped += 1;
              continue;
            }
            const ok = addToCart(prod, available.size, available.color, 1);
            if (ok) {
              const key = `${pid}::${available.id}`;
              pendingByVariant.set(key, (pendingByVariant.get(key) ?? 0) + 1);
              added += 1;
            } else {
              skipped += 1;
            }
          }
          if (added > 0) {
            setToast(
              language === 'en'
                ? `Added ${added} wishlist item${added > 1 ? 's' : ''} to bag${skipped ? ` (${skipped} unavailable)` : ''}`
                : `${added} ዕቃ(ዎች) ወደ ጋሪ ተጨምረዋል`,
            );
          }
          return { added, skipped };
        }}
      />

      <SupportModal
        open={showSupportModal}
        language={language}
        activeBranchInfo={activeBranchInfo}
        supportDepartment={supportDepartment}
        supportContact={supportContact}
        supportTopic={supportTopic}
        supportBody={supportBody}
        supportSending={supportSending}
        supportMessages={supportMessages}
        onClose={() => setShowSupportModal(false)}
        onSetDepartment={setSupportDepartment}
        onSetContact={setSupportContact}
        onSetTopic={setSupportTopic}
        onSetBody={setSupportBody}
        onSubmit={handleSubmitSupport}
      />

      <ExpoExportModal
        open={showExpoModal}
        isOwner={currentUser?.role === 'owner'}
        downloadTab={downloadTab}
        downloadingZip={downloadingZip}
        downloadError={downloadError}
        expoAppSource={expoAppSource}
        handoffGuideSource={handoffGuideSource}
        onClose={() => {
          setDownloadError(null);
          setShowExpoModal(false);
        }}
        onOpenOwnerAuth={() => {
          setDownloadError(null);
          setShowExpoModal(false);
          setAuthMode(authStatus.hasOwner ? 'signin' : 'claim-owner');
          setShowAuthModal(true);
        }}
        onSetDownloadTab={setDownloadTab}
        onDownloadZip={downloadZipFromApi}
        onToast={setToast}
      />

      <CameraSearchModal
        open={showCameraSearch}
        language={language}
        products={publishedProducts}
        onClose={() => setShowCameraSearch(false)}
        onSelectProduct={(product) => openProductDetails(product)}
        onApplyColorFilter={(colorName) => {
          setView('shop');
          setColorFilter(colorName);
          setToast(
            language === 'en'
              ? `Filtered catalog by detected color: ${colorName}`
              : `በተገኘው ቀለም (${colorName}) ተጣርቷል`,
          );
          scrollToCatalog();
        }}
      />

      {/* Toast Feedback - Clean top-floating pill that never covers bottom bag summary or checkout button */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-18 md:top-20 left-1/2 z-[70] -translate-x-1/2 flex max-w-[90vw] items-center gap-2 rounded-full border border-white/15 bg-[#242024]/95 px-5 py-2.5 text-xs font-semibold text-white shadow-2xl backdrop-blur-md transition-all duration-200"
        >
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#70243A]" aria-hidden="true" />
          <span className="truncate">{toast}</span>
        </div>
      )}
    </div>
    </WaitlistProvider>
  );
}
