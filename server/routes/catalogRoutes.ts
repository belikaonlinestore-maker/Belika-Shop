import crypto from "crypto";
import type { StoredAccount } from "../../serverDb.ts";
import {
  isMockupProduct,
  isProductPubliclyApproved,
  type AppNotification,
  type ApprovalStatus,
  type BranchDepartment,
  type Department,
  type StoreCategory,
} from "../../shared/belikaDomain.ts";
import {
  sendFreeExpoPushNotification,
  sendFreeTelegramAlert,
} from "../../serverNotify.ts";
import { publishProductToTelegramChannel } from "../../serverTelegram.ts";
import type { ServerRouteContext } from "./routeContext.ts";

export function registerCatalogRoutes(ctx: ServerRouteContext): void {
  const {
    app,
    db,
    mediaStore,
    ALLOWED_IMAGE_MIME,
    MAX_BASE64_LENGTH,
    checkRateLimit,
    getClientIp,
    requireStaffPermission,
    requireAnyStaffPermission,
    getAuthAccount,
    normalizeApprovalStatus,
    getCatalogForServer,
    ensureCatalogFreshFromCloud,
    saveProductsAndSyncCloud,
    buildItemSummaryFromProduct,
    merchantCanAccessProduct,
    parsePagination,
    buildPaginationMeta,
    isSafeProductImageRef,
    parseImagePayload,
    sendCachedPublicJson,
  } = ctx;

  // Catalog, Categories, Reviews, Promos, Approvals, Walk-In Sales & Stock Endpoints
  app.get('/api/categories', (req, res) => {
    sendCachedPublicJson(
      req,
      res,
      'categories:all',
      `cat-${db.categoriesVersion}`,
      () => ({ categories: db.getCategories() }),
      { cacheControl: 'public, max-age=60, stale-while-revalidate=300' },
    );
  });

  app.put('/api/categories', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['approve_products'])) {
      res.status(403).json({ error: 'Product approval permission required to update categories.' });
      return;
    }
    const incoming = req.body?.categories;
    if (!Array.isArray(incoming)) {
      res.status(400).json({ error: 'Categories array is required.' });
      return;
    }
    const isScopedMerchant = acc.role === 'merchant' && acc.assignedBranch !== 'All';
    const sanitizedIncoming: StoreCategory[] = incoming
      .filter((c): c is Partial<StoreCategory> => Boolean(c && typeof c === 'object' && c.name))
      .slice(0, 120)
      .map((c, idx) => ({
        id: String(c.id || `cat-${Date.now()}-${idx}`).trim().slice(0, 80),
        name: String(c.name).trim().slice(0, 80),
        nameAm: String(c.nameAm || c.name).trim().slice(0, 80),
        department: isScopedMerchant
          ? acc.assignedBranch
          : c.department === 'Men' || c.department === 'Women' || c.department === 'Kids'
            ? c.department
            : 'All',
        subcategories: Array.isArray(c.subcategories)
          ? c.subcategories.map((s) => String(s).trim()).filter(Boolean).slice(0, 40)
          : [],
        accentColor: String(c.accentColor || '#0B0B0A').trim().slice(0, 20),
        isCustom: Boolean(c.isCustom),
      }));

    if (isScopedMerchant) {
      const preservedOther = db
        .getCategories()
        .filter((cat) => cat.department !== acc.assignedBranch);
      db.saveCategories([...preservedOther, ...sanitizedIncoming]);
    } else {
      db.saveCategories(sanitizedIncoming);
    }
    res.json({ categories: db.getCategories() });
  });

  app.post('/api/categories', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['approve_products'])) {
      res.status(403).json({ error: 'Product approval permission required to create categories.' });
      return;
    }
    const name = String(req.body?.name ?? '').trim().slice(0, 80);
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const forcedDept: Department =
      acc.role === 'merchant' && acc.assignedBranch !== 'All'
        ? acc.assignedBranch
        : req.body?.department === 'Men' ||
            req.body?.department === 'Women' ||
            req.body?.department === 'Kids'
          ? req.body.department
          : 'All';
    const targetId = String(req.body?.id || `cat-${Date.now()}`).trim().slice(0, 80);
    if (acc.role === 'merchant' && acc.assignedBranch !== 'All') {
      const existing = db.getCategories().find((c) => c.id === targetId);
      if (existing && existing.department !== acc.assignedBranch) {
        res.status(403).json({ error: `Branch access denied. Cannot overwrite category from ${existing.department}.` });
        return;
      }
    }
    const cat: StoreCategory = {
      id: targetId,
      name,
      nameAm: String(req.body?.nameAm || name).trim().slice(0, 80),
      department: forcedDept,
      subcategories: Array.isArray(req.body?.subcategories)
        ? req.body.subcategories.map((s: unknown) => String(s).trim()).filter(Boolean).slice(0, 40)
        : [],
      accentColor: String(req.body?.accentColor || '#0B0B0A').trim().slice(0, 20),
      isCustom: req.body?.isCustom !== undefined ? Boolean(req.body.isCustom) : true,
    };
    db.upsertCategory(cat);
    res.status(201).json({ category: cat, categories: db.getCategories() });
  });

  app.delete('/api/categories/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['approve_products'])) {
      res.status(403).json({ error: 'Product approval permission required to delete categories.' });
      return;
    }
    if (acc.role === 'merchant' && acc.assignedBranch !== 'All') {
      const targetCat = db.getCategories().find((c) => c.id === req.params.id);
      if (targetCat && targetCat.department !== acc.assignedBranch) {
        res.status(403).json({ error: `Branch access denied. Assigned branch: ${acc.assignedBranch}.` });
        return;
      }
    }
    db.deleteCategory(req.params.id);
    res.json({ ok: true, categories: db.getCategories() });
  });

  app.get('/api/products', async (req, res) => {
    await ensureCatalogFreshFromCloud();
    const isPaged = req.query.page !== undefined || req.query.limit !== undefined;
    const pagination = isPaged ? parsePagination(req, 100, 500) : null;
    const fullCatalog = getCatalogForServer();

    if (req.query.includeDrafts === '1') {
      const acc = getAuthAccount(req);
      if (
        acc &&
        (acc.role === 'owner' || acc.role === 'merchant') &&
        requireAnyStaffPermission(acc, ['approve_products', 'adjust_stock', 'manage_orders'])
      ) {
        const scoped =
          acc.role === 'owner' || acc.assignedBranch === 'All'
            ? fullCatalog
            : fullCatalog.filter((p) => p.department === acc.assignedBranch);
        res.setHeader('Cache-Control', 'no-store');
        if (pagination) {
          const paged = scoped.slice(pagination.offset, pagination.offset + pagination.limit);
          res.json({
            products: paged,
            pagination: buildPaginationMeta(pagination.page, pagination.limit, scoped.length, paged.length),
          });
          return;
        }
        res.json({ products: scoped, total: scoped.length });
        return;
      }
    }

    const cacheKey = pagination
      ? `products:p=${pagination.page}:l=${pagination.limit}`
      : 'products:all';

    sendCachedPublicJson(
      req,
      res,
      cacheKey,
      `prod-${db.catalogVersion}`,
      () => {
        const publicProducts = fullCatalog.filter((p) =>
          isProductPubliclyApproved({
            status: p.status === 'draft' ? 'draft' : 'published',
            approvalStatus: normalizeApprovalStatus(p.approvalStatus),
          }),
        );
        if (pagination) {
          const paged = publicProducts.slice(pagination.offset, pagination.offset + pagination.limit);
          return {
            products: paged,
            pagination: buildPaginationMeta(
              pagination.page,
              pagination.limit,
              publicProducts.length,
              paged.length,
            ),
          };
        }
        return { products: publicProducts, total: publicProducts.length };
      },
      { cacheControl: 'public, max-age=0, must-revalidate' },
    );
  });

  app.get('/api/admin/products', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['approve_products', 'adjust_stock', 'manage_orders'])) {
      res.status(403).json({ error: 'Product, stock, or order permission required to view admin catalog.' });
      return;
    }
    await ensureCatalogFreshFromCloud();
    const fullCatalog = getCatalogForServer();
    const scoped =
      acc.role === 'owner' || acc.assignedBranch === 'All'
        ? fullCatalog
        : fullCatalog.filter((p) => p.department === acc.assignedBranch);
    const { page, limit, offset } = parsePagination(req, 50, 250);
    const paged = scoped.slice(offset, offset + limit);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      products: paged,
      pagination: buildPaginationMeta(page, limit, scoped.length, paged.length),
    });
  });

  app.post('/api/admin/media/upload', async (req, res, next) => {
    try {
      const acc = getAuthAccount(req);
      if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
        res.status(403).json({ error: 'Merchant or Owner access required.' });
        return;
      }
      if (!requireAnyStaffPermission(acc, ['approve_products'])) {
        res.status(403).json({ error: 'Product approval/upload permission required to upload media.' });
        return;
      }
      if (acc.role === 'merchant' && !['Women', 'Men', 'Kids'].includes(String(acc.assignedBranch || ''))) {
        res.status(403).json({ error: 'Assigned branch scope required to upload media.' });
        return;
      }
      const rawItems = Array.isArray(req.body?.images) ? req.body.images.slice(0, 8) : [];
      if (rawItems.length === 0) {
        res.status(400).json({ error: 'Provide at least one image payload.' });
        return;
      }
      const uploaded: Array<{ fullUrl: string; thumbnailUrl: string; storage: 'r2' | 'supabase' | 'disk' }> = [];
      for (const entry of rawItems) {
        const fullRaw =
          typeof entry === 'string'
            ? entry
            : entry && typeof entry === 'object' && typeof (entry as { full?: unknown }).full === 'string'
              ? String((entry as { full: string }).full)
              : '';
        const thumbRaw =
          entry && typeof entry === 'object' && typeof (entry as { thumbnail?: unknown }).thumbnail === 'string'
            ? String((entry as { thumbnail: string }).thumbnail)
            : '';

        if (!isSafeProductImageRef(fullRaw)) {
          res.status(400).json({ error: 'Invalid or unsupported image format.' });
          return;
        }
        const storedFull = fullRaw.startsWith('data:image/')
          ? await mediaStore.storeDataUrl(fullRaw)
          : {
              ok: true as const,
              url: fullRaw.trim(),
              storage: mediaStore.getStorageProvider(),
              bytes: 0,
            };
        if (!storedFull.ok) {
          res.status(storedFull.remoteError ? 502 : 400).json({ error: storedFull.error });
          return;
        }
        let thumbnailUrl = storedFull.url;
        if (thumbRaw && isSafeProductImageRef(thumbRaw)) {
          if (thumbRaw.startsWith('data:image/')) {
            const storedThumb = await mediaStore.storeDataUrl(thumbRaw);
            if (storedThumb.ok) thumbnailUrl = storedThumb.url;
          } else {
            thumbnailUrl = thumbRaw.trim();
          }
        }
        uploaded.push({
          fullUrl: storedFull.url,
          thumbnailUrl,
          storage: storedFull.storage,
        });
      }
      res.json({ ok: true, items: uploaded });
    } catch (err) {
      next(err);
    }
  });

  const normalizeAdminProductRecord = async (
    item: Record<string, unknown>,
    existing: Record<string, unknown> | undefined,
    acc: StoredAccount,
    isOwner: boolean,
    isScopedMerchant: boolean,
    nowIso: string,
    newlySubmittedForApproval: Array<Record<string, unknown>>,
  ): Promise<Record<string, unknown>> => {
    const pid = String(item.id).trim();
    if (isScopedMerchant && existing && String(existing.department || '').trim() !== acc.assignedBranch) {
      throw Object.assign(new Error('Cross-branch product modification denied.'), { statusCode: 403 });
    }
    const rawDept =
      item.department === 'Men' || item.department === 'Women' || item.department === 'Kids'
        ? item.department
        : existing?.department === 'Men' || existing?.department === 'Women' || existing?.department === 'Kids'
          ? existing.department
          : 'Women';
    const effectiveDept: BranchDepartment = isScopedMerchant
      ? (acc.assignedBranch as BranchDepartment)
      : (rawDept as BranchDepartment);

    let approvalStatus: ApprovalStatus;
    const approvalNote =
      typeof item.approvalNote === 'string'
        ? item.approvalNote
        : typeof existing?.approvalNote === 'string'
          ? existing.approvalNote
          : undefined;
    let approvedBy =
      typeof item.approvedBy === 'string'
        ? item.approvedBy
        : typeof existing?.approvedBy === 'string'
          ? existing.approvedBy
          : undefined;
    let approvedAt =
      typeof item.approvedAt === 'string'
        ? item.approvedAt
        : typeof existing?.approvedAt === 'string'
          ? existing.approvedAt
          : undefined;
    const submittedBy =
      typeof item.submittedBy === 'string'
        ? item.submittedBy
        : typeof existing?.submittedBy === 'string'
          ? existing.submittedBy
          : acc.name;

    if (isOwner) {
      approvalStatus =
        item.approvalStatus === 'pending_approval' ||
        item.approvalStatus === 'rejected' ||
        item.approvalStatus === 'approved'
          ? item.approvalStatus
          : existing
            ? normalizeApprovalStatus(existing.approvalStatus)
            : 'approved';
      if (approvalStatus === 'approved' && !approvedBy) {
        approvedBy = acc.name;
        approvedAt = approvedAt || nowIso;
      }
    } else {
      const prevStatus = existing ? normalizeApprovalStatus(existing.approvalStatus) : null;
      if (!existing || prevStatus !== 'approved' || item.approvalStatus === 'pending_approval') {
        approvalStatus = 'pending_approval';
        if (!existing || prevStatus !== 'pending_approval') {
          newlySubmittedForApproval.push({
            ...item,
            department: effectiveDept,
            approvalStatus,
            submittedBy,
          });
        }
      } else {
        approvalStatus = 'approved';
      }
    }

    const rawImages = Array.isArray(item.images) ? item.images.filter(isSafeProductImageRef).slice(0, 8) : undefined;
    const cleanImages = rawImages
      ? await Promise.all(rawImages.map((imgRef) => mediaStore.externalizeImageRef(imgRef)))
      : undefined;

    const rawThumbnails = Array.isArray(item.thumbnails)
      ? item.thumbnails.filter(isSafeProductImageRef).slice(0, 8)
      : undefined;
    const cleanThumbnails = rawThumbnails
      ? await Promise.all(rawThumbnails.map((imgRef) => mediaStore.externalizeImageRef(imgRef)))
      : undefined;

    const rawThumbnail = isSafeProductImageRef(item.thumbnail) ? item.thumbnail.trim() : undefined;
    const cleanThumbnail = rawThumbnail
      ? await mediaStore.externalizeImageRef(rawThumbnail)
      : cleanThumbnails?.[0] ?? cleanImages?.[0];

    const { thumbnail: _rawThumb, thumbnails: _rawThumbs, images: _rawImgs, ...restItem } = item;
    return {
      ...restItem,
      id: pid,
      ...(cleanImages && cleanImages.length > 0 ? { images: cleanImages } : {}),
      ...(cleanThumbnails && cleanThumbnails.length > 0 ? { thumbnails: cleanThumbnails } : {}),
      ...(cleanThumbnail ? { thumbnail: cleanThumbnail } : {}),
      department: effectiveDept,
      approvalStatus,
      approvalNote,
      approvedBy,
      approvedAt,
      submittedBy,
    };
  };

  app.post('/api/admin/products/upsert', async (req, res, next) => {
    try {
      const acc = getAuthAccount(req);
      if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
        res.status(403).json({ error: 'Merchant or Owner access required.' });
        return;
      }
      if (!requireAnyStaffPermission(acc, ['approve_products', 'adjust_stock'])) {
        res.status(403).json({ error: 'Product or stock permission required to save product.' });
        return;
      }
      const rawProduct = req.body?.product;
      const rawPid =
        rawProduct && typeof rawProduct === 'object' && typeof (rawProduct as { id?: unknown }).id === 'string'
          ? String((rawProduct as { id: string }).id).trim()
          : '';
      if (!rawPid) {
        res.status(400).json({ error: 'Valid product object with non-empty id is required.' });
        return;
      }

      await ensureCatalogFreshFromCloud(true);
      const existingCatalog = getCatalogForServer();
      const pid = rawPid;
      const existingIdx = existingCatalog.findIndex((p) => String(p.id) === pid);
      const existing = existingIdx >= 0 ? existingCatalog[existingIdx] : undefined;
      const isOwner = acc.role === 'owner';
      const isScopedMerchant = acc.role === 'merchant' && acc.assignedBranch !== 'All';
      const nowIso = new Date().toISOString();
      const newlySubmittedForApproval: Array<Record<string, unknown>> = [];

      const normalized = await normalizeAdminProductRecord(
        { ...(rawProduct as Record<string, unknown>), id: pid },
        existing,
        acc,
        isOwner,
        isScopedMerchant,
        nowIso,
        newlySubmittedForApproval,
      );

      const nextCatalog =
        existingIdx >= 0
          ? existingCatalog.map((p, idx) => (idx === existingIdx ? normalized : p))
          : [normalized, ...existingCatalog];
      // AUTO_CATEGORY_AND_BADGE_SYNC: automatic badge/restock classification & category/subcategory creation
      const sumStock = (rec: Record<string, unknown> | undefined) =>
        Array.isArray(rec?.variants)
          ? (rec.variants as Array<{ stock?: unknown }>).reduce((accV, v) => accV + Math.max(0, Number(v?.stock ?? 0)), 0)
          : 0;
      const prevTotalStock = sumStock(existing);
      const nextTotalStock = sumStock(normalized);
      const normPrice = Number(normalized.price ?? 0);
      const normCompareAt = Number(normalized.compareAtPrice ?? 0);
      const normSold = Number(normalized.soldCount ?? 0);
      const existingTags = Array.isArray(normalized.styleTags)
        ? (normalized.styleTags as unknown[]).map((t) => String(t).trim()).filter(Boolean)
        : [];

      if (normCompareAt > normPrice && normPrice > 0) {
        normalized.badge = 'Flash Drop';
      } else if (normSold >= 5 && normalized.badge !== 'Flash Drop') {
        normalized.badge = 'Trending';
      } else if (!existing && !normalized.badge) {
        normalized.badge = 'New';
      }

      if (existing && nextTotalStock > prevTotalStock) {
        if (!existingTags.some((t) => t.toLowerCase() === 'restocked')) {
          normalized.styleTags = [...existingTags, 'restocked'];
        }
        if (normalized.badge !== 'Flash Drop' && normalized.badge !== 'Trending') {
          normalized.badge = 'New';
        }
      }

      const saveResult = await saveProductsAndSyncCloud(nextCatalog, existingCatalog);
      if (!saveResult.ok) {
        res.status(502).json({ error: saveResult.error });
        return;
      }

      // Automatically register any new Category or Subcategory in SQLite store_categories
      const normCatName = String(normalized.category ?? '').trim();
      const normSubName = String(normalized.subcategory ?? '').trim();
      const normDept = (normalized.department === 'Women' || normalized.department === 'Men' || normalized.department === 'Kids')
        ? normalized.department
        : 'All';
      if (normCatName) {
        const currentCats = db.getCategories();
        const catIdx = currentCats.findIndex(
          (c) =>
            c.name.trim().toLowerCase() === normCatName.toLowerCase() &&
            (c.department === normDept || c.department === 'All' || normDept === 'All')
        );
        if (catIdx === -1) {
          const autoCat: StoreCategory = {
            id: `cat-auto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: normCatName.slice(0, 80),
            nameAm: normCatName.slice(0, 80),
            department: normDept,
            subcategories: normSubName ? [normSubName.slice(0, 80)] : [],
            accentColor: '#0B0B0A',
            isCustom: true,
          };
          db.saveCategories([...currentCats, autoCat]);
        } else if (normSubName) {
          const targetCat = currentCats[catIdx];
          const hasSub = (targetCat.subcategories || []).some(
            (s) => s.trim().toLowerCase() === normSubName.toLowerCase()
          );
          if (!hasSub) {
            const updatedCats = currentCats.map((c, idx) =>
              idx === catIdx
                ? { ...c, subcategories: [...(c.subcategories || []), normSubName.slice(0, 80)] }
                : c
            );
            db.saveCategories(updatedCats);
          }
        }
      }

      // v2.5.0: Automatic price-drop notification dispatch
      const prevPrice = Number(existing?.price ?? 0);
      const nextPrice = Number(normalized.price ?? 0);
      if (existing && prevPrice > 0 && nextPrice > 0 && nextPrice < prevPrice) {
        const pname = String(normalized.name ?? pid);
        const pnameAm = String(normalized.nameAm ?? pname);
        const savings = Math.round(prevPrice - nextPrice);
        const alerts = db.getActivePriceAlertsForProduct(pid);
        for (const al of alerts) {
          const meetsTarget = al.targetPrice ? nextPrice <= al.targetPrice : nextPrice < al.baselinePrice;
          if (!meetsTarget) continue;
          if (al.lastNotifiedPrice && nextPrice >= al.lastNotifiedPrice) continue;
          db.createNotification({
            userId: al.userId,
            title: `Price Drop: ${pname} (-ETB ${savings.toLocaleString('en-US')})`,
            titleAm: `የዋጋ ቅናሽ፦ ${pnameAm} (-ETB ${savings.toLocaleString('en-US')})`,
            body: `Now ETB ${nextPrice.toLocaleString('en-US')} (was ETB ${prevPrice.toLocaleString('en-US')}). Grab your size while in stock!`,
            bodyAm: `አሁን ETB ${nextPrice.toLocaleString('en-US')} (ቀድሞ ETB ${prevPrice.toLocaleString('en-US')})። ከማለቁ በፊት ይዘዙ!`,
            kind: 'sale',
            productId: pid,
            department: (normalized.department as Department) || 'All',
            targetRole: 'customer',
            actionType: 'product',
            itemSummary: buildItemSummaryFromProduct(normalized, { productName: pname, price: nextPrice }),
          });
          db.markPriceAlertNotified(al.id, nextPrice);
        }
      }

      for (const pendingItem of newlySubmittedForApproval) {
        const dept = (pendingItem.department as Department) || acc.assignedBranch;
        const pname = String(pendingItem.name ?? pid);
        const price = Number(pendingItem.price ?? 0);
        db.createNotification({
          title: `Approval Needed: ${pname}`,
          titleAm: `ማረጋገጫ ያስፈልጋል፦ ${pname}`,
          body: `${acc.name} (${dept}) uploaded "${pname}" (ETB ${price.toLocaleString('en-US')}) for Owner approval.`,
          bodyAm: `${acc.name} (${dept}) "${pname}" (ETB ${price.toLocaleString('en-US')}) ለባለቤት ማረጋገጫ ልከዋል።`,
          kind: 'approval',
          productId: pid,
          department: dept,
          targetRole: 'owner',
          actionType: 'approval',
          itemSummary: buildItemSummaryFromProduct(pendingItem, {
            productName: pname,
            price,
          }),
        });
      }

      let telegramPublish: { ok: boolean; channelId?: string; messageId?: number; error?: string } | undefined;
      if (
        req.body?.postToTelegram === true &&
        normalized.status !== 'draft' &&
        normalizeApprovalStatus(normalized.approvalStatus) === 'approved'
      ) {
        const dept = String(normalized.department || 'Women');
        const branch = db.getBranches()[dept] || {};
        const host = req.get('host') || '';
        const proto = req.protocol || 'https';
        telegramPublish = await publishProductToTelegramChannel({
          product: normalized,
          branch,
          mediaStore,
          publicOrigin: host ? `${proto}://${host}` : undefined,
        });
      }

      res.json({
        ok: true,
        product: normalized,
        count: nextCatalog.length,
        ...(telegramPublish ? { telegramPublish } : {}),
      });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/admin/products', async (req, res, next) => {
    try {
      const acc = getAuthAccount(req);
      if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
        res.status(403).json({ error: 'Merchant or Owner access required.' });
        return;
      }
      if (!requireAnyStaffPermission(acc, ['approve_products', 'adjust_stock'])) {
        res.status(403).json({ error: 'Product or stock permission required to update catalog.' });
        return;
      }
      const incoming = req.body?.products;
      if (!Array.isArray(incoming)) {
        res.status(400).json({ error: 'Products array is required.' });
        return;
      }
      if (
        incoming.some(
          (item) =>
            item &&
            typeof item === 'object' &&
            typeof (item as { id?: unknown }).id === 'string' &&
            !String((item as { id: string }).id).trim(),
        )
      ) {
        res.status(400).json({ error: 'Each product must have a non-empty id.' });
        return;
      }
      await ensureCatalogFreshFromCloud(true);
      const existingCatalog = getCatalogForServer();
      const existingMap = new Map<string, Record<string, unknown>>();
      for (const p of existingCatalog) {
        existingMap.set(String(p.id), p);
      }

      const isOwner = acc.role === 'owner';
      const isScopedMerchant = acc.role === 'merchant' && acc.assignedBranch !== 'All';
      const nowIso = new Date().toISOString();
      const newlySubmittedForApproval: Array<Record<string, unknown>> = [];

      const filteredIncoming = incoming
        .filter((item): item is Record<string, unknown> =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof (item as { id?: unknown }).id === 'string' &&
              String((item as { id: string }).id).trim().length > 0,
          ),
        )
        .slice(0, 10_000);

      const normalizedIncoming = await Promise.all(
        filteredIncoming.map((item) =>
          normalizeAdminProductRecord(
            item,
            existingMap.get(String(item.id).trim()),
            acc,
            isOwner,
            isScopedMerchant,
            nowIso,
            newlySubmittedForApproval,
          ),
        ),
      );

      // Non-destructive upsert-merge: never delete existing drafts, pending approvals,
      // Telegram imports, or other-branch records simply because a client sent a partial list.
      // Explicit deletions use DELETE /api/admin/products/:id or POST /api/admin/products/clear-uploaded.
      const normalizedById = new Map<string, Record<string, unknown>>();
      const newIncomingItems: Array<Record<string, unknown>> = [];
      for (const item of normalizedIncoming) {
        const pid = String(item.id);
        normalizedById.set(pid, item);
        if (!existingMap.has(pid)) {
          newIncomingItems.push(item);
        }
      }
      const updatedExistingItems = existingCatalog.map((existingItem) => {
        const pid = String(existingItem.id);
        return normalizedById.get(pid) ?? existingItem;
      });
      const mergedCatalog = [...newIncomingItems, ...updatedExistingItems];

      const saveResult = await saveProductsAndSyncCloud(mergedCatalog, existingCatalog);
      if (!saveResult.ok) {
        res.status(502).json({ error: saveResult.error });
        return;
      }

      // v2.5.0: Automatic price-drop alerts across bulk catalog updates
      for (const item of normalizedIncoming) {
        const pid = String(item.id ?? '');
        const prev = existingMap.get(pid);
        const prevPrice = Number(prev?.price ?? 0);
        const nextPrice = Number(item.price ?? 0);
        if (!prev || prevPrice <= 0 || nextPrice <= 0 || nextPrice >= prevPrice) continue;
        const pname = String(item.name ?? pid);
        const pnameAm = String(item.nameAm ?? pname);
        const savings = Math.round(prevPrice - nextPrice);
        for (const al of db.getActivePriceAlertsForProduct(pid)) {
          const meetsTarget = al.targetPrice ? nextPrice <= al.targetPrice : nextPrice < al.baselinePrice;
          if (!meetsTarget) continue;
          if (al.lastNotifiedPrice && nextPrice >= al.lastNotifiedPrice) continue;
          db.createNotification({
            userId: al.userId,
            title: `Price Drop: ${pname} (-ETB ${savings.toLocaleString('en-US')})`,
            titleAm: `የዋጋ ቅናሽ፦ ${pnameAm} (-ETB ${savings.toLocaleString('en-US')})`,
            body: `Now ETB ${nextPrice.toLocaleString('en-US')} (was ETB ${prevPrice.toLocaleString('en-US')}). Grab your size while in stock!`,
            bodyAm: `አሁን ETB ${nextPrice.toLocaleString('en-US')} (ቀድሞ ETB ${prevPrice.toLocaleString('en-US')})። ከማለቁ በፊት ይዘዙ!`,
            kind: 'sale',
            productId: pid,
            department: (item.department as Department) || 'All',
            targetRole: 'customer',
            actionType: 'product',
            itemSummary: buildItemSummaryFromProduct(item, { productName: pname, price: nextPrice }),
          });
          db.markPriceAlertNotified(al.id, nextPrice);
        }
      }

      for (const pendingItem of newlySubmittedForApproval) {
        const dept = (pendingItem.department as Department) || acc.assignedBranch;
        const pid = String(pendingItem.id);
        const pname = String(pendingItem.name ?? pid);
        const price = Number(pendingItem.price ?? 0);
        db.createNotification({
          title: `Approval Needed: ${pname}`,
          titleAm: `ማረጋገጫ ያስፈልጋል፦ ${pname}`,
          body: `${acc.name} (${dept}) uploaded "${pname}" (ETB ${price.toLocaleString('en-US')}) for Owner approval.`,
          bodyAm: `${acc.name} (${dept}) "${pname}" (ETB ${price.toLocaleString('en-US')}) ለባለቤት ማረጋገጫ ልከዋል።`,
          kind: 'approval',
          productId: pid,
          department: dept,
          targetRole: 'owner',
          actionType: 'approval',
          itemSummary: buildItemSummaryFromProduct(pendingItem, {
            productName: pname,
            price,
          }),
        });
      }

      const updatedCatalog = getCatalogForServer();
      const scopedResponse = isScopedMerchant
        ? updatedCatalog.filter((p) => p.department === acc.assignedBranch)
        : updatedCatalog;
      res.json({ ok: true, count: scopedResponse.length, products: scopedResponse });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/products/:id/approval', async (req, res, next) => {
    try {
      const acc = getAuthAccount(req);
      if (!acc || acc.role !== 'owner') {
        res.status(403).json({ error: 'Only Owner Admin can approve or reject catalog items.' });
        return;
      }
      const decisionRaw = req.body?.decision;
      if (decisionRaw !== 'approved' && decisionRaw !== 'rejected' && decisionRaw !== 'pending_approval') {
        res.status(400).json({ error: 'Decision must be "approved", "rejected", or "pending_approval".' });
        return;
      }
      const decision: ApprovalStatus = decisionRaw;
      const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 260) : undefined;
      const productId = req.params.id;
      await ensureCatalogFreshFromCloud(true);
      const fullCatalog = getCatalogForServer();
      const idx = fullCatalog.findIndex((p) => p.id === productId);
      if (idx < 0) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      const nowIso = new Date().toISOString();
      const target = fullCatalog[idx];

      if (decision === 'approved') {
        const priceNum = Number(target.price ?? 0);
        const hasPrice = Number.isFinite(priceNum) && priceNum > 0;
        const targetVariants = Array.isArray(target.variants) ? target.variants : [];
        const hasSizes = Boolean(
          (typeof target.sizes === 'string' && target.sizes.trim()) ||
          targetVariants.some((v: any) => v && typeof v === 'object' && v.size && String(v.size).trim()),
        );
        const targetColors = Array.isArray(target.colors) ? target.colors : [];
        const targetSwatches = Array.isArray(target.colorSwatches) ? target.colorSwatches : [];
        const hasColors = Boolean(
          targetSwatches.length > 0 ||
          targetColors.length > 0 ||
          targetVariants.some((v: any) => v && typeof v === 'object' && v.color && String(v.color).trim()),
        );
        if (!hasPrice || !hasSizes || !hasColors) {
          const missingFields: string[] = [];
          if (!hasPrice) missingFields.push('Price (ETB)');
          if (!hasSizes) missingFields.push('Sizes');
          if (!hasColors) missingFields.push('Colors');
          res.status(400).json({
            error: `Cannot approve or publish incomplete product. Missing: ${missingFields.join(', ')}.`,
          });
          return;
        }
      }

      const updatedProduct: Record<string, unknown> = {
        ...target,
        approvalStatus: decision,
        approvalNote: note || (decision === 'approved' ? undefined : target.approvalNote),
        approvedBy: decision === 'approved' ? acc.name : undefined,
        approvedAt: decision === 'approved' ? nowIso : undefined,
        status: decision === 'approved' ? 'published' : target.status,
      };
      const nextCatalog = fullCatalog.map((p, i) => (i === idx ? updatedProduct : p));
      const saveResult = await saveProductsAndSyncCloud(nextCatalog, fullCatalog);
      if (!saveResult.ok) {
        res.status(502).json({ error: saveResult.error });
        return;
      }

      const dept = (String(updatedProduct.department || 'Women') as Department);
      const pname = String(updatedProduct.name ?? productId);
      db.createNotification({
        title: decision === 'approved' ? `Item Approved: ${pname}` : `Item Returned: ${pname}`,
        titleAm: decision === 'approved' ? `ምርት ጸድቋል፦ ${pname}` : `ምርት ተመልሷል፦ ${pname}`,
        body:
          decision === 'approved'
            ? `${acc.name} approved "${pname}" for live storefront publishing (${dept}).`
            : `${acc.name} marked "${pname}" as ${decision === 'rejected' ? 'rejected' : 'pending'}.${note ? ` Note: ${note}` : ''}`,
        bodyAm:
          decision === 'approved'
            ? `${acc.name} "${pname}" በቀጥታ እንዲታይ አጽድቀዋል።`
            : `${acc.name} "${pname}" እንዲስተካከል መልሰዋል።${note ? ` ማስታወሻ፦ ${note}` : ''}`,
        kind: 'approval',
        productId,
        department: dept,
        targetRole: 'staff',
        actionType: 'product',
        itemSummary: buildItemSummaryFromProduct(updatedProduct, {
          productName: pname,
          price: Number(updatedProduct.price ?? 0),
        }),
      });

      let telegramPublish: { ok: boolean; channelId?: string; messageId?: number; error?: string } | undefined;
      if (decision === 'approved' && req.body?.postToTelegram === true) {
        const branch = db.getBranches()[dept] || {};
        const host = req.get('host') || '';
        const proto = req.protocol || 'https';
        telegramPublish = await publishProductToTelegramChannel({
          product: updatedProduct,
          branch,
          mediaStore,
          publicOrigin: host ? `${proto}://${host}` : undefined,
        });
      }

      res.json({
        ok: true,
        product: updatedProduct,
        products: getCatalogForServer(),
        ...(telegramPublish ? { telegramPublish } : {}),
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/products/:id/publish-telegram', async (req, res, next) => {
    try {
      const acc = getAuthAccount(req);
      if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
        res.status(403).json({ error: 'Merchant or Owner access required.' });
        return;
      }
      if (!requireAnyStaffPermission(acc, ['approve_products'])) {
        res.status(403).json({ error: 'Product approval permission required to publish to Telegram.' });
        return;
      }
      const productId = req.params.id;
      await ensureCatalogFreshFromCloud(true);
      const fullCatalog = getCatalogForServer();
      const target = fullCatalog.find((p) => String(p.id) === productId);
      if (!target) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      if (!merchantCanAccessProduct(acc, target)) {
        res.status(403).json({ error: `Branch access denied. Assigned branch: ${acc.assignedBranch}.` });
        return;
      }
      if (
        acc.role !== 'owner' &&
        !isProductPubliclyApproved({
          status: target.status === 'draft' ? 'draft' : 'published',
          approvalStatus: normalizeApprovalStatus(target.approvalStatus),
        })
      ) {
        res.status(400).json({ error: 'Only approved and published products can be posted to Telegram channels.' });
        return;
      }
      const lastTgAt = target.telegramPublishedAt ? Date.parse(String(target.telegramPublishedAt)) : NaN;
      if (Number.isFinite(lastTgAt) && Date.now() - lastTgAt < 10 * 60 * 1000 && req.body?.forceRepost !== true) {
        res.status(409).json({ error: "Already posted to Telegram within the last 10 minutes. Avoided duplicate post." });
        return;
      }
      const dept = String(target.department || 'Women');
      const branch = db.getBranches()[dept] || {};
      const fwdHost = String(req.header('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
      const proto = String(req.header('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
      const publicOrigin = (process.env.APP_URL || '').trim().replace(/\/+$/, '') || (fwdHost ? `${proto}://${fwdHost}` : undefined);
      const result = await publishProductToTelegramChannel({ product: target, branch, mediaStore, publicOrigin });
      if (!result.ok) {
        res.status(502).json({ error: result.error || 'Failed to publish to Telegram channel.' });
        return;
      }
      const publishedAt = new Date().toISOString();
      const stampedCatalog = fullCatalog.map((p) => String(p.id) === productId ? { ...p, telegramPublishedAt: publishedAt } : p);
      const saveResult = await saveProductsAndSyncCloud(stampedCatalog, fullCatalog);
      if (!saveResult.ok) {
        res.status(502).json({ error: saveResult.error });
        return;
      }
      res.json({
        ok: true,
        channel: String((branch as Record<string, unknown>).name || 'Belika ' + dept),
        channelId: result.channelId,
        messageId: result.messageId,
        department: dept,
        telegramPublishedAt: publishedAt,
      });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/admin/products/:id', async (req, res, next) => {
    try {
      const acc = getAuthAccount(req);
      if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
        res.status(403).json({ error: 'Merchant or Owner access required.' });
        return;
      }
      if (!requireAnyStaffPermission(acc, ['approve_products'])) {
        res.status(403).json({ error: 'Permission required to delete catalog items.' });
        return;
      }
      const productId = req.params.id;
      if (isMockupProduct(productId)) {
        res.status(400).json({
          error: 'Demo mock-up products cannot be deleted. You can clear uploaded items or edit details instead.',
          errorAm: 'የሙከራ ናሙና ምርቶችን መሰረዝ አይቻልም። የተጫኑትን እቃዎች ማጽዳት ወይም ማረም ይችላሉ።',
        });
        return;
      }

      await ensureCatalogFreshFromCloud(true);
      const existingCatalog = getCatalogForServer();
      const target = existingCatalog.find((p) => p.id === productId);
      if (!target) {
        res.status(404).json({ error: 'Product not found in catalog.' });
        return;
      }
      if (acc.role === 'merchant' && acc.assignedBranch !== 'All' && target.department !== acc.assignedBranch) {
        res.status(403).json({ error: 'You can only delete products in your assigned branch.' });
        return;
      }

      const filtered = existingCatalog.filter((p) => p.id !== productId);
      const saveResult = await saveProductsAndSyncCloud(filtered, existingCatalog);
      if (!saveResult.ok) {
        res.status(502).json({ error: saveResult.error });
        return;
      }

      const updatedCatalog = getCatalogForServer();
      const isScopedMerchant = acc.role === 'merchant' && acc.assignedBranch !== 'All';
      const scopedResponse = isScopedMerchant
        ? updatedCatalog.filter((p) => p.department === acc.assignedBranch)
        : updatedCatalog;

      res.json({
        ok: true,
        deletedId: productId,
        products: scopedResponse,
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/products/clear-uploaded', async (req, res, next) => {
    try {
      const acc = getAuthAccount(req);
      if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
        res.status(403).json({ error: 'Merchant or Owner access required.' });
        return;
      }
      if (!requireAnyStaffPermission(acc, ['approve_products'])) {
        res.status(403).json({ error: 'Permission required to manage catalog.' });
        return;
      }

      await ensureCatalogFreshFromCloud(true);
      const existingCatalog = getCatalogForServer();
      const isOwner = acc.role === 'owner' || acc.assignedBranch === 'All';
      const merchantBranch = acc.assignedBranch;

      let clearedCount = 0;
      const nextCatalog = existingCatalog.filter((p) => {
        // Keep demo mock-up samples intact at all times
        if (isMockupProduct(String(p.id))) {
          return true;
        }
        // If branch scoped merchant, only delete products in their assigned department
        if (!isOwner && p.department !== merchantBranch) {
          return true;
        }
        clearedCount += 1;
        return false;
      });

      const saveResult = await saveProductsAndSyncCloud(nextCatalog, existingCatalog);
      if (!saveResult.ok) {
        res.status(502).json({ error: saveResult.error });
        return;
      }

      const updatedCatalog = getCatalogForServer();
      const isScopedMerchant = acc.role === 'merchant' && acc.assignedBranch !== 'All';
      const scopedResponse = isScopedMerchant
        ? updatedCatalog.filter((p) => p.department === acc.assignedBranch)
        : updatedCatalog;

      res.json({
        ok: true,
        clearedCount,
        products: scopedResponse,
      });
    } catch (err) {
      next(err);
    }
  });
}
