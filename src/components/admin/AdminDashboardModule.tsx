import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CreditCard,
  Download,
  Eye,
  FolderClosed,
  FolderOpen,
  FolderPlus,
  Layers,
  MessageSquare,
  Package,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Truck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  AppNotification,
  AuthUser,
  BranchDepartment,
  BranchInfo,
  colorSwatchHex,
  Department,
  formatPaymentMethodLabel,
  getProductThumbnail,
  Language,
  OrderStatus,
  PaymentMethod,
  Product,
  PromoCode,
  ShopSale,
  StockMovement,
  StoreCategory,
  StoreOrder,
  SupportMessage,
} from '../../data/belikaCatalog';
import { DEFAULT_LOW_STOCK_LIMIT } from '../../../shared/belikaDomain';
import { PaymentLogoBadge } from '../PaymentLogoBadge';
import { AdminProductPreviewModal } from './AdminProductPreviewModal';

export type AdminModuleTab =
  | 'dashboard'
  | 'workspace'
  | 'orders'
  | 'inventory'
  | 'staff'
  | 'store'
  | 'audit'
  | 'profile';

export interface AdminDashboardModuleProps {
  language: Language;
  currentUser: AuthUser;
  products: Product[];
  orders: StoreOrder[];
  shopSales: ShopSale[];
  supportMessages: SupportMessage[];
  categories: StoreCategory[];
  promos: PromoCode[];
  branches?: Record<BranchDepartment, BranchInfo>;
  activeBranchFilter?: Department;
  onChangeBranchFilter?: (dep: Department) => void;
  registeredCustomers: AuthUser[];
  registeredCustomersTotal?: number;
  notifications: AppNotification[];
  movements: StockMovement[];
  waitlistPendingCount: number;
  exportingCsvType: 'sales' | 'inventory' | null;
  onNavigateTab: (
    tab: AdminModuleTab,
    options?: {
      ordersSubTab?: 'orders' | 'messages' | 'customers' | 'waitlist';
      inventorySubTab?: 'upload' | 'stocks' | 'pos';
      storeSubTab?: 'location' | 'payments' | 'social' | 'hero' | 'promos' | 'system';
      approvalFilter?: 'all' | 'pending_approval' | 'rejected';
      lowStockOnly?: boolean;
      focusedOrderId?: string;
      focusUpload?: boolean;
    },
  ) => void;
  onInspectProduct?: (productId: string) => void;
  onApproveProduct?: (
    productId: string,
    decision: 'approved' | 'rejected',
    note?: string,
  ) => Promise<{ ok: boolean; message?: string }>;
  onVerifyOrderPayment?: (
    orderId: string,
    decision: 'verified' | 'rejected',
  ) => Promise<{ ok: boolean; message?: string }>;
  onUpdateOrderStatus: (
    orderId: string,
    nextStatus: OrderStatus,
    meta?: { riderName?: string; riderPhone?: string; reason?: string },
  ) => Promise<{ ok: boolean; message?: string }> | { ok: boolean; message?: string };
  onReplySupport: (
    id: string,
    reply: string,
    status: 'open' | 'resolved',
  ) => Promise<{ ok: boolean; error?: string }>;
  onAdjustStock: (
    productId: string,
    variantId: string,
    difference: number,
    kind: StockMovement['kind'],
  ) => { ok: boolean; message?: string };
  onMarkNotificationsRead?: (id?: string) => void;
  onDownloadCsvReport: (reportType: 'sales' | 'inventory') => Promise<void>;
  openNotificationsSignal?: number;
  onToast: (type: 'info' | 'error', text: string) => void;
}

type ActionQueueFilter = 'all' | 'approvals' | 'payments' | 'disputes' | 'stock';
type HubDateRange = 'today' | '7d' | '30d';

export function AdminDashboardModule({
  language,
  currentUser,
  products,
  orders,
  shopSales,
  supportMessages,
  categories,
  promos,
  branches,
  activeBranchFilter = 'All',
  onChangeBranchFilter,
  registeredCustomers,
  registeredCustomersTotal,
  notifications,
  movements,
  waitlistPendingCount,
  exportingCsvType,
  onNavigateTab,
  onInspectProduct,
  onApproveProduct,
  onVerifyOrderPayment,
  onUpdateOrderStatus,
  onReplySupport,
  onAdjustStock,
  onMarkNotificationsRead,
  onDownloadCsvReport,
  openNotificationsSignal,
  onToast,
}: AdminDashboardModuleProps) {
  const isOwner = currentUser.role === 'owner';
  const isBranchScoped =
    !isOwner &&
    (currentUser.assignedBranch === 'Men' ||
      currentUser.assignedBranch === 'Women' ||
      currentUser.assignedBranch === 'Kids');
  const lockedBranch: Exclude<Department, 'All'> | null = isBranchScoped
    ? (currentUser.assignedBranch as Exclude<Department, 'All'>)
    : null;
  const scopedBranch: Exclude<Department, 'All'> | null =
    lockedBranch ?? (activeBranchFilter !== 'All' ? activeBranchFilter : null);

  const [queueFilter, setQueueFilter] = useState<ActionQueueFilter>('all');
  const [busyRestockKey, setBusyRestockKey] = useState<string | null>(null);
  const [hubDateRange, setHubDateRange] = useState<HubDateRange>('30d');
  const [fulfillmentOpen, setFulfillmentOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(true);
  const [quickToolsOpen, setQuickToolsOpen] = useState(false);
  const [showNotificationsSheet, setShowNotificationsSheet] = useState(false);
  const [showQuickActionSheet, setShowQuickActionSheet] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [rejectDrafts, setRejectDrafts] = useState<Record<string, string>>({});
  const [rejectPromptProductId, setRejectPromptProductId] = useState<string | null>(null);
  const [previewProduct, setPreviewProduct] = useState<Product | null>(null);
  const [proofPreviewOrder, setProofPreviewOrder] = useState<StoreOrder | null>(null);
  const [quickReplyDrafts, setQuickReplyDrafts] = useState<Record<string, string>>({});
  const [replyOpenMsgId, setReplyOpenMsgId] = useState<string | null>(null);

  useEffect(() => {
    if (openNotificationsSignal && openNotificationsSignal > 0) {
      setShowNotificationsSheet(true);
    }
  }, [openNotificationsSignal]);

  const resolvePaymentLogo = (method?: string): string | undefined => {
    if (!branches || !method) return undefined;
    const branchKey: BranchDepartment = scopedBranch ?? 'Women';
    return branches[branchKey]?.paymentLogos?.[method as PaymentMethod];
  };

  const unreadNotifications = useMemo(
    () =>
      notifications.filter((n) => {
        if (n.isRead) return false;
        if (!scopedBranch) return true;
        return !n.department || n.department === 'All' || n.department === scopedBranch;
      }),
    [notifications, scopedBranch],
  );

  // Scoped datasets honoring branch isolation + Owner branch switcher
  const scopedProducts = useMemo(
    () => (scopedBranch ? products.filter((p) => p.department === scopedBranch) : products),
    [products, scopedBranch],
  );

  const scopedOrders = useMemo(() => {
    if (!scopedBranch) return orders;
    const deptIds = new Set(scopedProducts.map((p) => p.id));
    return orders.filter((o) => o.items.some((line) => deptIds.has(line.productId)));
  }, [orders, scopedBranch, scopedProducts]);

  const scopedShopSales = useMemo(
    () => (scopedBranch ? shopSales.filter((s) => s.department === scopedBranch) : shopSales),
    [shopSales, scopedBranch],
  );

  const scopedSupport = useMemo(
    () =>
      scopedBranch
        ? supportMessages.filter((m) => m.department === scopedBranch || m.department === 'All')
        : supportMessages,
    [supportMessages, scopedBranch],
  );

  const dateRangeStartMs = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    if (hubDateRange === 'today') return todayStart;
    if (hubDateRange === '7d') return todayStart - 6 * 24 * 60 * 60 * 1000;
    return todayStart - 29 * 24 * 60 * 60 * 1000;
  }, [hubDateRange]);

  const dateFilteredOrders = useMemo(
    () =>
      scopedOrders.filter((o) => {
        const ts = Date.parse(o.createdAt);
        return Number.isFinite(ts) ? ts >= dateRangeStartMs : true;
      }),
    [scopedOrders, dateRangeStartMs],
  );

  const dateFilteredShopSales = useMemo(
    () =>
      scopedShopSales.filter((s) => {
        const ts = Date.parse(s.createdAt);
        return Number.isFinite(ts) ? ts >= dateRangeStartMs : true;
      }),
    [scopedShopSales, dateRangeStartMs],
  );

  // Unfiltered pending transfers for the Action Queue so older transfers are never hidden by KPI date filter
  const allPendingVerificationOrders = useMemo(
    () =>
      scopedOrders.filter(
        (o) =>
          o.status !== 'cancelled' &&
          Boolean(o.paymentMethod) &&
          o.paymentMethod !== 'cod' &&
          o.paymentStatus !== 'merchant_verified' &&
          o.paymentStatus !== 'gateway_verified',
      ),
    [scopedOrders],
  );

  // KPI Metrics (100% grounded in SQLite state, filtered by selected date range, excluding voided POS sales)
  const metrics = useMemo(() => {
    const validOrders = dateFilteredOrders.filter((o) => o.status !== 'cancelled');
    const onlineRevenue = validOrders.reduce((sum, o) => sum + o.total, 0);
    const walkInRevenue = dateFilteredShopSales
      .filter((s) => !s.voided)
      .reduce((sum, s) => sum + s.totalAmount, 0);
    const totalRevenue = onlineRevenue + walkInRevenue;

    const requestedCount = dateFilteredOrders.filter((o) => o.status === 'requested').length;
    const confirmedCount = dateFilteredOrders.filter((o) => o.status === 'confirmed').length;
    const outForDeliveryCount = dateFilteredOrders.filter((o) => o.status === 'out-for-delivery').length;
    const completedCount = dateFilteredOrders.filter((o) => o.status === 'completed').length;
    const cancelledCount = dateFilteredOrders.filter((o) => o.status === 'cancelled').length;

    const activeOrdersCount = requestedCount + confirmedCount + outForDeliveryCount;

    const pendingVerificationOrders = validOrders.filter(
      (o) =>
        Boolean(o.paymentMethod) &&
        o.paymentMethod !== 'cod' &&
        o.paymentStatus !== 'merchant_verified' &&
        o.paymentStatus !== 'gateway_verified',
    );
    const pendingPayoutAmount = pendingVerificationOrders.reduce((sum, o) => sum + o.total, 0);

    const totalNonCancelled = validOrders.length;
    const fulfillmentRate =
      totalNonCancelled > 0 ? Math.round((completedCount / totalNonCancelled) * 100) : 0;

    // Customer conversion / repeat purchase rate grounded in registered customers & orders
    const uniqueBuyerContacts = new Set(
      validOrders.map((o) => (o.customerEmail || o.customerPhone || '').trim().toLowerCase()).filter(Boolean),
    );
    const totalCustomerCount = typeof registeredCustomersTotal === 'number' && registeredCustomersTotal > 0 ? registeredCustomersTotal : registeredCustomers.length;
    const baseAudience = Math.max(totalCustomerCount, uniqueBuyerContacts.size, 1);
    const conversionRate =
      validOrders.length > 0
        ? Math.min(100, Math.round((uniqueBuyerContacts.size / baseAudience) * 100))
        : 0;

    // Real 7-day daily revenue bars grounded in scopedOrders + scopedShopSales (for hero sparkline)
    const nowDay = new Date();
    nowDay.setHours(0, 0, 0, 0);
    const todayStart = nowDay.getTime();
    const dayBuckets = Array.from({ length: 7 }, (_, idx) => {
      const dStart = todayStart - (6 - idx) * 86400000;
      const dEnd = dStart + 86400000;
      const dayLabel = new Date(dStart).toLocaleDateString('en-US', { weekday: 'narrow' });
      const ordSum = scopedOrders
        .filter((o) => {
          if (o.status === 'cancelled') return false;
          const ts = Date.parse(o.createdAt);
          return Number.isFinite(ts) && ts >= dStart && ts < dEnd;
        })
        .reduce((sum, o) => sum + o.total, 0);
      const posSum = scopedShopSales
        .filter((s) => {
          if (s.voided) return false;
          const ts = Date.parse(s.createdAt);
          return Number.isFinite(ts) && ts >= dStart && ts < dEnd;
        })
        .reduce((sum, s) => sum + s.totalAmount, 0);
      return { dayLabel, total: ordSum + posSum };
    });
    const maxDayRev = Math.max(...dayBuckets.map((b) => b.total), 1);
    const dailyRevenueBars = dayBuckets.map((b) => ({
      ...b,
      pct: b.total > 0 ? Math.max(18, Math.round((b.total / maxDayRev) * 100)) : 10,
    }));

    return {
      totalRevenue,
      onlineRevenue,
      walkInRevenue,
      activeOrdersCount,
      requestedCount,
      confirmedCount,
      outForDeliveryCount,
      completedCount,
      cancelledCount,
      totalNonCancelled,
      pendingPayoutAmount,
      pendingVerificationOrders,
      fulfillmentRate,
      conversionRate,
      uniqueBuyerCount: uniqueBuyerContacts.size,
      dailyRevenueBars,
    };
  }, [dateFilteredOrders, dateFilteredShopSales, registeredCustomers.length, registeredCustomersTotal, scopedOrders, scopedShopSales]);

  // Action-Required Queue Items
  const pendingApprovalProducts = useMemo(
    () => scopedProducts.filter((p) => (p.approvalStatus ?? 'pending_approval') === 'pending_approval'),
    [scopedProducts],
  );

  const rejectedOrFlaggedProducts = useMemo(
    () => scopedProducts.filter((p) => p.approvalStatus === 'rejected'),
    [scopedProducts],
  );

  const lowStockItems = useMemo(() => {
    const items: Array<{
      product: Product;
      variantId: string;
      size: string;
      color: string;
      stock: number;
    }> = [];
    for (const product of scopedProducts) {
      if (product.isSample || product.status === 'draft' || product.approvalStatus === 'pending_approval') continue;
      const variants = product.variants ?? [];
      const totalProductStock = variants.reduce((sum, v) => sum + v.stock, 0);
      if (totalProductStock > DEFAULT_LOW_STOCK_LIMIT && variants.every((v) => v.stock > 0)) continue;
      for (const variant of variants) {
        if (variant.stock <= DEFAULT_LOW_STOCK_LIMIT) {
          items.push({
            product,
            variantId: variant.id,
            size: variant.size,
            color: variant.color,
            stock: variant.stock,
          });
        }
      }
    }
    return items.sort((a, b) => a.stock - b.stock);
  }, [scopedProducts]);

  const openDisputes = useMemo(
    () => scopedSupport.filter((m) => m.status === 'open'),
    [scopedSupport],
  );

  const stockConflictOrders = useMemo(
    () =>
      scopedOrders.filter(
        (o) =>
          o.status === 'requested' &&
          o.paymentStatus === 'gateway_verified' &&
          typeof o.note === 'string' &&
          o.note.includes('STOCK CONFLICT'),
      ),
    [scopedOrders],
  );

  const queueCounts = useMemo(
    () => ({
      approvals: pendingApprovalProducts.length,
      payments: allPendingVerificationOrders.length + stockConflictOrders.length,
      disputes: openDisputes.length,
      stock: lowStockItems.length + rejectedOrFlaggedProducts.length,
      all:
        pendingApprovalProducts.length +
        allPendingVerificationOrders.length +
        stockConflictOrders.length +
        openDisputes.length +
        lowStockItems.length +
        rejectedOrFlaggedProducts.length,
    }),
    [
      pendingApprovalProducts.length,
      allPendingVerificationOrders.length,
      stockConflictOrders.length,
      openDisputes.length,
      lowStockItems.length,
      rejectedOrFlaggedProducts.length,
    ],
  );

  const activePromosCount = useMemo(() => promos.filter((p) => p.active).length, [promos]);
  const publishedProductsCount = useMemo(
    () =>
      scopedProducts.filter(
        (p) => p.status !== 'draft' && (p.approvalStatus ?? 'pending_approval') === 'approved',
      ).length,
    [scopedProducts],
  );

  const handleOneTapApproveProduct = async (
    productId: string,
    decision: 'approved' | 'rejected',
    note?: string,
  ) => {
    if (!onApproveProduct) return;
    setBusyActionId(`prod-${productId}`);
    try {
      const res = await onApproveProduct(productId, decision, note);
      onToast(
        res.ok ? 'info' : 'error',
        res.message ||
          (res.ok
            ? decision === 'approved'
              ? 'Item approved and published to storefront.'
              : 'Item returned for revision.'
            : 'Could not update approval status.'),
      );
      if (res.ok && decision === 'rejected') {
        setRejectPromptProductId(null);
      }
    } finally {
      setBusyActionId(null);
    }
  };

  const handleOneTapPaymentDecision = async (
    orderId: string,
    decision: 'verified' | 'rejected',
  ) => {
    if (!onVerifyOrderPayment) return;
    setBusyActionId(`pay-${orderId}`);
    try {
      const res = await onVerifyOrderPayment(orderId, decision);
      onToast(
        res.ok ? 'info' : 'error',
        res.message ||
          (res.ok
            ? decision === 'verified'
              ? `Payment verified for order ${orderId}.`
              : `Payment marked rejected for ${orderId}.`
            : 'Failed to update payment verification.'),
      );
    } finally {
      setBusyActionId(null);
    }
  };

  const handleOneTapConfirmOrder = async (orderId: string) => {
    setBusyActionId(`ord-${orderId}`);
    try {
      const res = await Promise.resolve(onUpdateOrderStatus(orderId, 'confirmed'));
      onToast(
        res.ok ? 'info' : 'error',
        res.message || (res.ok ? `Order ${orderId} confirmed for packing.` : 'Could not confirm order.'),
      );
    } finally {
      setBusyActionId(null);
    }
  };

  const handleOneTapResolveSupport = async (msg: SupportMessage) => {
    const replyText =
      (quickReplyDrafts[msg.id] ?? '').trim() ||
      (language === 'en'
        ? 'Checked by Belika Operations team and resolved.'
        : 'በቤሊካ ቡድን ተረጋግጦ ተፈቷል።');
    setBusyActionId(`sup-${msg.id}`);
    try {
      const res = await onReplySupport(msg.id, replyText, 'resolved');
      if (res.ok) {
        onToast('info', `Inquiry from ${msg.customerName} resolved.`);
        setReplyOpenMsgId(null);
      } else {
        onToast('error', res.error || 'Could not save support reply.');
      }
    } finally {
      setBusyActionId(null);
    }
  };

  const handleOneTapQuickRestock = (productId: string, variantId: string, label: string) => {
    const key = productId + '::' + variantId;
    if (busyRestockKey === key) return;
    setBusyRestockKey(key);
    try {
      const res = onAdjustStock(productId, variantId, 5, 'restock');
      onToast(res.ok ? 'info' : 'error', res.message || (res.ok ? ('Added +5 stock to ' + label + '.') : 'Could not adjust stock.'));
    } finally {
      window.setTimeout(() => setBusyRestockKey((cur) => (cur === key ? null : cur)), 600);
    }
  };

  const handleNotificationTap = (alert: AppNotification) => {
    onMarkNotificationsRead?.(alert.id);
    setShowNotificationsSheet(false);
    if (alert.kind === 'support') {
      onNavigateTab('orders', { ordersSubTab: 'messages', focusedOrderId: alert.orderId });
    } else if (alert.kind === 'approval') {
      onNavigateTab('inventory', {
        inventorySubTab: 'stocks',
        approvalFilter: 'pending_approval',
      });
    } else if (alert.kind === 'sale') {
      onNavigateTab('inventory', { inventorySubTab: 'pos' });
    } else if (alert.kind === 'stock') {
      onNavigateTab('inventory', { inventorySubTab: 'stocks', lowStockOnly: true });
    } else if (alert.kind === 'waitlist') {
      onNavigateTab('orders', { ordersSubTab: 'waitlist' });
    } else {
      onNavigateTab('orders', { ordersSubTab: 'orders', focusedOrderId: alert.orderId });
    }
  };

  // Fulfillment pipeline bar segment widths
  const pipelineBase = Math.max(metrics.totalNonCancelled, 1);
  const completedPct = Math.round((metrics.completedCount / pipelineBase) * 100);
  const deliveryPct = Math.round((metrics.outForDeliveryCount / pipelineBase) * 100);
  const confirmedPct = Math.round((metrics.confirmedCount / pipelineBase) * 100);
  const requestedPct = Math.max(0, 100 - completedPct - deliveryPct - confirmedPct);

  return (
    <div className="min-h-full bg-background text-charcoal">
      {/* Sticky Top Workspace Header */}
      <div className="mx-auto max-w-6xl space-y-4 px-3.5 py-3.5 sm:px-6 sm:py-5">
        {/* 0. Crisp Inline Command Header + Single-Row 4-Segment Branch Switcher */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-medium text-accent-strong">
                {isOwner
                  ? language === 'en'
                    ? 'Store Owner'
                    : 'ባለቤት'
                  : language === 'en'
                    ? 'Branch Merchant'
                    : 'ነጋዴ'}
                <span className="mx-1.5 text-[#A1A1AA]" aria-hidden="true">·</span>
                <span className="text-[#52525B]">
                  {scopedBranch
                    ? `Belika ${scopedBranch}`
                    : language === 'en'
                      ? 'All Shops (ETB)'
                      : 'ሁሉም ቅርንጫፎች (ETB)'}
                </span>
              </p>
              <h1 className="truncate font-display text-[1.45rem] font-bold leading-tight tracking-tight text-charcoal [text-wrap:balance] sm:text-[1.85rem]">
                {isOwner
                  ? language === 'en'
                    ? 'Owner Command Center'
                    : 'የባለቤት መቆጣጠሪያ'
                  : language === 'en'
                    ? `${currentUser.assignedBranch} Merchant Hub`
                    : 'የነጋዴ ማዕከል'}
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateTab('workspace')}
                className="hidden min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-[#FFFFFF] px-3 text-xs font-semibold text-charcoal transition-colors hover:border-accent-strong hover:text-accent-strong sm:inline-flex"
              >
                <Briefcase className="h-3.5 w-3.5 text-accent-strong" />
                <span>{language === 'en' ? 'Shift Tasks' : 'ተግባራት'}</span>
              </button>

              {/* Desktop Notifications Bell (Mobile Bell sits in the compact charcoal top bar) */}
              <button
                type="button"
                onClick={() => setShowNotificationsSheet(true)}
                aria-label={language === 'en' ? 'Open notifications' : 'ማሳወቂያዎችን ክፈት'}
                className="relative hidden h-10 w-10 items-center justify-center rounded-lg border border-border bg-[#FFFFFF] text-charcoal transition-colors hover:border-accent-strong hover:text-accent-strong lg:inline-flex"
              >
                <Bell className="h-[18px] w-[18px]" />
                {unreadNotifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-charcoal px-1 py-0.5 font-mono text-[9.5px] font-bold leading-none text-white tabular-nums">
                    {unreadNotifications.length > 99 ? '99+' : unreadNotifications.length}
                  </span>
                )}
              </button>

              {/* Single Primary CTA */}
              <button
                type="button"
                onClick={() => setShowQuickActionSheet(true)}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-charcoal px-3.5 text-xs font-semibold text-white transition-colors hover:bg-accent-strong active:scale-[0.98]"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span className="sm:hidden">{language === 'en' ? 'Action' : 'ተግባር'}</span>
                <span className="hidden sm:inline">
                  {language === 'en' ? 'Quick Action' : 'ፈጣን ተግባር'}
                </span>
              </button>
            </div>
          </div>

          {/* Branch Scope Switcher + KPI Date Range Filter (wraps cleanly at 360px) */}
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            {isOwner && onChangeBranchFilter && (
              <div
                role="group"
                aria-label={language === 'en' ? 'Branch scope' : 'የቅርንጫፍ ምርጫ'}
                className="grid grid-cols-4 gap-1 rounded-lg border border-border bg-[#FFFFFF] p-1 sm:inline-grid sm:w-auto sm:min-w-[340px]"
              >
                {(
                  [
                    { id: 'All' as Department, short: language === 'en' ? 'All' : 'ሁሉም', full: language === 'en' ? 'All Shops' : 'ሁሉም' },
                    { id: 'Men' as Department, short: language === 'en' ? 'Men' : 'ወንድ', full: language === 'en' ? 'Men' : 'ወንድ' },
                    { id: 'Women' as Department, short: language === 'en' ? 'Women' : 'ሴት', full: language === 'en' ? 'Women' : 'ሴት' },
                    { id: 'Kids' as Department, short: language === 'en' ? 'Kids' : 'ልጆች', full: language === 'en' ? 'Kids' : 'ልጆች' },
                  ] as const
                ).map((branchBtn) => {
                  const active = activeBranchFilter === branchBtn.id;
                  return (
                    <button
                      key={`hub-branch-${branchBtn.id}`}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeBranchFilter(branchBtn.id)}
                      className={`min-h-[38px] whitespace-nowrap rounded-md px-2 text-xs font-semibold transition-colors sm:px-3.5 ${
                        active
                          ? 'bg-charcoal text-white'
                          : 'text-[#52525B] hover:bg-background hover:text-charcoal'
                      }`}
                    >
                      <span className="sm:hidden">{branchBtn.short}</span>
                      <span className="hidden sm:inline">{branchBtn.full}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div
              role="group"
              aria-label={language === 'en' ? 'KPI date range' : 'የቀን ክልል'}
              className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-[#FFFFFF] p-1 sm:inline-flex sm:w-auto sm:items-center"
            >
              <span className="hidden items-center gap-1 pl-2 pr-1 text-[11px] font-medium text-[#71717A] sm:inline-flex">
                <Calendar className="h-3.5 w-3.5" />
              </span>
              {(
                [
                  { id: 'today' as HubDateRange, label: language === 'en' ? 'Today' : 'ዛሬ' },
                  { id: '7d' as HubDateRange, label: language === 'en' ? '7 days' : '7 ቀናት' },
                  { id: '30d' as HubDateRange, label: language === 'en' ? '30 days' : '30 ቀናት' },
                ] as const
              ).map((rangeBtn) => {
                const active = hubDateRange === rangeBtn.id;
                return (
                  <button
                    key={`hub-range-${rangeBtn.id}`}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setHubDateRange(rangeBtn.id)}
                    className={`min-h-[36px] whitespace-nowrap rounded-md px-2.5 text-xs font-semibold transition-colors sm:px-3 ${
                      active
                        ? 'bg-accent text-charcoal'
                        : 'text-[#52525B] hover:bg-background hover:text-charcoal'
                    }`}
                  >
                    {rangeBtn.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 1. Signature Charcoal Hero Card + Crisp 3-Column Metrics Strip */}
        <section
          aria-label={language === 'en' ? 'Key Performance Indicators' : 'ዋና አመልካቾች'}
          className="space-y-3"
        >
          {/* Signature Charcoal Revenue Showcase Card */}
          <button
            type="button"
            onClick={() => onNavigateTab('inventory', { inventorySubTab: 'pos' })}
            className="group w-full rounded-2xl bg-charcoal p-4 text-left text-white transition-colors hover:bg-[#2C2C36] sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-accent">
                    {language === 'en' ? 'Gross Revenue' : 'ጠቅላላ ሽያጭ'}
                  </span>
                  <span className="text-[11px] text-white/60">
                    · {scopedBranch ? `Belika ${scopedBranch}` : language === 'en' ? 'All Shops' : 'ሁሉም'}
                  </span>
                </div>
                <p className="mt-1.5 font-mono text-[1.75rem] font-bold leading-none tracking-tight text-white tabular-nums sm:text-[2.15rem]">
                  <span className="mr-1.5 text-sm font-semibold text-white/65 sm:text-base">ETB</span>
                  {metrics.totalRevenue.toLocaleString('en-US')}
                </p>
                <p className="mt-2 truncate text-[11px] text-white/75 tabular-nums">
                  {language === 'en' ? 'Online' : 'ኦንላይን'} {metrics.onlineRevenue.toLocaleString('en-US')}
                  <span className="mx-1.5 text-white/35">·</span>
                  POS {metrics.walkInRevenue.toLocaleString('en-US')}
                </p>
              </div>

              {/* 7-Day Real Revenue Bars */}
              <div className="flex shrink-0 flex-col items-end justify-between self-stretch">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-white/75 group-hover:text-accent">
                  <span>{hubDateRange === 'today' ? (language === 'en' ? 'Today' : 'ዛሬ') : hubDateRange === '7d' ? '7d' : '30d'}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-accent" />
                </span>
                <div
                  aria-label={language === 'en' ? '7-day revenue trend' : 'የ7 ቀናት ሽያጭ'}
                  className="mt-2 flex h-11 items-end gap-1.5"
                >
                  {metrics.dailyRevenueBars.map((bar, idx) => (
                    <div key={`rev-bar-${idx}`} className="flex flex-col items-center gap-1">
                      <div className="flex h-8 w-2.5 items-end rounded-sm bg-white/10 overflow-hidden">
                        <div
                          style={{ height: `${bar.pct}%` }}
                          title={`ETB ${bar.total.toLocaleString('en-US')}`}
                          className={`w-full rounded-sm transition-all ${
                            bar.total > 0 ? 'bg-accent' : 'bg-white/20'
                          }`}
                        />
                      </div>
                      <span className="text-[9px] font-medium text-white/50">{bar.dayLabel}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </button>

          {/* Crisp 3-Metric Hairline Strip */}
          <div className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-xl border border-border bg-[#FFFFFF]">
            {/* Active Orders */}
            <button
              type="button"
              onClick={() => onNavigateTab('orders', { ordersSubTab: 'orders' })}
              className="flex min-w-0 flex-col justify-between p-3 text-left transition-colors hover:bg-background sm:p-4"
            >
              <span className="truncate text-[11px] font-medium text-[#71717A]">
                {language === 'en' ? 'Active Orders' : 'ንቁ ትዕዛዞች'}
              </span>
              <p className="mt-1 font-mono text-lg font-bold tracking-tight text-charcoal tabular-nums sm:text-xl">
                {metrics.activeOrdersCount}
              </p>
              <p
                className={`mt-1 truncate text-[10.5px] tabular-nums sm:text-[11px] ${
                  metrics.requestedCount > 0 ? 'font-semibold text-accent-strong' : 'text-[#71717A]'
                }`}
              >
                {metrics.requestedCount > 0
                  ? `${metrics.requestedCount} ${language === 'en' ? 'new' : 'አዲስ'}`
                  : `${metrics.confirmedCount + metrics.outForDeliveryCount} ${language === 'en' ? 'active' : 'ንቁ'}`}
              </p>
            </button>

            {/* Pending Payouts */}
            <button
              type="button"
              onClick={() => {
                setQueueFilter('payments');
                setQueueOpen(true);
              }}
              className="flex min-w-0 flex-col justify-between p-3 text-left transition-colors hover:bg-background sm:p-4"
            >
              <span className="truncate text-[11px] font-medium text-[#71717A]">
                {language === 'en' ? 'Pending' : 'ክፍያ ማጣሪያ'}
              </span>
              <p className="mt-1 truncate font-mono text-lg font-bold tracking-tight text-charcoal tabular-nums sm:text-xl">
                <span className="mr-0.5 text-[10px] font-semibold text-[#71717A] sm:text-xs">ETB </span>
                {metrics.pendingPayoutAmount.toLocaleString('en-US')}
              </p>
              <p
                className={`mt-1 truncate text-[10.5px] tabular-nums sm:text-[11px] ${
                  stockConflictOrders.length > 0
                    ? 'font-semibold text-[#DC2626]'
                    : metrics.pendingVerificationOrders.length > 0
                      ? 'font-semibold text-accent-strong'
                      : 'text-success'
                }`}
              >
                {stockConflictOrders.length > 0
                  ? `${stockConflictOrders.length} ${language === 'en' ? 'conflict' : 'ግጭት'}`
                  : metrics.pendingVerificationOrders.length > 0
                    ? `${metrics.pendingVerificationOrders.length} ${language === 'en' ? 'to verify' : 'ማረጋገጫ'}`
                    : language === 'en'
                      ? 'Reconciled'
                      : 'ተረጋግጧል'}
              </p>
            </button>

            {/* Fulfillment */}
            <button
              type="button"
              onClick={() => onNavigateTab('orders', { ordersSubTab: 'customers' })}
              className="flex min-w-0 flex-col justify-between p-3 text-left transition-colors hover:bg-background sm:p-4"
            >
              <span className="truncate text-[11px] font-medium text-[#71717A]">
                {language === 'en' ? 'Fulfillment' : 'ማድረስ'}
              </span>
              <p className="mt-1 font-mono text-lg font-bold tracking-tight text-charcoal tabular-nums sm:text-xl">
                {metrics.fulfillmentRate}%
              </p>
              <p className="mt-1 truncate text-[10.5px] text-[#71717A] tabular-nums sm:text-[11px]">
                {metrics.uniqueBuyerCount} {language === 'en' ? 'buyers' : 'ገዢ'} · {metrics.conversionRate}%
              </p>
            </button>
          </div>
        </section>

        {/* Asymmetric Desktop Operations Split (Mobile: Pipeline -> Queue -> Tools | Desktop: Queue 7/12 Left, Pipeline + Tools 5/12 Right) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        {/* 2. Order Fulfillment Progress Bar Card */}
        <section className="rounded-xl border border-border bg-[#FFFFFF] lg:col-span-5 lg:col-start-8 lg:row-start-1">
          <button
            type="button"
            onClick={() => setFulfillmentOpen((prev) => !prev)}
            className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-background sm:px-5"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <Truck className="h-4 w-4 shrink-0 text-accent-strong" />
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-charcoal">
                  {language === 'en' ? 'Fulfillment Pipeline' : 'የትዕዛዝ አፈጻጸም'}
                </h2>
                <p className="truncate text-xs text-[#71717A] tabular-nums">
                  {metrics.completedCount} / {metrics.totalNonCancelled}{' '}
                  {language === 'en' ? 'completed' : 'ተጠናቀዋል'}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="font-mono text-xs font-bold text-accent-strong tabular-nums">
                {metrics.fulfillmentRate}%
              </span>
              {fulfillmentOpen ? (
                <ChevronUp className="h-4 w-4 text-[#71717A]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#71717A]" />
              )}
            </div>
          </button>

          {fulfillmentOpen && (
            <div className="border-t border-border px-4 py-4 sm:px-5">
              {/* Segmented Horizontal Progress Bar */}
              <div
                className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#F4F4F5]"
                role="progressbar"
                aria-valuenow={metrics.fulfillmentRate}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                {metrics.totalNonCancelled === 0 ? (
                  <div className="h-full w-full bg-border" />
                ) : (
                  <>
                    {completedPct > 0 && (
                      <div
                        style={{ width: `${completedPct}%` }}
                        className="h-full bg-success transition-all"
                        title={`Completed: ${metrics.completedCount}`}
                      />
                    )}
                    {deliveryPct > 0 && (
                      <div
                        style={{ width: `${deliveryPct}%` }}
                        className="h-full bg-charcoal transition-all"
                        title={`Out for delivery: ${metrics.outForDeliveryCount}`}
                      />
                    )}
                    {confirmedPct > 0 && (
                      <div
                        style={{ width: `${confirmedPct}%` }}
                        className="h-full bg-accent transition-all"
                        title={`Confirmed / Packing: ${metrics.confirmedCount}`}
                      />
                    )}
                    {requestedPct > 0 && (
                      <div
                        style={{ width: `${requestedPct}%` }}
                        className="h-full bg-[#F59E0B] transition-all"
                        title={`Requested: ${metrics.requestedCount}`}
                      />
                    )}
                  </>
                )}
              </div>

              {/* Stage Legend & Quick Jump */}
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={() => onNavigateTab('orders', { ordersSubTab: 'orders' })}
                  className="flex items-center justify-between rounded-lg bg-background px-2.5 py-2 text-left transition-colors hover:bg-accent-soft"
                >
                  <span className="flex items-center gap-1.5 text-xs font-medium text-[#52525B]">
                    <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                    {language === 'en' ? 'Requested' : 'የተጠየቁ'}
                  </span>
                  <span className="font-mono text-xs font-bold text-charcoal tabular-nums">
                    {metrics.requestedCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('orders', { ordersSubTab: 'orders' })}
                  className="flex items-center justify-between rounded-lg bg-background px-2.5 py-2 text-left transition-colors hover:bg-accent-soft"
                >
                  <span className="flex items-center gap-1.5 text-xs font-medium text-[#52525B]">
                    <span className="h-2 w-2 rounded-full bg-accent" />
                    {language === 'en' ? 'Packing' : 'ዝግጅት'}
                  </span>
                  <span className="font-mono text-xs font-bold text-charcoal tabular-nums">
                    {metrics.confirmedCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('orders', { ordersSubTab: 'orders' })}
                  className="flex items-center justify-between rounded-lg bg-background px-2.5 py-2 text-left transition-colors hover:bg-accent-soft"
                >
                  <span className="flex items-center gap-1.5 text-xs font-medium text-[#52525B]">
                    <span className="h-2 w-2 rounded-full bg-charcoal" />
                    {language === 'en' ? 'Transit' : 'በመንገድ'}
                  </span>
                  <span className="font-mono text-xs font-bold text-charcoal tabular-nums">
                    {metrics.outForDeliveryCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('orders', { ordersSubTab: 'orders' })}
                  className="flex items-center justify-between rounded-lg bg-background px-2.5 py-2 text-left transition-colors hover:bg-accent-soft"
                >
                  <span className="flex items-center gap-1.5 text-xs font-medium text-[#52525B]">
                    <span className="h-2 w-2 rounded-full bg-success" />
                    {language === 'en' ? 'Done' : 'ደርሷል'}
                  </span>
                  <span className="font-mono text-xs font-bold text-charcoal tabular-nums">
                    {metrics.completedCount}
                  </span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Left Operations Column: Low-Stock Card + Action-Required Queue */}
        <div className="space-y-4 lg:col-span-7 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          {/* 2b. Low-Stock Card — Single-Elevation White Hairline Card */}
          <section
            aria-label={language === 'en' ? 'Low stock alerts' : 'ዝቅተኛ ክምችት ማንቂያ'}
            className="rounded-xl border border-border bg-[#FFFFFF]"
          >
            <div className="flex items-center justify-between gap-2 px-4 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                {lowStockItems.length > 0 ? (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-accent-strong" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                )}
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-charcoal">
                    {lowStockItems.length > 0
                      ? language === 'en'
                        ? `Low Stock · ${lowStockItems.length}`
                        : `ዝቅተኛ ክምችት · ${lowStockItems.length}`
                      : language === 'en'
                        ? 'Stock healthy'
                        : 'ክምችት በቂ ነው'}
                  </h2>
                  <p className="truncate text-xs text-[#71717A]">
                    {lowStockItems.length > 0
                      ? language === 'en'
                        ? `Variants at or below ${DEFAULT_LOW_STOCK_LIMIT} left`
                        : `ከ${DEFAULT_LOW_STOCK_LIMIT} ወይም በታች የቀሩ እቃዎች`
                      : language === 'en'
                        ? `All variants above ${DEFAULT_LOW_STOCK_LIMIT} units`
                        : `ሁሉም ከ${DEFAULT_LOW_STOCK_LIMIT} በላይ ናቸው`}
                  </p>
                </div>
              </div>
              {lowStockItems.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onNavigateTab('inventory', {
                      inventorySubTab: 'stocks',
                      lowStockOnly: true,
                    })
                  }
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-charcoal transition-colors hover:border-accent-strong hover:text-accent-strong"
                >
                  <span>{language === 'en' ? 'View all' : 'ሁሉንም'}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {lowStockItems.length > 0 && (
              <div className="divide-y divide-border border-t border-border">
                {lowStockItems.slice(0, 3).map((item) => (
                  <div
                    key={`low-alert-${item.product.id}-${item.variantId}`}
                    className="flex items-center justify-between gap-2.5 px-4 py-2.5 sm:px-5"
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewProduct(item.product)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-border bg-background">
                        {item.product.images?.[0] ? (
                          <img
                            src={getProductThumbnail(item.product, 0)}
                            alt={item.product.name}
                            width={36}
                            height={36}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[#A1A1AA]">
                            <Package className="h-3.5 w-3.5" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-charcoal">
                          {item.product.name}
                        </p>
                        <p className="truncate text-[11px] text-[#71717A]">
                          {item.color} · {item.size}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`whitespace-nowrap font-mono text-[11px] font-semibold tabular-nums ${
                          item.stock === 0 ? 'text-[#DC2626]' : 'text-accent-strong'
                        }`}
                      >
                        {item.stock === 0
                          ? language === 'en'
                            ? '0 left'
                            : '0 ቀሪ'
                          : `${item.stock} ${language === 'en' ? 'left' : 'ቀሪ'}`}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleOneTapQuickRestock(
                            item.product.id,
                            item.variantId,
                            `${item.product.name} (${item.size})`,
                          )
                        }
                        className="inline-flex min-h-[32px] items-center gap-0.5 whitespace-nowrap rounded-lg bg-charcoal px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-accent-strong"
                      >
                        <Plus className="h-3 w-3" />
                        <span>5</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

        {/* 3. Action-Required Queue (Approvals, Payments & Chapa Stock Conflicts, Disputes, Low Stock) */}
        <section className="rounded-xl border border-border bg-[#FFFFFF]">
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <button
              type="button"
              onClick={() => setQueueOpen((prev) => !prev)}
              className="flex min-w-0 flex-1 items-center justify-between gap-2.5 text-left"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <AlertTriangle
                  className={`h-4 w-4 shrink-0 ${
                    queueCounts.all > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
                  }`}
                />
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-charcoal">
                    {language === 'en' ? 'Action Queue' : 'አፋጣኝ ተግባራት'}
                    <span className="mx-1.5 text-[#A1A1AA]" aria-hidden="true">·</span>
                    <span
                      className={`font-mono text-xs font-bold tabular-nums ${
                        queueCounts.all > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
                      }`}
                    >
                      {queueCounts.all}
                    </span>
                  </h2>
                  <p className="truncate text-xs text-[#71717A]">
                    {language === 'en'
                      ? 'Approvals, transfers, disputes & low stock'
                      : 'ማረጋገጫዎች፣ ክፍያዎች፣ ጥያቄዎች እና ክምችት'}
                  </p>
                </div>
              </div>
              {queueOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-[#71717A]" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-[#71717A]" />
              )}
            </button>
          </div>

          {queueOpen && (
            <div className="border-t border-border px-4 pt-2 pb-4 sm:px-5">
              {/* Full-word horizontal scroll-safe underline tabs with icons (zero abbreviation or clipping at 360px+) */}
              <div
                role="tablist"
                aria-label={language === 'en' ? 'Filter action queue' : 'ተግባራትን አጣራ'}
                className="scrollbar-none mb-3 flex items-center gap-1 overflow-x-auto border-b border-border"
              >
                {(
                  [
                    {
                      id: 'all',
                      label: language === 'en' ? 'All' : 'ሁሉም',
                      count: queueCounts.all,
                      icon: <Layers className="h-3.5 w-3.5 shrink-0" />,
                    },
                    {
                      id: 'approvals',
                      label: language === 'en' ? 'Approvals' : 'ማረጋገጫዎች',
                      count: queueCounts.approvals,
                      icon: <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />,
                    },
                    {
                      id: 'payments',
                      label: language === 'en' ? 'Payments' : 'ክፍያዎች',
                      count: queueCounts.payments,
                      icon: <CreditCard className="h-3.5 w-3.5 shrink-0" />,
                    },
                    {
                      id: 'disputes',
                      label: language === 'en' ? 'Disputes' : 'ጥያቄዎች',
                      count: queueCounts.disputes,
                      icon: <MessageSquare className="h-3.5 w-3.5 shrink-0" />,
                    },
                    {
                      id: 'stock',
                      label: language === 'en' ? 'Low Stock' : 'ዝቅተኛ ክምችት',
                      count: queueCounts.stock,
                      icon: <Package className="h-3.5 w-3.5 shrink-0" />,
                    },
                  ] as const
                ).map((tab) => {
                  const active = queueFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      role="tab"
                      aria-selected={active}
                      type="button"
                      onClick={() => setQueueFilter(tab.id)}
                      className={`relative inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-2.5 text-xs font-semibold transition-colors ${
                        active ? 'text-accent-strong' : 'text-[#71717A] hover:text-charcoal'
                      }`}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                      {tab.count > 0 && (
                        <span
                          className={`font-mono text-[10px] font-bold tabular-nums ${
                            active ? 'text-accent-strong' : 'text-[#DC2626]'
                          }`}
                        >
                          {tab.count}
                        </span>
                      )}
                      {active && (
                        <span className="absolute right-1.5 bottom-0 left-1.5 h-[2px] bg-accent" />
                      )}
                    </button>
                  );
                })}
              </div>

              {queueCounts.all === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-background px-3.5 py-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-success" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-charcoal">
                        {language === 'en' ? 'All clear' : 'ሁሉም ንጹህ ነው'}
                      </p>
                      <p className="truncate text-[11px] text-[#71717A]">
                        {language === 'en'
                          ? 'No pending approvals, transfers, disputes, or low stock.'
                          : 'ምንም የሚጠበቅ አፋጣኝ ስራ የለም።'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('inventory', { focusUpload: true })}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-accent-strong hover:text-accent-strong-hover"
                  >
                    <span>{language === 'en' ? 'Add item' : 'እቃ ጨምር'}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {/* 0. Urgent Captured Chapa Payments with Insufficient Stock */}
                  {(queueFilter === 'all' || queueFilter === 'payments') &&
                    stockConflictOrders.map((order) => (
                      <div
                        key={`queue-conflict-${order.id}`}
                        className="py-3 first:pt-1 last:pb-1"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-semibold text-[#DC2626]">
                              {language === 'en'
                                ? 'Stock conflict · Paid order'
                                : 'የክምችት ግጭት · የተከፈለ'}
                              <span className="mx-1.5 text-[#DC2626]/50" aria-hidden="true">·</span>
                              <span className="font-mono text-charcoal">#{order.id}</span>
                            </p>
                            <p className="mt-0.5 text-sm font-semibold text-charcoal">
                              {order.customerName}
                              <span className="mx-1.5 text-[#A1A1AA]" aria-hidden="true">·</span>
                              <span className="font-mono text-accent-strong tabular-nums">
                                ETB {order.total.toLocaleString('en-US')}
                              </span>
                            </p>
                            <p className="mt-0.5 text-xs text-[#71717A]">{order.note}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onNavigateTab('orders', {
                                ordersSubTab: 'orders',
                                focusedOrderId: order.id,
                              })
                            }
                            className="inline-flex min-h-[38px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-charcoal px-3 text-xs font-semibold text-white transition-colors hover:bg-accent-strong"
                          >
                            <span>{language === 'en' ? 'Review' : 'እይ'}</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}

                  {/* A. Pending Merchant Product Approvals */}
                  {(queueFilter === 'all' || queueFilter === 'approvals') &&
                    pendingApprovalProducts.map((prod) => {
                      const sizesList = [...new Set((prod.variants ?? []).map((v) => v.size))];
                      const colorsList = [...new Set((prod.variants ?? []).map((v) => v.color))];
                      return (
                        <div
                          key={`queue-app-${prod.id}`}
                          className="py-3 first:pt-1 last:pb-1"
                        >
                          <button
                            type="button"
                            onClick={() => setPreviewProduct(prod)}
                            className="group flex w-full items-start gap-3 text-left"
                          >
                            <div className="relative h-14 w-12 shrink-0 overflow-hidden rounded-lg border border-border bg-background">
                              {prod.images?.[0] ? (
                                <img
                                  src={getProductThumbnail(prod, 0)}
                                  alt={prod.name}
                                  width={64}
                                  height={64}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover transition-transform group-hover:scale-105"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-[#A1A1AA]">
                                  <Package className="h-5 w-5" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-semibold text-accent-strong">
                                {language === 'en' ? 'Approval' : 'ማረጋገጫ'} · Belika {prod.department}
                              </p>
                              <p className="mt-0.5 truncate text-sm font-semibold text-charcoal group-hover:text-accent-strong">
                                {prod.name}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-[#71717A] tabular-nums">
                                <strong className="font-mono text-charcoal">
                                  ETB {prod.price.toLocaleString('en-US')}
                                </strong>
                                {sizesList.length > 0 ? ` · ${sizesList.slice(0, 4).join(', ')}` : ''}
                                {colorsList.length > 0 ? ` · ${colorsList.slice(0, 2).join(', ')}` : ''}
                              </p>
                            </div>
                          </button>

                          {rejectPromptProductId === prod.id && (
                            <div className="mt-2.5 flex flex-wrap gap-2">
                              <input
                                value={rejectDrafts[prod.id] ?? ''}
                                onChange={(e) =>
                                  setRejectDrafts((prev) => ({
                                    ...prev,
                                    [prod.id]: e.target.value,
                                  }))
                                }
                                placeholder={language === 'en' ? 'Reason for revision (optional)…' : 'ምክንያት (አማራጭ)…'}
                                className="min-h-[38px] min-w-[180px] flex-1 rounded-lg border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={busyActionId === `prod-${prod.id}`}
                                onClick={() =>
                                  void handleOneTapApproveProduct(
                                    prod.id,
                                    'rejected',
                                    rejectDrafts[prod.id],
                                  )
                                }
                                className="min-h-[38px] shrink-0 whitespace-nowrap rounded-lg bg-[#DC2626] px-3.5 text-xs font-semibold text-white disabled:opacity-50"
                              >
                                {language === 'en' ? 'Send Reject' : 'መልስ'}
                              </button>
                            </div>
                          )}

                          <div className="mt-2.5 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewProduct(prod)}
                              className="inline-flex min-h-[36px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-background px-3 text-xs font-semibold text-charcoal hover:border-accent-strong"
                            >
                              <Eye className="h-3.5 w-3.5 text-accent-strong" />
                              <span>{language === 'en' ? 'Preview' : 'ቅድመ እይታ'}</span>
                            </button>

                            {isOwner && onApproveProduct ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busyActionId === `prod-${prod.id}`}
                                  onClick={() => void handleOneTapApproveProduct(prod.id, 'approved')}
                                  className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-charcoal px-3 text-xs font-semibold text-white transition-colors hover:bg-accent-strong disabled:opacity-50"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 text-[#4ADE80]" />
                                  <span>{language === 'en' ? 'Approve' : 'አጽድቅ'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRejectPromptProductId((prev) =>
                                      prev === prod.id ? null : prod.id,
                                    )
                                  }
                                  className="inline-flex min-h-[36px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2]"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  <span>{language === 'en' ? 'Reject' : 'ውድቅ'}</span>
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  onNavigateTab('inventory', { approvalFilter: 'pending_approval' })
                                }
                                className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-background px-3 text-xs font-semibold text-charcoal"
                              >
                                <span>{language === 'en' ? 'Inspect' : 'መርምር'}</span>
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}

                  {/* B. Unverified Bank / Telebirr / Chapa Transfers & Requested Orders */}
                  {(queueFilter === 'all' || queueFilter === 'payments') &&
                    allPendingVerificationOrders.map((order) => (
                      <div
                        key={`queue-pay-${order.id}`}
                        className="py-3 first:pt-1 last:pb-1"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex min-w-0 items-start gap-2.5">
                            <PaymentLogoBadge
                              method={order.paymentMethod}
                              customLogoUrl={resolvePaymentLogo(order.paymentMethod)}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="text-[11px] font-semibold text-accent-strong">
                                {language === 'en' ? 'Payment Review' : 'የክፍያ ማጣሪያ'} ·{' '}
                                <span className="font-mono text-charcoal">#{order.id}</span>
                              </p>
                              <p className="mt-0.5 text-sm font-semibold text-charcoal">
                                {order.customerName} ·{' '}
                                <span className="font-mono tabular-nums text-accent-strong">
                                  ETB {order.total.toLocaleString('en-US')}
                                </span>
                              </p>
                              <p className="mt-0.5 truncate text-xs text-[#71717A]">
                                {formatPaymentMethodLabel(order.paymentMethod, language)}
                                {order.paymentReference ? ` · Ref: ${order.paymentReference}` : ''}
                              </p>
                            </div>
                          </div>

                          {order.paymentProofImage && (
                            <button
                              type="button"
                              onClick={() => setProofPreviewOrder(order)}
                              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-accent-strong hover:border-accent-strong"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              <span>{language === 'en' ? 'Slip' : 'ደረሰኝ'}</span>
                            </button>
                          )}
                        </div>

                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {onVerifyOrderPayment && (
                            <>
                              <button
                                type="button"
                                disabled={busyActionId === `pay-${order.id}`}
                                onClick={() => void handleOneTapPaymentDecision(order.id, 'verified')}
                                className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-charcoal px-3 text-xs font-semibold text-white transition-colors hover:bg-accent-strong disabled:opacity-50"
                              >
                                <ShieldCheck className="h-3.5 w-3.5 text-[#4ADE80]" />
                                <span>{language === 'en' ? 'Verify' : 'አረጋግጥ'}</span>
                              </button>
                              {order.paymentStatus !== 'rejected' && (
                                <button
                                  type="button"
                                  disabled={busyActionId === `pay-${order.id}`}
                                  onClick={() =>
                                    void handleOneTapPaymentDecision(order.id, 'rejected')
                                  }
                                  className="inline-flex min-h-[36px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2]"
                                >
                                  <span>{language === 'en' ? 'Reject' : 'ውድቅ'}</span>
                                </button>
                              )}
                            </>
                          )}
                          {order.status === 'requested' && (
                            <button
                              type="button"
                              disabled={busyActionId === `ord-${order.id}`}
                              onClick={() => void handleOneTapConfirmOrder(order.id)}
                              className="inline-flex min-h-[36px] items-center justify-center whitespace-nowrap rounded-lg border border-border bg-background px-3 text-xs font-semibold text-charcoal hover:border-accent-strong"
                            >
                              {language === 'en' ? 'Confirm Order' : 'አረጋግጥ'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}

                  {/* C. Open Customer Disputes & Support Tickets */}
                  {(queueFilter === 'all' || queueFilter === 'disputes') &&
                    openDisputes.map((msg) => (
                      <div
                        key={`queue-sup-${msg.id}`}
                        className="py-3 first:pt-1 last:pb-1"
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-[#DC2626]">
                            {language === 'en' ? 'Inquiry' : 'ጥያቄ'}
                            {msg.orderId && (
                              <>
                                <span className="mx-1.5 text-border" aria-hidden="true">·</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onNavigateTab('orders', {
                                      ordersSubTab: 'orders',
                                      focusedOrderId: msg.orderId,
                                    })
                                  }
                                  className="font-mono text-accent-strong underline"
                                >
                                  #{msg.orderId}
                                </button>
                              </>
                            )}
                          </p>
                          <p className="mt-0.5 text-sm font-semibold text-charcoal">
                            {msg.customerName} · {msg.topic}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-[#71717A]">{msg.message}</p>
                        </div>

                        {replyOpenMsgId === msg.id && (
                          <div className="mt-2.5 flex gap-2">
                            <input
                              value={quickReplyDrafts[msg.id] ?? ''}
                              onChange={(e) =>
                                setQuickReplyDrafts((prev) => ({
                                  ...prev,
                                  [msg.id]: e.target.value,
                                }))
                              }
                              placeholder={language === 'en' ? 'Resolution note…' : 'መልስ ይጻፉ…'}
                              className="min-h-[38px] min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={busyActionId === `sup-${msg.id}`}
                              onClick={() => void handleOneTapResolveSupport(msg)}
                              className="min-h-[38px] shrink-0 rounded-lg bg-charcoal px-3 text-xs font-semibold text-white hover:bg-accent-strong"
                            >
                              {language === 'en' ? 'Send' : 'ላክ'}
                            </button>
                          </div>
                        )}

                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyActionId === `sup-${msg.id}`}
                            onClick={() => void handleOneTapResolveSupport(msg)}
                            className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-charcoal px-3 text-xs font-semibold text-white transition-colors hover:bg-accent-strong"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#4ADE80]" />
                            <span>{language === 'en' ? 'Resolve' : 'ፍታ'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setReplyOpenMsgId((prev) => (prev === msg.id ? null : msg.id))
                            }
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-charcoal hover:border-accent-strong"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span>{language === 'en' ? 'Reply' : 'መልስ'}</span>
                          </button>
                        </div>
                      </div>
                    ))}

                  {/* D. Flagged / Rejected Items & Critical Low Stock */}
                  {(queueFilter === 'all' || queueFilter === 'stock') && (
                    <>
                      {rejectedOrFlaggedProducts.map((prod) => (
                        <div
                          key={`queue-rej-${prod.id}`}
                          className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                        >
                          <button
                            type="button"
                            onClick={() => setPreviewProduct(prod)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p className="text-[11px] font-semibold text-[#DC2626]">
                              {language === 'en' ? 'Flagged / Rejected' : 'ተመልሷል'}
                            </p>
                            <p className="mt-0.5 truncate text-sm font-semibold text-charcoal hover:text-accent-strong">
                              {prod.name}
                            </p>
                            {prod.approvalNote && (
                              <p className="mt-0.5 truncate text-xs text-[#DC2626]">
                                {prod.approvalNote}
                              </p>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onNavigateTab('inventory', { approvalFilter: 'rejected' })
                            }
                            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-border bg-background px-3 text-xs font-semibold text-charcoal hover:border-accent-strong"
                          >
                            <span>{language === 'en' ? 'Review' : 'እይ'}</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}

                      {lowStockItems.slice(0, queueFilter === 'stock' ? 12 : 4).map((item) => (
                        <div
                          key={`queue-stk-${item.product.id}-${item.variantId}`}
                          className="flex flex-wrap items-center justify-between gap-2.5 py-3 first:pt-1 last:pb-1"
                        >
                          <button
                            type="button"
                            onClick={() => setPreviewProduct(item.product)}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-border bg-background">
                              {item.product.images?.[0] ? (
                                <img
                                  src={getProductThumbnail(item.product, 0)}
                                  alt={item.product.name}
                                  width={56}
                                  height={56}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-[#A1A1AA]">
                                  <Package className="h-4 w-4" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p
                                className={`text-[11px] font-semibold tabular-nums ${
                                  item.stock === 0 ? 'text-[#DC2626]' : 'text-accent-strong'
                                }`}
                              >
                                {item.stock === 0
                                  ? language === 'en'
                                    ? 'Out of stock'
                                    : 'አልቋል'
                                  : language === 'en'
                                    ? `Low stock · ${item.stock} left`
                                    : `ዝቅተኛ ክምችት · ${item.stock} ቀሪ`}
                              </p>
                              <p className="truncate text-xs font-semibold text-charcoal hover:text-accent-strong">
                                {item.product.name}
                              </p>
                              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#71717A]">
                                <span
                                  className="h-2.5 w-2.5 rounded-full border border-black/15"
                                  style={{ backgroundColor: colorSwatchHex(item.color) }}
                                />
                                <span>
                                  {item.color} · {item.size}
                                </span>
                              </div>
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleOneTapQuickRestock(
                                  item.product.id,
                                  item.variantId,
                                  `${item.product.name} (${item.size})`,
                                )
                              }
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-charcoal px-2.5 text-xs font-semibold text-white hover:bg-accent-strong"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>5</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onNavigateTab('inventory', { lowStockOnly: true })}
                              className="inline-flex min-h-[36px] items-center rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-[#52525B] hover:border-accent-strong"
                            >
                              {language === 'en' ? 'All' : 'ሁሉም'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
        </div>

        {/* 4. Compact Management & CSV Tools Drawer */}
        <section
          aria-label={language === 'en' ? 'Secondary Tools & Exports' : 'ተጨማሪ መሳሪያዎች'}
          className="overflow-hidden rounded-xl border border-border bg-[#FFFFFF] lg:col-span-5 lg:col-start-8 lg:row-start-2"
        >
          <button
            type="button"
            onClick={() => setQuickToolsOpen((prev) => !prev)}
            className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-background sm:px-5"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              {quickToolsOpen ? (
                <FolderOpen className="h-4 w-4 shrink-0 text-accent-strong" />
              ) : (
                <FolderClosed className="h-4 w-4 shrink-0 text-accent-strong" />
              )}
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-charcoal">
                  {language === 'en' ? 'Management & CSV Tools' : 'አስተዳደር እና CSV ሪፖርቶች'}
                </h2>
                <p className="truncate text-xs text-[#71717A] tabular-nums">
                  {publishedProductsCount} {language === 'en' ? 'live' : 'ንቁ'}
                  <span className="mx-1 text-[#A1A1AA]" aria-hidden="true">·</span>
                  {scopedShopSales.length} POS
                  <span className="mx-1 text-[#A1A1AA]" aria-hidden="true">·</span>
                  {activePromosCount} {language === 'en' ? 'promos' : 'ቅናሾች'}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-accent-strong">
              <span className="whitespace-nowrap">
                {quickToolsOpen
                  ? language === 'en'
                    ? 'Hide'
                    : 'ደብቅ'
                  : language === 'en'
                    ? 'Open'
                    : 'ክፈት'}
              </span>
              {quickToolsOpen ? (
                <ChevronUp className="h-4 w-4 text-[#71717A]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#71717A]" />
              )}
            </div>
          </button>

          {quickToolsOpen && (
            <div className="space-y-3 border-t border-border p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#71717A]">
                  {language === 'en' ? 'Shortcuts & CSV Exports' : 'አቋራጮች እና CSV ሪፖርቶች'}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={exportingCsvType !== null}
                    onClick={() => void onDownloadCsvReport('sales')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-background px-3 text-xs font-semibold text-charcoal hover:border-accent-strong disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{exportingCsvType === 'sales' ? 'Exporting…' : 'Sales CSV'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingCsvType !== null}
                    onClick={() => void onDownloadCsvReport('inventory')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-background px-3 text-xs font-semibold text-charcoal hover:border-accent-strong disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{exportingCsvType === 'inventory' ? 'Exporting…' : 'Stock CSV'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {/* Tile 1: Catalog */}
                <button
                  type="button"
                  onClick={() => onNavigateTab('inventory')}
                  className="group flex min-h-[92px] flex-col justify-between rounded-xl border border-border bg-background p-3 text-left transition-colors hover:border-accent-strong hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Package className="h-4 w-4 text-accent-strong" />
                    <span className="font-mono text-[10px] font-semibold text-success tabular-nums">
                      {publishedProductsCount} {language === 'en' ? 'live' : 'ንቁ'}
                    </span>
                  </div>
                  <div className="mt-2">
                    <p className="truncate text-xs font-semibold text-charcoal">
                      {language === 'en' ? 'Catalog & Upload' : 'ካታሎግ እና መጫኛ'}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[#71717A] tabular-nums">
                      {movements.length} {language === 'en' ? 'events' : 'እንቅስቃሴ'}
                    </p>
                  </div>
                </button>

                {/* Tile 2: Orders & Dispatch */}
                <button
                  type="button"
                  onClick={() => onNavigateTab('orders', { ordersSubTab: 'orders' })}
                  className="group flex min-h-[92px] flex-col justify-between rounded-xl border border-border bg-background p-3 text-left transition-colors hover:border-accent-strong hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <ShoppingBag className="h-4 w-4 text-charcoal" />
                    <span
                      className={`font-mono text-[10px] font-semibold tabular-nums ${
                        metrics.activeOrdersCount > 0 ? 'text-accent-strong' : 'text-success'
                      }`}
                    >
                      {metrics.activeOrdersCount} {language === 'en' ? 'active' : 'ንቁ'}
                    </span>
                  </div>
                  <div className="mt-2">
                    <p className="truncate text-xs font-semibold text-charcoal">
                      {language === 'en' ? 'Orders & Chats' : 'ትዕዛዞች'}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[#71717A] tabular-nums">
                      {openDisputes.length} {language === 'en' ? 'open chats' : 'ክፍት'}
                    </p>
                  </div>
                </button>

                {/* Tile 3: Walk-In POS */}
                <button
                  type="button"
                  onClick={() => onNavigateTab('inventory', { inventorySubTab: 'pos' })}
                  className="group flex min-h-[92px] flex-col justify-between rounded-xl border border-border bg-background p-3 text-left transition-colors hover:border-accent-strong hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Store className="h-4 w-4 text-success" />
                    <span className="font-mono text-[10px] font-semibold text-[#52525B] tabular-nums">
                      {scopedShopSales.length} {language === 'en' ? 'sales' : 'ሽያጭ'}
                    </span>
                  </div>
                  <div className="mt-2">
                    <p className="truncate text-xs font-semibold text-charcoal">
                      {language === 'en' ? 'Walk-In POS' : 'የሱቅ ሽያጭ'}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[#71717A] tabular-nums">
                      ETB {metrics.walkInRevenue.toLocaleString('en-US')}
                    </p>
                  </div>
                </button>

                {/* Tile 4: Waitlist */}
                <button
                  type="button"
                  onClick={() => onNavigateTab('orders', { ordersSubTab: 'waitlist' })}
                  className="group flex min-h-[92px] flex-col justify-between rounded-xl border border-border bg-background p-3 text-left transition-colors hover:border-accent-strong hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Layers className="h-4 w-4 text-accent-strong" />
                    <span
                      className={`font-mono text-[10px] font-semibold tabular-nums ${
                        waitlistPendingCount > 0 ? 'text-[#DC2626]' : 'text-[#71717A]'
                      }`}
                    >
                      {waitlistPendingCount} {language === 'en' ? 'waiting' : 'ተጠባባቂ'}
                    </span>
                  </div>
                  <div className="mt-2">
                    <p className="truncate text-xs font-semibold text-charcoal">
                      {language === 'en' ? 'Waitlist' : 'ተጠባባቂ'}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[#71717A] tabular-nums">
                      {lowStockItems.length} {language === 'en' ? 'low SKUs' : 'ዝቅተኛ'}
                    </p>
                  </div>
                </button>

                {/* Tile 5: Store & Promos */}
                <button
                  type="button"
                  onClick={() => onNavigateTab('store', { storeSubTab: 'hero' })}
                  className="group flex min-h-[92px] flex-col justify-between rounded-xl border border-border bg-background p-3 text-left transition-colors hover:border-accent-strong hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Tag className="h-4 w-4 text-accent-strong" />
                    <span className="font-mono text-[10px] font-semibold text-success tabular-nums">
                      {activePromosCount} {language === 'en' ? 'promos' : 'ቅናሽ'}
                    </span>
                  </div>
                  <div className="mt-2">
                    <p className="truncate text-xs font-semibold text-charcoal">
                      {language === 'en' ? 'Store Setup' : 'መደብር'}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[#71717A]">
                      {language === 'en' ? 'Banks, hero & map' : 'ባንኮች እና ካርታ'}
                    </p>
                  </div>
                </button>

                {/* Tile 6: Staff / Workspace */}
                <button
                  type="button"
                  onClick={() => onNavigateTab(isOwner ? 'staff' : 'workspace')}
                  className="group flex min-h-[92px] flex-col justify-between rounded-xl border border-border bg-background p-3 text-left transition-colors hover:border-accent-strong hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    {isOwner ? <Users className="h-4 w-4 text-charcoal" /> : <Briefcase className="h-4 w-4 text-charcoal" />}
                    <span className="font-mono text-[10px] font-semibold text-accent-strong tabular-nums">
                      {isOwner ? '5 depts' : 'Tasks'}
                    </span>
                  </div>
                  <div className="mt-2">
                    <p className="truncate text-xs font-semibold text-charcoal">
                      {isOwner
                        ? language === 'en'
                          ? 'Staff & Depts'
                          : 'ሰራተኞች'
                        : language === 'en'
                          ? 'Workspace'
                          : 'የስራ ቦታ'}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[#71717A]">
                      {isOwner
                        ? language === 'en'
                          ? 'Roles & permissions'
                          : 'ሚና እና ፈቃድ'
                        : language === 'en'
                          ? 'Tasks & handoffs'
                          : 'ተግባራት'}
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}
        </section>
        </div>
      </div>

      {/* Bottom Sheet: Notifications Center */}
      {showNotificationsSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal/45 backdrop-blur-[1px] sm:items-center sm:p-4"
          onClick={() => setShowNotificationsSheet(false)}
        >
          <div
            className="flex max-h-[82vh] w-full max-w-lg flex-col rounded-t-3xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-charcoal">
                  {language === 'en' ? 'Store Notifications' : 'የመደብር ማሳወቂያዎች'}
                </h3>
                <p className="text-xs text-[#71717A] tabular-nums">
                  {unreadNotifications.length} unread alerts
                </p>
              </div>
              <div className="flex items-center gap-2">
                {unreadNotifications.length > 0 && onMarkNotificationsRead && (
                  <button
                    type="button"
                    onClick={() => onMarkNotificationsRead()}
                    className="min-h-[36px] rounded-xl bg-accent-soft px-3 text-xs font-semibold text-accent-strong"
                  >
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowNotificationsSheet(false)}
                  aria-label="Close notifications"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#52525B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {notifications.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#71717A]">
                  No notifications recorded yet.
                </p>
              ) : (
                notifications.slice(0, 20).map((alert) => (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => handleNotificationTap(alert)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                      alert.isRead
                        ? 'border-[#E5E7EB] bg-white opacity-75 hover:opacity-100'
                        : 'border-accent-strong/30 bg-accent-soft/50 hover:border-accent-strong'
                    }`}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-charcoal text-white">
                      <Bell className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-bold text-charcoal">
                          {language === 'en' ? alert.title : alert.titleAm}
                        </p>
                        {!alert.isRead && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-charcoal" />
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-[#52525B]">
                        {language === 'en' ? alert.body : alert.bodyAm}
                      </p>
                      <p className="mt-1 font-mono text-[10px] text-[#71717A] tabular-nums">
                        {new Date(alert.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Sheet: Quick Action (+) Launcher */}
      {showQuickActionSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal/45 backdrop-blur-[1px] sm:items-center sm:p-4"
          onClick={() => setShowQuickActionSheet(false)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#E5E7EB] sm:hidden" />
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-charcoal">
                  {language === 'en' ? 'Quick Action' : 'ፈጣን ተግባር'}
                </h3>
                <p className="text-xs text-[#71717A]">
                  Jump straight into a studio workflow
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQuickActionSheet(false)}
                aria-label="Close quick actions"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#52525B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setShowQuickActionSheet(false);
                  onNavigateTab('inventory', { inventorySubTab: 'upload', focusUpload: true });
                }}
                className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E5E7EB] bg-background px-3.5 py-2.5 text-left hover:border-accent-strong"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-charcoal text-white">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-charcoal">Upload Garment with AI</p>
                  <p className="text-[11px] text-[#71717A]">
                    Auto-tag fabric, colors, size matrix & publish
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-[#71717A]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowQuickActionSheet(false);
                  onNavigateTab('inventory', { inventorySubTab: 'pos' });
                }}
                className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E5E7EB] bg-background px-3.5 py-2.5 text-left hover:border-accent-strong"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-success text-white">
                  <Store className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-charcoal">Record Walk-In Shop Sale</p>
                  <p className="text-[11px] text-[#71717A]">
                    Deduct branch inventory & log POS payment
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-[#71717A]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowQuickActionSheet(false);
                  onNavigateTab('store', { storeSubTab: 'promos' });
                }}
                className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E5E7EB] bg-background px-3.5 py-2.5 text-left hover:border-accent-strong"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-charcoal text-white">
                  <Tag className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-charcoal">Create Promo Code</p>
                  <p className="text-[11px] text-[#71717A]">
                    Launch percentage or ETB checkout discount
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-[#71717A]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowQuickActionSheet(false);
                  onNavigateTab('inventory', { inventorySubTab: 'stocks' });
                }}
                className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E5E7EB] bg-background px-3.5 py-2.5 text-left hover:border-accent-strong"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-accent-strong">
                  <FolderPlus className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-charcoal">Add Store Category</p>
                  <p className="text-[11px] text-[#71717A]">
                    Organize Women, Men, or Kids collections
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-[#71717A]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowQuickActionSheet(false);
                  onNavigateTab('workspace');
                }}
                className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E5E7EB] bg-background px-3.5 py-2.5 text-left hover:border-accent-strong"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-charcoal text-white">
                  <Briefcase className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-charcoal">Open Workspace Hub</p>
                  <p className="text-[11px] text-[#71717A]">
                    Assign shift tasks & view staff audit feed
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-[#71717A]" />
              </button>

              {isOwner && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setShowQuickActionSheet(false);
                      onNavigateTab('store', { storeSubTab: 'hero' });
                    }}
                    className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E5E7EB] bg-background px-3.5 py-2.5 text-left hover:border-accent-strong"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-accent-strong">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-charcoal">Customize Hero & Outfit Pairings</p>
                      <p className="text-[11px] text-[#71717A]">
                        Set department hero, trending picks & “Pair This With”
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-[#71717A]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowQuickActionSheet(false);
                      onNavigateTab('staff');
                    }}
                    className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E5E7EB] bg-background px-3.5 py-2.5 text-left hover:border-accent-strong"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-charcoal text-white">
                      <Users className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-charcoal">Manage Staff & Departments</p>
                      <p className="text-[11px] text-[#71717A]">
                        Invite merchants, reassign branches & edit permissions
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-[#71717A]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowQuickActionSheet(false);
                      onNavigateTab('audit');
                    }}
                    className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-accent-border bg-accent-soft px-3.5 py-2.5 text-left hover:border-accent-strong"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-charcoal text-white">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-charcoal">Project Audit &amp; Upgrade Center</p>
                      <p className="text-[11px] text-[#71717A]">
                        Full scorecard, security gaps, roadmap &amp; Markdown/PDF reports
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-[#71717A]" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Payment Proof Preview Modal */}
      {proofPreviewOrder && proofPreviewOrder.paymentProofImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/60 p-4 backdrop-blur-[1px]"
          onClick={() => setProofPreviewOrder(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
              <div>
                <p className="font-mono text-xs font-bold text-charcoal">
                  #{proofPreviewOrder.id} · Transfer Receipt
                </p>
                <p className="text-[11px] text-[#71717A]">
                  {proofPreviewOrder.customerName} · ETB{' '}
                  {proofPreviewOrder.total.toLocaleString('en-US')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProofPreviewOrder(null)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#52525B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-background p-3">
              <img
                src={proofPreviewOrder.paymentProofImage}
                alt={`Payment slip for ${proofPreviewOrder.id}`}
                width={600}
                height={800}
                loading="lazy"
                decoding="async"
                className="max-h-[60vh] w-full rounded-xl object-contain"
              />
            </div>
            {onVerifyOrderPayment && (
              <div className="flex gap-2 border-t border-[#E5E7EB] p-3">
                <button
                  type="button"
                  onClick={() => {
                    const id = proofPreviewOrder.id;
                    setProofPreviewOrder(null);
                    void handleOneTapPaymentDecision(id, 'verified');
                  }}
                  className="min-h-[44px] flex-1 rounded-xl bg-charcoal text-xs font-semibold text-white hover:bg-accent-strong"
                >
                  Verify Payment
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = proofPreviewOrder.id;
                    setProofPreviewOrder(null);
                    void handleOneTapPaymentDecision(id, 'rejected');
                  }}
                  className="min-h-[44px] rounded-xl bg-[#FEF2F2] px-4 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2]"
                >
                  Reject
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Full Product Preview & Details Modal (for Approval Review) */}
      <AdminProductPreviewModal
        key={previewProduct?.id ?? 'dash-prev-none'}
        product={previewProduct}
        language={language}
        isOwner={isOwner}
        onClose={() => setPreviewProduct(null)}
        onEdit={onInspectProduct ? (prod) => onInspectProduct(prod.id) : undefined}
        onApproveProduct={onApproveProduct}
        onToast={onToast}
      />
    </div>
  );
}
