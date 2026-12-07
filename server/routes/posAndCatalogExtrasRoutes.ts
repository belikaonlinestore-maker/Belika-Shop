import crypto from "crypto";
import type { StoredPromo } from "../../serverDb.ts";
import {
  DEFAULT_LOW_STOCK_LIMIT,
  formatPaymentMethodLabel,
  isPaymentMethodActive,
  isProductPubliclyApproved,
  type AppNotification,
  type ApprovalStatus,
  type BranchDepartment,
  type BranchInfo,
  type Department,
  type PaymentMethod,
  type ProductReview,
  type StockMovement,
} from "../../shared/belikaDomain.ts";
import {
  sendFreeExpoPushNotification,
  sendFreeTelegramAlert,
} from "../../serverNotify.ts";
import type { ServerRouteContext } from "./routeContext.ts";

export function registerPosAndCatalogExtrasRoutes(ctx: ServerRouteContext): void {
  const {
    app,
    db,
    VALID_PAYMENT_METHODS,
    DEFAULT_SERVER_BRANCHES,
    checkRateLimit,
    getClientIp,
    normalizePhoneDigits,
    requireStaffPermission,
    requireAnyStaffPermission,
    computePromoUsageCounts,
    getAuthAccount,
    getCatalogForServer,
    buildItemSummaryFromProduct,
    resolveOrderDepartments,
    merchantCanAccessOrder,
    parsePagination,
    buildPaginationMeta,
  } = ctx;

  app.get('/api/admin/shop-sales', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['manage_orders', 'verify_payments', 'adjust_stock'])) {
      res.status(403).json({ error: 'Orders, payment, or stock permission required to view shop sales.' });
      return;
    }
    const requestedDeptRaw = String(req.query.department ?? '').trim();
    const requestedDept: Department | undefined =
      requestedDeptRaw === 'Men' || requestedDeptRaw === 'Women' || requestedDeptRaw === 'Kids'
        ? requestedDeptRaw
        : undefined;
    const scopeDept: Department | undefined =
      acc.role === 'owner' || acc.assignedBranch === 'All'
        ? requestedDept
        : acc.assignedBranch;
    const sales = db.getShopSales(scopeDept, 400);
    const activeSales = sales.filter((s) => !s.voided);
    const totalRevenue = activeSales.reduce((sum, s) => sum + s.totalAmount, 0);
    const totalUnits = activeSales.reduce((sum, s) => sum + s.quantity, 0);
    const byDepartment: Record<BranchDepartment, { revenue: number; units: number; count: number }> = {
      Women: { revenue: 0, units: 0, count: 0 },
      Men: { revenue: 0, units: 0, count: 0 },
      Kids: { revenue: 0, units: 0, count: 0 },
    };
    for (const s of activeSales) {
      byDepartment[s.department].revenue += s.totalAmount;
      byDepartment[s.department].units += s.quantity;
      byDepartment[s.department].count += 1;
    }
    res.json({
      sales,
      summary: {
        totalRevenue,
        totalUnits,
        salesCount: activeSales.length,
        byDepartment,
      },
    });
  });

  app.post('/api/admin/shop-sales', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['manage_orders', 'adjust_stock'])) {
      res.status(403).json({ error: 'Order management or stock permission required to record walk-in sales.' });
      return;
    }
    const productId = String(req.body?.productId ?? '').trim().slice(0, 80);
    let variantId = String(req.body?.variantId ?? '').trim().slice(0, 80);
    const quantity = Math.floor(Number(req.body?.quantity ?? 1));
    const unitPriceRaw = req.body?.unitPrice !== undefined ? Number(req.body.unitPrice) : undefined;
    const paymentMethodRaw = String(req.body?.paymentMethod ?? 'cod').trim().toLowerCase();
    const paymentMethod: PaymentMethod = VALID_PAYMENT_METHODS.has(paymentMethodRaw)
      ? (paymentMethodRaw as PaymentMethod)
      : 'cod';
    const rawNote = req.body?.customerNote ?? req.body?.note ?? req.body?.notes;
    const customerNote = typeof rawNote === 'string' ? rawNote.trim().slice(0, 220) : undefined;
    const clientSaleId = req.body?.clientSaleId ? String(req.body.clientSaleId).trim().slice(0, 100) : undefined;

    if (!productId || !Number.isFinite(quantity) || quantity < 1 || quantity > 99) {
      res.status(400).json({ error: 'Valid productId and quantity (1–99) are required.' });
      return;
    }

    const catalogSnapshot = getCatalogForServer();
    const targetProduct = catalogSnapshot.find((p) => p.id === productId);
    if (!targetProduct) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    if (!variantId && Array.isArray(targetProduct.variants) && targetProduct.variants.length > 0) {
      variantId = String((targetProduct.variants[0] as { id?: string }).id ?? '');
    }

    const targetDeptRaw = String(targetProduct.department ?? 'Women');
    const targetDept: BranchDepartment =
      targetDeptRaw === 'Men' || targetDeptRaw === 'Kids' ? targetDeptRaw : 'Women';
    const storedBranches = db.getBranches();
    const rawTargetBranch = storedBranches[targetDept] ?? storedBranches.Women;
    const targetBranch = {
      ...DEFAULT_SERVER_BRANCHES[targetDept],
      ...(rawTargetBranch ?? {}),
      department: targetDept,
    } as unknown as BranchInfo;
    if (paymentMethod !== 'cod' && !isPaymentMethodActive(targetBranch, paymentMethod)) {
      res.status(400).json({
        error:
          'Selected payment method is currently inactive or missing an account number. Choose an active method or Cash.',
      });
      return;
    }

    const outcome = db.recordShopSale({
      productId,
      variantId,
      quantity,
      unitPrice: unitPriceRaw,
      paymentMethod,
      customerNote,
      staffId: acc.id,
      staffName: acc.name,
      assignedBranch: acc.role === 'owner' ? 'All' : acc.assignedBranch,
      fallbackCatalog: catalogSnapshot,
      clientSaleId,
    });

    if (!outcome.ok) {
      if (outcome.status === 409) {
        db.createNotification({
          title: `POS Conflict Flagged: ${String(targetProduct.name || targetProduct.id)}`,
          titleAm: `የሱቅ ሽያጭ ክምችት ግጭት፦ ${String(targetProduct.name || targetProduct.id)}`,
          body: `Walk-in POS sale (${quantity}× ${String(targetProduct.name || targetProduct.id)}) failed due to insufficient stock (${outcome.error}). Flagged for Owner review.`,
          bodyAm: `ለ${String(targetProduct.name || targetProduct.id)} የተደረገ የሱቅ ሽያጭ በቂ ክምችት ባለመኖሩ አልተፈጸመም (${outcome.error})። ለባለቤቱ ተልኳል።`,
          kind: 'stock',
          productId: String(targetProduct.id),
          variantId,
          department: targetDept,
          targetRole: 'owner',
          actionType: 'product',
          itemSummary: {
            productName: String(targetProduct.name || targetProduct.id),
            thumbnail: Array.isArray(targetProduct.images) && targetProduct.images[0] ? String(targetProduct.images[0]) : undefined,
            quantity,
            price: Number(targetProduct.price) || 0,
          },
        });
      }
      res.status(outcome.status).json({
        error: outcome.error,
        conflictFlagged: outcome.status === 409,
        message: outcome.status === 409 ? `${outcome.error} (Flagged for Owner review)` : outcome.error,
      });
      return;
    }

    const itemSummary: AppNotification['itemSummary'] = {
      productName: outcome.sale.productName,
      thumbnail: outcome.thumbnail,
      color: outcome.sale.color,
      size: outcome.sale.size,
      quantity: outcome.sale.quantity,
      price: outcome.sale.unitPrice,
    };

    db.createNotification({
      title: `Walk-In Sale ${outcome.sale.id}: ${outcome.sale.productName}`,
      titleAm: `የሱቅ ሽያጭ ${outcome.sale.id}፦ ${outcome.sale.productName}`,
      body: `${outcome.sale.quantity}× ${outcome.sale.size} · ${outcome.sale.color} sold for ETB ${outcome.sale.totalAmount.toLocaleString('en-US')} by ${acc.name} (${outcome.newStock} left).`,
      bodyAm: `${outcome.sale.quantity}× ${outcome.sale.size} · ${outcome.sale.color} በETB ${outcome.sale.totalAmount.toLocaleString('en-US')} ተሸጧል (${outcome.newStock} ቀርቷል)።`,
      kind: 'sale',
      productId: outcome.sale.productId,
      variantId: outcome.sale.variantId,
      department: outcome.sale.department,
      targetRole: 'owner',
      actionType: 'sale',
      itemSummary,
    });

    if (outcome.newStock <= 2) {
      db.createNotification({
        title: outcome.newStock === 0 ? `Out of Stock: ${outcome.sale.productName}` : `Low Stock (${outcome.newStock} left): ${outcome.sale.productName}`,
        titleAm: outcome.newStock === 0 ? `አልቋል፦ ${outcome.sale.productName}` : `አነስተኛ ክምችት (${outcome.newStock})፦ ${outcome.sale.productName}`,
        body: `${outcome.sale.size} · ${outcome.sale.color} dropped to ${outcome.newStock} after walk-in sale ${outcome.sale.id}.`,
        bodyAm: `${outcome.sale.size} · ${outcome.sale.color} ከሽያጭ በኋላ ${outcome.newStock} ብቻ ቀርቷል።`,
        kind: 'stock',
        productId: outcome.sale.productId,
        variantId: outcome.sale.variantId,
        department: outcome.sale.department,
        targetRole: 'staff',
        actionType: 'product',
        itemSummary,
      });
    }

    const updatedCatalog = getCatalogForServer();
    const scopedProducts =
      acc.role === 'owner' || acc.assignedBranch === 'All'
        ? updatedCatalog
        : updatedCatalog.filter((p) => p.department === acc.assignedBranch);

    res.status(201).json({
      ok: true,
      sale: outcome.sale,
      movement: outcome.movement,
      previousStock: outcome.previousStock,
      newStock: outcome.newStock,
      lowStockAlert: outcome.newStock <= DEFAULT_LOW_STOCK_LIMIT,
      products: scopedProducts,
    });
  });

  app.post('/api/admin/shop-sales/:id/void', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Only the store owner can void a walk-in sale.' });
      return;
    }
    const saleId = String(req.params.id ?? '').trim().slice(0, 80);
    if (!saleId) {
      res.status(400).json({ error: 'Valid sale ID is required.' });
      return;
    }
    const rawReason = req.body?.reason;
    const reason = typeof rawReason === 'string' ? rawReason.trim().slice(0, 180) : undefined;
    const outcome = db.voidShopSale({
      saleId,
      actorId: acc.id,
      actorName: acc.name,
      reason,
      fallbackCatalog: getCatalogForServer(),
    });
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    db.createNotification({
      title: `Voided Sale ${outcome.sale.id}: ${outcome.sale.productName}`,
      titleAm: `የተሰረዘ ሽያጭ ${outcome.sale.id}፦ ${outcome.sale.productName}`,
      body: `${acc.name} voided ${outcome.sale.quantity}× ${outcome.sale.size} · ${outcome.sale.color} (ETB ${outcome.sale.totalAmount.toLocaleString('en-US')}). Stock restored ${outcome.previousStock} → ${outcome.newStock}.${reason ? ` Reason: ${reason}` : ''}`,
      bodyAm: `${acc.name} ሽያጩን ሰርዘዋል፤ ክምችት ከ${outcome.previousStock} ወደ ${outcome.newStock} ተመልሷል።`,
      kind: 'stock',
      productId: outcome.sale.productId,
      variantId: outcome.sale.variantId,
      department: outcome.sale.department,
      targetRole: 'owner',
      actionType: 'product',
    });

    res.json({
      ok: true,
      sale: outcome.sale,
      movement: outcome.movement,
      previousStock: outcome.previousStock,
      newStock: outcome.newStock,
      products: getCatalogForServer(),
    });
  });

  app.post('/api/admin/shop-sales/flag-conflict', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    const productId = String(req.body?.productId ?? '').trim().slice(0, 80);
    const reason = String(req.body?.reason ?? 'Offline stock conflict').trim().slice(0, 250);
    const quantity = Math.max(1, Math.floor(Number(req.body?.quantity ?? 1)));
    const catalog = getCatalogForServer();
    const prod = catalog.find((p) => p.id === productId);
    const prodName = prod ? prod.name : (productId || 'Product');
    const dept = (prod?.department ?? 'Women') as BranchDepartment;

    db.createNotification({
      title: `POS Conflict Flagged: ${prodName}`,
      titleAm: `የሱቅ ሽያጭ ክምችት ግጭት፦ ${prodName}`,
      body: `Offline Walk-In POS sale (${quantity}× ${prodName}) could not be completed: ${reason}. Flagged by ${acc.name} for Owner review.`,
      bodyAm: `ከመስመር ውጭ የተመዘገበ የሱቅ ሽያጭ (${quantity}× ${prodName}) አልተጠናቀቀም፦ ${reason}። ለባለቤቱ ተልኳል።`,
      kind: 'stock',
      productId: productId || undefined,
      department: dept,
      targetRole: 'owner',
      actionType: 'product',
      itemSummary: prod ? {
        productName: String(prod.name || prod.id),
        thumbnail: Array.isArray(prod.images) && prod.images[0] ? String(prod.images[0]) : undefined,
        quantity,
        price: Number(prod.price) || 0,
      } : undefined,
    });

    res.status(200).json({ ok: true, message: 'Stock conflict flagged for owner review.' });
  });

  const escapeCsvCell = (value: unknown): string => {
    const raw = String(value ?? '');
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  app.get('/api/admin/reports/sales.csv', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['manage_orders', 'verify_payments'])) {
      res.status(403).json({ error: 'Order or payment permission required to export sales reports.' });
      return;
    }
    const requestedDeptRaw = String(req.query.department ?? '').trim();
    const requestedDept: BranchDepartment | undefined =
      requestedDeptRaw === 'Men' || requestedDeptRaw === 'Women' || requestedDeptRaw === 'Kids'
        ? requestedDeptRaw
        : undefined;
    const scopeDept: BranchDepartment | undefined =
      acc.role === 'owner' || acc.assignedBranch === 'All'
        ? requestedDept
        : (acc.assignedBranch as BranchDepartment);

    const catalogSnapshot = getCatalogForServer();
    const shopSales = db.getShopSales(scopeDept, 1000);
    const onlineOrders = db
      .getOrders(1000)
      .filter((o) => {
        if (o.status === 'cancelled') return false;
        if (!merchantCanAccessOrder(acc, o)) return false;
        if (scopeDept) {
          return resolveOrderDepartments(o, catalogSnapshot).has(scopeDept);
        }
        return true;
      });

    const header = [
      'Channel',
      'RecordID',
      'DateISO',
      'Department',
      'CustomerOrSummary',
      'ItemCountOrQty',
      'PaymentMethod',
      'PaymentStatus',
      'OrderStatus',
      'TotalETB',
    ].join(',');

    const onlineRows = onlineOrders.map((o) =>
      [
        'Online Order',
        o.id,
        o.createdAt,
        Array.from(resolveOrderDepartments(o, catalogSnapshot)).join(' / ') || 'Mixed',
        o.customerName,
        o.items.reduce((sum, line) => sum + line.quantity, 0),
        o.paymentMethod || 'cod',
        o.paymentStatus || 'cod',
        o.status,
        o.total,
      ]
        .map(escapeCsvCell)
        .join(','),
    );

    const walkInRows = shopSales
      .filter((s) => !s.voided)
      .map((s) =>
      [
        'Walk-In POS',
        s.id,
        s.createdAt,
        s.department,
        `${s.productName} (${s.color} · ${s.size})`,
        s.quantity,
        s.paymentMethod,
        'confirmed',
        'completed',
        s.totalAmount,
      ]
        .map(escapeCsvCell)
        .join(','),
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="belika-sales-report.csv"');
    res.send([header, ...onlineRows, ...walkInRows].join('\n'));
  });

  app.get('/api/admin/reports/inventory.csv', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['adjust_stock', 'approve_products'])) {
      res.status(403).json({ error: 'Stock or product permission required to export inventory reports.' });
      return;
    }
    const requestedDeptRaw = String(req.query.department ?? '').trim();
    const requestedDept: BranchDepartment | undefined =
      requestedDeptRaw === 'Men' || requestedDeptRaw === 'Women' || requestedDeptRaw === 'Kids'
        ? requestedDeptRaw
        : undefined;
    const scopeDept: BranchDepartment | undefined =
      acc.role === 'owner' || acc.assignedBranch === 'All'
        ? requestedDept
        : (acc.assignedBranch as BranchDepartment);

    const catalog = getCatalogForServer().filter((p) =>
      scopeDept ? p.department === scopeDept : true,
    );

    const header = [
      'ProductID',
      'Department',
      'Category',
      'ProductName',
      'Brand',
      'ApprovalStatus',
      'PriceETB',
      'VariantID',
      'Size',
      'Color',
      'Stock',
      'SoldCount',
    ].join(',');

    const rows: string[] = [];
    for (const p of catalog) {
      const variants = Array.isArray(p.variants)
        ? (p.variants as Array<Record<string, unknown>>)
        : [];
      if (variants.length === 0) {
        rows.push(
          [
            p.id,
            p.department,
            p.category,
            p.name,
            p.brand,
            p.approvalStatus || 'approved',
            p.price,
            '',
            p.sizes || 'Standard',
            '',
            0,
            p.soldCount ?? 0,
          ]
            .map(escapeCsvCell)
            .join(','),
        );
      } else {
        for (const v of variants) {
          rows.push(
            [
              p.id,
              p.department,
              p.category,
              p.name,
              p.brand,
              p.approvalStatus || 'approved',
              p.price,
              v.id,
              v.size,
              v.color,
              v.stock ?? 0,
              p.soldCount ?? 0,
            ]
              .map(escapeCsvCell)
              .join(','),
          );
        }
      }
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="belika-inventory-report.csv"');
    res.send([header, ...rows].join('\n'));
  });

  app.get('/api/stock-movements', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['adjust_stock', 'approve_products', 'manage_orders'])) {
      res.status(403).json({ error: 'Stock, product, or order permission required to view stock movements.' });
      return;
    }
    const { page, limit, offset } = parsePagination(req, 50, 200);
    if (acc.role === 'owner' || acc.assignedBranch === 'All') {
      const { items, total } = db.getStockMovementsPage(limit, offset);
      res.json({
        movements: items,
        pagination: buildPaginationMeta(page, limit, total, items.length),
      });
      return;
    }
    const branchProductIds = new Set(
      getCatalogForServer()
        .filter((p) => p.department === acc.assignedBranch)
        .map((p) => String(p.id)),
    );
    const scoped = db.getStockMovements(500).filter((m) => branchProductIds.has(m.productId));
    const paged = scoped.slice(offset, offset + limit);
    res.json({
      movements: paged,
      pagination: buildPaginationMeta(page, limit, scoped.length, paged.length),
    });
  });

  app.post('/api/admin/stock-adjustments', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireStaffPermission(acc, 'adjust_stock')) {
      res.status(403).json({ error: 'Stock adjustment permission required.' });
      return;
    }
    const productId = String(req.body?.productId ?? '').trim().slice(0, 80);
    const variantId = String(req.body?.variantId ?? '').trim().slice(0, 80);
    const difference = Math.round(Number(req.body?.difference ?? 0));
    const kindRaw = String(req.body?.kind ?? (difference >= 0 ? 'restock' : 'sale'));
    const kind: StockMovement['kind'] =
      kindRaw === 'restock' || kindRaw === 'sale' || kindRaw === 'order' || kindRaw === 'return'
        ? kindRaw
        : difference >= 0
          ? 'restock'
          : 'sale';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 180) : undefined;

    if (!productId || !variantId || !Number.isFinite(difference) || difference === 0) {
      res.status(400).json({ error: 'Valid productId, variantId, and non-zero difference are required.' });
      return;
    }

    const catalogSnapshot = getCatalogForServer();
    const targetProduct = catalogSnapshot.find((p) => p.id === productId);
    if (
      acc.role !== 'owner' &&
      acc.assignedBranch !== 'All' &&
      targetProduct &&
      targetProduct.department !== acc.assignedBranch
    ) {
      res.status(403).json({
        error: `Branch access denied. Assigned branch: ${acc.assignedBranch}.`,
      });
      return;
    }

    const outcome = db.adjustVariantStock({
      productId,
      variantId,
      difference,
      kind,
      reason: reason || `Staff adjustment (${acc.name})`,
      staffLabel: acc.name,
      fallbackCatalog: catalogSnapshot,
    });

    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    if (outcome.previousStock === 0 && outcome.newStock > 0) {
      const nowIso = new Date().toISOString();
      for (const entry of db.getWaitlist()) {
        if (
          entry.status === 'pending' &&
          entry.productId === productId &&
          entry.size.toLowerCase() === outcome.size.toLowerCase() &&
          entry.color.toLowerCase() === outcome.color.toLowerCase()
        ) {
          db.upsertWaitlist({
            ...entry,
            status: 'notified',
            notifiedAt: nowIso,
            dismissedAlert: false,
          });
          const contact = entry.email || entry.phone;
          if (contact) {
            db.createNotification({
              contact,
              title: `Back in Stock: ${outcome.productName}`,
              titleAm: `እቃ ተመልሷል፦ ${outcome.productName}`,
              body: `${outcome.productName} (${outcome.size} · ${outcome.color}) is available to order again.`,
              bodyAm: `${outcome.productName} (${outcome.size} · ${outcome.color}) አሁን መግዛት ይችላሉ።`,
              kind: 'waitlist',
              productId,
              variantId,
              department: targetProduct?.department ? (String(targetProduct.department) as Department) : undefined,
              targetRole: 'customer',
              actionType: 'product',
              itemSummary: buildItemSummaryFromProduct(targetProduct, {
                productName: outcome.productName,
                color: outcome.color,
                size: outcome.size,
              }),
            });
          }
        }
      }
    }

    const updatedCatalog = getCatalogForServer();
    const scopedProducts =
      acc.role === 'owner' || acc.assignedBranch === 'All'
        ? updatedCatalog
        : updatedCatalog.filter((p) => p.department === acc.assignedBranch);

    res.json({
      ok: true,
      movement: outcome.movement,
      previousStock: outcome.previousStock,
      newStock: outcome.newStock,
      products: scopedProducts,
    });
  });

  app.get('/api/products/:id/reviews', (req, res) => {
    const product = getCatalogForServer().find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const reviews = Array.isArray(product.reviews) ? (product.reviews as ProductReview[]) : [];
    res.json({
      reviews,
      rating: Number(product.rating ?? 5),
      reviewCount: Number(product.reviewCount ?? reviews.length),
    });
  });

  app.post('/api/products/:id/reviews', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc) {
      res.status(401).json({ error: 'Please sign in to submit a product review.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`review:${ip}:${acc.id}`, 12, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many review submissions. Please wait a few minutes.' });
      return;
    }
    const productId = req.params.id;
    const catalog = getCatalogForServer();
    const product = catalog.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const rating = Number(req.body?.rating);
    const fitRaw = String(req.body?.fit ?? 'true-to-size');
    const fit: ProductReview['fit'] =
      fitRaw === 'runs-small' || fitRaw === 'runs-large' ? fitRaw : 'true-to-size';
    const comment = String(req.body?.comment ?? '').trim().slice(0, 600);
    const author = String(req.body?.author ?? acc.name).trim().slice(0, 80) || acc.name;

    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Rating must be between 1 and 5.' });
      return;
    }
    if (comment.length < 3) {
      res.status(400).json({ error: 'Please write a short review (at least 3 characters).' });
      return;
    }

    const accPhone = normalizePhoneDigits(acc.phone || acc.identifier);
    const verifiedPurchase = db.getOrders(500).some((ord) => {
      if (ord.status !== 'completed') return false;
      const matchesUser =
        ord.userId === acc.id ||
        (accPhone.length >= 9 && normalizePhoneDigits(ord.customerPhone) === accPhone);
      return matchesUser && ord.items.some((item) => item.productId === productId);
    });

    const created = db.addProductReview({
      productId,
      userId: acc.id,
      author,
      rating,
      fit,
      comment,
      verifiedPurchase,
    });

    const updatedCatalog = getCatalogForServer();
    const updatedProduct = updatedCatalog.find((p) => p.id === productId);
    const reviews = Array.isArray(updatedProduct?.reviews)
      ? (updatedProduct.reviews as ProductReview[])
      : [created];
    const nextRating = Number(updatedProduct?.rating ?? created.rating);
    const nextCount = Number(updatedProduct?.reviewCount ?? reviews.length);

    const savedProducts = db.getProducts();
    if (Array.isArray(savedProducts)) {
      db.saveProducts(
        savedProducts.map((p) =>
          p.id === productId
            ? { ...p, rating: nextRating, reviewCount: nextCount }
            : p,
        ),
      );
    }

    res.status(201).json({
      review: created,
      reviews,
      rating: nextRating,
      reviewCount: nextCount,
    });
  });

  app.get('/api/promos', (req, res) => {
    const acc = getAuthAccount(req);
    const isStaff = acc?.role === 'owner' || acc?.role === 'merchant';
    const usage = computePromoUsageCounts(db.getOrders(2000));
    const promos = db
      .getPromos()
      .filter((p) => {
        if (!p.assignedUserId) return true;
        if (isStaff) return true;
        return Boolean(acc && p.assignedUserId === acc.id);
      })
      .map((p) => ({
        ...p,
        usedCount: usage.get(p.code.trim().toUpperCase()) ?? 0,
      }));
    res.json({ promos });
  });

  app.put('/api/admin/promos', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required.' });
      return;
    }
    if (!requireStaffPermission(acc, 'manage_promos')) {
      res.status(403).json({ error: 'Promo management permission required.' });
      return;
    }
    const incoming = req.body?.promos;
    if (!Array.isArray(incoming)) {
      res.status(400).json({ error: 'Promos array is required.' });
      return;
    }
    const sanitized: StoredPromo[] = incoming
      .filter((p): p is Partial<StoredPromo> => Boolean(p && typeof p === 'object' && p.code))
      .slice(0, 100)
      .map((p) => {
        const promoType: 'percent' | 'fixed' = p.type === 'fixed' ? 'fixed' : 'percent';
        const rawVal = Math.max(0, Number(p.value) || 0);
        const clampedVal = promoType === 'percent' ? Math.min(100, rawVal) : Math.min(10_000_000, rawVal);
        const rawExpires = typeof p.expiresAt === 'string' ? p.expiresAt.trim().slice(0, 40) : '';
        let safeExpiresAt: string | undefined;
        if (rawExpires) {
          if (/^\d{4}-\d{2}-\d{2}$/.test(rawExpires) && Number.isFinite(Date.parse(`${rawExpires}T23:59:59.999Z`))) {
            safeExpiresAt = rawExpires;
          } else if (Number.isFinite(Date.parse(rawExpires))) {
            safeExpiresAt = new Date(Date.parse(rawExpires)).toISOString();
          }
        }
        const rawMaxUses = Number(p.maxUses);
        const safeMaxUses =
          p.maxUses !== undefined &&
          p.maxUses !== null &&
          Number.isFinite(rawMaxUses) &&
          rawMaxUses >= 1
            ? Math.min(1_000_000, Math.floor(rawMaxUses))
            : undefined;
        const rawPerCust = Number(p.perCustomerLimit);
        const safePerCustomerLimit =
          p.perCustomerLimit !== undefined &&
          p.perCustomerLimit !== null &&
          Number.isFinite(rawPerCust) &&
          rawPerCust >= 1
            ? Math.min(1_000, Math.floor(rawPerCust))
            : undefined;
        return {
          code: String(p.code).trim().toUpperCase().replace(/\s+/g, '').slice(0, 32),
          type: promoType,
          value: clampedVal,
          minSubtotal:
            typeof p.minSubtotal === 'number' && Number.isFinite(p.minSubtotal) && p.minSubtotal > 0
              ? Math.min(10_000_000, Math.max(0, p.minSubtotal))
              : undefined,
          expiresAt: safeExpiresAt,
          maxUses: safeMaxUses,
          perCustomerLimit: safePerCustomerLimit,
          branch:
            p.branch === 'Women' || p.branch === 'Men' || p.branch === 'Kids' || p.branch === 'All'
              ? p.branch
              : undefined,
          assignedUserId:
            typeof p.assignedUserId === 'string' && p.assignedUserId.trim()
              ? p.assignedUserId.trim().slice(0, 120)
              : undefined,
          source:
            p.source === 'loyalty' ||
            p.source === 'referral' ||
            p.source === 'recovery' ||
            p.source === 'campaign' ||
            p.source === 'manual'
              ? p.source
              : undefined,
          label: String(p.label ?? '').trim().slice(0, 140),
          labelAm: String(p.labelAm ?? p.label ?? '').trim().slice(0, 140),
          active: Boolean(p.active ?? true),
        };
      })
      .filter((p) => p.code.length > 0);
    db.savePromos(sanitized);
    const usage = computePromoUsageCounts(db.getOrders(2000));
    res.json({
      promos: sanitized.map((p) => ({
        ...p,
        usedCount: usage.get(p.code) ?? 0,
      })),
    });
  });
}
