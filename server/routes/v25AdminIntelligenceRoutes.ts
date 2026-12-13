import crypto from 'crypto';
import {
  DEFAULT_LOW_STOCK_LIMIT,
  type BranchDepartment,
  type CustomerSegmentId,
  type Department,
  type PurchaseOrderItem,
  type PurchaseOrderStatus,
  type StockTransferStatus,
} from '../../shared/belikaDomain.ts';
import type { ServerRouteContext } from './routeContext.ts';

const VALID_BRANCH_DEPTS = new Set<BranchDepartment>(['Women', 'Men', 'Kids']);
const VALID_SEGMENTS = new Set<CustomerSegmentId>([
  'all_customers',
  'vip_gold_plus',
  'repeat_buyers',
  'new_customers',
  'at_risk_30d',
  'wishlist_active',
]);

function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function registerV25AdminIntelligenceRoutes(ctx: ServerRouteContext): void {
  const {
    app,
    db,
    checkRateLimit,
    getClientIp,
    getAuthAccount,
    requireStaffPermission,
    requireAnyStaffPermission,
    getCatalogForServer,
    DEFAULT_SERVER_BRANCHES,
  } = ctx;

  // =========================================================================
  // 5. ADVANCED OWNER DASHBOARD & EXPORTABLE FINANCIAL REPORTS
  // =========================================================================

  const computeAnalyticsOverview = (branchFilter: Department) => {
    const catalog = getCatalogForServer();
    const prodById = new Map<string, Record<string, unknown>>();
    for (const p of catalog) prodById.set(String(p.id), p);

    const allOrders = db.getOrders(2000);
    const allPosSales = db.getShopSales(undefined, 1000);
    const allReturns = db.getReturnRequests(1000);
    const allAccounts = db.getAllAccounts();
    const branches = db.getBranches();
    const promos = db.getPromos();

    const now = new Date();
    const nowMs = now.getTime();
    const monthStartMs = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const DEFAULT_ESTIMATED_COST_RATIO = 0.58; // Transparent fallback only when costPrice isn't set

    let onlineRevenueEtb = 0;
    let posRevenueEtb = 0;
    let totalDiscountsEtb = 0;
    let totalDeliveryFeesEtb = 0;
    let totalCogsEtb = 0;
    let exactCostItemsCount = 0;
    let estimatedCostItemsCount = 0;
    let completedOrdersCount = 0;
    let activeOrdersCount = 0;
    let cancelledOrdersCount = 0;
    let unitsSold = 0;

    const categoryMap = new Map<string, { category: string; department: string; revenueEtb: number; profitEtb: number; units: number }>();
    const productPerfMap = new Map<string, { productId: string; name: string; department: string; category: string; revenueEtb: number; profitEtb: number; units: number; stockLeft: number }>();
    const branchPerfMap = new Map<BranchDepartment, { branch: BranchDepartment; revenueEtb: number; monthRevenueEtb: number; profitEtb: number; ordersCount: number; posSalesCount: number; units: number; monthlyTargetEtb: number; activeProducts: number; lowStockVariants: number }>();

    for (const b of ['Women', 'Men', 'Kids'] as BranchDepartment[]) {
      const cfg = (branches[b] ?? DEFAULT_SERVER_BRANCHES[b] ?? {}) as Record<string, unknown>;
      const target = Math.max(0, Number(cfg.monthlyTargetEtb ?? 250_000) || 250_000);
      branchPerfMap.set(b, {
        branch: b,
        revenueEtb: 0,
        monthRevenueEtb: 0,
        profitEtb: 0,
        ordersCount: 0,
        posSalesCount: 0,
        units: 0,
        monthlyTargetEtb: target,
        activeProducts: 0,
        lowStockVariants: 0,
      });
    }

    for (const p of catalog) {
      const b = String(p.department ?? 'Women') as BranchDepartment;
      const bucket = branchPerfMap.get(b);
      if (!bucket) continue;
      if (p.status !== 'draft') bucket.activeProducts += 1;
      const variants = Array.isArray(p.variants) ? (p.variants as Array<{ stock?: unknown; lowStockLimit?: unknown }>) : [];
      for (const v of variants) {
        const st = Number(v.stock ?? 0);
        const lim = Number(v.lowStockLimit ?? DEFAULT_LOW_STOCK_LIMIT);
        if (st <= lim) bucket.lowStockVariants += 1;
      }
    }

    // 14-day trend map
    const dailyMap = new Map<string, { date: string; onlineEtb: number; posEtb: number; totalEtb: number; orders: number }>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(nowMs - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      dailyMap.set(d, { date: d, onlineEtb: 0, posEtb: 0, totalEtb: 0, orders: 0 });
    }

    // Coupon performance
    const couponMap = new Map<string, { code: string; label: string; source: string; branch: string; active: boolean; uses: number; discountEtb: number; revenueEtb: number }>();
    for (const pr of promos) {
      couponMap.set(pr.code.trim().toUpperCase(), {
        code: pr.code.trim().toUpperCase(),
        label: pr.label,
        source: pr.source ?? 'manual',
        branch: pr.branch ?? 'All',
        active: Boolean(pr.active),
        uses: 0,
        discountEtb: 0,
        revenueEtb: 0,
      });
    }

    // Customer retention tracking
    const customerOrderCounts = new Map<string, { count: number; totalSpent: number; lastOrderMs: number }>();

    const matchesBranch = (dept: string) => branchFilter === 'All' || dept === branchFilter;

    for (const ord of allOrders) {
      const ordMs = Date.parse(ord.createdAt) || 0;
      const dateKey = (ord.createdAt || '').slice(0, 10);
      const isCancelled = ord.status === 'cancelled';

      let orderBranchRevenue = 0;
      let orderBranchProfit = 0;
      const touchedBranches = new Set<BranchDepartment>();

      for (const line of ord.items) {
        const prod = prodById.get(line.productId);
        const dept = String(prod?.department ?? 'Women');
        if (!matchesBranch(dept)) continue;

        if (isCancelled) continue;

        const qty = Math.max(1, Number(line.quantity) || 1);
        const lineRev = Math.max(0, Number(line.unitPrice ?? prod?.price ?? 0)) * qty;
        const rawCost = Number(prod?.costPrice ?? 0);
        const hasExactCost = Number.isFinite(rawCost) && rawCost > 0;
        const unitCost = hasExactCost ? rawCost : Math.round(Number(line.unitPrice ?? prod?.price ?? 0) * DEFAULT_ESTIMATED_COST_RATIO);
        const lineCost = unitCost * qty;
        const lineProfit = lineRev - lineCost;

        if (hasExactCost) exactCostItemsCount += qty;
        else estimatedCostItemsCount += qty;

        orderBranchRevenue += lineRev;
        orderBranchProfit += lineProfit;
        unitsSold += qty;
        totalCogsEtb += lineCost;

        const cat = String(prod?.category ?? 'Other');
        const catKey = `${dept}::${cat}`;
        const prevCat = categoryMap.get(catKey) ?? { category: cat, department: dept, revenueEtb: 0, profitEtb: 0, units: 0 };
        prevCat.revenueEtb += lineRev;
        prevCat.profitEtb += lineProfit;
        prevCat.units += qty;
        categoryMap.set(catKey, prevCat);

        const stockLeft = Array.isArray(prod?.variants)
          ? (prod.variants as Array<{ stock?: unknown }>).reduce((s, v) => s + Math.max(0, Number(v.stock ?? 0)), 0)
          : 0;
        const prevProd = productPerfMap.get(line.productId) ?? {
          productId: line.productId,
          name: line.productName || String(prod?.name ?? line.productId),
          department: dept,
          category: cat,
          revenueEtb: 0,
          profitEtb: 0,
          units: 0,
          stockLeft,
        };
        prevProd.revenueEtb += lineRev;
        prevProd.profitEtb += lineProfit;
        prevProd.units += qty;
        productPerfMap.set(line.productId, prevProd);

        if (VALID_BRANCH_DEPTS.has(dept as BranchDepartment)) {
          const bKey = dept as BranchDepartment;
          touchedBranches.add(bKey);
          const bp = branchPerfMap.get(bKey)!;
          bp.revenueEtb += lineRev;
          if (ordMs >= monthStartMs) bp.monthRevenueEtb += lineRev;
          bp.profitEtb += lineProfit;
          bp.units += qty;
        }
      }

      if (isCancelled) {
        if (branchFilter === 'All') cancelledOrdersCount += 1;
        continue;
      }

      if (orderBranchRevenue > 0 || branchFilter === 'All') {
        const discount = branchFilter === 'All' ? Math.max(0, Number(ord.discountAmount ?? 0)) : 0;
        const delFee = branchFilter === 'All' ? Math.max(0, Number(ord.estimatedDeliveryFee ?? 0)) : 0;
        const effectiveRev = branchFilter === 'All' ? Math.max(0, Number(ord.total ?? orderBranchRevenue)) : orderBranchRevenue;
        onlineRevenueEtb += effectiveRev;
        totalDiscountsEtb += discount;
        totalDeliveryFeesEtb += delFee;
        if (ord.status === 'completed') completedOrdersCount += 1;
        else activeOrdersCount += 1;

        for (const bKey of touchedBranches) {
          branchPerfMap.get(bKey)!.ordersCount += 1;
        }

        const day = dailyMap.get(dateKey);
        if (day) {
          day.onlineEtb += effectiveRev;
          day.totalEtb += effectiveRev;
          day.orders += 1;
        }

        if (ord.promoCode) {
          const pKey = ord.promoCode.trim().toUpperCase();
          const c = couponMap.get(pKey) ?? {
            code: pKey,
            label: pKey,
            source: 'manual',
            branch: 'All',
            active: false,
            uses: 0,
            discountEtb: 0,
            revenueEtb: 0,
          };
          c.uses += 1;
          c.discountEtb += Math.max(0, Number(ord.discountAmount ?? 0));
          c.revenueEtb += effectiveRev;
          couponMap.set(pKey, c);
        }

        const custKey = ord.userId || ord.customerEmail || ord.customerPhone || ord.id;
        const prevCust = customerOrderCounts.get(custKey) ?? { count: 0, totalSpent: 0, lastOrderMs: 0 };
        prevCust.count += 1;
        prevCust.totalSpent += effectiveRev;
        prevCust.lastOrderMs = Math.max(prevCust.lastOrderMs, ordMs);
        customerOrderCounts.set(custKey, prevCust);
      }
    }

    for (const sale of allPosSales) {
      if (sale.voided) continue;
      const prod = prodById.get(sale.productId);
      const dept = String(sale.department ?? prod?.department ?? 'Women');
      if (!matchesBranch(dept)) continue;

      const qty = Math.max(1, Number(sale.quantity) || 1);
      const rev = Math.max(0, Number(sale.totalAmount ?? sale.unitPrice * qty));
      const rawCost = Number(prod?.costPrice ?? 0);
      const hasExactCost = Number.isFinite(rawCost) && rawCost > 0;
      const unitCost = hasExactCost ? rawCost : Math.round(Number(sale.unitPrice ?? prod?.price ?? 0) * DEFAULT_ESTIMATED_COST_RATIO);
      const cost = unitCost * qty;
      const profit = rev - cost;

      if (hasExactCost) exactCostItemsCount += qty;
      else estimatedCostItemsCount += qty;

      posRevenueEtb += rev;
      totalCogsEtb += cost;
      unitsSold += qty;

      const saleMs = Date.parse(sale.createdAt) || 0;
      const dateKey = (sale.createdAt || '').slice(0, 10);
      const day = dailyMap.get(dateKey);
      if (day) {
        day.posEtb += rev;
        day.totalEtb += rev;
      }

      if (VALID_BRANCH_DEPTS.has(dept as BranchDepartment)) {
        const bp = branchPerfMap.get(dept as BranchDepartment)!;
        bp.revenueEtb += rev;
        if (saleMs >= monthStartMs) bp.monthRevenueEtb += rev;
        bp.profitEtb += profit;
        bp.posSalesCount += 1;
        bp.units += qty;
      }

      const cat = String(prod?.category ?? 'Walk-In');
      const catKey = `${dept}::${cat}`;
      const prevCat = categoryMap.get(catKey) ?? { category: cat, department: dept, revenueEtb: 0, profitEtb: 0, units: 0 };
      prevCat.revenueEtb += rev;
      prevCat.profitEtb += profit;
      prevCat.units += qty;
      categoryMap.set(catKey, prevCat);

      const prevProd = productPerfMap.get(sale.productId) ?? {
        productId: sale.productId,
        name: sale.productName || String(prod?.name ?? sale.productId),
        department: dept,
        category: cat,
        revenueEtb: 0,
        profitEtb: 0,
        units: 0,
        stockLeft: Array.isArray(prod?.variants)
          ? (prod.variants as Array<{ stock?: unknown }>).reduce((s, v) => s + Math.max(0, Number(v.stock ?? 0)), 0)
          : 0,
      };
      prevProd.revenueEtb += rev;
      prevProd.profitEtb += profit;
      prevProd.units += qty;
      productPerfMap.set(sale.productId, prevProd);
    }

    const grossRevenueEtb = Math.round(onlineRevenueEtb + posRevenueEtb);
    const grossProfitEtb = Math.round(Math.max(0, grossRevenueEtb - totalCogsEtb - totalDeliveryFeesEtb));
    const profitMarginPct = grossRevenueEtb > 0 ? Math.round((grossProfitEtb / grossRevenueEtb) * 1000) / 10 : 0;
    const totalOrderCount = completedOrdersCount + activeOrdersCount;
    const avgOrderValueEtb = totalOrderCount > 0 ? Math.round(onlineRevenueEtb / totalOrderCount) : 0;

    const totalBuyers = customerOrderCounts.size;
    let repeatBuyers = 0;
    let retained30d = 0;
    for (const c of customerOrderCounts.values()) {
      if (c.count >= 2) repeatBuyers += 1;
      if (nowMs - c.lastOrderMs <= 30 * 24 * 60 * 60 * 1000) retained30d += 1;
    }
    const repeatPurchaseRatePct = totalBuyers > 0 ? Math.round((repeatBuyers / totalBuyers) * 1000) / 10 : 0;
    const registeredCustomers = allAccounts.filter((a) => a.role === 'customer' && a.active).length;
    const avgCustomerLtvEtb = totalBuyers > 0 ? Math.round(onlineRevenueEtb / totalBuyers) : 0;

    const refundedReturns = allReturns.filter((r) => r.status === 'completed').length;
    const openReturns = allReturns.filter((r) => r.status === 'requested' || r.status === 'approved').length;

    return {
      generatedAt: now.toISOString(),
      branchFilter,
      summary: {
        grossRevenueEtb,
        onlineRevenueEtb: Math.round(onlineRevenueEtb),
        posRevenueEtb: Math.round(posRevenueEtb),
        estimatedCogsEtb: Math.round(totalCogsEtb),
        grossProfitEtb,
        profitMarginPct,
        totalDiscountsEtb: Math.round(totalDiscountsEtb),
        totalDeliveryFeesEtb: Math.round(totalDeliveryFeesEtb),
        unitsSold,
        completedOrdersCount,
        activeOrdersCount,
        cancelledOrdersCount,
        avgOrderValueEtb,
        openReturns,
        refundedReturns,
        exactCostItemsCount,
        estimatedCostItemsCount,
        usesEstimatedMarginFallback: estimatedCostItemsCount > 0,
      },
      retention: {
        registeredCustomers,
        totalBuyers,
        repeatBuyers,
        retained30d,
        repeatPurchaseRatePct,
        avgCustomerLtvEtb,
      },
      dailyTrend: Array.from(dailyMap.values()),
      topCategories: Array.from(categoryMap.values())
        .sort((a, b) => b.revenueEtb - a.revenueEtb)
        .slice(0, 10),
      topProducts: Array.from(productPerfMap.values())
        .sort((a, b) => b.revenueEtb - a.revenueEtb)
        .slice(0, 12),
      branchComparison: Array.from(branchPerfMap.values()).map((bp) => ({
        ...bp,
        revenueEtb: Math.round(bp.revenueEtb),
        monthRevenueEtb: Math.round(bp.monthRevenueEtb),
        profitEtb: Math.round(bp.profitEtb),
        targetProgressPct:
          bp.monthlyTargetEtb > 0
            ? Math.min(200, Math.round((bp.monthRevenueEtb / bp.monthlyTargetEtb) * 100))
            : 0,
      })),
      couponPerformance: Array.from(couponMap.values())
        .sort((a, b) => b.uses - a.uses || b.revenueEtb - a.revenueEtb)
        .slice(0, 25),
    };
  };

  app.get('/api/admin/analytics/overview', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Staff or Owner access required.' });
      return;
    }
    if (acc.role === 'merchant' && !requireAnyStaffPermission(acc, ['manage_orders', 'verify_payments', 'adjust_stock'])) {
      res.status(403).json({ error: 'Order, payment, or stock permission required to view analytics.' });
      return;
    }
    const rawBranch = typeof req.query.branch === 'string' ? req.query.branch.trim() : 'All';
    const effectiveBranch: Department =
      acc.role === 'merchant' && acc.assignedBranch !== 'All'
        ? acc.assignedBranch
        : VALID_BRANCH_DEPTS.has(rawBranch as BranchDepartment)
          ? (rawBranch as BranchDepartment)
          : 'All';

    res.json(computeAnalyticsOverview(effectiveBranch));
  });

  app.get('/api/admin/analytics/financial-report.csv', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Staff or Owner access required.' });
      return;
    }
    if (acc.role === 'merchant' && !requireAnyStaffPermission(acc, ['manage_orders', 'verify_payments'])) {
      res.status(403).json({ error: 'Order or payment permission required to export financial reports.' });
      return;
    }
    const rawBranch = typeof req.query.branch === 'string' ? req.query.branch.trim() : 'All';
    const effectiveBranch: Department =
      acc.role === 'merchant' && acc.assignedBranch !== 'All'
        ? acc.assignedBranch
        : VALID_BRANCH_DEPTS.has(rawBranch as BranchDepartment)
          ? (rawBranch as BranchDepartment)
          : 'All';

    const overview = computeAnalyticsOverview(effectiveBranch);
    const lines: string[] = [];
    lines.push(['Section', 'Label', 'Department', 'Units / Uses', 'Revenue (ETB)', 'Profit / Discount (ETB)', 'Notes'].map(escapeCsvCell).join(','));
    lines.push(['SUMMARY', 'Gross Revenue', effectiveBranch, overview.summary.unitsSold, overview.summary.grossRevenueEtb, overview.summary.grossProfitEtb, `Margin ${overview.summary.profitMarginPct}%`].map(escapeCsvCell).join(','));
    lines.push(['SUMMARY', 'Online Orders Revenue', effectiveBranch, overview.summary.completedOrdersCount + overview.summary.activeOrdersCount, overview.summary.onlineRevenueEtb, overview.summary.totalDiscountsEtb, `AOV ETB ${overview.summary.avgOrderValueEtb}`].map(escapeCsvCell).join(','));
    lines.push(['SUMMARY', 'Walk-In POS Revenue', effectiveBranch, '-', overview.summary.posRevenueEtb, 0, ''].map(escapeCsvCell).join(','));
    lines.push(['SUMMARY', 'Estimated COGS', effectiveBranch, overview.summary.exactCostItemsCount + overview.summary.estimatedCostItemsCount, overview.summary.estimatedCogsEtb, 0, overview.summary.usesEstimatedMarginFallback ? 'Includes 58% fallback where costPrice unset' : 'Exact product costPrice'].map(escapeCsvCell).join(','));

    for (const bp of overview.branchComparison) {
      lines.push(['BRANCH', bp.branch, bp.branch, bp.units, bp.revenueEtb, bp.profitEtb, `Month ETB ${bp.monthRevenueEtb} / Target ETB ${bp.monthlyTargetEtb} (${bp.targetProgressPct}%)`].map(escapeCsvCell).join(','));
    }
    for (const cat of overview.topCategories) {
      lines.push(['CATEGORY', cat.category, cat.department, cat.units, Math.round(cat.revenueEtb), Math.round(cat.profitEtb), ''].map(escapeCsvCell).join(','));
    }
    for (const p of overview.topProducts) {
      lines.push(['PRODUCT', p.name, p.department, p.units, Math.round(p.revenueEtb), Math.round(p.profitEtb), `Stock left: ${p.stockLeft}`].map(escapeCsvCell).join(','));
    }
    for (const c of overview.couponPerformance) {
      lines.push(['COUPON', c.code, c.branch, c.uses, Math.round(c.revenueEtb), Math.round(c.discountEtb), `${c.source} · ${c.active ? 'active' : 'inactive'}`].map(escapeCsvCell).join(','));
    }

    const csv = lines.join('\r\n');
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', `attachment; filename="belika-financial-report-${stamp}.csv"`);
    res.send(csv);
  });

  // =========================================================================
  // 6. INVENTORY INTELLIGENCE, INTER-BRANCH TRANSFERS, SUPPLIERS & POs
  // =========================================================================

  app.get('/api/admin/inventory/intelligence', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Staff or Owner access required.' });
      return;
    }
    if (acc.role === 'merchant' && !requireAnyStaffPermission(acc, ['adjust_stock', 'approve_products'])) {
      res.status(403).json({ error: 'Inventory permission required.' });
      return;
    }

    const catalog = getCatalogForServer();
    const nowMs = Date.now();
    const lookbackDays = 30;
    const cutoffMs = nowMs - lookbackDays * 24 * 60 * 60 * 1000;

    const variantSold30d = new Map<string, number>();
    for (const ord of db.getOrders(1500)) {
      if (ord.status === 'cancelled') continue;
      if ((Date.parse(ord.createdAt) || 0) < cutoffMs) continue;
      for (const line of ord.items) {
        const k = `${line.productId}::${line.variantId}`;
        variantSold30d.set(k, (variantSold30d.get(k) ?? 0) + Math.max(1, Number(line.quantity) || 1));
      }
    }
    for (const sale of db.getShopSales(undefined, 800)) {
      if (sale.voided) continue;
      if ((Date.parse(sale.createdAt) || 0) < cutoffMs) continue;
      const k = `${sale.productId}::${sale.variantId}`;
      variantSold30d.set(k, (variantSold30d.get(k) ?? 0) + Math.max(1, Number(sale.quantity) || 1));
    }

    const scopedBranch = acc.role === 'merchant' && acc.assignedBranch !== 'All' ? acc.assignedBranch : 'All';

    const forecasts: Array<{
      productId: string;
      variantId: string;
      productName: string;
      department: string;
      category: string;
      color: string;
      size: string;
      currentStock: number;
      lowStockLimit: number;
      sold30d: number;
      avgDailyVelocity: number;
      daysOfStockLeft: number | null;
      suggestedReorderQty: number;
      risk: 'out' | 'critical' | 'low' | 'healthy' | 'slow_mover';
      unitPrice: number;
    }> = [];

    for (const p of catalog) {
      const dept = String(p.department ?? 'Women');
      if (scopedBranch !== 'All' && dept !== scopedBranch) continue;
      const variants = Array.isArray(p.variants) ? (p.variants as Array<Record<string, unknown>>) : [];
      for (const v of variants) {
        const vid = String(v.id ?? '');
        const stock = Math.max(0, Number(v.stock ?? 0));
        const limit = Math.max(1, Number(v.lowStockLimit ?? DEFAULT_LOW_STOCK_LIMIT));
        const sold30d = variantSold30d.get(`${p.id}::${vid}`) ?? 0;
        const avgDaily = Math.round((sold30d / lookbackDays) * 100) / 100;
        const daysLeft = avgDaily > 0 ? Math.round((stock / avgDaily) * 10) / 10 : null;
        // Target 21 days of cover + safety buffer
        const targetCover = avgDaily > 0 ? Math.ceil(avgDaily * 21) + limit : limit * 2;
        const suggestedReorderQty = stock <= limit || (daysLeft !== null && daysLeft <= 14) ? Math.max(0, targetCover - stock) : 0;

        let risk: 'out' | 'critical' | 'low' | 'healthy' | 'slow_mover' = 'healthy';
        if (stock === 0) risk = 'out';
        else if ((daysLeft !== null && daysLeft <= 7) || stock <= Math.max(1, Math.floor(limit / 2))) risk = 'critical';
        else if ((daysLeft !== null && daysLeft <= 14) || stock <= limit) risk = 'low';
        else if (sold30d === 0 && stock >= limit * 3) risk = 'slow_mover';

        forecasts.push({
          productId: String(p.id),
          variantId: vid,
          productName: String(p.name ?? p.id),
          department: dept,
          category: String(p.category ?? ''),
          color: String(v.color ?? ''),
          size: String(v.size ?? ''),
          currentStock: stock,
          lowStockLimit: limit,
          sold30d,
          avgDailyVelocity: avgDaily,
          daysOfStockLeft: daysLeft,
          suggestedReorderQty,
          risk,
          unitPrice: Number(p.price ?? 0),
        });
      }
    }

    const severityOrder = { out: 0, critical: 1, low: 2, slow_mover: 3, healthy: 4 };
    forecasts.sort(
      (a, b) =>
        severityOrder[a.risk] - severityOrder[b.risk] ||
        (a.daysOfStockLeft ?? 9999) - (b.daysOfStockLeft ?? 9999) ||
        a.currentStock - b.currentStock,
    );

    res.json({
      lookbackDays,
      counts: {
        totalVariants: forecasts.length,
        outOfStock: forecasts.filter((f) => f.risk === 'out').length,
        critical: forecasts.filter((f) => f.risk === 'critical').length,
        low: forecasts.filter((f) => f.risk === 'low').length,
        slowMovers: forecasts.filter((f) => f.risk === 'slow_mover').length,
        healthy: forecasts.filter((f) => f.risk === 'healthy').length,
      },
      forecasts: forecasts.slice(0, 120),
    });
  });

  // Inter-Branch Stock Transfers
  app.get('/api/admin/transfers', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Staff or Owner access required.' });
      return;
    }
    if (acc.role === 'merchant' && !requireStaffPermission(acc, 'adjust_stock')) {
      res.status(403).json({ error: 'Stock permission required.' });
      return;
    }
    const transfers = db.listStockTransfers(150).filter((t) => {
      if (acc.role === 'owner' || acc.assignedBranch === 'All') return true;
      return t.fromBranch === acc.assignedBranch || t.toBranch === acc.assignedBranch;
    });
    res.json({ transfers });
  });

  app.post('/api/admin/transfers', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Staff or Owner access required.' });
      return;
    }
    if (acc.role === 'merchant' && !requireStaffPermission(acc, 'adjust_stock')) {
      res.status(403).json({ error: 'Stock permission required to create transfers.' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const productId = String(body.productId ?? '').trim();
    const variantId = String(body.variantId ?? '').trim();
    const fromBranch = String(body.fromBranch ?? '').trim() as BranchDepartment;
    const toBranch = String(body.toBranch ?? '').trim() as BranchDepartment;
    const quantity = Math.floor(Number(body.quantity) || 0);
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 240) : undefined;

    if (!VALID_BRANCH_DEPTS.has(fromBranch) || !VALID_BRANCH_DEPTS.has(toBranch) || fromBranch === toBranch) {
      res.status(400).json({ error: 'Choose two different valid branches (Women, Men, Kids).' });
      return;
    }
    if (acc.role === 'merchant' && acc.assignedBranch !== 'All') {
      if (fromBranch !== acc.assignedBranch && toBranch !== acc.assignedBranch) {
        res.status(403).json({ error: `Branch access denied. Transfer must involve your assigned branch (${acc.assignedBranch}).` });
        return;
      }
    }
    if (quantity < 1 || quantity > 500) {
      res.status(400).json({ error: 'Transfer quantity must be between 1 and 500.' });
      return;
    }
    const catalog = getCatalogForServer();
    const prod = catalog.find((p) => String(p.id) === productId);
    const variants = Array.isArray(prod?.variants) ? (prod.variants as Array<Record<string, unknown>>) : [];
    const variant = variants.find((v) => String(v.id) === variantId);
    if (!prod || !variant) {
      res.status(404).json({ error: 'Product variant not found.' });
      return;
    }
    if (Number(variant.stock ?? 0) < quantity) {
      res.status(409).json({ error: `Only ${Number(variant.stock ?? 0)} units currently available to transfer.` });
      return;
    }

    const created = db.createStockTransfer({
      productId,
      variantId,
      productName: String(prod.name ?? productId),
      variantLabel: `${String(variant.color ?? '')} / ${String(variant.size ?? '')}`.trim(),
      fromBranch,
      toBranch,
      quantity,
      status: 'pending',
      note,
      requestedBy: acc.name,
    });
    db.addWorkspaceAudit({
      actorId: acc.id,
      actorName: acc.name,
      actorRole: acc.role,
      department: acc.department ?? 'Inventory',
      action: `Requested transfer ${created.id}: ${quantity}× ${created.productName} (${fromBranch} → ${toBranch})`,
      targetId: created.id,
    });
    res.status(201).json({ transfer: created });
  });

  app.patch('/api/admin/transfers/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Staff or Owner access required.' });
      return;
    }
    if (acc.role === 'merchant' && !requireStaffPermission(acc, 'adjust_stock')) {
      res.status(403).json({ error: 'Stock permission required.' });
      return;
    }
    const nextStatus = String(req.body?.status ?? '').trim() as StockTransferStatus;
    if (!['in_transit', 'completed', 'cancelled'].includes(nextStatus)) {
      res.status(400).json({ error: 'Status must be in_transit, completed, or cancelled.' });
      return;
    }

    const tx = db.runInTransaction(() => {
      const existing = db.getStockTransferById(String(req.params.id ?? '').trim());
      if (!existing) return { ok: false as const, status: 404, error: 'Stock transfer not found.' };
      if (existing.status === 'completed' || existing.status === 'cancelled') {
        return { ok: false as const, status: 409, error: `Transfer is already ${existing.status}.` };
      }
      if (acc.role === 'merchant' && acc.assignedBranch !== 'All') {
        if (existing.fromBranch !== acc.assignedBranch && existing.toBranch !== acc.assignedBranch) {
          return { ok: false as const, status: 403, error: `Branch access denied. Transfer is not for branch ${acc.assignedBranch}.` };
        }
      }

      if (nextStatus === 'completed') {
        const catalog = getCatalogForServer();
        const prodIdx = catalog.findIndex((p) => String(p.id) === existing.productId);
        if (prodIdx < 0) {
          return { ok: false as const, status: 404, error: 'Linked product no longer exists.' };
        }
        const prod = { ...catalog[prodIdx] };
        const variants = Array.isArray(prod.variants) ? (prod.variants as Array<Record<string, unknown>>) : [];
        const variant = variants.find((v) => String(v.id) === existing.variantId);
        if (!variant) {
          return { ok: false as const, status: 404, error: 'Linked variant no longer exists.' };
        }
        const totalStock = Math.max(0, Number(variant.stock ?? 0));
        if (totalStock < existing.quantity) {
          return { ok: false as const, status: 409, error: `Insufficient stock (${totalStock}) to complete transfer.` };
        }
        const prevBranchStock: Record<string, number> =
          prod.branchStock && typeof prod.branchStock === 'object'
            ? { ...(prod.branchStock as Record<string, number>) }
            : { [existing.fromBranch]: variants.reduce((s, v) => s + Math.max(0, Number(v.stock ?? 0)), 0) };
        const fromAvail = Math.max(0, Number(prevBranchStock[existing.fromBranch] ?? totalStock));
        prevBranchStock[existing.fromBranch] = Math.max(0, fromAvail - existing.quantity);
        prevBranchStock[existing.toBranch] = Math.max(0, Number(prevBranchStock[existing.toBranch] ?? 0)) + existing.quantity;
        prod.branchStock = prevBranchStock;

        const nextCatalog = catalog.map((item, idx) => (idx === prodIdx ? prod : item));
        db.saveProducts(nextCatalog);

        db.addStockMovement({
          productId: existing.productId,
          variantId: existing.variantId,
          kind: 'restock',
          quantity: 0,
          previousStock: totalStock,
          newStock: totalStock,
          reason: `Inter-branch transfer ${existing.id}: ${existing.quantity} unit(s) ${existing.fromBranch} → ${existing.toBranch}`,
          staffLabel: acc.name,
        });
      }

      const updated = db.updateStockTransferStatus(
        existing.id,
        nextStatus,
        nextStatus === 'completed' ? acc.name : undefined,
      );
      db.addWorkspaceAudit({
        actorId: acc.id,
        actorName: acc.name,
        actorRole: acc.role,
        department: acc.department ?? 'Inventory',
        action: `Updated transfer ${existing.id} status to ${nextStatus}`,
        targetId: existing.id,
      });
      return { ok: true as const, transfer: updated! };
    });

    if (!tx.ok) {
      res.status(tx.status).json({ error: tx.error });
      return;
    }
    res.json({ transfer: tx.transfer });
  });

  // Suppliers
  app.get('/api/admin/suppliers', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Staff or Owner access required.' });
      return;
    }
    if (acc.role === 'merchant' && !requireStaffPermission(acc, 'adjust_stock')) {
      res.status(403).json({ error: 'Stock permission required.' });
      return;
    }
    res.json({ suppliers: db.listSuppliers() });
  });

  app.post('/api/admin/suppliers', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Staff or Owner access required.' });
      return;
    }
    if (acc.role === 'merchant' && !requireStaffPermission(acc, 'adjust_stock')) {
      res.status(403).json({ error: 'Stock permission required.' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
    if (name.length < 2) {
      res.status(400).json({ error: 'Supplier name is required (min 2 characters).' });
      return;
    }
    const supplier = db.createSupplier({
      name,
      contactName: typeof body.contactName === 'string' ? body.contactName.trim().slice(0, 80) : undefined,
      phone: typeof body.phone === 'string' ? body.phone.trim().slice(0, 32) : undefined,
      email: typeof body.email === 'string' ? body.email.trim().slice(0, 120) : undefined,
      city: typeof body.city === 'string' ? body.city.trim().slice(0, 80) : undefined,
      leadTimeDays: Number(body.leadTimeDays ?? 7),
      notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) : undefined,
    });
    res.status(201).json({ supplier });
  });

  app.patch('/api/admin/suppliers/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Staff or Owner access required.' });
      return;
    }
    if (acc.role === 'merchant' && !requireStaffPermission(acc, 'adjust_stock')) {
      res.status(403).json({ error: 'Stock permission required.' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const updated = db.updateSupplier(String(req.params.id ?? '').trim(), {
      name: typeof body.name === 'string' ? body.name.trim().slice(0, 100) : undefined,
      contactName: typeof body.contactName === 'string' ? body.contactName.trim().slice(0, 80) : undefined,
      phone: typeof body.phone === 'string' ? body.phone.trim().slice(0, 32) : undefined,
      email: typeof body.email === 'string' ? body.email.trim().slice(0, 120) : undefined,
      city: typeof body.city === 'string' ? body.city.trim().slice(0, 80) : undefined,
      leadTimeDays: body.leadTimeDays !== undefined ? Number(body.leadTimeDays) : undefined,
      notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) : undefined,
      active: typeof body.active === 'boolean' ? body.active : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Supplier not found.' });
      return;
    }
    res.json({ supplier: updated });
  });

  // Purchase Orders (with atomic variant restock on receive!)
  app.get('/api/admin/purchase-orders', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Staff or Owner access required.' });
      return;
    }
    if (acc.role === 'merchant' && !requireStaffPermission(acc, 'adjust_stock')) {
      res.status(403).json({ error: 'Stock permission required.' });
      return;
    }
    const orders = db.listPurchaseOrders(150).filter((po) => {
      if (acc.role === 'owner' || acc.assignedBranch === 'All') return true;
      return po.branch === acc.assignedBranch;
    });
    res.json({ purchaseOrders: orders });
  });

  app.post('/api/admin/purchase-orders', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Staff or Owner access required.' });
      return;
    }
    if (acc.role === 'merchant' && !requireStaffPermission(acc, 'adjust_stock')) {
      res.status(403).json({ error: 'Stock permission required.' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const supplierId = String(body.supplierId ?? '').trim();
    const supplier = db.getSupplierById(supplierId);
    if (!supplier) {
      res.status(404).json({ error: 'Supplier not found.' });
      return;
    }
    const branch = String(body.branch ?? 'Women').trim() as BranchDepartment;
    if (!VALID_BRANCH_DEPTS.has(branch)) {
      res.status(400).json({ error: 'Valid branch (Women, Men, Kids) is required.' });
      return;
    }
    if (acc.role === 'merchant' && acc.assignedBranch !== 'All' && branch !== acc.assignedBranch) {
      res.status(403).json({ error: `Branch access denied. Cannot create purchase order for branch ${branch}.` });
      return;
    }
    const rawItems = Array.isArray(body.items) ? (body.items as Array<Record<string, unknown>>) : [];
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'At least one purchase order line item is required.' });
      return;
    }

    const catalog = getCatalogForServer();
    const items: PurchaseOrderItem[] = [];
    let totalCostEtb = 0;

    for (const raw of rawItems.slice(0, 50)) {
      const pid = String(raw.productId ?? '').trim();
      const vid = String(raw.variantId ?? '').trim();
      const qty = Math.floor(Number(raw.quantity) || 0);
      const unitCostEtb = Math.max(0, Math.round(Number(raw.unitCostEtb) || 0));
      if (!pid || !vid || qty < 1 || qty > 5000) continue;
      const prod = catalog.find((p) => String(p.id) === pid);
      const variants = Array.isArray(prod?.variants) ? (prod.variants as Array<Record<string, unknown>>) : [];
      const variant = variants.find((v) => String(v.id) === vid);
      if (!prod || !variant) continue;
      items.push({
        productId: pid,
        variantId: vid,
        productName: String(prod.name ?? pid),
        variantLabel: `${String(variant.color ?? '')} / ${String(variant.size ?? '')}`.trim(),
        quantity: qty,
        unitCostEtb,
      });
      totalCostEtb += qty * unitCostEtb;
    }

    if (items.length === 0) {
      res.status(400).json({ error: 'No valid product variants found in purchase order items.' });
      return;
    }

    const status: PurchaseOrderStatus = body.status === 'draft' ? 'draft' : 'ordered';
    const po = db.createPurchaseOrder({
      supplierId: supplier.id,
      supplierName: supplier.name,
      branch,
      status,
      items,
      totalCostEtb,
      expectedAt: typeof body.expectedAt === 'string' && body.expectedAt.trim() ? body.expectedAt.trim().slice(0, 32) : undefined,
      note: typeof body.note === 'string' ? body.note.trim().slice(0, 260) : undefined,
      createdBy: acc.name,
    });
    db.addWorkspaceAudit({
      actorId: acc.id,
      actorName: acc.name,
      actorRole: acc.role,
      department: acc.department ?? 'Inventory',
      action: `Created Purchase Order ${po.id} (${supplier.name}, ETB ${po.totalCostEtb.toLocaleString('en-US')})`,
      targetId: po.id,
    });
    res.status(201).json({ purchaseOrder: po });
  });

  app.patch('/api/admin/purchase-orders/:id', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Staff or Owner access required.' });
      return;
    }
    if (acc.role === 'merchant' && !requireStaffPermission(acc, 'adjust_stock')) {
      res.status(403).json({ error: 'Stock permission required.' });
      return;
    }
    const nextStatus = String(req.body?.status ?? '').trim() as PurchaseOrderStatus;
    if (!['ordered', 'received', 'cancelled'].includes(nextStatus)) {
      res.status(400).json({ error: 'Status must be ordered, received, or cancelled.' });
      return;
    }

    const tx = db.runInTransaction(() => {
      const po = db.getPurchaseOrderById(String(req.params.id ?? '').trim());
      if (!po) return { ok: false as const, status: 404, error: 'Purchase order not found.' };
      if (po.status === 'received' || po.status === 'cancelled') {
        return { ok: false as const, status: 409, error: `Purchase order is already ${po.status}.` };
      }
      if (acc.role === 'merchant' && acc.assignedBranch !== 'All' && po.branch !== acc.assignedBranch) {
        return { ok: false as const, status: 403, error: `Branch access denied. Purchase order is for branch ${po.branch}.` };
      }

      if (nextStatus === 'received') {
        const catalog = getCatalogForServer();
        const updatedCatalog = catalog.map((prod) => {
          const matching = po.items.filter((i) => i.productId === String(prod.id));
          if (matching.length === 0) return prod;
          const variants = Array.isArray(prod.variants) ? (prod.variants as Array<Record<string, unknown>>) : [];
          let addedForProd = 0;
          const nextVariants = variants.map((v) => {
            const line = matching.find((m) => m.variantId === String(v.id));
            if (!line) return v;
            const prev = Math.max(0, Number(v.stock ?? 0));
            const next = prev + line.quantity;
            addedForProd += line.quantity;
            db.addStockMovement({
              productId: String(prod.id),
              variantId: String(v.id),
              kind: 'restock',
              quantity: line.quantity,
              previousStock: prev,
              newStock: next,
              reason: `PO ${po.id} received from ${po.supplierName}`,
              staffLabel: acc.name,
            });
            return { ...v, stock: next };
          });
          const latestCost = matching[0]?.unitCostEtb;
          const nextBranchStock: Record<string, number> | undefined =
            prod.branchStock && typeof prod.branchStock === 'object'
              ? {
                  ...(prod.branchStock as Record<string, number>),
                  [po.branch]: Math.max(0, Number((prod.branchStock as Record<string, number>)[po.branch] ?? 0)) + addedForProd,
                }
              : undefined;
          return {
            ...prod,
            ...(latestCost && latestCost > 0 ? { costPrice: latestCost } : {}),
            ...(nextBranchStock ? { branchStock: nextBranchStock } : {}),
            variants: nextVariants,
          };
        });
        db.saveProducts(updatedCatalog);
      }

      const updated = db.updatePurchaseOrderStatus(po.id, nextStatus, nextStatus === 'received' ? acc.name : undefined);
      db.addWorkspaceAudit({
        actorId: acc.id,
        actorName: acc.name,
        actorRole: acc.role,
        department: acc.department ?? 'Inventory',
        action: `Marked Purchase Order ${po.id} as ${nextStatus}`,
        targetId: po.id,
      });
      return { ok: true as const, purchaseOrder: updated! };
    });

    if (!tx.ok) {
      res.status(tx.status).json({ error: tx.error });
      return;
    }
    res.json({ purchaseOrder: tx.purchaseOrder, products: db.getProducts() });
  });

  // =========================================================================
  // 7. MARKETING AUTOMATION (Segmentation, Abandoned Carts, Campaigns)
  // =========================================================================

  const computeSegments = () => {
    const customers = db.getAllAccounts().filter((a) => a.role === 'customer' && a.active);
    const orders = db.getOrders(2000).filter((o) => o.status !== 'cancelled');
    const loyaltyMap = db.listAllAccountLoyaltyBalances();
    const wishlistSet = new Set(db.getWishlistUserIds());

    const nowMs = Date.now();
    const days30 = 30 * 24 * 60 * 60 * 1000;
    const days14 = 14 * 24 * 60 * 60 * 1000;

    const ordersByUser = new Map<string, { count: number; lastMs: number; totalSpent: number }>();
    for (const o of orders) {
      if (!o.userId) continue;
      const ms = Date.parse(o.createdAt) || 0;
      const cur = ordersByUser.get(o.userId) ?? { count: 0, lastMs: 0, totalSpent: 0 };
      cur.count += 1;
      cur.lastMs = Math.max(cur.lastMs, ms);
      cur.totalSpent += Math.max(0, Number(o.total ?? 0));
      ordersByUser.set(o.userId, cur);
    }

    const buckets: Record<CustomerSegmentId, string[]> = {
      all_customers: [],
      vip_gold_plus: [],
      repeat_buyers: [],
      new_customers: [],
      at_risk_30d: [],
      wishlist_active: [],
    };

    for (const c of customers) {
      buckets.all_customers.push(c.id);
      const loy = loyaltyMap.get(c.id);
      const stats = ordersByUser.get(c.id);
      const createdMs = Date.parse(c.createdAt) || 0;
      if ((loy?.lifetimePoints ?? 0) >= 1500 || (stats?.totalSpent ?? 0) >= 15_000) {
        buckets.vip_gold_plus.push(c.id);
      }
      if ((stats?.count ?? 0) >= 2) {
        buckets.repeat_buyers.push(c.id);
      }
      if (nowMs - createdMs <= days14) {
        buckets.new_customers.push(c.id);
      }
      if (stats && stats.count >= 1 && nowMs - stats.lastMs > days30) {
        buckets.at_risk_30d.push(c.id);
      }
      if (wishlistSet.has(c.id)) {
        buckets.wishlist_active.push(c.id);
      }
    }
    return { customers, ordersByUser, buckets };
  };

  app.get('/api/admin/marketing/overview', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Staff or Owner access required.' });
      return;
    }
    if (acc.role === 'merchant' && !requireAnyStaffPermission(acc, ['manage_promos', 'manage_orders'])) {
      res.status(403).json({ error: 'Promo or order permission required.' });
      return;
    }

    const { customers, ordersByUser, buckets } = computeSegments();
    const customerById = new Map(customers.map((c) => [c.id, c]));
    const catalog = getCatalogForServer();
    const prodById = new Map(catalog.map((p) => [String(p.id), p]));

    const abandonedCarts = db
      .listAllCustomerCarts(150)
      .filter((cart) => {
        const cust = customerById.get(cart.userId);
        if (!cust) return false;
        const lastOrderMs = ordersByUser.get(cart.userId)?.lastMs ?? 0;
        const cartMs = Date.parse(cart.updatedAt) || 0;
        return cartMs >= lastOrderMs; // Cart updated after last order
      })
      .map((cart) => {
        const cust = customerById.get(cart.userId)!;
        return {
          userId: cart.userId,
          customerName: cust.name,
          customerContact: cust.phone || cust.email || cust.identifier,
          itemCount: cart.items.reduce((s, i) => s + i.quantity, 0),
          subtotalEtb: cart.subtotalEtb,
          updatedAt: cart.updatedAt,
          reminderSentAt: cart.reminderSentAt,
          previewItems: cart.items.slice(0, 3).map((i) => ({
            productId: i.productId,
            productName: String(prodById.get(i.productId)?.name ?? i.productId),
            quantity: i.quantity,
            size: i.size,
            color: i.color,
          })),
        };
      });

    const analytics = computeAnalyticsOverview('All');

    res.json({
      segments: [
        { id: 'all_customers', label: 'All Customers', labelAm: 'ሁሉም ደንበኞች', count: buckets.all_customers.length },
        { id: 'vip_gold_plus', label: 'VIP & Gold+', labelAm: 'VIP እና ጎልድ+', count: buckets.vip_gold_plus.length },
        { id: 'repeat_buyers', label: 'Repeat Buyers (2+)', labelAm: 'ተደጋጋሚ ገዢዎች', count: buckets.repeat_buyers.length },
        { id: 'new_customers', label: 'New (14 days)', labelAm: 'አዲስ ደንበኞች', count: buckets.new_customers.length },
        { id: 'at_risk_30d', label: 'Win-Back (30d+ idle)', labelAm: 'የቆዩ ደንበኞች (30+ ቀን)', count: buckets.at_risk_30d.length },
        { id: 'wishlist_active', label: 'Wishlist Savers', labelAm: 'ምኞት ዝርዝር ያላቸው', count: buckets.wishlist_active.length },
      ],
      abandonedCarts,
      campaigns: db.listMarketingCampaigns(50),
      couponPerformance: analytics.couponPerformance,
    });
  });

  app.post('/api/admin/marketing/campaigns', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Staff or Owner access required.' });
      return;
    }
    if (acc.role === 'merchant' && !requireStaffPermission(acc, 'manage_promos')) {
      res.status(403).json({ error: 'Promo management permission required to send campaigns.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`mkt-campaign:${ip}:${acc.id}`, 15, 30 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many campaigns sent recently. Please wait.' });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 100) : '';
    const titleAm = typeof body.titleAm === 'string' && body.titleAm.trim() ? body.titleAm.trim().slice(0, 100) : title;
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 320) : '';
    const messageAm = typeof body.messageAm === 'string' && body.messageAm.trim() ? body.messageAm.trim().slice(0, 320) : message;
    const segment = String(body.segment ?? 'all_customers').trim() as CustomerSegmentId;
    const rawBranch = String(body.branch ?? 'All').trim();
    const branch: Department = VALID_BRANCH_DEPTS.has(rawBranch as BranchDepartment)
      ? (rawBranch as BranchDepartment)
      : 'All';
    const promoCode =
      typeof body.promoCode === 'string' && body.promoCode.trim()
        ? body.promoCode.trim().toUpperCase().slice(0, 32)
        : undefined;

    if (title.length < 3 || message.length < 5) {
      res.status(400).json({ error: 'Campaign title (3+ chars) and message (5+ chars) are required.' });
      return;
    }
    if (!VALID_SEGMENTS.has(segment)) {
      res.status(400).json({ error: 'Invalid customer segment.' });
      return;
    }

    const { buckets } = computeSegments();
    const recipientIds = buckets[segment] ?? [];
    const promoNoteEn = promoCode ? ` Use code: ${promoCode}.` : '';
    const promoNoteAm = promoCode ? ` ኮድ ይጠቀሙ፦ ${promoCode}።` : '';

    const campaign = db.runInTransaction(() => {
      for (const uid of recipientIds) {
        db.createNotification({
          userId: uid,
          title,
          titleAm,
          body: `${message}${promoNoteEn}`,
          bodyAm: `${messageAm}${promoNoteAm}`,
          kind: 'system',
          department: branch,
          targetRole: 'customer',
        });
      }
      const created = db.createMarketingCampaign({
        title,
        titleAm,
        message,
        messageAm,
        segment,
        branch,
        promoCode,
        recipientsCount: recipientIds.length,
        createdBy: acc.name,
      });
      db.addWorkspaceAudit({
        actorId: acc.id,
        actorName: acc.name,
        actorRole: acc.role,
        department: acc.department ?? 'Marketing',
        action: `Sent campaign "${title}" to ${recipientIds.length} customer(s) (${segment})`,
        targetId: created.id,
      });
      return created;
    });

    res.status(201).json({ campaign });
  });

  app.post('/api/admin/marketing/abandoned-carts/:userId/recover', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Staff or Owner access required.' });
      return;
    }
    if (acc.role === 'merchant' && !requireStaffPermission(acc, 'manage_promos')) {
      res.status(403).json({ error: 'Promo management permission required.' });
      return;
    }
    const targetUserId = String(req.params.userId ?? '').trim();
    const cart = db.getCustomerCart(targetUserId);
    if (cart.items.length === 0) {
      res.status(404).json({ error: 'No active saved cart found for this customer.' });
      return;
    }
    const includeVoucher = req.body?.includeVoucher === true;
    const discountPercent = Math.max(5, Math.min(25, Math.floor(Number(req.body?.discountPercent) || 10)));

    const result = db.runInTransaction(() => {
      let generatedCode: string | undefined;
      if (includeVoucher) {
        generatedCode = `BACK-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        const existing = db.getPromos();
        db.savePromos([
          {
            code: generatedCode,
            type: 'percent',
            value: discountPercent,
            minSubtotal: Math.min(cart.subtotalEtb, 1000),
            expiresAt,
            maxUses: 1,
            perCustomerLimit: 1,
            assignedUserId: targetUserId,
            source: 'recovery',
            label: `Cart Recovery: ${discountPercent}% off`,
            labelAm: `የቦርሳ ማስታወሻ፦ ${discountPercent}% ቅናሽ`,
            active: true,
          },
          ...existing,
        ]);
      }

      db.createNotification({
        userId: targetUserId,
        title: generatedCode
          ? `Your bag is waiting — save ${discountPercent}% with ${generatedCode}`
          : 'Your Belika shopping bag is still waiting',
        titleAm: generatedCode
          ? `ቦርሳዎ እየጠበቀዎት ነው — በ${generatedCode} ${discountPercent}% ይቆጥቡ`
          : 'የቤሊካ መግዣ ቦርሳዎ አሁንም ተቀምጧል',
        body: generatedCode
          ? `Complete your ETB ${cart.subtotalEtb.toLocaleString('en-US')} bag before sizes sell out. Personal 7-day code: ${generatedCode}.`
          : `You left ${cart.items.reduce((s, i) => s + i.quantity, 0)} item(s) worth ETB ${cart.subtotalEtb.toLocaleString('en-US')} in your saved bag.`,
        bodyAm: generatedCode
          ? `መጠኖች ከማለቃቸው በፊት ETB ${cart.subtotalEtb.toLocaleString('en-US')} ትዕዛዝዎን ያጠናቅቁ። ልዩ ኮድ፦ ${generatedCode}።`
          : `ETB ${cart.subtotalEtb.toLocaleString('en-US')} ዋጋ ያላቸው ዕቃዎች በቦርሳዎ ውስጥ ተቀምጠዋል።`,
        kind: 'system',
        targetRole: 'customer',
      });
      const sentAt = db.markCartRecoverySent(targetUserId);
      db.addWorkspaceAudit({
        actorId: acc.id,
        actorName: acc.name,
        actorRole: acc.role,
        department: acc.department ?? 'Marketing',
        action: `Sent abandoned-cart recovery reminder to user ${targetUserId}${generatedCode ? ` (code ${generatedCode})` : ''}`,
        targetId: targetUserId,
      });
      return { sentAt, voucherCode: generatedCode };
    });

    res.json({ ok: true, ...result });
  });

  // =========================================================================
  // 8. MULTI-BRANCH SALES TARGETS & STOREFRONT CONFIGURATION
  // =========================================================================

  app.get('/api/admin/branch-targets', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'owner' && acc.role !== 'merchant')) {
      res.status(403).json({ error: 'Staff or Owner access required.' });
      return;
    }
    const branches = db.getBranches();
    const out: Record<string, { monthlyTargetEtb: number; tagline: string; taglineAm: string; featuredCategory: string }> = {};
    for (const b of ['Women', 'Men', 'Kids'] as BranchDepartment[]) {
      const cfg = (branches[b] ?? DEFAULT_SERVER_BRANCHES[b] ?? {}) as Record<string, unknown>;
      out[b] = {
        monthlyTargetEtb: Math.max(0, Number(cfg.monthlyTargetEtb ?? 250_000) || 250_000),
        tagline: typeof cfg.tagline === 'string' ? cfg.tagline : '',
        taglineAm: typeof cfg.taglineAm === 'string' ? cfg.taglineAm : '',
        featuredCategory: typeof cfg.featuredCategory === 'string' ? cfg.featuredCategory : '',
      };
    }
    res.json({ targets: out });
  });

  app.put('/api/admin/branch-targets', (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || acc.role !== 'owner') {
      res.status(403).json({ error: 'Only the Store Owner can update branch sales targets.' });
      return;
    }
    const incoming = req.body?.targets;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: 'targets object is required.' });
      return;
    }
    const branches = db.getBranches();
    const updated = { ...branches };
    for (const b of ['Women', 'Men', 'Kids'] as BranchDepartment[]) {
      const patch = (incoming as Record<string, Record<string, unknown>>)[b];
      if (!patch || typeof patch !== 'object') continue;
      const prev = (updated[b] ?? DEFAULT_SERVER_BRANCHES[b] ?? { department: b }) as Record<string, unknown>;
      const target = Number(patch.monthlyTargetEtb);
      updated[b] = {
        ...prev,
        ...(Number.isFinite(target) && target >= 0 && target <= 100_000_000
          ? { monthlyTargetEtb: Math.round(target) }
          : {}),
        ...(typeof patch.tagline === 'string' ? { tagline: patch.tagline.trim().slice(0, 120) } : {}),
        ...(typeof patch.taglineAm === 'string' ? { taglineAm: patch.taglineAm.trim().slice(0, 120) } : {}),
        ...(typeof patch.featuredCategory === 'string'
          ? { featuredCategory: patch.featuredCategory.trim().slice(0, 80) }
          : {}),
      };
    }
    db.saveBranches(updated);
    db.addWorkspaceAudit({
      actorId: acc.id,
      actorName: acc.name,
      actorRole: acc.role,
      department: 'Operations',
      action: 'Updated multi-branch monthly sales targets & storefront config',
    });
    res.json({ ok: true, branches: updated });
  });
}
