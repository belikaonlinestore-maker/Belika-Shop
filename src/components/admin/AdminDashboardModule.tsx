import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Briefcase,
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
  TrendingUp,
  Truck,
  UserCheck,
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
  notifications: AppNotification[];
  movements: StockMovement[];
  waitlistPendingCount: number;
  exportingCsvType: 'sales' | 'inventory' | null;
  onNavigateTab: (
    tab: AdminModuleTab,
    options?: {
      ordersSubTab?: 'orders' | 'messages' | 'customers' | 'waitlist';
      inventorySubTab?: 'catalog' | 'pos' | 'categories';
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
  branches,
  activeBranchFilter = 'All',
  onChangeBranchFilter,
  registeredCustomers,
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
    <div className="min-h-full bg-[#FAF7F2] text-[#242024]">
      {/* Sticky Top Workspace Header */}
      <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-[#FFFFFF]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-[#166534]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#166534]" />
                {language === 'en' ? 'Live Store' : 'ቀጥታ መደብር'}
              </span>
              <span className="whitespace-nowrap text-[11px] font-semibold text-[#52525B]">
                {scopedBranch ? `Belika ${scopedBranch}` : 'All Shops (Men · Women · Kids)'}
              </span>
            </div>
            <h1 className="mt-0.5 text-lg font-bold tracking-tight text-[#242024] sm:text-xl">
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
            {/* Notifications Drawer Trigger */}
            <button
              type="button"
              onClick={() => setShowNotificationsSheet(true)}
              aria-label={language === 'en' ? 'Open notifications' : 'ማሳወቂያዎችን ክፈት'}
              className="relative inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] text-[#242024] transition-colors hover:border-[#70243A] hover:text-[#57192C] active:scale-[0.98]"
            >
              <Bell className="h-5 w-5" />
              {unreadNotifications.length > 0 && (
                <span className="absolute -top-1 -right-1 inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#70243A] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-white tabular-nums">
                  {unreadNotifications.length > 99 ? '99+' : unreadNotifications.length}
                </span>
              )}
            </button>

            {/* Quick-Action + Button */}
            <button
              type="button"
              onClick={() => setShowQuickActionSheet(true)}
              className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#70243A] px-3.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#57192C] active:scale-[0.98]"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>{language === 'en' ? 'Quick Action' : 'ፈጣን ተግባር'}</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-5 px-4 py-4 sm:px-6 sm:py-6">
        {/* 0. Top Owner Profile Summary & Branch Switcher Card */}
        <section className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(36, 32, 36,0.04)] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative shrink-0">
                <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F0E4E7] text-sm font-extrabold text-[#70243A]">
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
                <span className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-white bg-[#16A34A]" />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-sm font-bold text-[#242024]">{currentUser.name}</p>
                  <span className="whitespace-nowrap rounded-full bg-[#F0E4E7] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#70243A]">
                    {currentUser.jobTitle || (isOwner ? 'Owner Admin' : 'Branch Merchant')}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#71717A]">
                  {isOwner
                    ? 'Managing Belika Men, Belika Women & Belika Kids (ETB)'
                    : `Assigned to Belika ${currentUser.assignedBranch}`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateTab('profile')}
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-3 text-xs font-semibold text-[#242024] hover:border-[#70243A]"
              >
                <UserCheck className="h-3.5 w-3.5 text-[#70243A]" />
                <span>My Profile</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('workspace')}
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-3 text-xs font-semibold text-[#242024] hover:border-[#70243A]"
              >
                <Briefcase className="h-3.5 w-3.5 text-[#70243A]" />
                <span>Shift Tasks</span>
              </button>
            </div>
          </div>

          {isOwner && onChangeBranchFilter ? (
            <div className="mt-3.5 border-t border-[#E5E7EB] pt-3">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B]">
                Branch Scope
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'All' as Department, label: 'All Shops' },
                    { id: 'Men' as Department, label: 'Belika Men' },
                    { id: 'Women' as Department, label: 'Belika Women' },
                    { id: 'Kids' as Department, label: 'Belika Kids' },
                  ] as const
                ).map((branchBtn) => {
                  const active = activeBranchFilter === branchBtn.id;
                  return (
                    <button
                      key={`hub-branch-${branchBtn.id}`}
                      type="button"
                      onClick={() => onChangeBranchFilter(branchBtn.id)}
                      className={`inline-flex min-h-[38px] shrink-0 items-center whitespace-nowrap rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-[#242024] bg-[#242024] text-white'
                          : 'border-[#E5E7EB] bg-[#FAF7F2] text-[#242024] hover:border-[#70243A]'
                      }`}
                    >
                      {branchBtn.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>

        {/* 1. Horizontal Swipeable KPI Strip (4 Cards) */}
        <section aria-label={language === 'en' ? 'Key Performance Indicators' : 'ዋና አመልካቾች'}>
          <div className="scrollbar-none -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
            {/* KPI 1: Revenue */}
            <button
              type="button"
              onClick={() => onNavigateTab('inventory', { inventorySubTab: 'pos' })}
              className="min-w-[240px] shrink-0 snap-start rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-4 text-left shadow-[0_1px_2px_rgba(36, 32, 36,0.04)] transition-colors hover:border-[#70243A] sm:min-w-0"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#71717A]">
                  {language === 'en' ? 'Gross Revenue' : 'ጠቅላላ ሽያጭ'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold text-[#166534]">
                  <TrendingUp className="h-3 w-3" />
                  Live
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-[#242024] tabular-nums">
                ETB {metrics.totalRevenue.toLocaleString('en-US')}
              </p>
              <p className="mt-1.5 text-[11px] text-[#52525B] tabular-nums">
                Online {metrics.onlineRevenue.toLocaleString('en-US')} · POS{' '}
                {metrics.walkInRevenue.toLocaleString('en-US')}
              </p>
            </button>

            {/* KPI 2: Active Orders */}
            <button
              type="button"
              onClick={() => onNavigateTab('orders', { ordersSubTab: 'orders' })}
              className="min-w-[230px] shrink-0 snap-start rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-4 text-left shadow-[0_1px_2px_rgba(36, 32, 36,0.04)] transition-colors hover:border-[#70243A] sm:min-w-0"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#52525B]">
                  {language === 'en' ? 'Active Orders' : 'ንቁ ትዕዛዞች'}
                </span>
                <span
                  className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ${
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
              <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-[#242024] tabular-nums">
                {metrics.activeOrdersCount}
              </p>
              <p className="mt-1.5 text-[11px] text-[#52525B] tabular-nums">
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
              className="min-w-[240px] shrink-0 snap-start rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-4 text-left shadow-[0_1px_2px_rgba(36, 32, 36,0.04)] transition-colors hover:border-[#70243A] sm:min-w-0"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#52525B]">
                  {language === 'en' ? 'Pending Payouts' : 'ክፍያ ማረጋገጫ'}
                </span>
                <span
                  className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                    metrics.pendingVerificationOrders.length > 0
                      ? 'bg-[#FEF3C7] text-[#92400E]'
                      : 'bg-[#DCFCE7] text-[#166534]'
                  }`}
                >
                  {metrics.pendingVerificationOrders.length}{' '}
                  {language === 'en' ? 'Checks' : 'ማጣሪያ'}
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-[#242024] tabular-nums">
                ETB {metrics.pendingPayoutAmount.toLocaleString('en-US')}
              </p>
              <p className="mt-1.5 text-[11px] text-[#52525B]">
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
              className="min-w-[220px] shrink-0 snap-start rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-4 text-left shadow-[0_1px_2px_rgba(36, 32, 36,0.04)] transition-colors hover:border-[#70243A] sm:min-w-0"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#52525B]">
                  {language === 'en' ? 'Conversion Rate' : 'የግዢ ምጣኔ'}
                </span>
                <span className="inline-flex items-center whitespace-nowrap rounded-full bg-[#F0E4E7] px-2 py-0.5 text-[10px] font-bold text-[#70243A] tabular-nums">
                  {metrics.fulfillmentRate}% Fulfilled
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-[#242024] tabular-nums">
                {metrics.conversionRate}%
              </p>
              <p className="mt-1.5 text-[11px] text-[#52525B] tabular-nums">
                {metrics.uniqueBuyerCount} active buyers · {registeredCustomers.length} accounts
              </p>
            </button>
          </div>
        </section>

        {/* 2. Order Fulfillment Progress Bar Card */}
        <section className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(36, 32, 36,0.04)]">
          <button
            type="button"
            onClick={() => setFulfillmentOpen((prev) => !prev)}
            className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3 text-left sm:px-5"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F0E4E7] text-[#70243A]">
                <Truck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#242024]">
                  {language === 'en' ? 'Order Fulfillment Pipeline' : 'የትዕዛዝ አፈጻጸም ሂደት'}
                </h2>
                <p className="text-xs text-[#52525B] tabular-nums">
                  {metrics.completedCount} of {metrics.totalNonCancelled} active orders completed (
                  {metrics.fulfillmentRate}%)
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="rounded-full bg-[#F0E4E7] px-2.5 py-1 font-mono text-xs font-bold text-[#70243A] tabular-nums">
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
            <div className="border-t border-[#E5E7EB] px-4 py-4 sm:px-5">
              {/* Segmented Horizontal Progress Bar */}
              <div
                className="flex h-3 w-full overflow-hidden rounded-full bg-[#F4F4F5]"
                role="progressbar"
                aria-valuenow={metrics.fulfillmentRate}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                {metrics.totalNonCancelled === 0 ? (
                  <div className="h-full w-full bg-[#E5E7EB]" />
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
                        className="h-full bg-[#70243A] transition-all"
                        title={`Out for delivery: ${metrics.outForDeliveryCount}`}
                      />
                    )}
                    {confirmedPct > 0 && (
                      <div
                        style={{ width: `${confirmedPct}%` }}
                        className="h-full bg-[#242024] transition-all"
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
                  className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-3 py-2 text-left hover:border-[#70243A]"
                >
                  <span className="flex items-center gap-1.5 text-xs font-medium text-[#52525B]">
                    <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                    Requested
                  </span>
                  <span className="font-mono text-xs font-bold text-[#242024] tabular-nums">
                    {metrics.requestedCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('orders', { ordersSubTab: 'orders' })}
                  className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-3 py-2 text-left hover:border-[#70243A]"
                >
                  <span className="flex items-center gap-1.5 text-xs font-medium text-[#52525B]">
                    <span className="h-2 w-2 rounded-full bg-[#242024]" />
                    Packing
                  </span>
                  <span className="font-mono text-xs font-bold text-[#242024] tabular-nums">
                    {metrics.confirmedCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('orders', { ordersSubTab: 'orders' })}
                  className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-3 py-2 text-left hover:border-[#70243A]"
                >
                  <span className="flex items-center gap-1.5 text-xs font-medium text-[#52525B]">
                    <span className="h-2 w-2 rounded-full bg-[#70243A]" />
                    In Transit
                  </span>
                  <span className="font-mono text-xs font-bold text-[#242024] tabular-nums">
                    {metrics.outForDeliveryCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('orders', { ordersSubTab: 'orders' })}
                  className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-3 py-2 text-left hover:border-[#70243A]"
                >
                  <span className="flex items-center gap-1.5 text-xs font-medium text-[#52525B]">
                    <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                    Delivered
                  </span>
                  <span className="font-mono text-xs font-bold text-[#242024] tabular-nums">
                    {metrics.completedCount}
                  </span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* 3. Action-Required Queue (Approvals, Payments, Disputes, Flagged / Low Stock) */}
        <section className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(36, 32, 36,0.04)]">
          <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
            <button
              type="button"
              onClick={() => setQueueOpen((prev) => !prev)}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  queueCounts.all > 0
                    ? 'bg-[#FEF2F2] text-[#DC2626]'
                    : 'bg-[#DCFCE7] text-[#166534]'
                }`}
              >
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold text-[#242024]">
                    {language === 'en' ? 'Action-Required Queue' : 'አፋጣኝ እርምጃ የሚጠብቁ'}
                  </h2>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                      queueCounts.all > 0
                        ? 'bg-[#FEF2F2] text-[#DC2626]'
                        : 'bg-[#DCFCE7] text-[#166534]'
                    }`}
                  >
                    {queueCounts.all}
                  </span>
                </div>
                <p className="text-xs text-[#52525B]">
                  {language === 'en'
                    ? 'Approvals, transfer proofs, customer disputes & flagged stock'
                    : 'የእቃ ማረጋገጫ፣ የክፍያ ማጣሪያ፣ ጥያቄዎች እና ክምችት'}
                </p>
              </div>
              {queueOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-[#71717A]" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-[#71717A]" />
              )}
            </button>
          </div>

          {queueOpen && (
            <div className="border-t border-[#E5E7EB] px-4 pt-3 pb-4 sm:px-5">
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
                      className={`inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#70243A] text-white'
                          : 'border border-[#E5E7EB] bg-[#FAF7F2] text-[#52525B] hover:border-[#242024] hover:text-[#242024]'
                      }`}
                    >
                      <span className="whitespace-nowrap shrink-0">{pill.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums ${
                          active ? 'bg-white/20 text-white' : 'bg-[#E5E7EB] text-[#242024]'
                        }`}
                      >
                        {pill.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {queueCounts.all === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E5E7EB] bg-[#FAF7F2] px-4 py-8 text-center">
                  <CheckCircle2 className="h-8 w-8 text-[#166534]" />
                  <p className="mt-2 text-sm font-bold text-[#242024]">
                    {language === 'en' ? 'Queue is completely clear' : 'ሁሉም ስራዎች ተጠናቀዋል'}
                  </p>
                  <p className="mt-0.5 text-xs text-[#71717A]">
                    {language === 'en'
                      ? 'No pending approvals, unverified transfers, open disputes, or critical low-stock variants.'
                      : 'ምንም የሚጠበቅ ማረጋገጫ ወይም አስቸኳይ ክምችት የለም።'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {/* A. Pending Merchant Product Approvals (Clickable Product Card + Preview Modal) */}
                  {(queueFilter === 'all' || queueFilter === 'approvals') &&
                    pendingApprovalProducts.map((prod) => {
                      const sizesList = [...new Set((prod.variants ?? []).map((v) => v.size))];
                      const colorsList = [...new Set((prod.variants ?? []).map((v) => v.color))];
                      return (
                        <div
                          key={`queue-app-${prod.id}`}
                          className="rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] p-3.5"
                        >
                          <button
                            type="button"
                            onClick={() => setPreviewProduct(prod)}
                            className="group flex w-full items-start gap-3 rounded-xl p-1 text-left transition-colors hover:bg-white"
                          >
                            <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
                              {prod.images?.[0] ? (
                                <img
                                  src={prod.images[0]}
                                  alt={prod.name}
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
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="whitespace-nowrap rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold uppercase text-[#92400E]">
                                  Vendor Approval
                                </span>
                                <span className="whitespace-nowrap rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#242024]">
                                  Belika {prod.department}
                                </span>
                              </div>
                              <p className="mt-1 text-sm font-bold text-[#242024] group-hover:text-[#57192C]">
                                {prod.name}
                              </p>
                              <p className="mt-0.5 text-xs text-[#52525B] tabular-nums">
                                <strong className="font-mono text-[#242024]">
                                  ETB {prod.price.toLocaleString('en-US')}
                                </strong>
                                {sizesList.length > 0 ? ` · Sizes: ${sizesList.slice(0, 4).join(', ')}` : ''}
                                {colorsList.length > 0 ? ` · ${colorsList.slice(0, 3).join(', ')}` : ''}
                              </p>
                              {prod.submittedBy && (
                                <p className="mt-0.5 text-[11px] text-[#71717A]">
                                  Submitted by {prod.submittedBy} · Tap card to inspect full details
                                </p>
                              )}
                            </div>
                          </button>

                          {rejectPromptProductId === prod.id && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              <input
                                value={rejectDrafts[prod.id] ?? ''}
                                onChange={(e) =>
                                  setRejectDrafts((prev) => ({
                                    ...prev,
                                    [prod.id]: e.target.value,
                                  }))
                                }
                                placeholder="Reason for revision (optional)…"
                                className="min-h-[40px] min-w-[180px] flex-1 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-[#242024] focus:border-[#70243A] focus:outline-none"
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
                                className="min-h-[40px] shrink-0 whitespace-nowrap rounded-xl bg-[#DC2626] px-3.5 text-xs font-semibold text-white disabled:opacity-50"
                              >
                                Send Reject
                              </button>
                            </div>
                          )}

                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewProduct(prod)}
                              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#242024] hover:border-[#70243A]"
                            >
                              <Eye className="h-3.5 w-3.5 text-[#70243A]" />
                              <span>Preview</span>
                            </button>

                            {isOwner && onApproveProduct ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busyActionId === `prod-${prod.id}`}
                                  onClick={() => void handleOneTapApproveProduct(prod.id, 'approved')}
                                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#70243A] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#57192C] disabled:opacity-50"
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
                                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2]"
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
                                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#242024]"
                              >
                                <span>Inspect in Catalog</span>
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}

                  {/* B. Unverified Bank / Telebirr / Chapa Transfers & Requested Orders */}
                  {(queueFilter === 'all' || queueFilter === 'payments') &&
                    metrics.pendingVerificationOrders.map((order) => (
                      <div
                        key={`queue-pay-${order.id}`}
                        className="rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] p-3.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex min-w-0 items-start gap-2.5">
                            <PaymentLogoBadge
                              method={order.paymentMethod}
                              customLogoUrl={resolvePaymentLogo(order.paymentMethod)}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="whitespace-nowrap rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold uppercase text-[#92400E]">
                                  Payment Review
                                </span>
                                <span className="font-mono text-xs font-bold text-[#242024]">
                                  #{order.id}
                                </span>
                              </div>
                              <p className="mt-1 text-sm font-bold text-[#242024]">
                                {order.customerName} ·{' '}
                                <span className="font-mono tabular-nums text-[#70243A]">
                                  ETB {order.total.toLocaleString('en-US')}
                                </span>
                              </p>
                              <p className="mt-0.5 text-xs text-[#52525B]">
                                {formatPaymentMethodLabel(order.paymentMethod, language)}
                                {order.paymentReference ? ` · Ref: ${order.paymentReference}` : ''}
                              </p>
                            </div>
                          </div>

                          {order.paymentProofImage && (
                            <button
                              type="button"
                              onClick={() => setProofPreviewOrder(order)}
                              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-[#70243A] hover:border-[#70243A]"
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
                                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#70243A] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#57192C] disabled:opacity-50"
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
                                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2]"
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
                              className="inline-flex min-h-[40px] items-center justify-center whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#242024] hover:border-[#70243A]"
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
                        className="rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-bold uppercase text-[#DC2626]">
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
                                  className="font-mono text-[11px] font-bold text-[#70243A] underline"
                                >
                                  #{msg.orderId}
                                </button>
                              )}
                            </div>
                            <p className="mt-1 text-sm font-bold text-[#242024]">
                              {msg.customerName} · {msg.topic}
                            </p>
                            <p className="mt-1 line-clamp-2 text-xs text-[#52525B]">{msg.message}</p>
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
                              className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-[#242024] focus:border-[#70243A] focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={busyActionId === `sup-${msg.id}`}
                              onClick={() => void handleOneTapResolveSupport(msg)}
                              className="min-h-[40px] shrink-0 rounded-xl bg-[#70243A] px-3 text-xs font-semibold text-white hover:bg-[#57192C]"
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
                            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#70243A] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#57192C]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#4ADE80]" />
                            <span>Quick Resolve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setReplyOpenMsgId((prev) => (prev === msg.id ? null : msg.id))
                            }
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#242024] hover:border-[#70243A]"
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
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] p-3.5"
                        >
                          <button
                            type="button"
                            onClick={() => setPreviewProduct(prod)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <span className="whitespace-nowrap rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-bold uppercase text-[#DC2626]">
                              Flagged / Rejected
                            </span>
                            <p className="mt-1 text-sm font-bold text-[#242024] hover:text-[#57192C]">
                              {prod.name}
                            </p>
                            {prod.approvalNote && (
                              <p className="mt-0.5 text-xs text-[#DC2626]">
                                Note: {prod.approvalNote}
                              </p>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onNavigateTab('inventory', { approvalFilter: 'rejected' })
                            }
                            className="inline-flex min-h-[40px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#242024] hover:border-[#70243A]"
                          >
                            <span>Review Item</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}

                      {lowStockItems.slice(0, queueFilter === 'stock' ? 12 : 4).map((item) => (
                        <div
                          key={`queue-stk-${item.product.id}-${item.variantId}`}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] p-3.5"
                        >
                          <button
                            type="button"
                            onClick={() => setPreviewProduct(item.product)}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                          >
                            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[#E5E7EB] bg-white">
                              {item.product.images?.[0] ? (
                                <img
                                  src={item.product.images[0]}
                                  alt={item.product.name}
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
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                    item.stock === 0
                                      ? 'bg-[#FEF2F2] text-[#DC2626]'
                                      : 'bg-[#FEF3C7] text-[#92400E]'
                                  }`}
                                >
                                  {item.stock === 0 ? 'Out of Stock' : `Low Stock (${item.stock})`}
                                </span>
                              </div>
                              <p className="mt-1 text-xs font-bold text-[#242024] hover:text-[#57192C]">
                                {item.product.name}
                              </p>
                              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#52525B]">
                                <span
                                  className="h-2.5 w-2.5 rounded-full border border-black/15"
                                  style={{ backgroundColor: colorSwatchHex(item.color) }}
                                />
                                <span>
                                  {item.color} · Size {item.size}
                                </span>
                              </div>
                            </div>
                          </button>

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
                              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#70243A] px-3 text-xs font-semibold text-white hover:bg-[#57192C]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>+5 Stock</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onNavigateTab('inventory', { lowStockOnly: true })}
                              className="inline-flex min-h-[40px] items-center rounded-xl border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-[#52525B] hover:border-[#70243A]"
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

        {/* 4. Folded Quick Management & Exports Folder */}
        <section
          aria-label={language === 'en' ? 'Secondary Tools & Exports' : 'ተጨማሪ መሳሪያዎች'}
          className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(36, 32, 36,0.04)]"
        >
          <button
            type="button"
            onClick={() => setQuickToolsOpen((prev) => !prev)}
            className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#FAF7F2] sm:px-5"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F4F4F5] text-[#242024]">
                {quickToolsOpen ? (
                  <FolderOpen className="h-4 w-4 text-[#70243A]" />
                ) : (
                  <FolderClosed className="h-4 w-4 text-[#70243A]" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#242024]">
                  {language === 'en' ? 'Quick Management & CSV Tools' : 'ፈጣን አስተዳደር እና ሪፖርቶች'}
                </h2>
                <p className="text-xs text-[#71717A] tabular-nums">
                  {publishedProductsCount} Live · {scopedShopSales.length} POS Sales · {activePromosCount} Active Promos
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="whitespace-nowrap rounded-full bg-[#F4F4F5] px-2.5 py-1 text-[11px] font-semibold text-[#242024]">
                {quickToolsOpen ? 'Hide Tools' : 'Open Folder'}
              </span>
              {quickToolsOpen ? (
                <ChevronUp className="h-4 w-4 text-[#71717A]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#71717A]" />
              )}
            </div>
          </button>

          {quickToolsOpen && (
            <div className="space-y-4 border-t border-[#E5E7EB] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#71717A]">
                  {language === 'en' ? 'Workspace Shortcuts & Reports' : 'አቋራጮች እና CSV ሪፖርቶች'}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={exportingCsvType !== null}
                    onClick={() => void onDownloadCsvReport('sales')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-3 text-xs font-semibold text-[#242024] hover:border-[#70243A] disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{exportingCsvType === 'sales' ? 'Exporting…' : 'Sales CSV'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingCsvType !== null}
                    onClick={() => void onDownloadCsvReport('inventory')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-3 text-xs font-semibold text-[#242024] hover:border-[#70243A] disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{exportingCsvType === 'inventory' ? 'Exporting…' : 'Stock CSV'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {/* Tile 1: Catalog & AI Studio */}
                <button
                  type="button"
                  onClick={() => onNavigateTab('inventory')}
                  className="group flex min-h-[112px] flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-[#FAF7F2] p-4 text-left transition-all hover:border-[#70243A] hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F0E4E7] text-[#70243A]">
                      <Package className="h-5 w-5" />
                    </div>
                    <span className="whitespace-nowrap rounded-full bg-[#DCFCE7] px-2 py-0.5 font-mono text-[10px] font-bold text-[#166534] tabular-nums">
                      {publishedProductsCount} Live
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-sm font-bold text-[#242024] group-hover:text-[#57192C]">
                      Catalog & AI Upload
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#71717A] tabular-nums">
                      {movements.length} stock events
                    </p>
                  </div>
                </button>

                {/* Tile 2: Orders & Dispatch */}
                <button
                  type="button"
                  onClick={() => onNavigateTab('orders', { ordersSubTab: 'orders' })}
                  className="group flex min-h-[112px] flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-[#FAF7F2] p-4 text-left transition-all hover:border-[#70243A] hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] text-[#242024]">
                      <ShoppingBag className="h-5 w-5" />
                    </div>
                    <span
                      className={`whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                        metrics.activeOrdersCount > 0
                          ? 'bg-[#FEF3C7] text-[#92400E]'
                          : 'bg-[#DCFCE7] text-[#166534]'
                      }`}
                    >
                      {metrics.activeOrdersCount} Active
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-sm font-bold text-[#242024] group-hover:text-[#57192C]">
                      Orders & Dispatch
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#71717A] tabular-nums">
                      {openDisputes.length} open customer chats
                    </p>
                  </div>
                </button>

                {/* Tile 3: Walk-In POS */}
                <button
                  type="button"
                  onClick={() => onNavigateTab('inventory', { inventorySubTab: 'pos' })}
                  className="group flex min-h-[112px] flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-[#FAF7F2] p-4 text-left transition-all hover:border-[#70243A] hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#166534]">
                      <Store className="h-5 w-5" />
                    </div>
                    <span className="whitespace-nowrap rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-[#242024] tabular-nums">
                      {scopedShopSales.length} Sales
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-sm font-bold text-[#242024] group-hover:text-[#57192C]">
                      Walk-In POS
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#71717A] tabular-nums">
                      ETB {metrics.walkInRevenue.toLocaleString('en-US')} recorded
                    </p>
                  </div>
                </button>

                {/* Tile 4: Waitlist & Restock */}
                <button
                  type="button"
                  onClick={() => onNavigateTab('orders', { ordersSubTab: 'waitlist' })}
                  className="group flex min-h-[112px] flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-[#FAF7F2] p-4 text-left transition-all hover:border-[#70243A] hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#92400E]">
                      <Layers className="h-5 w-5" />
                    </div>
                    <span
                      className={`whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                        waitlistPendingCount > 0
                          ? 'bg-[#FEF2F2] text-[#DC2626]'
                          : 'border border-[#E5E7EB] bg-white text-[#52525B]'
                      }`}
                    >
                      {waitlistPendingCount} Waiting
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-sm font-bold text-[#242024] group-hover:text-[#57192C]">
                      Restock Waitlist
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#71717A] tabular-nums">
                      {lowStockItems.length} low-stock SKUs
                    </p>
                  </div>
                </button>

                {/* Tile 5: Promos & Store Control */}
                <button
                  type="button"
                  onClick={() => onNavigateTab('store', { storeSubTab: 'hero' })}
                  className="group flex min-h-[112px] flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-[#FAF7F2] p-4 text-left transition-all hover:border-[#70243A] hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F0E4E7] text-[#70243A]">
                      <Tag className="h-5 w-5" />
                    </div>
                    <span className="whitespace-nowrap rounded-full bg-[#DCFCE7] px-2 py-0.5 font-mono text-[10px] font-bold text-[#166534] tabular-nums">
                      {activePromosCount} Active
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-sm font-bold text-[#242024] group-hover:text-[#57192C]">
                      Hero, Banks & Store Control
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#71717A] tabular-nums">
                      Pairings, channels, banks & map
                    </p>
                  </div>
                </button>

                {/* Tile 6: Staff & Departments / Workspace Hub */}
                <button
                  type="button"
                  onClick={() => onNavigateTab(isOwner ? 'staff' : 'workspace')}
                  className="group flex min-h-[112px] flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-[#FAF7F2] p-4 text-left transition-all hover:border-[#70243A] hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#242024] text-white">
                      {isOwner ? <Users className="h-5 w-5" /> : <Briefcase className="h-5 w-5" />}
                    </div>
                    <span className="whitespace-nowrap rounded-full bg-[#F0E4E7] px-2 py-0.5 font-mono text-[10px] font-bold text-[#70243A] tabular-nums">
                      {isOwner ? '5 Depts' : 'Tasks'}
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-sm font-bold text-[#242024] group-hover:text-[#57192C]">
                      {isOwner ? 'Staff & Departments' : 'Workspace Hub'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#71717A]">
                      {isOwner ? 'Roles, matrix & invites' : 'Tasks, activity & handoffs'}
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Bottom Sheet: Notifications Center */}
      {showNotificationsSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#242024]/45 backdrop-blur-[1px] sm:items-center sm:p-4"
          onClick={() => setShowNotificationsSheet(false)}
        >
          <div
            className="flex max-h-[82vh] w-full max-w-lg flex-col rounded-t-3xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-[#242024]">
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
                    className="min-h-[36px] rounded-xl bg-[#F0E4E7] px-3 text-xs font-semibold text-[#70243A]"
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
                        : 'border-[#70243A]/30 bg-[#F0E4E7]/50 hover:border-[#70243A]'
                    }`}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#242024] text-white">
                      <Bell className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-bold text-[#242024]">
                          {language === 'en' ? alert.title : alert.titleAm}
                        </p>
                        {!alert.isRead && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[#70243A]" />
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
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#242024]/45 backdrop-blur-[1px] sm:items-center sm:p-4"
          onClick={() => setShowQuickActionSheet(false)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#E5E7EB] sm:hidden" />
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#242024]">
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
                  onNavigateTab('inventory', { inventorySubTab: 'catalog', focusUpload: true });
                }}
                className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-3.5 py-2.5 text-left hover:border-[#70243A]"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#70243A] text-white">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#242024]">Upload Garment with AI</p>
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
                className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-3.5 py-2.5 text-left hover:border-[#70243A]"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#166534] text-white">
                  <Store className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#242024]">Record Walk-In Shop Sale</p>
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
                className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-3.5 py-2.5 text-left hover:border-[#70243A]"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#242024] text-white">
                  <Tag className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#242024]">Create Promo Code</p>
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
                  onNavigateTab('inventory', { inventorySubTab: 'categories' });
                }}
                className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-3.5 py-2.5 text-left hover:border-[#70243A]"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F0E4E7] text-[#70243A]">
                  <FolderPlus className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#242024]">Add Store Category</p>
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
                className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-3.5 py-2.5 text-left hover:border-[#70243A]"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#70243A] text-white">
                  <Briefcase className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#242024]">Open Workspace Hub</p>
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
                    className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-3.5 py-2.5 text-left hover:border-[#70243A]"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F0E4E7] text-[#70243A]">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#242024]">Customize Hero & Outfit Pairings</p>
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
                    className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-3.5 py-2.5 text-left hover:border-[#70243A]"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#242024] text-white">
                      <Users className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#242024]">Manage Staff & Departments</p>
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
                    className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[#E4CDD3] bg-[#F0E4E7] px-3.5 py-2.5 text-left hover:border-[#70243A]"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#70243A] text-white">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#242024]">Project Audit &amp; Upgrade Center</p>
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#242024]/60 p-4 backdrop-blur-[1px]"
          onClick={() => setProofPreviewOrder(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
              <div>
                <p className="font-mono text-xs font-bold text-[#242024]">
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
            <div className="bg-[#FAF7F2] p-3">
              <img
                src={proofPreviewOrder.paymentProofImage}
                alt={`Payment slip for ${proofPreviewOrder.id}`}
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
                  className="min-h-[44px] flex-1 rounded-xl bg-[#70243A] text-xs font-semibold text-white hover:bg-[#57192C]"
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
