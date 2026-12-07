import crypto from "crypto";
import type { StoredAccount } from "../../serverDb.ts";
import { isProductPubliclyApproved, type ApprovalStatus } from "../../shared/belikaDomain.ts";
import type { ServerRouteContext } from "./routeContext.ts";

export function registerCustomerAccountRoutes(ctx: ServerRouteContext): void {
  const {
    app,
    db,
    checkRateLimit,
    getClientIp,
    getAuthAccount,
    getCatalogForServer,
    merchantCanAccessProduct,
  } = ctx;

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
}
