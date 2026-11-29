import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Heart,
  Mail,
  Package,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  Language,
  Product,
  ProductVariant,
  StockMovement,
  STORAGE_KEYS,
  WaitlistEntry,
} from '../data/belikaCatalog';

const DEFAULT_WAITLIST_ENTRIES: WaitlistEntry[] = [
  {
    id: 'wl-101',
    productId: 'belika-1',
    productName: 'Signature Kemis Dress with Embroidered Tibeb',
    size: 'M',
    color: 'White/Gold',
    phone: '0911234567',
    createdAt: '2026-11-25T10:30:00.000Z',
    status: 'pending',
  },
  {
    id: 'wl-102',
    productId: 'belika-3',
    productName: 'Structured Twill Diplomat Safari Jacket',
    size: 'L',
    color: 'Camel / Sand',
    phone: '0922889900',
    createdAt: '2026-11-26T08:15:00.000Z',
    status: 'pending',
  },
];

const SEED_WAITLIST_IDS = new Set(DEFAULT_WAITLIST_ENTRIES.map((e) => e.id));

function loadWaitlistFromStorage(): WaitlistEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.waitlist);
    if (!raw) return DEFAULT_WAITLIST_ENTRIES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WaitlistEntry[]) : DEFAULT_WAITLIST_ENTRIES;
  } catch {
    return DEFAULT_WAITLIST_ENTRIES;
  }
}

export interface EnrichedWaitlistEntry extends WaitlistEntry {
  product?: Product;
  matchedVariant?: ProductVariant;
  currentStock: number;
  isVariantInStock: boolean;
}

interface SubscribeVariantInput {
  productId: string;
  productName: string;
  variantId?: string;
  size: string;
  color: string;
  email: string;
}

interface WaitlistContextValue {
  waitlist: WaitlistEntry[];
  enrichedWaitlist: EnrichedWaitlistEntry[];
  pendingCount: number;
  backInStockCount: number;
  restockedAlerts: EnrichedWaitlistEntry[];
  subscribeToVariant: (input: SubscribeVariantInput) => WaitlistEntry;
  getVariantSubscription: (
    productId: string,
    size?: string | null,
    color?: string | null,
  ) => EnrichedWaitlistEntry | undefined;
  toggleWaitlistStatus: (id: string) => void;
  markBackInStockNotified: () => number;
  dismissRestockAlert: (id: string) => void;
  deleteWaitlistEntry: (id: string) => void;
}

const WaitlistContext = createContext<WaitlistContextValue | null>(null);

function resolveEntryStock(entry: WaitlistEntry, products: Product[]) {
  const product = products.find((p) => p.id === entry.productId);
  if (!product) {
    return { product: undefined, matchedVariant: undefined, currentStock: 0, isVariantInStock: false };
  }
  const variants = product.variants ?? [];
  const normSize = entry.size.trim().toLowerCase();
  const normColor = entry.color.trim().toLowerCase();

  const matchedVariant =
    (entry.variantId ? variants.find((v) => v.id === entry.variantId) : undefined) ??
    variants.find(
      (v) => v.size.toLowerCase() === normSize && v.color.toLowerCase() === normColor,
    ) ??
    variants.find((v) => v.size.toLowerCase() === normSize && normColor === 'default') ??
    variants.find((v) => v.color.toLowerCase() === normColor && normSize === 'standard');

  const currentStock = matchedVariant
    ? matchedVariant.stock
    : normSize === 'standard' && normColor === 'default'
      ? variants.reduce((sum, v) => sum + v.stock, 0)
      : 0;

  return {
    product,
    matchedVariant,
    currentStock,
    isVariantInStock: currentStock > 0,
  };
}

interface WaitlistProviderProps {
  products: Product[];
  language: Language;
  isStaffUser?: boolean;
  authToken?: string | null;
  onNotifyToast?: (message: string) => void;
  children: React.ReactNode;
}

export function WaitlistProvider({
  products,
  language,
  isStaffUser = false,
  authToken = null,
  onNotifyToast,
  children,
}: WaitlistProviderProps) {
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>(loadWaitlistFromStorage);
  const prevStockMapRef = useRef<Map<string, number> | null>(null);

  const authHeaders = useMemo(() => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    return headers;
  }, [authToken]);

  useEffect(() => {
    if (!isStaffUser) return;
    let active = true;
    fetch('/api/waitlist', {
      credentials: 'include',
      headers: authHeaders,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || !Array.isArray(data.waitlist) || data.waitlist.length === 0) {
          return;
        }
        setWaitlist((local) => {
          const merged = new Map<string, WaitlistEntry>();
          for (const item of data.waitlist as WaitlistEntry[]) merged.set(item.id, item);
          for (const item of local) {
            if (!merged.has(item.id)) merged.set(item.id, item);
          }
          return Array.from(merged.values());
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isStaffUser, authHeaders]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.waitlist, JSON.stringify(waitlist));
    } catch {
      // Ignore storage quota errors
    }
  }, [waitlist]);

  const enrichedWaitlist = useMemo<EnrichedWaitlistEntry[]>(() => {
    return waitlist.map((entry) => ({
      ...entry,
      ...resolveEntryStock(entry, products),
    }));
  }, [waitlist, products]);

  // Automatically notify users when an out-of-stock size or color variant becomes available
  useEffect(() => {
    const nextStockMap = new Map<string, number>();
    const newlyRestocked: EnrichedWaitlistEntry[] = [];

    for (const entry of enrichedWaitlist) {
      nextStockMap.set(entry.id, entry.currentStock);
      if (prevStockMapRef.current !== null) {
        const prevStock = prevStockMapRef.current.get(entry.id);
        if (
          prevStock !== undefined &&
          prevStock <= 0 &&
          entry.currentStock > 0 &&
          entry.status === 'pending'
        ) {
          newlyRestocked.push(entry);
        }
      }
    }

    prevStockMapRef.current = nextStockMap;

    if (newlyRestocked.length > 0) {
      const restockedIds = new Set(newlyRestocked.map((e) => e.id));
      const nowIso = new Date().toISOString();
      setWaitlist((prev) =>
        prev.map((item) =>
          restockedIds.has(item.id)
            ? { ...item, status: 'notified', notifiedAt: nowIso, dismissedAlert: false }
            : item,
        ),
      );

      if (isStaffUser) {
        fetch('/api/waitlist/notify-batch', {
          method: 'POST',
          credentials: 'include',
          headers: authHeaders,
          body: JSON.stringify({ ids: Array.from(restockedIds) }),
        }).catch(() => {});
      }

      const first = newlyRestocked[0];
      if (onNotifyToast) {
        onNotifyToast(
          language === 'en'
            ? newlyRestocked.length === 1
              ? `Back in stock: ${first.productName} (${first.size} · ${first.color})!`
              : `${newlyRestocked.length} watchlisted variants are back in stock!`
            : `ክምችት ገብቷል: ${first.productName} (${first.size} · ${first.color})!`,
        );
      }
    }
  }, [enrichedWaitlist, language, onNotifyToast, isStaffUser, authHeaders]);

  const subscribeToVariant = ({
    productId,
    productName,
    variantId,
    size,
    color,
    email,
  }: SubscribeVariantInput): WaitlistEntry => {
    const trimmedEmail = email.trim();
    const normSize = size || 'Standard';
    const normColor = color || 'Default';
    const nowIso = new Date().toISOString();

    const existing = waitlist.find(
      (item) =>
        item.productId === productId &&
        item.size.toLowerCase() === normSize.toLowerCase() &&
        item.color.toLowerCase() === normColor.toLowerCase() &&
        (item.email ?? '').toLowerCase() === trimmedEmail.toLowerCase() &&
        item.status === 'pending',
    );

    if (existing) {
      onNotifyToast?.(
        language === 'en'
          ? `Restock alert already active for ${normSize} / ${normColor} (${trimmedEmail}).`
          : `የክምችት ማሳወቂያ ቀድሞውኑ ተመዝግቧል (${normSize} / ${normColor})!`,
      );
      return existing;
    }

    const newEntry: WaitlistEntry = {
      id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId,
      productName,
      variantId,
      size: normSize,
      color: normColor,
      email: trimmedEmail,
      createdAt: nowIso,
      dismissedAlert: false,
      status: 'pending',
    };

    // Initialize stock tracking for the new entry immediately so future restocks trigger cleanly
    const { currentStock } = resolveEntryStock(newEntry, products);
    if (prevStockMapRef.current) {
      prevStockMapRef.current.set(newEntry.id, currentStock);
    }

    setWaitlist((prev) => [newEntry, ...prev]);
    fetch('/api/waitlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newEntry),
    }).catch(() => {});
    onNotifyToast?.(
      language === 'en'
        ? `Restock alert set for ${normSize} / ${normColor}! We will email ${trimmedEmail}.`
        : `የክምችት ማሳወቂያ ተመዝግቧል (${normSize} / ${normColor})!`,
    );
    return newEntry;
  };

  const getVariantSubscription = (
    productId: string,
    size?: string | null,
    color?: string | null,
  ) => {
    const normSize = (size || 'Standard').toLowerCase();
    const normColor = (color || 'Default').toLowerCase();
    return enrichedWaitlist.find(
      (entry) =>
        entry.productId === productId &&
        entry.size.toLowerCase() === normSize &&
        entry.color.toLowerCase() === normColor &&
        Boolean(entry.email),
    );
  };

  const toggleWaitlistStatus = (id: string) => {
    const current = waitlist.find((item) => item.id === id);
    const nextStatus: WaitlistEntry['status'] =
      current?.status === 'pending' ? 'notified' : 'pending';
    setWaitlist((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: nextStatus,
              notifiedAt: nextStatus === 'notified' ? new Date().toISOString() : undefined,
              dismissedAlert: nextStatus === 'notified' ? false : item.dismissedAlert,
            }
          : item,
      ),
    );
    fetch(`/api/waitlist/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: authHeaders,
      body: JSON.stringify({ status: nextStatus }),
    }).catch(() => {});
  };

  const markBackInStockNotified = () => {
    const readyIds = new Set(
      enrichedWaitlist
        .filter((e) => e.status === 'pending' && e.isVariantInStock)
        .map((e) => e.id),
    );
    if (readyIds.size === 0) return 0;
    const nowIso = new Date().toISOString();
    setWaitlist((prev) =>
      prev.map((item) =>
        readyIds.has(item.id)
          ? { ...item, status: 'notified', notifiedAt: nowIso, dismissedAlert: false }
          : item,
      ),
    );
    if (isStaffUser) {
      fetch('/api/waitlist/notify-batch', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders,
        body: JSON.stringify({ ids: Array.from(readyIds) }),
      }).catch(() => {});
    }
    return readyIds.size;
  };

  const dismissRestockAlert = (id: string) => {
    setWaitlist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, dismissedAlert: true } : item)),
    );
    if (isStaffUser) {
      fetch(`/api/waitlist/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: authHeaders,
        body: JSON.stringify({ dismissedAlert: true }),
      }).catch(() => {});
    }
  };

  const deleteWaitlistEntry = (id: string) => {
    setWaitlist((prev) => prev.filter((item) => item.id !== id));
    fetch(`/api/waitlist/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: authHeaders,
    }).catch(() => {});
  };

  const pendingCount = useMemo(
    () => waitlist.filter((w) => w.status === 'pending').length,
    [waitlist],
  );

  const backInStockCount = useMemo(
    () => enrichedWaitlist.filter((w) => w.status === 'pending' && w.isVariantInStock).length,
    [enrichedWaitlist],
  );

  const restockedAlerts = useMemo(
    () =>
      enrichedWaitlist.filter(
        (w) =>
          !SEED_WAITLIST_IDS.has(w.id) &&
          w.status === 'notified' &&
          w.isVariantInStock &&
          !w.dismissedAlert &&
          Boolean(w.product),
      ),
    [enrichedWaitlist],
  );

  const value: WaitlistContextValue = {
    waitlist,
    enrichedWaitlist,
    pendingCount,
    backInStockCount,
    restockedAlerts,
    subscribeToVariant,
    getVariantSubscription,
    toggleWaitlistStatus,
    markBackInStockNotified,
    dismissRestockAlert,
    deleteWaitlistEntry,
  };

  return <WaitlistContext.Provider value={value}>{children}</WaitlistContext.Provider>;
}

export function useWaitlist(): WaitlistContextValue {
  const ctx = useContext(WaitlistContext);
  if (!ctx) {
    throw new Error('useWaitlist must be used inside a WaitlistProvider');
  }
  return ctx;
}

type WaitlistManagerProps =
  | {
      mode: 'variant-notify';
      product: Product;
      selectedSize: string | null;
      selectedColor: string | null;
      selectedVariant?: ProductVariant;
      language: Language;
      isFavorite: boolean;
      compact?: boolean;
      onToggleFavorite: (id: string) => void;
      onError?: (msg: string | null) => void;
    }
  | {
      mode: 'banner';
      language: Language;
      onOpenProduct: (product: Product, color?: string, size?: string) => void;
    }
  | {
      mode: 'customer';
      language: Language;
      onOpenProduct: (product: Product, color?: string, size?: string) => void;
    }
  | {
      mode?: 'staff';
      language: Language;
      products: Product[];
      onAdjustStock?: (
        productId: string,
        variantId: string,
        difference: number,
        kind: StockMovement['kind'],
      ) => { ok: boolean; message?: string };
      onToast?: (msg: string) => void;
    };

export function WaitlistManager(props: WaitlistManagerProps) {
  const {
    enrichedWaitlist,
    restockedAlerts,
    subscribeToVariant,
    getVariantSubscription,
    toggleWaitlistStatus,
    markBackInStockNotified,
    dismissRestockAlert,
    deleteWaitlistEntry,
  } = useWaitlist();

  // Hooks declared unconditionally at component top level
  const [showNotifyForm, setShowNotifyForm] = useState(false);
  const [notifyEmail, setNotifyEmail] = useState('');
  const [heartPop, setHeartPop] = useState(false);
  const prevFavRef = useRef(props.mode === 'variant-notify' ? props.isFavorite : false);

  const [staffQuery, setStaffQuery] = useState('');
  const [staffStatusFilter, setStaffStatusFilter] = useState<
    'all' | 'pending' | 'ready' | 'notified'
  >('all');

  const currentFavorite = props.mode === 'variant-notify' ? props.isFavorite : false;
  useEffect(() => {
    if (props.mode !== 'variant-notify') return;
    if (!prevFavRef.current && currentFavorite) {
      setHeartPop(true);
    }
    prevFavRef.current = currentFavorite;
  }, [currentFavorite, props.mode]);

  const variantSize = props.mode === 'variant-notify' ? props.selectedSize : null;
  const variantColor = props.mode === 'variant-notify' ? props.selectedColor : null;
  useEffect(() => {
    setShowNotifyForm(false);
  }, [variantSize, variantColor]);

  // 1. PRODUCT DETAIL VARIANT NOTIFY MODE
  if (props.mode === 'variant-notify') {
    const {
      product,
      selectedSize,
      selectedColor,
      selectedVariant,
      language,
      isFavorite,
      compact = false,
      onToggleFavorite,
      onError,
    } = props;

    const existingSub = getVariantSubscription(product.id, selectedSize, selectedColor);

    const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = notifyEmail.trim();
      const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
      if (!isValidEmail) {
        onError?.(
          language === 'en'
            ? 'Please enter a valid email address.'
            : 'እባክዎ ትክክለኛ የኢሜይል አድራሻ ያስገቡ።',
        );
        return;
      }
      onError?.(null);
      subscribeToVariant({
        productId: product.id,
        productName: language === 'en' ? product.name : product.nameAm,
        variantId: selectedVariant?.id,
        size: selectedSize || 'Standard',
        color: selectedColor || 'Default',
        email: trimmed,
      });
      setShowNotifyForm(false);
      setNotifyEmail('');
    };

    if (compact) {
      if (existingSub) {
        return (
          <div className="flex-1 truncate bg-[#F2FAF5] px-3 py-2.5 text-center text-xs font-bold text-[#1F5E3B]">
            {language === 'en'
              ? `✓ Alert set for ${existingSub.email}`
              : `✓ ለ${existingSub.email} ተመዝግቧል`}
          </div>
        );
      }
      if (showNotifyForm) {
        return (
          <form onSubmit={handleSubmit} className="flex flex-1 items-center gap-1.5">
            <input
              type="email"
              required
              autoFocus
              value={notifyEmail}
              onChange={(e) => {
                setNotifyEmail(e.target.value);
                onError?.(null);
              }}
              placeholder={language === 'en' ? 'Email for restock alert' : 'ኢሜይል ያስገቡ'}
              className="h-11 min-w-0 flex-1 border border-[#DCDCD7] bg-[#F7F7F5] px-3 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
            />
            <button
              type="submit"
              className="h-11 shrink-0 bg-[#111111] px-3.5 text-xs font-semibold text-white"
            >
              {language === 'en' ? 'Send' : 'ላክ'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowNotifyForm(false);
                onError?.(null);
              }}
              aria-label="Cancel restock alert"
              className="flex h-11 w-10 shrink-0 items-center justify-center border border-[#DCDCD7] bg-white text-[#5E5E5B]"
            >
              <X className="h-4 w-4" />
            </button>
          </form>
        );
      }
      return (
        <>
          <button
            type="button"
            onClick={() => onToggleFavorite(product.id)}
            aria-label="Toggle wishlist"
            className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#DCDCD7] bg-white transition-transform active:scale-95"
          >
            <Heart
              onAnimationEnd={() => setHeartPop(false)}
              className={`h-4 w-4 transition-transform duration-200 ${
                isFavorite ? 'fill-[#C83228] text-[#C83228]' : 'text-[#111111]'
              } ${heartPop ? 'animate-heart-pop' : ''}`}
            />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowNotifyForm(true);
              onError?.(null);
            }}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 bg-[#111111] px-4 text-xs font-semibold text-white"
          >
            <Bell className="h-4 w-4" />
            <span>{language === 'en' ? 'Notify Me' : 'አሳውቁኝ'}</span>
          </button>
        </>
      );
    }

    return (
      <div className="mt-5 border border-[#E6E6E2] bg-[#F7F7F5] p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#111111]">
              {language === 'en'
                ? `Out of Stock · ${selectedSize || 'Standard'} / ${selectedColor || 'Default'}`
                : 'ይህ መጠን እና ቀለም አልቋል'}
            </p>
            <p className="mt-0.5 text-[11px] text-[#666664]">
              {language === 'en'
                ? 'Get an email alert as soon as this specific size or color is restocked.'
                : 'ይህ መጠን ወይም ቀለም ክምችት ሲገባ በኢሜይል እንዲያውቁ ይመዝገቡ።'}
            </p>
          </div>
        </div>

        {existingSub ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-[#D4E8DC] bg-[#F2FAF5] p-3 text-xs font-semibold text-[#1F5E3B]">
            <span>
              {language === 'en'
                ? `✓ Alert set for ${existingSub.email} (${existingSub.size} · ${existingSub.color}).`
                : `✓ ለ${existingSub.email} የማሳወቂያ ጥያቄ ተመዝግቧል!`}
            </span>
            <button
              type="button"
              onClick={() => deleteWaitlistEntry(existingSub.id)}
              className="text-[11px] font-semibold text-[#5E5E5B] underline hover:text-[#C83228]"
            >
              {language === 'en' ? 'Remove' : 'አስወግድ'}
            </button>
          </div>
        ) : showNotifyForm ? (
          <form onSubmit={handleSubmit} className="mt-3 space-y-2 border-t border-[#E6E6E2] pt-3">
            <label className="block text-[11px] font-semibold text-[#111111]">
              {language === 'en'
                ? `Email for ${selectedSize || 'Standard'} / ${selectedColor || 'Default'} restock alert`
                : 'ለማሳወቂያ ኢሜይል ያስገቡ'}
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Mail className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#767676]" />
                <input
                  type="email"
                  required
                  autoFocus
                  value={notifyEmail}
                  onChange={(e) => {
                    setNotifyEmail(e.target.value);
                    onError?.(null);
                  }}
                  placeholder={language === 'en' ? 'you@example.com' : 'ኢሜይል (you@example.com)'}
                  className="h-10 w-full border border-[#DCDCD7] bg-white pr-3 pl-9 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="h-10 shrink-0 bg-[#111111] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#C83228]"
              >
                {language === 'en' ? 'Send Alert' : 'ላክ'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowNotifyForm(false);
                  onError?.(null);
                }}
                aria-label="Cancel restock alert"
                className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#DCDCD7] bg-white text-[#5E5E5B] hover:border-[#111111] hover:text-[#111111]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-3 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onToggleFavorite(product.id)}
              aria-label="Toggle wishlist"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center border border-[#DCDCD7] bg-white text-[#111111] transition-transform hover:border-[#111111] active:scale-95"
            >
              <Heart
                onAnimationEnd={() => setHeartPop(false)}
                className={`h-5 w-5 transition-transform duration-200 ${
                  isFavorite ? 'fill-[#C83228] text-[#C83228]' : ''
                } ${heartPop ? 'animate-heart-pop' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowNotifyForm(true);
                onError?.(null);
              }}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 bg-[#111111] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#C83228]"
            >
              <Bell className="h-4 w-4" />
              <span>{language === 'en' ? 'Notify Me' : 'አሳውቁኝ'}</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  // 2. STOREFRONT LIVE BACK-IN-STOCK BANNER
  if (props.mode === 'banner') {
    if (restockedAlerts.length === 0) return null;
    const { language, onOpenProduct } = props;

    return (
      <div className="border-b border-[#D4E8DC] bg-[#F2FAF5] px-4 py-2.5 text-xs text-[#1F5E3B]">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {restockedAlerts.slice(0, 2).map((alert) => (
            <div key={alert.id} className="flex flex-1 flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 shrink-0 text-[#1F5E3B]" />
                <span>
                  <strong className="font-bold">
                    {language === 'en' ? 'Back in Stock:' : 'ክምችት ገብቷል:'}
                  </strong>{' '}
                  {alert.productName} ({alert.size} · {alert.color}) —{' '}
                  <span className="font-semibold tabular-nums">
                    {alert.currentStock}{' '}
                    {language === 'en' ? 'available now' : 'በክምችት አለ'}
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-2">
                {alert.product && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenProduct(alert.product!, alert.color, alert.size);
                      dismissRestockAlert(alert.id);
                    }}
                    className="inline-flex items-center gap-1 bg-[#1F5E3B] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#111111]"
                  >
                    <span>{language === 'en' ? 'Shop Variant' : 'እቃውን እይ'}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dismissRestockAlert(alert.id)}
                  aria-label="Dismiss restock alert"
                  className="p-1 text-[#1F5E3B] hover:text-[#111111]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 3. CUSTOMER WISHLIST VIEW RESTOCK ALERTS
  if (props.mode === 'customer') {
    const { language, onOpenProduct } = props;
    const customerSubscriptions = enrichedWaitlist.filter(
      (entry) => !SEED_WAITLIST_IDS.has(entry.id) && Boolean(entry.email),
    );
    if (customerSubscriptions.length === 0) return null;

    return (
      <section className="mt-12 border-t border-[#E6E6E2] pt-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#C83228]" />
            <h2 className="font-display text-2xl font-semibold text-[#111111]">
              {language === 'en' ? 'Restock Alert Subscriptions' : 'የክምችት ማሳወቂያ ዝርዝር'}
            </h2>
            <span className="bg-[#111111] px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
              {customerSubscriptions.length}
            </span>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {customerSubscriptions.map((entry) => (
            <div
              key={entry.id}
              className="flex flex-col justify-between border border-[#E6E6E2] bg-white p-4"
            >
              <div className="flex items-start gap-3">
                <div className="h-16 w-12 shrink-0 overflow-hidden border border-[#E6E6E2] bg-[#F7F7F5]">
                  {entry.product?.images?.[0] ? (
                    <img
                      src={entry.product.images[0]}
                      alt={entry.productName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Package className="h-4 w-4 text-[#888888]" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-[#111111]">{entry.productName}</p>
                  <p className="mt-0.5 text-[11px] text-[#5E5E5B]">
                    {entry.size} · {entry.color}
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-[#767676]">
                    {entry.email}
                  </p>
                  <span
                    className={`mt-2 inline-block px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                      entry.isVariantInStock
                        ? 'bg-[#D1FAE5] text-[#065F46]'
                        : 'bg-[#FEF3C7] text-[#92400E]'
                    }`}
                  >
                    {entry.isVariantInStock
                      ? language === 'en'
                        ? `Back in Stock (${entry.currentStock} left)`
                        : `ክምችት ገብቷል (${entry.currentStock})`
                      : language === 'en'
                        ? 'Waiting for Restock'
                        : 'በመጠባበቅ ላይ'}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#F0F0EC] pt-3">
                {entry.product ? (
                  <button
                    type="button"
                    onClick={() => onOpenProduct(entry.product!, entry.color, entry.size)}
                    className="border border-[#111111] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#111111] hover:bg-[#111111] hover:text-white"
                  >
                    {entry.isVariantInStock
                      ? language === 'en'
                        ? 'Buy Now'
                        : 'አሁን ይግዙ'
                      : language === 'en'
                        ? 'View Item'
                        : 'እቃውን እይ'}
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => deleteWaitlistEntry(entry.id)}
                  className="text-[11px] font-semibold text-[#767676] hover:text-[#C83228]"
                >
                  {language === 'en' ? 'Remove' : 'አስወግድ'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // 4. STAFF CONSOLE WAITLIST MANAGER
  const { language, onAdjustStock, onToast } = props;

  const readyCount = useMemo(
    () => enrichedWaitlist.filter((w) => w.status === 'pending' && w.isVariantInStock).length,
    [enrichedWaitlist],
  );
  const pendingTotal = useMemo(
    () => enrichedWaitlist.filter((w) => w.status === 'pending').length,
    [enrichedWaitlist],
  );

  const filteredEntries = useMemo(() => {
    return enrichedWaitlist.filter((entry) => {
      if (staffStatusFilter === 'pending' && entry.status !== 'pending') return false;
      if (staffStatusFilter === 'notified' && entry.status !== 'notified') return false;
      if (
        staffStatusFilter === 'ready' &&
        !(entry.status === 'pending' && entry.isVariantInStock)
      ) {
        return false;
      }
      if (staffQuery.trim()) {
        const q = staffQuery.toLowerCase().trim();
        const matchesProduct = entry.productName.toLowerCase().includes(q);
        const matchesEmail = (entry.email ?? '').toLowerCase().includes(q);
        const matchesPhone = (entry.phone ?? '').toLowerCase().includes(q);
        const matchesColor = entry.color.toLowerCase().includes(q);
        const matchesSize = entry.size.toLowerCase().includes(q);
        if (!matchesProduct && !matchesEmail && !matchesPhone && !matchesColor && !matchesSize) {
          return false;
        }
      }
      return true;
    });
  }, [enrichedWaitlist, staffStatusFilter, staffQuery]);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#E6E6E2] bg-white p-4">
        <div>
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#C83228]" />
            <h2 className="text-sm font-bold uppercase tracking-[0.08em] text-[#111111]">
              {language === 'en' ? 'Restock Waitlist Manager' : 'የተጠባባቂ ዝርዝር እና የደንበኞች ፍላጎት'}
            </h2>
            <span className="bg-[#111111] px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
              {filteredEntries.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#767676]">
            {language === 'en'
              ? 'Automatic restock detection for specific out-of-stock sizes and colors.'
              : 'እቃው ሲገባ እንዲደወልላቸው ወይም ኢሜይል እንዲደርሳቸው የተመዘገቡ ደንበኞች።'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {readyCount > 0 && (
            <button
              type="button"
              onClick={() => {
                const count = markBackInStockNotified();
                onToast?.(
                  language === 'en'
                    ? `Sent restock notifications for ${count} back-in-stock entries.`
                    : `ለ${count} ደንበኞች የክምችት ማሳወቂያ ተልኳል።`,
                );
              }}
              className="inline-flex h-9 items-center gap-1.5 bg-[#1F5E3B] px-3 text-xs font-semibold text-white hover:bg-[#111111]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>
                {language === 'en'
                  ? `Notify ${readyCount} Back-in-Stock`
                  : `${readyCount} ዝግጁ አሳውቅ`}
              </span>
            </button>
          )}

          <div className="relative min-w-[200px]">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#767676]" />
            <input
              type="text"
              value={staffQuery}
              onChange={(e) => setStaffQuery(e.target.value)}
              placeholder={
                language === 'en'
                  ? 'Search product, email, size, color…'
                  : 'ምርት፣ ኢሜይል ወይም ስልክ ፈልግ…'
              }
              className="h-9 w-full border border-[#DCDCD7] bg-[#F7F7F5] pr-3 pl-8 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex border border-[#DCDCD7] bg-[#F7F7F5] p-0.5 text-xs font-semibold">
            {(
              [
                { id: 'all', label: language === 'en' ? 'All' : 'ሁሉም' },
                {
                  id: 'pending',
                  label:
                    language === 'en'
                      ? `Pending (${pendingTotal})`
                      : `በመጠባበቅ ላይ (${pendingTotal})`,
                },
                {
                  id: 'ready',
                  label:
                    language === 'en'
                      ? `Back in Stock (${readyCount})`
                      : `ዝግጁ (${readyCount})`,
                },
                { id: 'notified', label: language === 'en' ? 'Notified' : 'የተላከላቸው' },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStaffStatusFilter(st.id)}
                className={`px-3 py-1 transition-colors ${
                  staffStatusFilter === st.id
                    ? 'bg-[#111111] text-white'
                    : 'text-[#5E5E5B] hover:text-[#111111]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filteredEntries.length === 0 ? (
        <div className="border border-[#E6E6E2] bg-white p-12 text-center">
          <Bell className="mx-auto h-8 w-8 text-[#A8A8A2]" />
          <p className="mt-3 text-sm font-bold text-[#111111]">
            {language === 'en' ? 'No waitlist entries found' : 'ምንም የተጠባባቂ መረጃ አልተገኘም'}
          </p>
          <p className="mt-1 text-xs text-[#767676]">
            {language === 'en'
              ? 'When customers view out-of-stock sizes or colors and click "Notify Me", their email addresses will appear here.'
              : 'ደንበኞች ያለቀባቸውን መጠኖች ወይም ቀለሞች ለማግኘት "አሳውቁኝ" ሲጫኑ ኢሜይላቸው እዚህ ይታያል።'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredEntries.map((entry) => {
            return (
              <div
                key={entry.id}
                className="border border-[#E6E6E2] bg-white p-4 transition-colors hover:border-[#111111]"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="relative h-14 w-12 shrink-0 overflow-hidden border border-[#E6E6E2] bg-[#F7F7F5]">
                      {entry.product?.images?.[0] ? (
                        <img
                          src={entry.product.images[0]}
                          alt={entry.productName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Package className="h-5 w-5 text-[#888888]" />
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-[#111111]">{entry.productName}</h3>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            entry.status === 'pending'
                              ? 'bg-[#FEF3C7] text-[#92400E]'
                              : 'bg-[#D1FAE5] text-[#065F46]'
                          }`}
                        >
                          {entry.status === 'pending'
                            ? language === 'en'
                              ? 'Pending Restock'
                              : 'በመጠባበቅ ላይ'
                            : language === 'en'
                              ? 'Notified'
                              : 'ተልኳል'}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider tabular-nums ${
                            entry.isVariantInStock
                              ? 'bg-[#E6F4EA] text-[#1F5E3B]'
                              : 'bg-[#FDF2F2] text-[#C83228]'
                          }`}
                        >
                          {entry.isVariantInStock
                            ? language === 'en'
                              ? `In Stock (${entry.currentStock} pcs)`
                              : `በክምችት (${entry.currentStock})`
                            : language === 'en'
                              ? 'Out of Stock'
                              : 'ከክምችት ውጪ'}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5E5E5B]">
                        <span>
                          <strong className="text-[#111111]">
                            {language === 'en' ? 'Size:' : 'መጠን:'}
                          </strong>{' '}
                          {entry.size}
                        </span>
                        <span>•</span>
                        <span>
                          <strong className="text-[#111111]">
                            {language === 'en' ? 'Color:' : 'ቀለም:'}
                          </strong>{' '}
                          {entry.color}
                        </span>
                        <span>•</span>
                        <span className="tabular-nums">
                          {new Date(entry.createdAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      <div className="mt-1.5 flex items-center gap-2">
                        {entry.email ? (
                          <>
                            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#111111]">
                              <Mail className="h-3.5 w-3.5 text-[#5E5E5B]" />
                              {entry.email}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(entry.email!);
                                onToast?.(`Email ${entry.email} copied to clipboard!`);
                              }}
                              className="text-[10px] font-semibold text-[#767676] hover:text-[#111111] hover:underline"
                            >
                              {language === 'en' ? 'Copy' : 'ቅዳ'}
                            </button>
                          </>
                        ) : (
                          <>
                            <span className="font-mono text-xs font-bold text-[#111111] tabular-nums">
                              📞 {entry.phone}
                            </span>
                            {entry.phone && (
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(entry.phone!);
                                  onToast?.(`Phone ${entry.phone} copied to clipboard!`);
                                }}
                                className="text-[10px] font-semibold text-[#767676] hover:text-[#111111] hover:underline"
                              >
                                {language === 'en' ? 'Copy' : 'ቅዳ'}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-[#E6E6E2] pt-2 sm:border-t-0 sm:pt-0">
                    {onAdjustStock && entry.matchedVariant && !entry.isVariantInStock && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = onAdjustStock(
                            entry.productId,
                            entry.matchedVariant!.id,
                            1,
                            'restock',
                          );
                          if (res.ok) {
                            onToast?.(
                              language === 'en'
                                ? `Restocked ${entry.size} / ${entry.color} (+1) and notified waitlist.`
                                : `${entry.size} / ${entry.color} (+1) ክምችት ገብቷል።`,
                            );
                          }
                        }}
                        className="inline-flex items-center gap-1 border border-[#1F5E3B] bg-[#F2FAF5] px-3 py-1.5 text-xs font-semibold text-[#1F5E3B] hover:bg-[#1F5E3B] hover:text-white"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{language === 'en' ? 'Restock +1' : '+1 ጨምር'}</span>
                      </button>
                    )}

                    {entry.email ? (
                      <a
                        href={`mailto:${entry.email}?subject=${encodeURIComponent(`Restock Alert: ${entry.productName} (${entry.size} / ${entry.color})`)}`}
                        className="inline-flex items-center gap-1.5 border border-[#111111] bg-white px-3 py-1.5 text-xs font-semibold text-[#111111] hover:bg-[#F7F7F5]"
                      >
                        <Mail className="h-3.5 w-3.5 text-[#111111]" />
                        <span>{language === 'en' ? 'Email Shopper' : 'ኢሜይል ላክ'}</span>
                      </a>
                    ) : entry.phone ? (
                      <a
                        href={`tel:${entry.phone}`}
                        className="inline-flex items-center gap-1.5 border border-[#111111] bg-white px-3 py-1.5 text-xs font-semibold text-[#111111] hover:bg-[#F7F7F5]"
                      >
                        <Phone className="h-3.5 w-3.5 text-[#111111]" />
                        <span>{language === 'en' ? 'Call Shopper' : 'ደውል'}</span>
                      </a>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => {
                        toggleWaitlistStatus(entry.id);
                        onToast?.(
                          entry.status === 'pending'
                            ? 'Marked as notified.'
                            : 'Reverted to pending restock.',
                        );
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold ${
                        entry.status === 'pending'
                          ? 'bg-[#111111] text-white hover:bg-[#2B2B2B]'
                          : 'border border-[#DCDCD7] bg-[#F7F7F5] text-[#555555] hover:text-[#111111]'
                      }`}
                    >
                      {entry.status === 'pending'
                        ? language === 'en'
                          ? 'Mark as Notified'
                          : 'ተልኳል በል'
                        : language === 'en'
                          ? 'Mark Pending'
                          : 'ወደ በመጠባበቅ ላይ መልስ'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        deleteWaitlistEntry(entry.id);
                        onToast?.('Waitlist entry removed.');
                      }}
                      aria-label="Delete entry"
                      className="flex h-8 w-8 items-center justify-center border border-[#F2C6C2] bg-[#FDF2F2] text-[#C83228] hover:bg-[#C83228] hover:text-white"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
