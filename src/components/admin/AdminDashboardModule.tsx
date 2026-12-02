import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CreditCard,
  Download,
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
  TrendingUp,
  Truck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  AppNotification,
  AuthUser,
  colorSwatchHex,
  Department,
  formatPaymentMethodLabel,
  Language,
  OrderStatus,
  Product,
  PromoCode,
  ShopSale,
  StockMovement,
  StoreCategory,
  StoreOrder,
  SupportMessage,
} from '../../data/belikaCatalog';

export type AdminModuleTab =
  | 'dashboard'
  | 'workspace'
  | 'orders'
  | 'inventory'
  | 'staff'
  | 'store'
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
  registeredCustomers: AuthUser[];
  notifications: AppNotification[];
  movements: StockMovement[];
  waitlistPendingCount: number;
  exportingCsvType: 'sales' | 'inventory' | null;
  onNavigateTab: (
    tab: AdminModuleTab,
    options?: {
      ordersSubTab?: 'orders' | 'messages' | 'customers' | 'waitlist';
      inventorySubTab?: 'catalog' | 'pos' | 'categories';
      storeSubTab?: 'location' | 'payments' | 'social' | 'promos' | 'system';
      approvalFilter?: 'all' | 'pending_approval' | 'rejected';
      lowStockOnly?: boolean;
      focusedOrderId?: string;
      focusUpload?: boolean;
    },
  ) => void;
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
  onToast: (type: 'info' | 'error', text: string) => void;
}

type ActionQueueFilter = 'all' | 'approvals' | 'payments' | 'disputes' | 'stock';

export function AdminDashboardModule({
  language,
  currentUser,
  products,
  orders,
  shopSales,
  supportMessages,
  categories,
  promos,
  registeredCustomers,
  notifications,
  movements,
  waitlistPendingCount,
  exportingCsvType,
  onNavigateTab,
  onApproveProduct,
  onVerifyOrderPayment,
  onUpdateOrderStatus,
  onReplySupport,
  onAdjustStock,
  onMarkNotificationsRead,
  onDownloadCsvReport,
  onToast,
}: AdminDashboardModuleProps) {
  const isOwner = currentUser.role === 'owner';
  const isBranchScoped =
    !isOwner &&
    (currentUser.assignedBranch === 'Men' ||
      currentUser.assignedBranch === 'Women' ||
      currentUser.assignedBranch === 'Kids');
  const scopedBranch: Exclude<Department, 'All'> | null = isBranchScoped
    ? (currentUser.assignedBranch as Exclude<Department, 'All'>)
    : null;

  const [queueFilter, setQueueFilter] = useState<ActionQueueFilter>('all');
  const [fulfillmentOpen, setFulfillmentOpen] = useState(true);
  const [queueOpen, setQueueOpen] = useState(true);
  const [showNotificationsSheet, setShowNotificationsSheet] = useState(false);
  const [showQuickActionSheet, setShowQuickActionSheet] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [rejectDrafts, setRejectDrafts] = useState<Record<string, string>>({});
  const [rejectPromptProductId, setRejectPromptProductId] = useState<string | null>(null);
  const [proofPreviewOrder, setProofPreviewOrder] = useState<StoreOrder | null>(null);
  const [quickReplyDrafts, setQuickReplyDrafts] = useState<Record<string, string>>({});
  const [replyOpenMsgId, setReplyOpenMsgId] = useState<string | null>(null);

  const unreadNotifications = useMemo(
    () =>
      notifications.filter((n) => {
        if (n.isRead) return false;
        if (!scopedBranch) return true;
        return !n.department || n.department === 'All' || n.department === scopedBranch;
      }),
    [notifications, scopedBranch],
  );

  // Scoped datasets honoring existing branch isolation rules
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

  // KPI Metrics (100% grounded in SQLite state)
  const metrics = useMemo(() => {
    const validOrders = scopedOrders.filter((o) => o.status !== 'cancelled');
    const onlineRevenue = validOrders.reduce((sum, o) => sum + o.total, 0);
    const walkInRevenue = scopedShopSales.reduce((sum, s) => sum + s.totalAmount, 0);
    const totalRevenue = onlineRevenue + walkInRevenue;

    const requestedCount = scopedOrders.filter((o) => o.status === 'requested').length;
    const confirmedCount = scopedOrders.filter((o) => o.status === 'confirmed').length;
    const outForDeliveryCount = scopedOrders.filter((o) => o.status === 'out-for-delivery').length;
    const completedCount = scopedOrders.filter((o) => o.status === 'completed').length;
    const cancelledCount = scopedOrders.filter((o) => o.status === 'cancelled').length;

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
    const baseAudience = Math.max(registeredCustomers.length, uniqueBuyerContacts.size, 1);
    const conversionRate =
      validOrders.length > 0
        ? Math.min(100, Math.round((uniqueBuyerContacts.size / baseAudience) * 100))
        : 0;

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
    };
  }, [scopedOrders, scopedShopSales, registeredCustomers.length]);

  // Action-Required Queue Items
  const pendingApprovalProducts = useMemo(
    () => scopedProducts.filter((p) => (p.approvalStatus ?? 'approved') === 'pending_approval'),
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
      for (const variant of product.variants ?? []) {
        if (variant.stock <= 2) {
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

  const queueCounts = useMemo(
    () => ({
      approvals: pendingApprovalProducts.length,
      payments: metrics.pendingVerificationOrders.length,
      disputes: openDisputes.length,
      stock: lowStockItems.length + rejectedOrFlaggedProducts.length,
      all:
        pendingApprovalProducts.length +
        metrics.pendingVerificationOrders.length +
        openDisputes.length +
        lowStockItems.length +
        rejectedOrFlaggedProducts.length,
    }),
    [
      pendingApprovalProducts.length,
      metrics.pendingVerificationOrders.length,
      openDisputes.length,
      lowStockItems.length,
      rejectedOrFlaggedProducts.length,
    ],
  );

  const activePromosCount = useMemo(() => promos.filter((p) => p.active).length, [promos]);
  const publishedProductsCount = useMemo(
    () =>
      scopedProducts.filter(
        (p) => p.status !== 'draft' && (p.approvalStatus ?? 'approved') === 'approved',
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
    const res = onAdjustStock(productId, variantId, 5, 'restock');
    onToast(
      res.ok ? 'info' : 'error',
      res.message || (res.ok ? `Added +5 stock to ${label}.` : 'Could not adjust stock.'),
    );
  };

  const handleNotificationTap = (alert: AppNotification) => {
    onMarkNotificationsRead?.(alert.id);
    setShowNotificationsSheet(false);
    if (alert.kind === 'support') {
      onNavigateTab('orders', { ordersSubTab: 'messages', focusedOrderId: alert.orderId });
    } else if (alert.kind === 'approval') {
      onNavigateTab('inventory', {
        inventorySubTab: 'catalog',
        approvalFilter: 'pending_approval',
      });
    } else if (alert.kind === 'sale') {
      onNavigateTab('inventory', { inventorySubTab: 'pos' });
    } else if (alert.kind === 'stock') {
      onNavigateTab('inventory', { inventorySubTab: 'catalog', lowStockOnly: true });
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
    <div className="min-h-full bg-[#F8FAFC] text-[#0F172A]">
      {/* Sticky Top Workspace Header */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-[#FFFFFF]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-[#166534]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#166534]" />
                {language === 'en' ? 'Live Store' : 'ቀጥታ መደብር'}
              </span>
              <span className="truncate text-[11px] font-medium text-[#64748B]">
                {isOwner
                  ? language === 'en'
                    ? 'All Branches · Owner'
                    : 'ሁሉም ቅርንጫፎች'
                  : `${currentUser.assignedBranch} Branch`}
              </span>
            </div>
            <h1 className="mt-0.5 truncate text-lg font-bold tracking-tight text-[#0F172A] sm:text-xl">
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
            {/* Profile Avatar Pill */}
            <button
              type="button"
              onClick={() => onNavigateTab('profile')}
              aria-label={language === 'en' ? 'Open my profile' : 'የግል መገለጫ'}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-2 transition-colors hover:border-[#4F46E5]"
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#EEF2FF] text-[11px] font-extrabold text-[#4F46E5]">
                {currentUser.avatarUrl ? (
                  <img
                    src={currentUser.avatarUrl}
                    alt={currentUser.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  (currentUser.name || 'BL')
                    .trim()
                    .split(/\s+/)
                    .map((p) => p[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()
                )}
              </div>
              <span className="hidden max-w-[90px] truncate pr-1 text-xs font-semibold text-[#0F172A] md:inline">
                {currentUser.name.split(' ')[0]}
              </span>
            </button>

            {/* Notifications Drawer Trigger */}
            <button
              type="button"
              onClick={() => setShowNotificationsSheet(true)}
              aria-label={language === 'en' ? 'Open notifications' : 'ማሳወቂያዎችን ክፈት'}
              className="relative inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] text-[#0F172A] transition-colors hover:border-[#4F46E5] hover:text-[#4F46E5] active:scale-[0.98]"
            >
              <Bell className="h-5 w-5" />
              {unreadNotifications.length > 0 && (
                <span className="absolute -top-1 -right-1 inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#4F46E5] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-white tabular-nums">
                  {unreadNotifications.length > 99 ? '99+' : unreadNotifications.length}
                </span>
              )}
            </button>

            {/* Quick-Action + Button */}
            <button
              type="button"
              onClick={() => setShowQuickActionSheet(true)}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#1E293B] active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">
                {language === 'en' ? 'Quick Action' : 'ፈጣን ተግባር'}
              </span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-5 px-4 py-4 sm:px-6 sm:py-6">
        {/* 1. Horizontal Swipeable KPI Strip (4 Cards) */}
        <section aria-label={language === 'en' ? 'Key Performance Indicators' : 'ዋና አመልካቾች'}>
          <div className="scrollbar-none -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
            {/* KPI 1: Revenue */}
            <button
              type="button"
              onClick={() => onNavigateTab('inventory', { inventorySubTab: 'pos' })}
              className="min-w-[240px] shrink-0 snap-start rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-[#4F46E5] sm:min-w-0"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#64748B]">
                  {language === 'en' ? 'Gross Revenue' : 'ጠቅላላ ሽያጭ'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold text-[#166534]">
                  <TrendingUp className="h-3 w-3" />
                  Live
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
                ETB {metrics.totalRevenue.toLocaleString('en-US')}
              </p>
              <p className="mt-1.5 truncate text-[11px] text-[#64748B] tabular-nums">
                Online {metrics.onlineRevenue.toLocaleString('en-US')} · POS{' '}
                {metrics.walkInRevenue.toLocaleString('en-US')}
              </p>
            </button>

            {/* KPI 2: Active Orders */}
            <button
              type="button"
              onClick={() => onNavigateTab('orders', { ordersSubTab: 'orders' })}
              className="min-w-[230px] shrink-0 snap-start rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-[#4F46E5] sm:min-w-0"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#64748B]">
                  {language === 'en' ? 'Active Orders' : 'ንቁ ትዕዛዞች'}
                </span>
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    metrics.requestedCount > 0
                      ? 'bg-[#FEF3C7] text-[#92400E]'
                      : 'bg-[#DCFCE7] text-[#166534]'
                  }`}
                >
                  {metrics.requestedCount > 0
                    ? `${metrics.requestedCount} New`
                    : language === 'en'
                      ? 'On Track'
                      : 'በጥሩ ሁኔታ'}
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
                {metrics.activeOrdersCount}
              </p>
              <p className="mt-1.5 truncate text-[11px] text-[#64748B] tabular-nums">
                {metrics.confirmedCount} Packing · {metrics.outForDeliveryCount} Out for delivery
              </p>
            </button>

            {/* KPI 3: Pending Payouts / Transfer Review */}
            <button
              type="button"
              onClick={() => {
                setQueueFilter('payments');
                setQueueOpen(true);
              }}
              className="min-w-[240px] shrink-0 snap-start rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-[#4F46E5] sm:min-w-0"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#64748B]">
                  {language === 'en' ? 'Pending Payouts' : 'ክፍያ ማረጋገጫ'}
                </span>
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                    metrics.pendingVerificationOrders.length > 0
                      ? 'bg-[#FEF3C7] text-[#92400E]'
                      : 'bg-[#DCFCE7] text-[#166534]'
                  }`}
                >
                  {metrics.pendingVerificationOrders.length}{' '}
                  {language === 'en' ? 'Checks' : 'ማጣሪያ'}
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
                ETB {metrics.pendingPayoutAmount.toLocaleString('en-US')}
              </p>
              <p className="mt-1.5 truncate text-[11px] text-[#64748B]">
                {metrics.pendingVerificationOrders.length > 0
                  ? language === 'en'
                    ? 'Telebirr / Bank transfers awaiting review'
                    : 'የባንክ/ቴሌብር ማረጋገጫ የሚጠብቁ'
                  : language === 'en'
                    ? 'All non-COD transfers reconciled'
                    : 'ሁሉም ክፍያዎች ተረጋግጠዋል'}
              </p>
            </button>

            {/* KPI 4: Conversion & Fulfillment */}
            <button
              type="button"
              onClick={() => onNavigateTab('orders', { ordersSubTab: 'customers' })}
              className="min-w-[220px] shrink-0 snap-start rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-[#4F46E5] sm:min-w-0"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#64748B]">
                  {language === 'en' ? 'Conversion Rate' : 'የግዢ ምጣኔ'}
                </span>
                <span className="inline-flex items-center rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-bold text-[#4F46E5] tabular-nums">
                  {metrics.fulfillmentRate}% Fulfilled
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
                {metrics.conversionRate}%
              </p>
              <p className="mt-1.5 truncate text-[11px] text-[#64748B] tabular-nums">
                {metrics.uniqueBuyerCount} active buyers · {registeredCustomers.length} accounts
              </p>
            </button>
          </div>
        </section>

        {/* 2. Order Fulfillment Progress Bar Card */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <button
            type="button"
            onClick={() => setFulfillmentOpen((prev) => !prev)}
            className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3 text-left sm:px-5"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#4F46E5]">
                <Truck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-[#0F172A]">
                  {language === 'en' ? 'Order Fulfillment Pipeline' : 'የትዕዛዝ አፈጻጸም ሂደት'}
                </h2>
                <p className="text-xs text-[#64748B] tabular-nums">
                  {metrics.completedCount} of {metrics.totalNonCancelled} active orders completed (
                  {metrics.fulfillmentRate}%)
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="rounded-full bg-[#EEF2FF] px-2.5 py-1 font-mono text-xs font-bold text-[#4F46E5] tabular-nums">
                {metrics.fulfillmentRate}%
              </span>
              {fulfillmentOpen ? (
                <ChevronUp className="h-4 w-4 text-[#64748B]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#64748B]" />
              )}
            </div>
          </button>

          {fulfillmentOpen && (
            <div className="border-t border-[#E2E8F0] px-4 py-4 sm:px-5">
              {/* Segmented Horizontal Progress Bar */}
              <div
                className="flex h-3 w-full overflow-hidden rounded-full bg-[#F1F5F9]"
                role="progressbar"
                aria-valuenow={metrics.fulfillmentRate}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                {metrics.totalNonCancelled === 0 ? (
                  <div className="h-full w-full bg-[#E2E8F0]" />
                ) : (
                  <>
                    {completedPct > 0 && (
                      <div
                        style={{ width: `${completedPct}%` }}
                        className="h-full bg-[#16A34A] transition-all"
                        title={`Completed: ${metrics.completedCount}`}
                      />
                    )}
                    {deliveryPct > 0 && (
                      <div
                        style={{ width: `${deliveryPct}%` }}
                        className="h-full bg-[#4F46E5] transition-all"
                        title={`Out for delivery: ${metrics.outForDeliveryCount}`}
                      />
                    )}
                    {confirmedPct > 0 && (
                      <div
                        style={{ width: `${confirmedPct}%` }}
                        className="h-full bg-[#0F172A] transition-all"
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
              <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={() => onNavigateTab('orders', { ordersSubTab: 'orders' })}
                  className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-left hover:border-[#4F46E5]"
                >
                  <span className="flex items-center gap-1.5 text-xs font-medium text-[#475569]">
                    <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                    Requested
                  </span>
                  <span className="font-mono text-xs font-bold text-[#0F172A] tabular-nums">
                    {metrics.requestedCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('orders', { ordersSubTab: 'orders' })}
                  className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-left hover:border-[#4F46E5]"
                >
                  <span className="flex items-center gap-1.5 text-xs font-medium text-[#475569]">
                    <span className="h-2 w-2 rounded-full bg-[#0F172A]" />
                    Packing
                  </span>
                  <span className="font-mono text-xs font-bold text-[#0F172A] tabular-nums">
                    {metrics.confirmedCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('orders', { ordersSubTab: 'orders' })}
                  className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-left hover:border-[#4F46E5]"
                >
                  <span className="flex items-center gap-1.5 text-xs font-medium text-[#475569]">
                    <span className="h-2 w-2 rounded-full bg-[#4F46E5]" />
                    In Transit
                  </span>
                  <span className="font-mono text-xs font-bold text-[#0F172A] tabular-nums">
                    {metrics.outForDeliveryCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('orders', { ordersSubTab: 'orders' })}
                  className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-left hover:border-[#4F46E5]"
                >
                  <span className="flex items-center gap-1.5 text-xs font-medium text-[#475569]">
                    <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                    Delivered
                  </span>
                  <span className="font-mono text-xs font-bold text-[#0F172A] tabular-nums">
                    {metrics.completedCount}
                  </span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* 3. Action-Required Queue (Approvals, Payments, Disputes, Flagged / Low Stock) */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
            <button
              type="button"
              onClick={() => setQueueOpen((prev) => !prev)}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  queueCounts.all > 0
                    ? 'bg-[#FFE4E6] text-[#9F1239]'
                    : 'bg-[#DCFCE7] text-[#166534]'
                }`}
              >
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-sm font-bold text-[#0F172A]">
                    {language === 'en' ? 'Action-Required Queue' : 'አፋጣኝ እርምጃ የሚጠብቁ'}
                  </h2>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                      queueCounts.all > 0
                        ? 'bg-[#FFE4E6] text-[#9F1239]'
                        : 'bg-[#DCFCE7] text-[#166534]'
                    }`}
                  >
                    {queueCounts.all}
                  </span>
                </div>
                <p className="truncate text-xs text-[#64748B]">
                  {language === 'en'
                    ? 'Approvals, transfer proofs, customer disputes & flagged stock'
                    : 'የእቃ ማረጋገጫ፣ የክፍያ ማጣሪያ፣ ጥያቄዎች እና ክምችት'}
                </p>
              </div>
              {queueOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-[#64748B]" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-[#64748B]" />
              )}
            </button>
          </div>

          {queueOpen && (
            <div className="border-t border-[#E2E8F0] px-4 pt-3 pb-4 sm:px-5">
              {/* Filter Tabs */}
              <div className="scrollbar-none -mx-1 mb-3.5 flex gap-1.5 overflow-x-auto px-1 pb-1">
                {(
                  [
                    { id: 'all', label: 'All', count: queueCounts.all },
                    { id: 'approvals', label: 'Approvals', count: queueCounts.approvals },
                    { id: 'payments', label: 'Transfers', count: queueCounts.payments },
                    { id: 'disputes', label: 'Disputes', count: queueCounts.disputes },
                    { id: 'stock', label: 'Flagged Stock', count: queueCounts.stock },
                  ] as const
                ).map((pill) => {
                  const active = queueFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setQueueFilter(pill.id)}
                      className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#4F46E5] text-white'
                          : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#0F172A] hover:text-[#0F172A]'
                      }`}
                    >
                      <span>{pill.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums ${
                          active ? 'bg-white/20 text-white' : 'bg-[#E2E8F0] text-[#0F172A]'
                        }`}
                      >
                        {pill.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {queueCounts.all === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-4 py-8 text-center">
                  <CheckCircle2 className="h-8 w-8 text-[#166534]" />
                  <p className="mt-2 text-sm font-bold text-[#0F172A]">
                    {language === 'en' ? 'Queue is completely clear' : 'ሁሉም ስራዎች ተጠናቀዋል'}
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    {language === 'en'
                      ? 'No pending approvals, unverified transfers, open disputes, or critical low-stock variants.'
                      : 'ምንም የሚጠበቅ ማረጋገጫ ወይም አስቸኳይ ክምችት የለም።'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {/* A. Pending Merchant Product Approvals */}
                  {(queueFilter === 'all' || queueFilter === 'approvals') &&
                    pendingApprovalProducts.map((prod) => (
                      <div
                        key={`queue-app-${prod.id}`}
                        className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                      >
                        <div className="flex items-start gap-3">
                          <div className="h-14 w-12 shrink-0 overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
                            {prod.images?.[0] ? (
                              <img
                                src={prod.images[0]}
                                alt={prod.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[#94A3B8]">
                                <Package className="h-4 w-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold uppercase text-[#92400E]">
                                Vendor Approval
                              </span>
                              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#475569] border border-[#E2E8F0]">
                                {prod.department}
                              </span>
                            </div>
                            <p className="mt-1 truncate text-sm font-bold text-[#0F172A]">
                              {prod.name}
                            </p>
                            <p className="mt-0.5 text-xs text-[#64748B] tabular-nums">
                              ETB {prod.price.toLocaleString('en-US')} ·{' '}
                              {prod.submittedBy ? `By ${prod.submittedBy}` : prod.category}
                            </p>
                          </div>
                        </div>

                        {rejectPromptProductId === prod.id && (
                          <div className="mt-3 flex gap-2">
                            <input
                              value={rejectDrafts[prod.id] ?? ''}
                              onChange={(e) =>
                                setRejectDrafts((prev) => ({
                                  ...prev,
                                  [prod.id]: e.target.value,
                                }))
                              }
                              placeholder="Reason for revision (optional)…"
                              className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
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
                              className="min-h-[40px] shrink-0 rounded-xl bg-[#9F1239] px-3 text-xs font-semibold text-white disabled:opacity-50"
                            >
                              Send Reject
                            </button>
                          </div>
                        )}

                        <div className="mt-3 flex flex-wrap gap-2">
                          {isOwner && onApproveProduct ? (
                            <>
                              <button
                                type="button"
                                disabled={busyActionId === `prod-${prod.id}`}
                                onClick={() => void handleOneTapApproveProduct(prod.id, 'approved')}
                                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B] disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#4ADE80]" />
                                <span>Approve & Publish</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setRejectPromptProductId((prev) =>
                                    prev === prod.id ? null : prod.id,
                                  )
                                }
                                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#FFE4E6] bg-[#FFE4E6]/60 px-3 text-xs font-semibold text-[#9F1239] hover:bg-[#FFE4E6]"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>Reject</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                onNavigateTab('inventory', { approvalFilter: 'pending_approval' })
                              }
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F172A]"
                            >
                              <span>Inspect in Catalog</span>
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}

                  {/* B. Unverified Bank / Telebirr / Chapa Transfers & Requested Orders */}
                  {(queueFilter === 'all' || queueFilter === 'payments') &&
                    metrics.pendingVerificationOrders.map((order) => (
                      <div
                        key={`queue-pay-${order.id}`}
                        className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold uppercase text-[#92400E]">
                                Payment Review
                              </span>
                              <span className="font-mono text-xs font-bold text-[#0F172A]">
                                #{order.id}
                              </span>
                            </div>
                            <p className="mt-1 text-sm font-bold text-[#0F172A]">
                              {order.customerName} ·{' '}
                              <span className="font-mono tabular-nums text-[#4F46E5]">
                                ETB {order.total.toLocaleString('en-US')}
                              </span>
                            </p>
                            <p className="mt-0.5 text-xs text-[#64748B]">
                              {formatPaymentMethodLabel(order.paymentMethod, language)}
                              {order.paymentReference ? ` · Ref: ${order.paymentReference}` : ''}
                            </p>
                          </div>

                          {order.paymentProofImage && (
                            <button
                              type="button"
                              onClick={() => setProofPreviewOrder(order)}
                              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-[#4F46E5] hover:border-[#4F46E5]"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              <span>View Slip</span>
                            </button>
                          )}
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          {onVerifyOrderPayment && (
                            <>
                              <button
                                type="button"
                                disabled={busyActionId === `pay-${order.id}`}
                                onClick={() => void handleOneTapPaymentDecision(order.id, 'verified')}
                                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B] disabled:opacity-50"
                              >
                                <ShieldCheck className="h-3.5 w-3.5 text-[#4ADE80]" />
                                <span>Verify Transfer</span>
                              </button>
                              {order.paymentStatus !== 'rejected' && (
                                <button
                                  type="button"
                                  disabled={busyActionId === `pay-${order.id}`}
                                  onClick={() =>
                                    void handleOneTapPaymentDecision(order.id, 'rejected')
                                  }
                                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#FFE4E6] bg-[#FFE4E6]/60 px-3 text-xs font-semibold text-[#9F1239] hover:bg-[#FFE4E6]"
                                >
                                  <span>Reject</span>
                                </button>
                              )}
                            </>
                          )}
                          {order.status === 'requested' && (
                            <button
                              type="button"
                              disabled={busyActionId === `ord-${order.id}`}
                              onClick={() => void handleOneTapConfirmOrder(order.id)}
                              className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F172A] hover:border-[#4F46E5]"
                            >
                              Confirm Order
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
                        className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-full bg-[#FFE4E6] px-2 py-0.5 text-[10px] font-bold uppercase text-[#9F1239]">
                                Open Dispute / Inquiry
                              </span>
                              {msg.orderId && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onNavigateTab('orders', {
                                      ordersSubTab: 'orders',
                                      focusedOrderId: msg.orderId,
                                    })
                                  }
                                  className="font-mono text-[11px] font-bold text-[#4F46E5] underline"
                                >
                                  #{msg.orderId}
                                </button>
                              )}
                            </div>
                            <p className="mt-1 text-sm font-bold text-[#0F172A]">
                              {msg.customerName} · {msg.topic}
                            </p>
                            <p className="mt-1 line-clamp-2 text-xs text-[#475569]">{msg.message}</p>
                          </div>
                        </div>

                        {replyOpenMsgId === msg.id && (
                          <div className="mt-3 flex gap-2">
                            <input
                              value={quickReplyDrafts[msg.id] ?? ''}
                              onChange={(e) =>
                                setQuickReplyDrafts((prev) => ({
                                  ...prev,
                                  [msg.id]: e.target.value,
                                }))
                              }
                              placeholder="Write customer resolution note…"
                              className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={busyActionId === `sup-${msg.id}`}
                              onClick={() => void handleOneTapResolveSupport(msg)}
                              className="min-h-[40px] shrink-0 rounded-xl bg-[#4F46E5] px-3 text-xs font-semibold text-white"
                            >
                              Send & Close
                            </button>
                          </div>
                        )}

                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyActionId === `sup-${msg.id}`}
                            onClick={() => void handleOneTapResolveSupport(msg)}
                            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#4ADE80]" />
                            <span>Quick Resolve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setReplyOpenMsgId((prev) => (prev === msg.id ? null : msg.id))
                            }
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F172A] hover:border-[#4F46E5]"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span>Reply</span>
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
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="rounded-full bg-[#FFE4E6] px-2 py-0.5 text-[10px] font-bold uppercase text-[#9F1239]">
                              Flagged / Rejected
                            </span>
                            <p className="mt-1 truncate text-sm font-bold text-[#0F172A]">
                              {prod.name}
                            </p>
                            {prod.approvalNote && (
                              <p className="mt-0.5 truncate text-xs text-[#9F1239]">
                                Note: {prod.approvalNote}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onNavigateTab('inventory', { approvalFilter: 'rejected' })
                            }
                            className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F172A] hover:border-[#4F46E5]"
                          >
                            <span>Review Item</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}

                      {lowStockItems.slice(0, queueFilter === 'stock' ? 12 : 4).map((item) => (
                        <div
                          key={`queue-stk-${item.product.id}-${item.variantId}`}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
                              {item.product.images?.[0] ? (
                                <img
                                  src={item.product.images[0]}
                                  alt={item.product.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-[#94A3B8]">
                                  <Package className="h-4 w-4" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                    item.stock === 0
                                      ? 'bg-[#FFE4E6] text-[#9F1239]'
                                      : 'bg-[#FEF3C7] text-[#92400E]'
                                  }`}
                                >
                                  {item.stock === 0 ? 'Out of Stock' : `Low Stock (${item.stock})`}
                                </span>
                              </div>
                              <p className="mt-1 truncate text-xs font-bold text-[#0F172A]">
                                {item.product.name}
                              </p>
                              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#64748B]">
                                <span
                                  className="h-2.5 w-2.5 rounded-full border border-black/15"
                                  style={{ backgroundColor: colorSwatchHex(item.color) }}
                                />
                                <span>
                                  {item.color} · Size {item.size}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleOneTapQuickRestock(
                                  item.product.id,
                                  item.variantId,
                                  `${item.product.name} (${item.size})`,
                                )
                              }
                              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#0F172A] px-3 text-xs font-semibold text-white hover:bg-[#1E293B]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>+5 Stock</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onNavigateTab('inventory', { lowStockOnly: true })}
                              className="inline-flex min-h-[40px] items-center rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-[#475569] hover:border-[#4F46E5]"
                            >
                              All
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

        {/* 4. 2x3 Quick Management Grid */}
        <section aria-label={language === 'en' ? 'Quick Management Grid' : 'ፈጣን መቆጣጠሪያ'}>
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#64748B]">
              {language === 'en' ? 'Quick Management' : 'ፈጣን አስተዳደር'}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={exportingCsvType !== null}
                onClick={() => void onDownloadCsvReport('sales')}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[11px] font-semibold text-[#0F172A] hover:border-[#4F46E5] disabled:opacity-50"
              >
                <Download className="h-3 w-3" />
                <span>{exportingCsvType === 'sales' ? 'Exporting…' : 'Sales CSV'}</span>
              </button>
              <button
                type="button"
                disabled={exportingCsvType !== null}
                onClick={() => void onDownloadCsvReport('inventory')}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[11px] font-semibold text-[#0F172A] hover:border-[#4F46E5] disabled:opacity-50"
              >
                <Download className="h-3 w-3" />
                <span>{exportingCsvType === 'inventory' ? 'Exporting…' : 'Stock CSV'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {/* Tile 1: Catalog & AI Studio */}
            <button
              type="button"
              onClick={() => onNavigateTab('inventory')}
              className="group flex min-h-[118px] flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-[#4F46E5]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#4F46E5]">
                  <Package className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 font-mono text-[10px] font-bold text-[#166534] tabular-nums">
                  {publishedProductsCount} Live
                </span>
              </div>
              <div className="mt-3">
                <p className="text-sm font-bold text-[#0F172A] group-hover:text-[#4F46E5]">
                  Catalog & AI Upload
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
                  {movements.length} stock events
                </p>
              </div>
            </button>

            {/* Tile 2: Orders & Dispatch */}
            <button
              type="button"
              onClick={() => onNavigateTab('orders', { ordersSubTab: 'orders' })}
              className="group flex min-h-[118px] flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-[#4F46E5]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#0F172A]">
                  <ShoppingBag className="h-5 w-5" />
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                    metrics.activeOrdersCount > 0
                      ? 'bg-[#FEF3C7] text-[#92400E]'
                      : 'bg-[#DCFCE7] text-[#166534]'
                  }`}
                >
                  {metrics.activeOrdersCount} Active
                </span>
              </div>
              <div className="mt-3">
                <p className="text-sm font-bold text-[#0F172A] group-hover:text-[#4F46E5]">
                  Orders & Dispatch
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
                  {openDisputes.length} open customer chats
                </p>
              </div>
            </button>

            {/* Tile 3: Walk-In POS */}
            <button
              type="button"
              onClick={() => onNavigateTab('inventory', { inventorySubTab: 'pos' })}
              className="group flex min-h-[118px] flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-[#4F46E5]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#166534]">
                  <Store className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 font-mono text-[10px] font-bold text-[#0F172A] tabular-nums">
                  {scopedShopSales.length} Sales
                </span>
              </div>
              <div className="mt-3">
                <p className="text-sm font-bold text-[#0F172A] group-hover:text-[#4F46E5]">
                  Walk-In POS
                </p>
                <p className="mt-0.5 truncate text-[11px] text-[#64748B] tabular-nums">
                  ETB {metrics.walkInRevenue.toLocaleString('en-US')} recorded
                </p>
              </div>
            </button>

            {/* Tile 4: Waitlist & Restock */}
            <button
              type="button"
              onClick={() => onNavigateTab('orders', { ordersSubTab: 'waitlist' })}
              className="group flex min-h-[118px] flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-[#4F46E5]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#92400E]">
                  <Layers className="h-5 w-5" />
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                    waitlistPendingCount > 0
                      ? 'bg-[#FFE4E6] text-[#9F1239]'
                      : 'bg-[#F1F5F9] text-[#475569]'
                  }`}
                >
                  {waitlistPendingCount} Waiting
                </span>
              </div>
              <div className="mt-3">
                <p className="text-sm font-bold text-[#0F172A] group-hover:text-[#4F46E5]">
                  Restock Waitlist
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
                  {lowStockItems.length} low-stock SKUs
                </p>
              </div>
            </button>

            {/* Tile 5: Promos & Store Control */}
            <button
              type="button"
              onClick={() => onNavigateTab('store', { storeSubTab: 'promos' })}
              className="group flex min-h-[118px] flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-[#4F46E5]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#4F46E5]">
                  <Tag className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 font-mono text-[10px] font-bold text-[#166534] tabular-nums">
                  {activePromosCount} Active
                </span>
              </div>
              <div className="mt-3">
                <p className="text-sm font-bold text-[#0F172A] group-hover:text-[#4F46E5]">
                  Store, Banks & Promos
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
                  {categories.length} categories · Banks & map
                </p>
              </div>
            </button>

            {/* Tile 6: Staff & Departments / Workspace Hub */}
            <button
              type="button"
              onClick={() => onNavigateTab(isOwner ? 'staff' : 'workspace')}
              className="group flex min-h-[118px] flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-[#4F46E5]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-white">
                  {isOwner ? <Users className="h-5 w-5" /> : <Briefcase className="h-5 w-5" />}
                </div>
                <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 font-mono text-[10px] font-bold text-[#4F46E5] tabular-nums">
                  {isOwner ? '5 Depts' : 'Tasks'}
                </span>
              </div>
              <div className="mt-3">
                <p className="text-sm font-bold text-[#0F172A] group-hover:text-[#4F46E5]">
                  {isOwner ? 'Staff & Departments' : 'Workspace Hub'}
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748B]">
                  {isOwner ? 'Roles, matrix & invites' : 'Tasks, activity & handoffs'}
                </p>
              </div>
            </button>
          </div>
        </section>
      </div>

      {/* Bottom Sheet: Notifications Center */}
      {showNotificationsSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0F172A]/45 backdrop-blur-[1px] sm:items-center sm:p-4"
          onClick={() => setShowNotificationsSheet(false)}
        >
          <div
            className="flex max-h-[82vh] w-full max-w-lg flex-col rounded-t-3xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">
                  {language === 'en' ? 'Store Notifications' : 'የመደብር ማሳወቂያዎች'}
                </h3>
                <p className="text-xs text-[#64748B] tabular-nums">
                  {unreadNotifications.length} unread alerts
                </p>
              </div>
              <div className="flex items-center gap-2">
                {unreadNotifications.length > 0 && onMarkNotificationsRead && (
                  <button
                    type="button"
                    onClick={() => onMarkNotificationsRead()}
                    className="min-h-[36px] rounded-xl bg-[#EEF2FF] px-3 text-xs font-semibold text-[#4F46E5]"
                  >
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowNotificationsSheet(false)}
                  aria-label="Close notifications"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] text-[#475569]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {notifications.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#64748B]">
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
                        ? 'border-[#E2E8F0] bg-white opacity-75 hover:opacity-100'
                        : 'border-[#4F46E5]/30 bg-[#EEF2FF]/40 hover:border-[#4F46E5]'
                    }`}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-white">
                      <Bell className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-bold text-[#0F172A]">
                          {language === 'en' ? alert.title : alert.titleAm}
                        </p>
                        {!alert.isRead && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[#4F46E5]" />
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-[#475569]">
                        {language === 'en' ? alert.body : alert.bodyAm}
                      </p>
                      <p className="mt-1 font-mono text-[10px] text-[#64748B] tabular-nums">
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
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0F172A]/45 backdrop-blur-[1px] sm:items-center sm:p-4"
          onClick={() => setShowQuickActionSheet(false)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#E2E8F0] sm:hidden" />
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">
                  {language === 'en' ? 'Quick Action' : 'ፈጣን ተግባር'}
                </h3>
                <p className="text-xs text-[#64748B]">
                  Jump straight into a studio workflow
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQuickActionSheet(false)}
                aria-label="Close quick actions"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] text-[#475569]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setShowQuickActionSheet(false);
                  onNavigateTab('inventory', { inventorySubTab: 'catalog', focusUpload: true });
                }}
                className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-left hover:border-[#4F46E5]"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#4F46E5] text-white">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#0F172A]">Upload Garment with AI</p>
                  <p className="text-[11px] text-[#64748B]">
                    Auto-tag fabric, colors, size matrix & publish
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-[#64748B]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowQuickActionSheet(false);
                  onNavigateTab('inventory', { inventorySubTab: 'pos' });
                }}
                className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-left hover:border-[#4F46E5]"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#166534] text-white">
                  <Store className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#0F172A]">Record Walk-In Shop Sale</p>
                  <p className="text-[11px] text-[#64748B]">
                    Deduct branch inventory & log POS payment
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-[#64748B]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowQuickActionSheet(false);
                  onNavigateTab('store', { storeSubTab: 'promos' });
                }}
                className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-left hover:border-[#4F46E5]"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F172A] text-white">
                  <Tag className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#0F172A]">Create Promo Code</p>
                  <p className="text-[11px] text-[#64748B]">
                    Launch percentage or ETB checkout discount
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-[#64748B]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowQuickActionSheet(false);
                  onNavigateTab('inventory', { inventorySubTab: 'categories' });
                }}
                className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-left hover:border-[#4F46E5]"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EEF2FF] text-[#4F46E5]">
                  <FolderPlus className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#0F172A]">Add Store Category</p>
                  <p className="text-[11px] text-[#64748B]">
                    Organize Women, Men, or Kids collections
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-[#64748B]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowQuickActionSheet(false);
                  onNavigateTab('workspace');
                }}
                className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-left hover:border-[#4F46E5]"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#4F46E5] text-white">
                  <Briefcase className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#0F172A]">Open Workspace Hub</p>
                  <p className="text-[11px] text-[#64748B]">
                    Assign shift tasks & view staff audit feed
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-[#64748B]" />
              </button>

              {isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickActionSheet(false);
                    onNavigateTab('staff');
                  }}
                  className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-left hover:border-[#4F46E5]"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F172A] text-white">
                    <Users className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#0F172A]">Manage Staff & Departments</p>
                    <p className="text-[11px] text-[#64748B]">
                      Invite merchants, reassign branches & edit permissions
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#64748B]" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Payment Proof Preview Modal */}
      {proofPreviewOrder && proofPreviewOrder.paymentProofImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4 backdrop-blur-[1px]"
          onClick={() => setProofPreviewOrder(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <div>
                <p className="font-mono text-xs font-bold text-[#0F172A]">
                  #{proofPreviewOrder.id} · Transfer Receipt
                </p>
                <p className="text-[11px] text-[#64748B]">
                  {proofPreviewOrder.customerName} · ETB{' '}
                  {proofPreviewOrder.total.toLocaleString('en-US')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProofPreviewOrder(null)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] text-[#475569]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-[#F8FAFC] p-3">
              <img
                src={proofPreviewOrder.paymentProofImage}
                alt={`Payment slip for ${proofPreviewOrder.id}`}
                className="max-h-[60vh] w-full rounded-xl object-contain"
              />
            </div>
            {onVerifyOrderPayment && (
              <div className="flex gap-2 border-t border-[#E2E8F0] p-3">
                <button
                  type="button"
                  onClick={() => {
                    const id = proofPreviewOrder.id;
                    setProofPreviewOrder(null);
                    void handleOneTapPaymentDecision(id, 'verified');
                  }}
                  className="min-h-[44px] flex-1 rounded-xl bg-[#0F172A] text-xs font-semibold text-white"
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
                  className="min-h-[44px] rounded-xl bg-[#FFE4E6] px-4 text-xs font-semibold text-[#9F1239]"
                >
                  Reject
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
