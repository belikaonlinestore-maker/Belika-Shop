import crypto from 'crypto';
import {
  computeLoyaltyTier,
  isMockupProduct,
  isProductPubliclyApproved,
  isPromoExpired,
  LOYALTY_REWARD_OPTIONS,
  REFERRAL_BONUS_REFEREE,
  REFERRAL_BONUS_REFERRER,
  type OrderTimelineEvent,
  type SyncedCartItem,
} from '../../shared/belikaDomain.ts';
import type { ServerRouteContext } from './routeContext.ts';

function isValidBranchDept(val: unknown): val is 'Women' | 'Men' | 'Kids' {
  return val === 'Women' || val === 'Men' || val === 'Kids';
}

function productTotalStock(prod: Record<string, unknown>): number {
  const variants = Array.isArray(prod.variants) ? (prod.variants as Array<{ stock?: unknown }>) : [];
  if (variants.length === 0) return Number(prod.stock ?? 0) || 0;
  return variants.reduce((sum, v) => sum + Math.max(0, Number(v.stock ?? 0) || 0), 0);
}

function productToPublicSnapshot(prod: Record<string, unknown>): Record<string, unknown> {
  const images = Array.isArray(prod.images) ? prod.images : [];
  const thumbnails = Array.isArray(prod.thumbnails) ? prod.thumbnails : [];
  return {
    id: String(prod.id ?? ''),
    name: String(prod.name ?? ''),
    nameAm: String(prod.nameAm ?? prod.name ?? ''),
    department: String(prod.department ?? 'Women'),
    category: String(prod.category ?? ''),
    subcategory: prod.subcategory ? String(prod.subcategory) : undefined,
    price: Number(prod.price ?? 0),
    oldPrice: prod.oldPrice !== undefined ? Number(prod.oldPrice) : undefined,
    rating: prod.rating !== undefined ? Number(prod.rating) : undefined,
    reviewCount: prod.reviewCount !== undefined ? Number(prod.reviewCount) : undefined,
    thumbnail: thumbnails[0] || prod.thumbnail || images[0] || undefined,
    images: images.slice(0, 4),
    inStock: productTotalStock(prod) > 0,
    totalStock: productTotalStock(prod),
    sizes: Array.isArray(prod.sizes) ? prod.sizes : [],
    colors: Array.isArray(prod.colors) ? prod.colors : [],
    colorSwatches: Array.isArray(prod.colorSwatches) ? prod.colorSwatches : [],
    tint: prod.tint ? String(prod.tint) : '#FAF8F5',
    badge: prod.badge ? String(prod.badge) : undefined,
    badgeAm: prod.badgeAm ? String(prod.badgeAm) : undefined,
  };
}

export function registerV25CommerceRoutes(ctx: ServerRouteContext): void {
  const {
    app,
    db,
    checkRateLimit,
    getClientIp,
    getAuthAccount,
    normalizeApprovalStatus,
    getCatalogForServer,
    accountOwnsOrManagesOrder,
    computePromoUsageCounts,
    sendCachedPublicJson,
  } = ctx;

  const getApprovedCatalog = (
    departmentFilter?: string,
    hideDemo?: boolean,
  ): Array<Record<string, unknown>> => {
    const raw = getCatalogForServer();
    return raw.filter((item) => {
      const ok = isProductPubliclyApproved({
        status: item.status === 'draft' ? 'draft' : 'published',
        approvalStatus: normalizeApprovalStatus(item.approvalStatus),
      });
      if (!ok) return false;
      if (hideDemo && isMockupProduct(item as { id?: string; isSample?: boolean })) {
        return false;
      }
      if (departmentFilter && isValidBranchDept(departmentFilter)) {
        return item.department === departmentFilter || item.department === 'All';
      }
      return true;
    });
  };

  // =========================================================================
  // 1. ADVANCED PRODUCT DISCOVERY (Trending, Best-Selling, Personalized, FBT)
  // =========================================================================

  app.get('/api/discovery/feed', (req, res) => {
    const deptParam = typeof req.query.department === 'string' ? req.query.department.trim() : 'All';
    const limit = Math.max(4, Math.min(20, Math.floor(Number(req.query.limit) || 8)));
    const acc = getAuthAccount(req);
    const hasQueryRecent = typeof req.query.recent === 'string' && req.query.recent.trim().length > 0;
    const isPublicAnonymousFeed = !acc && !hasQueryRecent;
    // Ensure lazy default catalog seeding finishes before reading db.catalogVersion
    getCatalogForServer();
    const womenAnnouncement = db.getBranches()?.Women?.storefrontAnnouncement as
      | { hideDemoProducts?: boolean }
      | undefined;
    const hideDemo = Boolean(womenAnnouncement?.hideDemoProducts);
    const versionTag = `disc-${db.catalogVersion}-${db.ordersVersion}-${hideDemo ? 1 : 0}`;
    const cacheKey = `discovery:d=${deptParam}:l=${limit}:hd=${hideDemo ? 1 : 0}`;

    sendCachedPublicJson(
      req,
      res,
      cacheKey,
      versionTag,
      () => {
        const approved = getApprovedCatalog(deptParam, hideDemo);
        const byId = new Map<string, Record<string, unknown>>();
        for (const p of approved) byId.set(String(p.id), p);

        const nowMs = Date.now();
    const recentWindowMs = 30 * 24 * 60 * 60 * 1000;
    const allOrders = db.getOrders(1000);
    const allPosSales = db.getShopSales(undefined, 500);

    const unitsSoldAll = new Map<string, number>();
    const unitsSold30d = new Map<string, number>();

    for (const ord of allOrders) {
      if (ord.status === 'cancelled') continue;
      const isRecent = nowMs - (Date.parse(ord.createdAt) || 0) <= recentWindowMs;
      for (const line of ord.items) {
        const qty = Math.max(1, Number(line.quantity) || 1);
        unitsSoldAll.set(line.productId, (unitsSoldAll.get(line.productId) ?? 0) + qty);
        if (isRecent) {
          unitsSold30d.set(line.productId, (unitsSold30d.get(line.productId) ?? 0) + qty);
        }
      }
    }

    for (const sale of allPosSales) {
      if (sale.voided) continue;
      const isRecent = nowMs - (Date.parse(sale.createdAt) || 0) <= recentWindowMs;
      const qty = Math.max(1, Number(sale.quantity) || 1);
      unitsSoldAll.set(sale.productId, (unitsSoldAll.get(sale.productId) ?? 0) + qty);
      if (isRecent) {
        unitsSold30d.set(sale.productId, (unitsSold30d.get(sale.productId) ?? 0) + qty);
      }
    }

    // Trending: blends 30-day velocity + rating + in-stock availability + recency
    const trending = [...approved]
      .filter((p) => productTotalStock(p) > 0)
      .map((p) => {
        const id = String(p.id);
        const recentQty = unitsSold30d.get(id) ?? 0;
        const totalQty = unitsSoldAll.get(id) ?? 0;
        const rating = Number(p.rating ?? 4.2);
        const reviewCount = Number(p.reviewCount ?? 0);
        const hasDiscount = Number(p.oldPrice ?? 0) > Number(p.price ?? 0) ? 1.5 : 0;
        const createdMs = Date.parse(String(p.createdAt ?? '')) || 0;
        const isFresh = createdMs > 0 && nowMs - createdMs <= 21 * 24 * 60 * 60 * 1000 ? 2 : 0;
        const score = recentQty * 6 + totalQty * 2 + rating * 1.2 + Math.min(reviewCount, 20) * 0.25 + hasDiscount + isFresh;
        return { product: p, score, soldCount: totalQty, recentSoldCount: recentQty };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((entry) => ({
        ...productToPublicSnapshot(entry.product),
        soldCount: entry.soldCount,
        recentSoldCount: entry.recentSoldCount,
      }));

    // Best-sellers: sorted strictly by total verified units sold then rating/reviews
    const bestSellers = [...approved]
      .map((p) => {
        const id = String(p.id);
        return {
          product: p,
          soldCount: unitsSoldAll.get(id) ?? 0,
          rating: Number(p.rating ?? 0),
          reviews: Number(p.reviewCount ?? 0),
        };
      })
      .sort((a, b) => b.soldCount - a.soldCount || b.rating - a.rating || b.reviews - a.reviews)
      .slice(0, limit)
      .map((entry) => ({
        ...productToPublicSnapshot(entry.product),
        soldCount: entry.soldCount,
      }));

    // Recently viewed & Personalized affinity profile
    const recentIds: string[] = [];
    const seenRecent = new Set<string>();
    const rawQueryRecent = typeof req.query.recent === 'string' ? req.query.recent.split(',') : [];
    const serverRecent = acc ? db.getRecentlyViewedProductIds(acc.id, 24) : [];

    for (const id of [...serverRecent, ...rawQueryRecent]) {
      const clean = id.trim();
      if (!clean || seenRecent.has(clean)) continue;
      if (byId.has(clean)) {
        seenRecent.add(clean);
        recentIds.push(clean);
      }
    }

    const catWeight = new Map<string, number>();
    const deptWeight = new Map<string, number>();
    const tagWeight = new Map<string, number>();
    const excludePurchased = new Set<string>();
    let priceSum = 0;
    let priceCount = 0;

    const addAffinity = (prod: Record<string, unknown> | undefined, weight: number) => {
      if (!prod) return;
      const cat = String(prod.category ?? '').toLowerCase();
      const dept = String(prod.department ?? '').toLowerCase();
      if (cat) catWeight.set(cat, (catWeight.get(cat) ?? 0) + weight);
      if (dept) deptWeight.set(dept, (deptWeight.get(dept) ?? 0) + weight);
      const tags = Array.isArray(prod.styleTags) ? (prod.styleTags as unknown[]) : [];
      for (const t of tags) {
        const key = String(t).toLowerCase();
        if (key) tagWeight.set(key, (tagWeight.get(key) ?? 0) + weight * 0.6);
      }
      const price = Number(prod.price ?? 0);
      if (price > 0) {
        priceSum += price * weight;
        priceCount += weight;
      }
    };

    const fullById = new Map<string, Record<string, unknown>>();
    for (const p of getCatalogForServer()) fullById.set(String(p.id), p);

    for (const rid of recentIds.slice(0, 10)) {
      addAffinity(fullById.get(rid), 2);
    }

    let personalizedSignal = recentIds.length > 0;
    if (acc) {
      const wishlist = db.getCustomerWishlist(acc.id);
      for (const w of wishlist.slice(0, 20)) {
        addAffinity(fullById.get(w.productId), 3.5);
        personalizedSignal = true;
      }
      for (const ord of allOrders) {
        if (ord.userId !== acc.id || ord.status === 'cancelled') continue;
        personalizedSignal = true;
        for (const line of ord.items) {
          excludePurchased.add(line.productId);
          addAffinity(fullById.get(line.productId), 4);
        }
      }
    }

    const avgPrice = priceCount > 0 ? priceSum / priceCount : 0;

    const recommended = [...approved]
      .filter((p) => productTotalStock(p) > 0 && !excludePurchased.has(String(p.id)))
      .map((p) => {
        const id = String(p.id);
        const cat = String(p.category ?? '').toLowerCase();
        const dept = String(p.department ?? '').toLowerCase();
        let score = (unitsSold30d.get(id) ?? 0) * 1.5 + Number(p.rating ?? 4) * 0.8;
        score += (catWeight.get(cat) ?? 0) * 3;
        score += (deptWeight.get(dept) ?? 0) * 1.4;
        const tags = Array.isArray(p.styleTags) ? (p.styleTags as unknown[]) : [];
        for (const t of tags) {
          score += tagWeight.get(String(t).toLowerCase()) ?? 0;
        }
        if (avgPrice > 0) {
          const ratio = Math.abs(Number(p.price ?? 0) - avgPrice) / Math.max(avgPrice, 1);
          score += Math.max(0, 1.5 - ratio * 2);
        }
        if (seenRecent.has(id)) {
          score *= 0.72; // prefer fresh discovery over exact just-viewed card
        }
        return { product: p, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((entry) => productToPublicSnapshot(entry.product));

        return {
          department: deptParam,
          personalized: personalizedSignal,
          trending,
          bestSellers,
          recommended,
          recentlyViewedIds: recentIds,
          recentlyViewed: recentIds
            .slice(0, limit)
            .map((id) => byId.get(id))
            .filter((p): p is Record<string, unknown> => Boolean(p))
            .map(productToPublicSnapshot),
        };
      },
      {
        cacheControl: isPublicAnonymousFeed
          ? 'public, max-age=30, stale-while-revalidate=120'
          : 'private, max-age=15',
        vary: 'Authorization, Cookie',
        skipMemoryCache: !isPublicAnonymousFeed,
      },
    );
  });

  app.get('/api/products/:id/recommendations', (req, res) => {
    const productId = String(req.params.id ?? '').trim();
    const approved = getApprovedCatalog();
    const anchor = approved.find((p) => String(p.id) === productId);
    if (!anchor) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const byId = new Map<string, Record<string, unknown>>();
    for (const p of approved) byId.set(String(p.id), p);

    // Co-occurrence from real non-cancelled multi-item orders
    const coCounts = new Map<string, number>();
    for (const ord of db.getOrders(1500)) {
      if (ord.status === 'cancelled' || ord.items.length < 2) continue;
      if (!ord.items.some((i) => i.productId === productId)) continue;
      for (const item of ord.items) {
        if (item.productId === productId) continue;
        coCounts.set(item.productId, (coCounts.get(item.productId) ?? 0) + 1);
      }
    }

    const anchorDept = String(anchor.department ?? '');
    const anchorCat = String(anchor.category ?? '').toLowerCase();
    const anchorPrice = Number(anchor.price ?? 0);

    const frequentlyBoughtTogether = approved
      .filter((p) => String(p.id) !== productId && productTotalStock(p) > 0)
      .map((p) => {
        const id = String(p.id);
        const co = coCounts.get(id) ?? 0;
        const sameDept = String(p.department ?? '') === anchorDept ? 3 : 0;
        const complementaryCat = String(p.category ?? '').toLowerCase() !== anchorCat ? 2.5 : 0.4;
        const priceFit =
          anchorPrice > 0
            ? Math.max(0, 1.5 - Math.abs(Number(p.price ?? 0) - anchorPrice * 0.7) / Math.max(anchorPrice, 1))
            : 0;
        return {
          product: p,
          coOrders: co,
          score: co * 25 + sameDept + complementaryCat + priceFit,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((e) => ({
        ...productToPublicSnapshot(e.product),
        coOrders: e.coOrders,
        pairedFromOrders: e.coOrders > 0,
      }));

    const similar = approved
      .filter((p) => String(p.id) !== productId && productTotalStock(p) > 0)
      .map((p) => {
        const sameDept = String(p.department ?? '') === anchorDept ? 4 : 0;
        const sameCat = String(p.category ?? '').toLowerCase() === anchorCat ? 6 : 0;
        const anchorTags = new Set(
          (Array.isArray(anchor.styleTags) ? anchor.styleTags : []).map((t) => String(t).toLowerCase()),
        );
        const sharedTags = (Array.isArray(p.styleTags) ? p.styleTags : []).filter((t) =>
          anchorTags.has(String(t).toLowerCase()),
        ).length;
        return { product: p, score: sameDept + sameCat + sharedTags * 2 + Number(p.rating ?? 0) * 0.2 };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((e) => productToPublicSnapshot(e.product));

    res.json({
      productId,
      frequentlyBoughtTogether,
      similar,
    });
  });

  // =========================================================================
  // 2. SMART SHOPPING (Recently Viewed, Cross-Device Cart, Price Alerts, Share)
  // =========================================================================

  app.get('/api/customer/recently-viewed', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    res.json({ productIds: db.getRecentlyViewedProductIds(acc.id, 24) });
  });

  app.post('/api/customer/recently-viewed', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const productId = typeof req.body?.productId === 'string' ? req.body.productId.trim().slice(0, 120) : '';
    if (!productId) {
      res.status(400).json({ error: 'productId is required.' });
      return;
    }
    const ids = db.recordRecentlyViewed(acc.id, productId);
    res.json({ productIds: ids });
  });

  app.delete('/api/customer/recently-viewed', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    db.clearRecentlyViewed(acc.id);
    res.json({ ok: true, productIds: [] });
  });

  app.get('/api/customer/cart', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to load saved cart.' });
      return;
    }
    res.json(db.getCustomerCart(acc.id));
  });

  app.put('/api/customer/cart', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to sync cart.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`cart-sync:${ip}:${acc.id}`, 120, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many cart sync requests. Please slow down.' });
      return;
    }
    const rawItems = Array.isArray(req.body?.items) ? (req.body.items as unknown[]) : null;
    if (!rawItems) {
      res.status(400).json({ error: 'items array is required.' });
      return;
    }
    const catalog = getCatalogForServer();
    const byId = new Map<string, Record<string, unknown>>();
    for (const p of catalog) byId.set(String(p.id), p);

    const sanitized: SyncedCartItem[] = [];
    let subtotalEtb = 0;

    for (const entry of rawItems.slice(0, 60)) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const productId = typeof obj.productId === 'string' ? obj.productId.trim().slice(0, 120) : '';
      const prod = byId.get(productId);
      if (!prod) continue;
      const qty = Math.max(1, Math.min(20, Math.floor(Number(obj.quantity) || 1)));
      const size = typeof obj.size === 'string' ? obj.size.trim().slice(0, 40) : 'Standard';
      const color = typeof obj.color === 'string' ? obj.color.trim().slice(0, 60) : 'Default';
      const variantId =
        typeof obj.variantId === 'string' && obj.variantId.trim()
          ? obj.variantId.trim().slice(0, 120)
          : undefined;
      const id =
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim().slice(0, 160)
          : `${productId}::${color}::${size}`;
      const customNote =
        typeof obj.customNote === 'string' && obj.customNote.trim()
          ? obj.customNote.trim().slice(0, 200)
          : undefined;
      sanitized.push({ id, productId, variantId, size, color, quantity: qty, customNote });
      subtotalEtb += Math.max(0, Number(prod.price ?? 0)) * qty;
    }

    const updatedAt = db.saveCustomerCart(acc.id, sanitized, subtotalEtb);
    res.json({ ok: true, items: sanitized, subtotalEtb: Math.round(subtotalEtb), updatedAt });
  });

  app.get('/api/customer/price-alerts', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to view price alerts.' });
      return;
    }
    res.json({ alerts: db.getPriceAlertsByUser(acc.id) });
  });

  app.post('/api/customer/price-alerts', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to watch product prices.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`price-alert:${ip}:${acc.id}`, 40, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many price-alert requests. Please wait.' });
      return;
    }
    const productId = typeof req.body?.productId === 'string' ? req.body.productId.trim() : '';
    const prod = getApprovedCatalog().find((p) => String(p.id) === productId);
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const currentPrice = Number(prod.price ?? 0);
    const rawTarget = req.body?.targetPrice;
    let targetPrice: number | undefined;
    if (rawTarget !== undefined && rawTarget !== null && rawTarget !== '') {
      const parsed = Number(rawTarget);
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed >= currentPrice) {
        res.status(400).json({ error: 'Target price must be lower than the current product price.' });
        return;
      }
      targetPrice = Math.round(parsed);
    }
    const alert = db.upsertPriceAlert({
      userId: acc.id,
      productId,
      baselinePrice: currentPrice,
      targetPrice,
    });
    res.status(201).json({ alert, alerts: db.getPriceAlertsByUser(acc.id) });
  });

  app.delete('/api/customer/price-alerts/:productId', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const productId = String(req.params.productId ?? '').trim();
    db.deletePriceAlert(acc.id, productId);
    res.json({ ok: true, alerts: db.getPriceAlertsByUser(acc.id) });
  });

  // Tokenized Wishlist Sharing (strictly zero PII exposed on public read!)
  app.get('/api/customer/wishlist/share', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const share = db.getSharedWishlistByUser(acc.id);
    res.json({ share });
  });

  app.post('/api/customer/wishlist/share', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`wish-share:${ip}:${acc.id}`, 20, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many share link requests.' });
      return;
    }
    const firstName = acc.name.split(/\s+/)[0] || 'Belika';
    const title =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim().slice(0, 80)
        : `${firstName}'s Belika Wishlist`;
    const rotate = req.body?.rotate === true;
    const share = db.upsertSharedWishlist(acc.id, title, rotate);
    res.json({ share, sharePath: `/?wishlist=${encodeURIComponent(share.token)}` });
  });

  app.delete('/api/customer/wishlist/share', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const revoked = db.revokeSharedWishlist(acc.id);
    res.json({ ok: true, revoked });
  });

  app.get('/api/wishlist/shared/:token', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`wish-public:${ip}`, 60, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many requests.' });
      return;
    }
    const token = String(req.params.token ?? '').trim();
    if (!/^[a-f0-9]{16,64}$/i.test(token)) {
      res.status(404).json({ error: 'Shared wishlist not found.' });
      return;
    }
    const record = db.getSharedWishlistByToken(token);
    if (!record) {
      res.status(404).json({ error: 'Shared wishlist not found or link was revoked.' });
      return;
    }
    const wishlistItems = db.getCustomerWishlist(record.userId);
    const approvedById = new Map<string, Record<string, unknown>>();
    for (const p of getApprovedCatalog()) approvedById.set(String(p.id), p);

    const products = wishlistItems
      .map((w) => approvedById.get(w.productId))
      .filter((p): p is Record<string, unknown> => Boolean(p))
      .map(productToPublicSnapshot);

    // Strictly return only title, updatedAt, and public product snapshots (no email/phone/userId)
    res.json({
      title: record.title,
      updatedAt: record.updatedAt,
      itemCount: products.length,
      products,
    });
  });

  // =========================================================================
  // 3. CUSTOMER LOYALTY SYSTEM (Points, Tiers, Referrals, Vouchers)
  // =========================================================================

  const buildLoyaltySummary = (userId: string) => {
    const state = db.getAccountLoyaltyState(userId);
    const tierCalc = computeLoyaltyTier(state.lifetimePoints);
    const usage = db.getPromoUsageCounts();
    const personalVouchers = db
      .getPromos()
      .filter((p) => {
        if (!p.active || p.assignedUserId !== userId) return false;
        if (isPromoExpired(p)) return false;
        const used = usage.get(p.code.trim().toUpperCase()) ?? 0;
        if (p.maxUses && used >= p.maxUses) return false;
        return true;
      })
      .map((p) => ({
        ...p,
        usedCount: usage.get(p.code.trim().toUpperCase()) ?? 0,
      }));

    return {
      points: state.points,
      lifetimePoints: state.lifetimePoints,
      tier: tierCalc.current,
      nextTier: tierCalc.next,
      pointsToNext: tierCalc.pointsToNext,
      progressPercent: tierCalc.progressPercent,
      referralCode: state.referralCode,
      referredByApplied: Boolean(state.referredByUserId),
      referralsCount: state.referralsCount,
      personalVouchers,
      rewardOptions: LOYALTY_REWARD_OPTIONS,
      history: db.getLoyaltyLedger(userId, 50),
    };
  };

  app.get('/api/customer/loyalty', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to access Belika Rewards.' });
      return;
    }
    res.json(buildLoyaltySummary(acc.id));
  });

  app.post('/api/customer/loyalty/redeem', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to redeem reward points.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`loyalty-redeem:${ip}:${acc.id}`, 12, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many redemption attempts. Please wait a few minutes.' });
      return;
    }
    const rewardId = typeof req.body?.rewardId === 'string' ? req.body.rewardId.trim() : '';
    const reward = LOYALTY_REWARD_OPTIONS.find((r) => r.id === rewardId);
    if (!reward) {
      res.status(400).json({ error: 'Please choose a valid reward voucher option.' });
      return;
    }

    const tx = db.runInTransaction(() => {
      const codeSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
      const voucherCode = `VIP-${codeSuffix}`;
      const debit = db.debitLoyaltyPointsAtomic({
        userId: acc.id,
        pointsCost: reward.pointsCost,
        refKey: `redeem:${acc.id}:${voucherCode}`,
        description: `Redeemed ${reward.pointsCost} pts for voucher ${voucherCode} (${reward.label})`,
        descriptionAm: `${reward.pointsCost} ነጥብ ለቫውቸር ${voucherCode} ተለውጧል`,
      });
      if (!debit.ok) {
        return { ok: false as const, error: debit.error };
      }
      const expiresDate = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const newVoucher = {
        code: voucherCode,
        type: reward.discountType,
        value: reward.discountValue,
        minSubtotal: reward.minSubtotal,
        expiresAt: expiresDate,
        maxUses: 1,
        perCustomerLimit: 1,
        assignedUserId: acc.id,
        source: 'loyalty' as const,
        label: `Belika Rewards: ${reward.label}`,
        labelAm: `የቤሊካ ሽልማት፦ ${reward.labelAm}`,
        active: true,
      };
      const existingPromos = db.getPromos();
      db.savePromos([newVoucher, ...existingPromos]);
      db.createNotification({
        userId: acc.id,
        title: `Reward Voucher Ready: ${voucherCode}`,
        titleAm: `የሽልማት ቫውቸርዎ ዝግጁ ነው፦ ${voucherCode}`,
        body: `Use code ${voucherCode} at checkout for ${reward.label}. Valid until ${expiresDate}.`,
        bodyAm: `በክፍያ ጊዜ ${voucherCode} በመጠቀም ${reward.labelAm} ያግኙ። እስከ ${expiresDate} ይሠራል።`,
        kind: 'system',
        targetRole: 'customer',
      });
      return { ok: true as const, voucher: newVoucher };
    });

    if (!tx.ok) {
      res.status(400).json({ error: tx.error });
      return;
    }
    res.status(201).json({
      ok: true,
      voucher: tx.voucher,
      loyalty: buildLoyaltySummary(acc.id),
    });
  });

  app.post('/api/customer/referral/apply', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to apply a referral code.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`referral-apply:${ip}:${acc.id}`, 10, 30 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many referral code attempts. Please try again later.' });
      return;
    }
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    if (!/^BEL-[A-Z0-9]{4,12}$/.test(rawCode)) {
      res.status(400).json({ error: 'Enter a valid referral code (e.g. BEL-A1B2C3).' });
      return;
    }

    const tx = db.runInTransaction(() => {
      const referrerId = db.findAccountIdByReferralCode(rawCode);
      if (!referrerId) {
        return { ok: false as const, status: 404, error: 'Referral code not found.' };
      }
      if (referrerId === acc.id) {
        return { ok: false as const, status: 400, error: 'You cannot use your own referral code.' };
      }
      const linked = db.setReferredByIfEmpty(acc.id, referrerId);
      if (!linked) {
        return {
          ok: false as const,
          status: 409,
          error: 'A referral code has already been applied to your account.',
        };
      }
      db.awardLoyaltyPointsIdempotent({
        userId: acc.id,
        points: REFERRAL_BONUS_REFEREE,
        kind: 'welcome_referral',
        refKey: `ref-welcome:${acc.id}`,
        description: `Welcome referral bonus (${rawCode})`,
        descriptionAm: `የግብዣ እንኳን ደህና መጡ ጉርሻ (${rawCode})`,
      });
      db.awardLoyaltyPointsIdempotent({
        userId: referrerId,
        points: REFERRAL_BONUS_REFERRER,
        kind: 'referral_bonus',
        refKey: `ref-bonus:${referrerId}:${acc.id}`,
        description: `Referral reward — ${acc.name.split(/\s+/)[0] || 'A friend'} joined Belika`,
        descriptionAm: `የግብዣ ሽልማት — ጓደኛዎ ቤሊካን ተቀላቅለዋል`,
      });
      db.createNotification({
        userId: referrerId,
        title: `+${REFERRAL_BONUS_REFERRER} Referral Bonus Points!`,
        titleAm: `+${REFERRAL_BONUS_REFERRER} የግብዣ ነጥቦች አግኝተዋል!`,
        body: `Your referral code ${rawCode} was used. Redeem points in Belika Rewards for checkout vouchers.`,
        bodyAm: `የእርስዎ የግብዣ ኮድ ${rawCode} ጥቅም ላይ ውሏል። ነጥቦችዎን በቤሊካ ሽልማት ይለውጡ።`,
        kind: 'system',
        targetRole: 'customer',
      });
      return { ok: true as const };
    });

    if (!tx.ok) {
      res.status(tx.status).json({ error: tx.error });
      return;
    }
    res.json({
      ok: true,
      bonusPoints: REFERRAL_BONUS_REFEREE,
      loyalty: buildLoyaltySummary(acc.id),
    });
  });

  // =========================================================================
  // 4. ADVANCED ORDER MANAGEMENT (Visual Tracking Timeline + Linked Support/Returns)
  // =========================================================================

  app.get('/api/orders/:id/timeline', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required to view order timeline.' });
      return;
    }
    const order = db.getOrderById(String(req.params.id ?? '').trim());
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (!accountOwnsOrManagesOrder(acc, order)) {
      res.status(403).json({ error: 'You do not have permission to view this order timeline.' });
      return;
    }

    const events: OrderTimelineEvent[] = [
      {
        id: `placed-${order.id}`,
        kind: 'placed',
        title: 'Order Placed',
        titleAm: 'ትዕዛዝ ተመዝግቧል',
        detail: `${order.items.reduce((s, i) => s + i.quantity, 0)} item(s) · ETB ${order.total.toLocaleString('en-US')}`,
        timestamp: order.createdAt,
        status: 'done',
      },
    ];

    if (order.paymentStatus === 'merchant_verified' || order.paymentStatus === 'gateway_verified') {
      events.push({
        id: `pay-${order.id}`,
        kind: 'payment',
        title: 'Payment Verified',
        titleAm: 'ክፍያ ተረጋግጧል',
        detail: order.paymentReference ? `Ref: ${order.paymentReference}` : order.paymentMethod,
        timestamp: order.paymentVerifiedAt || order.statusUpdatedAt || order.createdAt,
        status: 'done',
      });
    } else if (order.paymentStatus === 'rejected') {
      events.push({
        id: `pay-rej-${order.id}`,
        kind: 'payment',
        title: 'Payment Proof Rejected',
        titleAm: 'የክፍያ ማረጋገጫ ተመልሷል',
        detail: 'Contact support or re-submit valid transfer receipt.',
        timestamp: order.statusUpdatedAt || order.createdAt,
        status: 'warning',
      });
    } else if (order.paymentMethod !== 'cod') {
      events.push({
        id: `pay-pend-${order.id}`,
        kind: 'payment',
        title: 'Awaiting Payment Verification',
        titleAm: 'የክፍያ ማረጋገጫ በመጠባበቅ ላይ',
        detail: order.paymentReference ? `Ref: ${order.paymentReference}` : order.paymentMethod,
        timestamp: order.createdAt,
        status: order.status === 'cancelled' ? 'warning' : 'active',
      });
    }

    const rank =
      order.status === 'requested'
        ? 0
        : order.status === 'confirmed'
          ? 1
          : order.status === 'out-for-delivery'
            ? 2
            : order.status === 'completed'
              ? 3
              : -1;

    if (order.status === 'cancelled') {
      events.push({
        id: `cancel-${order.id}`,
        kind: 'cancelled',
        title: 'Order Cancelled',
        titleAm: 'ትዕዛዝ ተሰርዟል',
        detail: order.cancellationReason || 'Inventory restored if previously confirmed.',
        timestamp: order.statusUpdatedAt || order.createdAt,
        status: 'warning',
      });
    } else {
      events.push({
        id: `confirm-${order.id}`,
        kind: 'confirmed',
        title: 'Confirmed & Packed',
        titleAm: 'ተረጋግጦ ታሽጓል',
        detail: rank >= 1 ? 'Stock reserved & packed at branch' : 'Pending boutique confirmation',
        timestamp: rank >= 1 ? order.statusUpdatedAt || order.createdAt : '',
        status: rank > 1 ? 'done' : rank === 1 ? 'active' : 'pending',
      });

      events.push({
        id: `dispatch-${order.id}`,
        kind: 'dispatched',
        title: 'Out for Delivery',
        titleAm: 'በመንገድ ላይ ነው',
        detail: order.deliveryRiderName
          ? `Rider: ${order.deliveryRiderName}${order.deliveryRiderPhone ? ` (${order.deliveryRiderPhone})` : ''}`
          : rank >= 2
            ? 'Courier dispatched'
            : 'Courier assigned after packing',
        timestamp: rank >= 2 ? order.statusUpdatedAt || order.createdAt : '',
        status: rank > 2 ? 'done' : rank === 2 ? 'active' : 'pending',
      });

      if (order.deliveryPinVerifiedAt) {
        events.push({
          id: `pin-${order.id}`,
          kind: 'pin_verified',
          title: 'Delivery PIN Verified',
          titleAm: 'የማድረስ ፒን ተረጋግጧል',
          detail: order.deliveryPinVerifiedBy ? `Verified by ${order.deliveryPinVerifiedBy}` : undefined,
          timestamp: order.deliveryPinVerifiedAt,
          status: 'done',
        });
      }

      events.push({
        id: `complete-${order.id}`,
        kind: 'completed',
        title: 'Delivered & Completed',
        titleAm: 'ደርሷል / ተጠናቋል',
        detail: rank >= 3 ? 'Thank you for shopping with Belika!' : 'Rewards points credited upon delivery',
        timestamp: rank >= 3 ? order.statusUpdatedAt || order.createdAt : '',
        status: rank >= 3 ? 'done' : 'pending',
      });
    }

    const returns = db.getReturnRequestsByOrder(order.id);
    for (const rr of returns) {
      const refundNote =
        rr.status === 'completed'
          ? 'Refund / Return completed'
          : rr.status === 'approved'
            ? 'Approved — awaiting handoff/refund'
            : rr.status === 'rejected'
              ? 'Request declined'
              : 'Under boutique review';
      events.push({
        id: `ret-${rr.id}`,
        kind: 'return',
        title: `${rr.type === 'exchange' ? 'Size Exchange' : 'Return / Refund'} (${rr.status})`,
        titleAm: `${rr.type === 'exchange' ? 'የመጠን ልውውጥ' : 'ተመላሽ / ገንዘብ መመለስ'} (${rr.status})`,
        detail: `${refundNote}${rr.resolutionNote ? ` · ${rr.resolutionNote}` : ''}`,
        timestamp: rr.updatedAt || rr.createdAt,
        status: rr.status === 'rejected' ? 'warning' : rr.status === 'completed' ? 'done' : 'active',
      });
    }

    const linkedSupport = db
      .getSupportMessages()
      .filter((m) => m.orderId === order.id)
      .slice(0, 15)
      .map((m) => ({
        id: m.id,
        topic: m.topic,
        message: m.message,
        reply: m.reply,
        status: m.status,
        createdAt: m.createdAt,
        resolvedAt: m.resolvedAt,
      }));

    res.json({
      orderId: order.id,
      status: order.status,
      paymentStatus: order.paymentStatus,
      events,
      returns,
      supportMessages: linkedSupport,
    });
  });
}
