import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Language,
  Product,
  ProductVariant,
  WaitlistEntry,
} from '../data/belikaCatalog';

export interface EnrichedWaitlistEntry extends WaitlistEntry {
  product?: Product;
  matchedVariant?: ProductVariant;
  currentStock: number;
  isVariantInStock: boolean;
}

export interface SubscribeVariantInput {
  productId: string;
  productName: string;
  variantId?: string;
  size: string;
  color: string;
  email: string;
}

export interface WaitlistContextValue {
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
  isSignedIn?: boolean;
  authToken?: string | null;
  onNotifyToast?: (message: string) => void;
  children: React.ReactNode;
}

export function WaitlistProvider({
  products,
  language,
  isStaffUser = false,
  isSignedIn = false,
  authToken = null,
  onNotifyToast,
  children,
}: WaitlistProviderProps) {
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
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
    if (!isStaffUser && !isSignedIn) {
      setWaitlist([]);
      return;
    }
    let active = true;
    const endpoint = isStaffUser ? '/api/waitlist' : '/api/waitlist/mine';
    fetch(endpoint, {
      credentials: 'include',
      headers: authHeaders,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || !Array.isArray(data.waitlist)) {
          return;
        }
        setWaitlist(data.waitlist as WaitlistEntry[]);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isStaffUser, isSignedIn, authHeaders]);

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

    const { currentStock } = resolveEntryStock(newEntry, products);
    if (prevStockMapRef.current) {
      prevStockMapRef.current.set(newEntry.id, currentStock);
    }

    setWaitlist((prev) => [newEntry, ...prev]);
    fetch('/api/waitlist', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders,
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
