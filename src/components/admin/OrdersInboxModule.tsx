import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  CreditCard,
  Eye,
  Layers,
  MapPin,
  MessageSquare,
  Package,
  Pencil,
  Phone,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AuthUser,
  BranchDepartment,
  BranchInfo,
  colorSwatchHex,
  COPY,
  Department,
  formatPaymentMethodLabel,
  getProductThumbnail,
  Language,
  OrderStatus,
  PaymentMethod,
  Product,
  ReturnRequest,
  StockMovement,
  StoreOrder,
  SupportMessage,
} from '../../data/belikaCatalog';
import { PaymentLogoBadge } from '../PaymentLogoBadge';
import { WaitlistManager } from '../WaitlistManager';
import { AdminProductPreviewModal } from './AdminProductPreviewModal';
import { triggerSheetPrint } from '../../utils/adminPrintAndSound';

export type OrdersInboxSubTab = 'orders' | 'messages' | 'customers' | 'waitlist';

export interface OrdersInboxModuleProps {
  language: Language;
  currentUser: AuthUser;
  authToken?: string | null;
  products: Product[];
  onProductsSynced?: (products: Product[]) => void;
  orders: StoreOrder[];
  supportMessages: SupportMessage[];
  registeredCustomers: AuthUser[];
  customersLoading?: boolean;
  waitlistPendingCount?: number;
  branches?: Record<BranchDepartment, BranchInfo>;
  activeBranchFilter?: Department;
  initialSubTab?: OrdersInboxSubTab;
  initialFocusedOrderId?: string | null;
  newOrderAlertCount?: number;
  orderSoundEnabled?: boolean;
  onToggleOrderSound?: () => void;
  onDismissNewOrderAlerts?: () => void;
  onRefreshCustomers?: () => Promise<void> | void;
  onInspectProduct?: (productId: string) => void;
  onVerifyOrderPayment?: (
    orderId: string,
    decision: 'verified' | 'rejected',
  ) => Promise<{ ok: boolean; message?: string }>;
  onUpdateOrderStatus: (
    orderId: string,
    nextStatus: OrderStatus,
    meta?: {
      riderName?: string;
      riderPhone?: string;
      reason?: string;
      requireDeliveryPin?: boolean;
      deliveryPin?: string;
      bypassDeliveryPin?: boolean;
    },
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
  onToast: (type: 'info' | 'error', text: string) => void;
}

export function OrdersInboxModule({
  language,
  currentUser,
  authToken,
  products,
  onProductsSynced,
  orders,
  supportMessages,
  registeredCustomers,
  customersLoading = false,
  waitlistPendingCount = 0,
  branches,
  activeBranchFilter = 'All',
  initialSubTab = 'orders',
  initialFocusedOrderId = null,
  newOrderAlertCount = 0,
  orderSoundEnabled = true,
  onToggleOrderSound,
  onDismissNewOrderAlerts,
  onRefreshCustomers,
  onInspectProduct,
  onVerifyOrderPayment,
  onUpdateOrderStatus,
  onReplySupport,
  onAdjustStock,
  onToast,
}: OrdersInboxModuleProps) {
  const isEn = language === 'en';
  const t = COPY[language];
  const isOwner = currentUser.role === 'owner';
  const isBranchScoped =
    !isOwner &&
    (currentUser.assignedBranch === 'Men' ||
      currentUser.assignedBranch === 'Women' ||
      currentUser.assignedBranch === 'Kids');
  const scopedBranch: Exclude<Department, 'All'> | null = isBranchScoped
    ? (currentUser.assignedBranch as Exclude<Department, 'All'>)
    : null;
  const effectiveBranch: Exclude<Department, 'All'> | null =
    scopedBranch ?? (activeBranchFilter !== 'All' ? activeBranchFilter : null);

  const [subTab, setSubTab] = useState<OrdersInboxSubTab>(initialSubTab);
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedOrderId, setFocusedOrderId] = useState<string | null>(initialFocusedOrderId);
  const [proofModalOrder, setProofModalOrder] = useState<StoreOrder | null>(null);
  const [slipModalOrder, setSlipModalOrder] = useState<StoreOrder | null>(null);
  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<{
    product: Product;
    focusVariant?: {
      size?: string;
      color?: string;
      quantity?: number;
      customNote?: string;
      variantId?: string;
    };
  } | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [dispatchRiders, setDispatchRiders] = useState<
    Record<string, { name: string; phone: string }>
  >({});
  const [requirePinMap, setRequirePinMap] = useState<Record<string, boolean>>({});
  const [deliveryPinInputs, setDeliveryPinInputs] = useState<Record<string, string>>({});
  const [bypassPinMap, setBypassPinMap] = useState<Record<string, boolean>>({});
  const [returnRequests, setReturnRequests] = useState<ReturnRequest[]>([]);
  const [returnsExpanded, setReturnsExpanded] = useState(false);
  const [returnsLoading, setReturnsLoading] = useState(false);
  const [busyReturnId, setBusyReturnId] = useState<string | null>(null);
  const [returnNotes, setReturnNotes] = useState<Record<string, string>>({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const loadReturnRequests = async () => {
    setReturnsLoading(true);
    try {
      const res = await fetch('/api/returns', {
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data?.returns)) {
        setReturnRequests(data.returns as ReturnRequest[]);
      } else if (!res.ok) {
        onToast('error', typeof data?.error === 'string' && data.error ? data.error : (isEn ? 'Could not load return requests.' : 'የመመለሻ ጥያቄዎችን መጫን አልተቻለም።'));
      }
    } catch {
      onToast('error', isEn ? 'Network error loading return requests.' : 'የመመለሻ ጥያቄዎችን በመጫን ላይ የኔትወርክ ስህተት ተፈጥሯል።');
    } finally {
      setReturnsLoading(false);
    }
  };

  useEffect(() => {
    void loadReturnRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken, currentUser.id]);

  const handleReturnDecision = async (
    returnId: string,
    nextStatus: 'approved' | 'rejected' | 'completed',
    restock = false,
  ) => {
    setBusyReturnId(returnId);
    try {
      const res = await fetch(`/api/returns/${encodeURIComponent(returnId)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          status: nextStatus,
          restock,
          resolutionNote: (returnNotes[returnId] ?? '').trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.returnRequest) {
        onToast('error', data?.error || (isEn ? 'Could not update return request.' : 'ጥያቄውን ማዘመን አልተቻለም።'));
        return;
      }
      setReturnRequests((prev) =>
        prev.map((item) => (item.id === returnId ? (data.returnRequest as ReturnRequest) : item)),
      );
      if (restock && Array.isArray(data.products) && onProductsSynced) {
        onProductsSynced(data.products as Product[]);
      }
      onToast(
        'info',
        restock
          ? isEn
            ? `Return ${returnId} completed and items restocked.`
            : `መመለስ ${returnId} ተጠናቅቆ ክምችት ታድሷል።`
          : isEn
            ? `Return ${returnId} marked ${nextStatus}.`
            : `ጥያቄ ${returnId} ተዘምኗል።`,
      );
    } catch {
      onToast('error', isEn ? 'Network error updating return request.' : 'የኔትወርክ ስህተት ተፈጥሯል።');
    } finally {
      setBusyReturnId(null);
    }
  };

  const pendingReturnsCount = useMemo(
    () => returnRequests.filter((r) => r.status === 'requested' || r.status === 'approved').length,
    [returnRequests],
  );

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (initialFocusedOrderId) {
      setFocusedOrderId(initialFocusedOrderId);
      setSubTab('orders');
      window.setTimeout(() => {
        document
          .getElementById(`staff-order-${initialFocusedOrderId}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 90);
    }
  }, [initialFocusedOrderId]);

  const scopedProducts = useMemo(
    () => (effectiveBranch ? products.filter((p) => p.department === effectiveBranch) : products),
    [products, effectiveBranch],
  );

  const scopedOrders = useMemo(() => {
    if (!effectiveBranch) return orders;
    const deptIds = new Set(scopedProducts.map((p) => p.id));
    return orders.filter((o) => o.items.some((line) => deptIds.has(line.productId)));
  }, [orders, effectiveBranch, scopedProducts]);

  const scopedSupport = useMemo(
    () =>
      effectiveBranch
        ? supportMessages.filter((m) => m.department === effectiveBranch || m.department === 'All')
        : supportMessages,
    [supportMessages, effectiveBranch],
  );

  const resolveOrderBranchLogo = (order: StoreOrder, method?: PaymentMethod) => {
    if (!branches || !method) return undefined;
    for (const line of order.items) {
      const prod = products.find((p) => p.id === line.productId);
      if (
        prod &&
        (prod.department === 'Women' || prod.department === 'Men' || prod.department === 'Kids')
      ) {
        const custom = branches[prod.department]?.paymentLogos?.[method];
        if (custom) return custom;
      }
    }
    return (
      branches.Women?.paymentLogos?.[method] ??
      branches.Men?.paymentLogos?.[method] ??
      branches.Kids?.paymentLogos?.[method]
    );
  };

  const activeDetailOrder = useMemo(
    () => (detailOrderId ? orders.find((o) => o.id === detailOrderId) ?? null : null),
    [detailOrderId, orders],
  );

  const openSupportCount = useMemo(
    () => scopedSupport.filter((m) => m.status === 'open').length,
    [scopedSupport],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<'all' | OrderStatus, number> = {
      all: scopedOrders.length,
      requested: 0,
      confirmed: 0,
      'out-for-delivery': 0,
      completed: 0,
      cancelled: 0,
    };
    for (const o of scopedOrders) {
      if (o.status in counts) {
        counts[o.status] += 1;
      }
    }
    return counts;
  }, [scopedOrders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedOrders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        (o.deliveryCity ?? '').toLowerCase().includes(q) ||
        (o.deliveryAddress ?? '').toLowerCase().includes(q)
      );
    });
  }, [scopedOrders, statusFilter, searchQuery]);

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedSupport.filter((m) => {
      if (!q) return true;
      return (
        m.customerName.toLowerCase().includes(q) ||
        m.contact.toLowerCase().includes(q) ||
        m.message.toLowerCase().includes(q) ||
        m.topic.toLowerCase().includes(q) ||
        (m.orderId ?? '').toLowerCase().includes(q)
      );
    });
  }, [scopedSupport, searchQuery]);

  // Customer CRM LTV Map
  const customerStatsMap = useMemo(() => {
    const map = new Map<
      string,
      { orderCount: number; totalSpent: number; lastOrderDate: string | null }
    >();
    const cleanDigits = (s?: string) => (s ?? '').replace(/\D+/g, '');
    for (const cust of registeredCustomers) {
      const custPhone = cleanDigits(cust.phone || cust.identifier);
      const custEmail = (
        cust.email || (cust.identifier.includes('@') ? cust.identifier : '')
      )
        .trim()
        .toLowerCase();
      let orderCount = 0;
      let totalSpent = 0;
      let lastOrderDate: string | null = null;
      for (const ord of orders) {
        const ordPhone = cleanDigits(ord.customerPhone);
        const ordEmail = (ord.customerEmail ?? '').trim().toLowerCase();
        const isMatch =
          (custPhone.length >= 9 && ordPhone.endsWith(custPhone.slice(-9))) ||
          (custEmail.length > 3 && ordEmail === custEmail);
        if (isMatch) {
          orderCount += 1;
          if (ord.status !== 'cancelled') totalSpent += ord.total;
          if (!lastOrderDate || new Date(ord.createdAt) > new Date(lastOrderDate)) {
            lastOrderDate = ord.createdAt;
          }
        }
      }
      map.set(cust.id, { orderCount, totalSpent, lastOrderDate });
    }
    return map;
  }, [registeredCustomers, orders]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return registeredCustomers;
    return registeredCustomers.filter(
      (c) =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.identifier || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q),
    );
  }, [registeredCustomers, searchQuery]);

  const handleStatusTransition = async (
    orderId: string,
    nextStatus: OrderStatus,
    meta?: {
      riderName?: string;
      riderPhone?: string;
      reason?: string;
      requireDeliveryPin?: boolean;
      deliveryPin?: string;
      bypassDeliveryPin?: boolean;
    },
  ) => {
    setBusyOrderId(orderId);
    try {
      const res = await Promise.resolve(onUpdateOrderStatus(orderId, nextStatus, meta));
      if (res.ok) {
        onToast('info', res.message || `Order ${orderId} updated to ${nextStatus}.`);
      } else {
        onToast('error', res.message || 'Could not update order.');
      }
    } catch {
      onToast('error', 'Network error updating order status.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handlePaymentVerify = async (orderId: string, decision: 'verified' | 'rejected') => {
    if (!onVerifyOrderPayment) return;
    setBusyOrderId(orderId);
    try {
      const res = await onVerifyOrderPayment(orderId, decision);
      if (res.ok) {
        onToast('info', res.message || `Payment ${decision} for order ${orderId}.`);
      } else {
        onToast('error', res.message || 'Payment verification failed.');
      }
    } catch {
      onToast('error', 'Network error verifying payment.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCopyOrderSummary = async (order: StoreOrder) => {
    const lines = order.items
      .map((line) => {
        const prod = products.find((p) => p.id === line.productId);
        return `• ${prod?.name ?? line.productId} (${line.size} / ${line.color}) × ${line.quantity}${
          line.customNote ? ` [${line.customNote}]` : ''
        }`;
      })
      .join('\n');
    const summary = [
      `BELIKA ORDER ${order.id} (${order.status.toUpperCase()})`,
      `Customer: ${order.customerName} (${order.customerPhone})`,
      `Receiving: ${
        order.fulfillment === 'pickup'
          ? 'Shop Pickup (Megenagna · Genet Commercial Center)'
          : `Delivery: ${order.deliveryAddress ?? ''}`
      }`,
      order.paymentMethod
        ? `Payment: ${formatPaymentMethodLabel(order.paymentMethod, 'en')}${
            order.paymentReference ? ` · Ref: ${order.paymentReference}` : ''
          }`
        : null,
      lines,
      order.promoCode ? `Promo: ${order.promoCode} (-ETB ${order.discountAmount ?? 0})` : null,
      `Total: ETB ${order.total.toLocaleString('en-US')}`,
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      onToast('info', `Copied ${order.id} dispatch summary.`);
    } catch {
      onToast('error', 'Clipboard unavailable in this browser.');
    }
  };

  const totalCustomerLtv = useMemo(
    () => Array.from(customerStatsMap.values()).reduce((sum, s) => sum + s.totalSpent, 0),
    [customerStatsMap],
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-background pb-24 text-charcoal">
      {/* Header & 4 Unified CRM/Dispatch Sub-Tabs */}
      <header className="border-b border-border bg-[#FFFFFF] px-4 py-3.5 sm:px-6">
        <div className="mx-auto max-w-6xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-accent-strong">
                {language === 'en' ? 'Fulfillment & CRM Hub' : 'ትዕዛዝ እና ደንበኛ ማዕከል'}
              </span>
              <h1 className="text-lg font-bold tracking-tight text-charcoal sm:text-xl">
                {subTab === 'orders'
                  ? language === 'en'
                    ? 'Customer Orders & Rider Dispatch'
                    : 'ትዕዛዞች እና አቅርቦት'
                  : subTab === 'messages'
                    ? language === 'en'
                      ? 'Support & Tracking Inquiries'
                      : 'የደንበኛ ድጋፍ መልዕክቶች'
                    : subTab === 'customers'
                      ? language === 'en'
                        ? 'Registered Customer Directory'
                        : 'የተመዘገቡ ደንበኞች'
                      : language === 'en'
                        ? 'Restock Waitlist Alerts'
                        : 'የተጠባባቂ ደንበኞች ዝርዝር'}
              </h1>
            </div>

            <div className="flex items-center gap-2">
              {subTab === 'orders' && onToggleOrderSound && (
                <button
                  type="button"
                  onClick={onToggleOrderSound}
                  aria-pressed={orderSoundEnabled}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    orderSoundEnabled
                      ? 'border-accent-border bg-accent-soft text-accent-strong'
                      : 'border-[#E5E7EB] bg-background text-[#52525B] hover:text-charcoal'
                  }`}
                >
                  {orderSoundEnabled ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                  <span>{orderSoundEnabled ? 'Sound On' : 'Sound Off'}</span>
                </button>
              )}
              {subTab === 'customers' && onRefreshCustomers && (
                <button
                  type="button"
                  disabled={customersLoading}
                  onClick={() => void onRefreshCustomers()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal hover:border-accent-strong disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${customersLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              )}
            </div>
          </div>

          <div className="scrollbar-none -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:px-0">
            <button
              type="button"
              onClick={() => setSubTab('orders')}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                subTab === 'orders'
                  ? 'bg-charcoal text-white'
                  : 'border border-[#E5E7EB] bg-background text-[#52525B] hover:text-charcoal'
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
              <span>Orders ({scopedOrders.length})</span>
              {newOrderAlertCount > 0 && (
                <span className="rounded-full bg-[#DC2626] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-white tabular-nums">
                  +{newOrderAlertCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('messages')}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                subTab === 'messages'
                  ? 'bg-charcoal text-white'
                  : 'border border-[#E5E7EB] bg-background text-[#52525B] hover:text-charcoal'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5 shrink-0" />
              <span>Inbox ({scopedSupport.length})</span>
              {openSupportCount > 0 && (
                <span className="rounded-full bg-[#FEF2F2] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#DC2626]">
                  {openSupportCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setSubTab('customers');
                void onRefreshCustomers?.();
              }}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                subTab === 'customers'
                  ? 'bg-charcoal text-white'
                  : 'border border-[#E5E7EB] bg-background text-[#52525B] hover:text-charcoal'
              }`}
            >
              <Users className="h-3.5 w-3.5 shrink-0" />
              <span>Customers ({registeredCustomers.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('waitlist')}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                subTab === 'waitlist'
                  ? 'bg-charcoal text-white'
                  : 'border border-[#E5E7EB] bg-background text-[#52525B] hover:text-charcoal'
              }`}
            >
              <Layers className="h-3.5 w-3.5 shrink-0" />
              <span>Waitlist</span>
              {waitlistPendingCount > 0 && (
                <span className="rounded-full bg-[#FEF3C7] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#92400E]">
                  {waitlistPendingCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-4 px-4 pt-4 sm:px-6">
        {subTab !== 'waitlist' && (
          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  subTab === 'orders'
                    ? 'Search by order ID, customer name, phone, or city…'
                    : subTab === 'messages'
                      ? 'Search support inquiries by customer, topic, or message…'
                      : 'Search customers by name, phone (+2519…), or email…'
                }
                className="min-h-[44px] w-full rounded-xl border border-border bg-white py-2 pr-9 pl-10 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-[#71717A] hover:text-charcoal"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {subTab === 'orders' && newOrderAlertCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent-border bg-accent-soft px-3.5 py-2.5 text-xs text-charcoal">
                <div className="flex items-center gap-2 font-semibold">
                  <span className="inline-flex h-2 w-2 rounded-full bg-accent-strong" />
                  <span>
                    {language === 'en'
                      ? `${newOrderAlertCount} new ${newOrderAlertCount === 1 ? 'order' : 'orders'} received`
                      : `${newOrderAlertCount} አዲስ ትዕዛዝ ደርሷል`}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('requested');
                      onDismissNewOrderAlerts?.();
                    }}
                    className="rounded-lg bg-charcoal px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-accent-strong"
                  >
                    Show Requested
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismissNewOrderAlerts?.()}
                    className="text-[11px] font-semibold text-[#52525B] underline hover:text-charcoal"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {subTab === 'orders' && (
              <div className="scrollbar-none -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:px-0">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'requested', label: 'Requested' },
                    { id: 'confirmed', label: 'Packing' },
                    { id: 'out-for-delivery', label: 'In Transit' },
                    { id: 'completed', label: 'Completed' },
                    { id: 'cancelled', label: 'Cancelled' },
                  ] as const
                ).map((pill) => {
                  const count = statusCounts[pill.id];
                  const active = statusFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setStatusFilter(pill.id)}
                      className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-charcoal text-white'
                          : 'border border-[#E5E7EB] bg-white text-[#52525B] hover:text-charcoal'
                      }`}
                    >
                      <span className="shrink-0 whitespace-nowrap">{pill.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums ${
                          active
                            ? 'bg-white/20 text-white'
                            : pill.id === 'requested' && count > 0
                              ? 'bg-[#FEF2F2] text-[#DC2626]'
                              : 'bg-background text-[#52525B]'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================= ORDERS & DISPATCH ================= */}
        {subTab === 'orders' && (
          <div className="space-y-4">
            {/* Collapsible Returns & Size Exchanges Panel */}
            <div className="rounded-2xl border border-border bg-white">
              <button
                type="button"
                onClick={() => {
                  const next = !returnsExpanded;
                  setReturnsExpanded(next);
                  if (next) void loadReturnRequests();
                }}
                className="flex min-h-[46px] w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <RotateCcw className="h-4 w-4 shrink-0 text-accent-strong" />
                  <span className="truncate text-xs font-bold text-charcoal sm:text-sm">
                    {isEn ? 'Returns & Size Exchanges' : 'የመመለስ እና የመጠን መቀየር ጥያቄዎች'}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                      pendingReturnsCount > 0
                        ? 'bg-[#FEF3C7] text-accent-strong'
                        : 'bg-background text-[#71717A]'
                    }`}
                  >
                    {pendingReturnsCount} {isEn ? 'open' : 'ክፍት'}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-accent-strong">
                  {returnsExpanded
                    ? isEn
                      ? 'Hide'
                      : 'ደብቅ'
                    : isEn
                      ? `View (${returnRequests.length})`
                      : `አሳይ (${returnRequests.length})`}
                </span>
              </button>

              {returnsExpanded && (
                <div className="space-y-3 border-t border-border p-3.5 sm:p-4">
                  {returnsLoading && returnRequests.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#71717A]">
                      {isEn ? 'Loading requests…' : 'ጥያቄዎች በመጫን ላይ…'}
                    </p>
                  ) : returnRequests.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#71717A]">
                      {isEn
                        ? 'No post-delivery return or size exchange requests yet.'
                        : 'እስካሁን ምንም የመመለስ ወይም የመጠን መቀየር ጥያቄ የለም።'}
                    </p>
                  ) : (
                    returnRequests.map((ret) => {
                      const isRetBusy = busyReturnId === ret.id;
                      const badgeClass =
                        ret.status === 'completed'
                          ? 'bg-[#ECFDF5] text-success'
                          : ret.status === 'approved'
                            ? 'bg-[#FEF3C7] text-accent-strong'
                            : ret.status === 'rejected'
                              ? 'bg-[#FEF2F2] text-[#B91C1C]'
                              : 'bg-background text-charcoal';
                      return (
                        <div
                          key={ret.id}
                          className="space-y-2.5 rounded-xl border border-[#E5E7EB] bg-background p-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono font-bold text-charcoal">{ret.id}</span>
                              <span className="text-[#71717A]">· {ret.orderId}</span>
                              <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-bold uppercase text-charcoal border border-[#E5E7EB]">
                                {ret.type === 'exchange'
                                  ? isEn
                                    ? 'Exchange'
                                    : 'መቀየር'
                                  : isEn
                                    ? 'Return'
                                    : 'መመለስ'}
                              </span>
                            </div>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${badgeClass}`}
                            >
                              {ret.status}
                            </span>
                          </div>

                          <p className="text-[11px] text-[#52525B]">
                            <strong>{ret.customerName}</strong> ({ret.customerPhone}) ·{' '}
                            {ret.reason}
                            {ret.type === 'return' && ret.refundAmount > 0
                              ? ` · Refund ETB ${ret.refundAmount.toLocaleString('en-US')}`
                              : ''}
                          </p>

                          <div className="space-y-1">
                            {ret.items.map((it) => (
                              <div
                                key={`${it.productId}-${it.variantId}`}
                                className="flex flex-wrap items-center justify-between gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px]"
                              >
                                <span className="font-medium text-charcoal">
                                  {it.quantity}× {it.productName} ({it.size} / {it.color})
                                </span>
                                {it.requestedSize && (
                                  <span className="font-semibold text-accent-strong">
                                    → {isEn ? 'Want size' : 'የተጠየቀ መጠን'} {it.requestedSize}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>

                          {ret.note && (
                            <p className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] text-[#52525B]">
                              {ret.note}
                            </p>
                          )}

                          {ret.proofImage && (
                            <div className="flex items-center gap-2">
                              <img
                                src={ret.proofImage}
                                alt={`Proof for ${ret.id}`}
                                className="h-14 w-14 rounded-lg border border-[#E5E7EB] object-cover"
                              />
                              <span className="text-[11px] text-[#71717A]">
                                {isEn ? 'Customer proof photo attached' : 'የደንበኛ ማስረጃ ፎቶ ተያይዟል'}
                              </span>
                            </div>
                          )}

                          {ret.restocked && (
                            <p className="text-[11px] font-semibold text-success">
                              ✓ {isEn ? 'Returned items added back to variant stock.' : 'የተመለሱ ዕቃዎች ወደ ክምችት ታክለዋል።'}
                            </p>
                          )}

                          {(ret.status === 'requested' || ret.status === 'approved') && (
                            <div className="space-y-2 border-t border-[#E5E7EB] pt-2">
                              <input
                                type="text"
                                value={returnNotes[ret.id] ?? ret.resolutionNote ?? ''}
                                onChange={(e) =>
                                  setReturnNotes((prev) => ({ ...prev, [ret.id]: e.target.value }))
                                }
                                placeholder={
                                  isEn
                                    ? 'Optional note to customer (e.g. drop-off time / refund ref)'
                                    : 'ለደንበኛው ማስታወሻ (አማራጭ)'
                                }
                                className="min-h-[36px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                              />
                              <div className="flex flex-wrap gap-2">
                                {ret.status === 'requested' && (
                                  <button
                                    type="button"
                                    disabled={isRetBusy}
                                    onClick={() => void handleReturnDecision(ret.id, 'approved')}
                                    className="min-h-[34px] rounded-lg bg-charcoal px-3 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-50"
                                  >
                                    {isEn ? 'Approve' : 'አጽድቅ'}
                                  </button>
                                )}
                                {ret.status === 'approved' && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isRetBusy}
                                      onClick={() =>
                                        void handleReturnDecision(ret.id, 'completed', true)
                                      }
                                      className="min-h-[34px] rounded-lg bg-success px-3 text-xs font-semibold text-white disabled:opacity-50"
                                    >
                                      {isEn ? 'Complete & Restock' : 'ጨርስ እና ክምችት ጨምር'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isRetBusy}
                                      onClick={() =>
                                        void handleReturnDecision(ret.id, 'completed', false)
                                      }
                                      className="min-h-[34px] rounded-lg border border-success bg-white px-3 text-xs font-semibold text-success disabled:opacity-50"
                                    >
                                      {isEn ? 'Complete (No Restock)' : 'ጨርስ (ያለ ክምችት)'}
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  disabled={isRetBusy}
                                  onClick={() => void handleReturnDecision(ret.id, 'rejected')}
                                  className="min-h-[34px] rounded-lg border border-[#FECACA] bg-white px-3 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-50"
                                >
                                  {isEn ? 'Decline' : 'አትቀበል'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {filteredOrders.length === 0 ? (
              <div className="rounded-2xl border border-border bg-white px-5 py-12 text-center lg:col-span-2">
                <ShoppingBag className="mx-auto h-8 w-8 text-[#A1A1AA]" />
                <p className="mt-2 text-sm font-bold text-charcoal">
                  {t.noOrders}
                </p>
                <p className="mt-1 text-xs text-[#71717A]">
                  Customer checkout orders will appear here in real time.
                </p>
              </div>
            ) : (
              filteredOrders.map((order) => {
                const isBusy = busyOrderId === order.id;
                const isFocused = focusedOrderId === order.id;
                const statusLeftBorder =
                  order.status === 'completed'
                    ? 'border-l-[3px] border-l-success'
                    : order.status === 'cancelled'
                      ? 'border-l-[3px] border-l-[#DC2626]'
                      : 'border-l-[3px] border-l-accent-strong';
                return (
                  <article
                    key={order.id}
                    id={`staff-order-${order.id}`}
                    className={`min-w-0 overflow-hidden rounded-2xl border bg-white p-3.5 sm:p-5 ${statusLeftBorder} ${
                      isFocused
                        ? 'border-accent-strong ring-2 ring-accent-strong/20'
                        : 'border-border'
                    }`}
                  >
                    <div
                      onClick={() => setDetailOrderId(order.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setDetailOrderId(order.id);
                        }
                      }}
                      className="flex cursor-pointer items-start justify-between gap-2.5 border-b border-border pb-3 transition-colors hover:bg-background/60"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="truncate font-mono text-xs font-bold text-charcoal">
                            #{order.id}
                          </span>
                          <span className="text-[11px] font-semibold text-accent-strong">
                            · {order.fulfillment === 'pickup' ? t.pickup : t.delivery}
                          </span>
                          <span
                            className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              order.status === 'completed'
                                ? 'bg-[#DCFCE7] text-success'
                                : order.status === 'cancelled'
                                  ? 'bg-[#FEF2F2] text-[#DC2626]'
                                  : 'bg-[#FEF3C7] text-[#92400E]'
                            }`}
                          >
                            {order.status}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs font-bold text-charcoal">
                          {order.customerName} ·{' '}
                          <span className="font-mono font-medium text-[#52525B]">
                            {order.customerPhone}
                          </span>
                        </p>
                        {order.paymentMethod && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#52525B]">
                            <PaymentLogoBadge
                              method={order.paymentMethod}
                              customLogoUrl={resolveOrderBranchLogo(order, order.paymentMethod)}
                              size="xs"
                            />
                            <span className="font-semibold text-charcoal">
                              {formatPaymentMethodLabel(order.paymentMethod, language)}
                            </span>
                            {order.paymentReference && (
                              <button
                                type="button"
                                title={isEn ? 'Copy transaction reference' : '\u12e8\u12ad\u134d\u12eb \u1218\u1208\u12eb \u1241\u1325\u122d \u12ed\u1245\u12f1'}
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(String(order.paymentReference));
                                    onToast('info', isEn ? `Copied ref: ${order.paymentReference}` : `\u1270\u1240\u12f5\u1277\u120d: ${order.paymentReference}`);
                                  } catch {
                                    onToast('error', 'Clipboard unavailable.');
                                  }
                                }}
                                className="inline-flex items-center gap-1 break-all rounded-md border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] text-[#52525B] transition-colors hover:border-accent-strong hover:text-charcoal"
                              >
                                · Ref: {order.paymentReference}
                              </button>
                            )}
                            {order.paymentMethod !== 'cod' && (
                              <span
                                className={`font-semibold ${
                                  order.paymentStatus === 'merchant_verified' ||
                                  order.paymentStatus === 'gateway_verified'
                                    ? 'text-success'
                                    : order.paymentStatus === 'rejected'
                                      ? 'text-[#DC2626]'
                                      : 'text-[#92400E]'
                                }`}
                              >
                                ·{' '}
                                {order.paymentStatus === 'merchant_verified' ||
                                order.paymentStatus === 'gateway_verified'
                                  ? 'Verified'
                                  : order.paymentStatus === 'rejected'
                                    ? 'Rejected'
                                    : 'Pending Review'}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="max-w-[44%] shrink-0 text-right tabular-nums">
                        <p className="font-mono text-sm font-bold text-charcoal">
                          ETB {order.total.toLocaleString('en-US')}
                        </p>
                        <p className="text-[10px] text-[#71717A]">
                          {new Date(order.createdAt).toLocaleDateString()}
                        </p>
                        <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-accent-strong">
                          <Eye className="h-3 w-3 shrink-0" />
                          <span>Details</span>
                        </span>
                      </div>
                    </div>

                    {/* Delivery Address & GPS Pin */}
                    {order.fulfillment === 'delivery' &&
                      (order.deliveryAddress || order.deliveryCity || order.deliverySubcity) && (
                        <div className="mt-3 rounded-lg bg-background px-3 py-2 text-xs text-[#52525B]">
                          <p>
                            {order.deliveryProvider ? `[${order.deliveryProvider.toUpperCase()}] ` : ''}
                            {order.deliveryCity ? `${order.deliveryCity} · ` : ''}
                            {order.deliverySubcity ? `${order.deliverySubcity} · ` : ''}
                            {order.deliveryAddress}
                            {order.deliveryLandmark ? ` (${order.deliveryLandmark})` : ''}
                          </p>
                          {order.deliveryCoords && (
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${order.deliveryCoords.lat},${order.deliveryCoords.lng}`}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-1 inline-flex items-center gap-1 font-semibold text-accent-strong underline"
                            >
                              <MapPin className="h-3 w-3" />
                              <span>
                                Open GPS in Google Maps
                                {order.deliveryDistanceKm ? ` (${order.deliveryDistanceKm} km)` : ''}
                              </span>
                            </a>
                          )}
                        </div>
                      )}

                    {/* Clickable Line Items with Full Product Preview */}
                    <div className="mt-3 divide-y divide-border border-t border-border">
                      {order.items.map((line) => {
                        const product = products.find((p) => p.id === line.productId);
                        const thumb = getProductThumbnail(product, 0);
                        const unitPrice = product?.price ?? 0;
                        return (
                          <div
                            key={`${order.id}-${line.id}`}
                            onClick={() => {
                              if (product) {
                                setPreviewTarget({
                                  product,
                                  focusVariant: {
                                    size: line.size,
                                    color: line.color,
                                    quantity: line.quantity,
                                    customNote: line.customNote,
                                    variantId: line.variantId,
                                  },
                                });
                              }
                            }}
                            className={`flex min-w-0 items-center gap-2.5 py-2.5 transition-colors ${
                              product ? 'cursor-pointer hover:bg-background/60' : ''
                            }`}
                          >
                            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-border bg-background">
                              {thumb ? (
                                <img
                                  src={thumb}
                                  alt={product?.name ?? 'Item'}
                                  width={44}
                                  height={44}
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
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="truncate text-xs font-bold text-charcoal">
                                  {product
                                    ? language === 'en'
                                      ? product.name
                                      : product.nameAm || product.name
                                    : line.productId}
                                </p>
                                {product && (
                                  <span className="text-[10px] font-semibold text-accent-strong">
                                    · {product.department}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#52525B]">
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/15"
                                  style={{ backgroundColor: colorSwatchHex(line.color) }}
                                />
                                <span>
                                  {line.color} · Size {line.size} · Qty {line.quantity}
                                </span>
                                {unitPrice > 0 && (
                                  <span className="font-mono font-bold text-charcoal tabular-nums">
                                    ETB {(unitPrice * line.quantity).toLocaleString('en-US')}
                                  </span>
                                )}
                              </div>
                              {line.customNote && (
                                <p className="mt-0.5 text-[11px] font-medium text-accent-strong">
                                  Note: {line.customNote}
                                </p>
                              )}
                            </div>
                            {product && (
                              <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewTarget({
                                      product,
                                      focusVariant: {
                                        size: line.size,
                                        color: line.color,
                                        quantity: line.quantity,
                                        customNote: line.customNote,
                                        variantId: line.variantId,
                                      },
                                    })
                                  }
                                  aria-label={`Preview ${product.name}`}
                                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-border bg-white px-2.5 text-[11px] font-semibold text-charcoal hover:border-accent-strong"
                                >
                                  <Eye className="h-3 w-3 text-accent-strong" />
                                  <span>View</span>
                                </button>
                                {onInspectProduct && (
                                  <button
                                    type="button"
                                    onClick={() => onInspectProduct(product.id)}
                                    aria-label={`Edit ${product.name}`}
                                    className="inline-flex min-h-[34px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-border bg-white px-2 text-[11px] font-semibold text-charcoal hover:border-accent-strong"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    <span className="hidden sm:inline">Edit</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Transfer Proof */}
                    {order.paymentProofImage && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2">
                        <div className="flex items-center gap-2">
                          <PaymentLogoBadge
                            method={order.paymentMethod}
                            customLogoUrl={resolveOrderBranchLogo(order, order.paymentMethod)}
                            size="xs"
                          />
                          <CreditCard className="h-4 w-4 text-accent-strong" />
                          <span className="text-xs font-bold text-charcoal">
                            Transfer Receipt Uploaded
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setProofModalOrder(order)}
                          className="min-h-[34px] shrink-0 whitespace-nowrap rounded-lg bg-charcoal px-3 text-xs font-semibold text-white hover:bg-accent-strong"
                        >
                          Inspect Slip
                        </button>
                      </div>
                    )}

                    {/* Assigned Rider */}
                    {order.deliveryRiderName && (
                      <div className="mt-2.5 flex items-center gap-2 rounded-lg bg-background px-3 py-2 text-xs text-success">
                        <Truck className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Rider: <strong>{order.deliveryRiderName}</strong> (
                          {order.deliveryRiderPhone || '0917229698'})
                        </span>
                      </div>
                    )}

                    {/* Rider Inputs for Confirmed Orders */}
                    {order.status === 'confirmed' && (
                      <div className="mt-3 grid grid-cols-1 gap-2 rounded-lg bg-background p-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-[#71717A]">
                            Assign Delivery Rider
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Dawit (Belika Delivery)"
                            value={dispatchRiders[order.id]?.name ?? order.deliveryRiderName ?? ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDispatchRiders((prev) => ({
                                ...prev,
                                [order.id]: {
                                  name: val,
                                  phone:
                                    prev[order.id]?.phone ??
                                    order.deliveryRiderPhone ??
                                    '0917229698',
                                },
                              }));
                            }}
                            className="mt-1 min-h-[36px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs focus:border-accent-strong focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-[#71717A]">
                            Rider Phone
                          </label>
                          <input
                            type="text"
                            placeholder="0911223344"
                            value={
                              dispatchRiders[order.id]?.phone ??
                              order.deliveryRiderPhone ??
                              '0917229698'
                            }
                            onChange={(e) => {
                              const val = e.target.value;
                              setDispatchRiders((prev) => ({
                                ...prev,
                                [order.id]: {
                                  name:
                                    prev[order.id]?.name ??
                                    order.deliveryRiderName ??
                                    'Store Delivery Rider',
                                  phone: val,
                                },
                              }));
                            }}
                            className="mt-1 min-h-[36px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 font-mono text-xs focus:border-accent-strong focus:outline-none"
                          />
                        </div>
                        <label className="flex cursor-pointer items-center gap-2 pt-1 text-[11px] font-medium text-charcoal sm:col-span-2">
                          <input
                            type="checkbox"
                            checked={Boolean(requirePinMap[order.id])}
                            onChange={(e) =>
                              setRequirePinMap((prev) => ({
                                ...prev,
                                [order.id]: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 rounded border-[#D4D4D8] accent-[#D9741F]"
                          />
                          <span>
                            {isEn
                              ? 'Require 4-digit customer delivery PIN at handoff'
                              : 'በርክክብ ጊዜ ባለ 4 አሃዝ የደንበኛ ማረጋገጫ ፒን ይጠይቅ'}
                          </span>
                        </label>
                      </div>
                    )}

                    {/* Rider Delivery PIN Verification for In-Transit Orders */}
                    {order.status === 'out-for-delivery' && order.deliveryPinRequired && (
                      <div className="mt-3 space-y-2 rounded-lg border border-[#F5A25A]/50 bg-[#FAF8F5] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-charcoal">
                            <ShieldCheck className="h-3.5 w-3.5 text-accent-strong" />
                            {isEn
                              ? 'Customer 4-Digit Delivery PIN Required'
                              : 'ባለ 4 አሃዝ የደንበኛ ርክክብ ፒን ያስፈልጋል'}
                          </span>
                          {isOwner && order.deliveryPin && (
                            <span className="font-mono text-[11px] font-bold text-accent-strong tabular-nums">
                              {isEn ? 'Owner ref:' : 'ፒን፡'} {order.deliveryPin}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            placeholder="1234"
                            disabled={Boolean(bypassPinMap[order.id])}
                            value={deliveryPinInputs[order.id] ?? ''}
                            onChange={(e) =>
                              setDeliveryPinInputs((prev) => ({
                                ...prev,
                                [order.id]: e.target.value.replace(/\D/g, '').slice(0, 4),
                              }))
                            }
                            className="min-h-[38px] w-28 rounded-lg border border-[#E5E7EB] bg-white px-3 text-center font-mono text-sm font-bold tracking-widest text-charcoal focus:border-accent-strong focus:outline-none disabled:opacity-50"
                          />
                          {isOwner && (
                            <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[#52525B]">
                              <input
                                type="checkbox"
                                checked={Boolean(bypassPinMap[order.id])}
                                onChange={(e) =>
                                  setBypassPinMap((prev) => ({
                                    ...prev,
                                    [order.id]: e.target.checked,
                                  }))
                                }
                                className="h-3.5 w-3.5 rounded accent-[#D9741F]"
                              />
                              <span>{isEn ? 'Owner override' : 'የባለቤት ማለፊያ'}</span>
                            </label>
                          )}
                        </div>
                      </div>
                    )}

                    {order.status === 'completed' && order.deliveryPinVerifiedAt && (
                      <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-success">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>
                          {isEn ? 'Delivery PIN verified' : 'የርክክብ ፒን ተረጋግጧል'}
                          {order.deliveryPinVerifiedBy ? ` · ${order.deliveryPinVerifiedBy}` : ''}
                        </span>
                      </div>
                    )}

                    {/* Action Bar */}
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#E5E7EB] pt-3">
                      {onVerifyOrderPayment &&
                        order.paymentMethod &&
                        order.paymentMethod !== 'cod' &&
                        order.status !== 'cancelled' &&
                        order.paymentStatus !== 'merchant_verified' &&
                        order.paymentStatus !== 'gateway_verified' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handlePaymentVerify(order.id, 'verified')}
                            className="inline-flex min-h-[38px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-success px-3 text-xs font-semibold text-white disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Confirm Payment</span>
                          </button>
                        )}

                      {order.status === 'requested' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleStatusTransition(order.id, 'confirmed')}
                          className="inline-flex min-h-[38px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-charcoal px-3.5 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-50"
                        >
                          {t.confirmOrder}
                        </button>
                      )}

                      {order.status === 'confirmed' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            const rider = dispatchRiders[order.id] || {
                              name: order.deliveryRiderName || 'Store Delivery Rider',
                              phone: order.deliveryRiderPhone || '0917229698',
                            };
                            void handleStatusTransition(order.id, 'out-for-delivery', {
                              riderName: rider.name.trim() || 'Store Delivery Rider',
                              riderPhone: rider.phone.trim() || '0917229698',
                              requireDeliveryPin: Boolean(requirePinMap[order.id]),
                            });
                          }}
                          className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-charcoal px-3.5 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-50"
                        >
                          <Truck className="h-3.5 w-3.5" />
                          <span>{t.dispatchOrder}</span>
                        </button>
                      )}

                      {(order.status === 'confirmed' || order.status === 'out-for-delivery') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            const needsPin =
                              order.status === 'out-for-delivery' && Boolean(order.deliveryPinRequired);
                            const bypass = isOwner && Boolean(bypassPinMap[order.id]);
                            const pin = (deliveryPinInputs[order.id] ?? '').trim();
                            if (needsPin && !bypass && pin.length !== 4) {
                              onToast(
                                'error',
                                isEn
                                  ? 'Enter the customer’s 4-digit delivery PIN before completing.'
                                  : 'ከማጠናቀቅዎ በፊት የደንበኛውን ባለ 4 አሃዝ ፒን ያስገቡ።',
                              );
                              return;
                            }
                            void handleStatusTransition(order.id, 'completed', {
                              ...(needsPin && !bypass ? { deliveryPin: pin } : {}),
                              ...(needsPin && bypass ? { bypassDeliveryPin: true } : {}),
                            });
                          }}
                          className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-success px-3.5 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{t.completeOrder}</span>
                        </button>
                      )}

                      {(order.status === 'requested' || order.status === 'confirmed') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleStatusTransition(order.id, 'cancelled')}
                          className="inline-flex min-h-[38px] shrink-0 items-center whitespace-nowrap rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2] disabled:opacity-50"
                        >
                          {t.cancelOrder}
                        </button>
                      )}

                      <div className="ml-auto flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSlipModalOrder(order)}
                          className="inline-flex min-h-[38px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-background px-2.5 text-xs font-semibold text-charcoal hover:border-accent-strong"
                        >
                          <Printer className="h-3.5 w-3.5 text-charcoal" />
                          <span>Slip</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailOrderId(order.id)}
                          className="inline-flex min-h-[38px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-background px-2.5 text-xs font-semibold text-charcoal hover:border-accent-strong"
                        >
                          <Eye className="h-3.5 w-3.5 text-accent-strong" />
                          <span>Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyOrderSummary(order)}
                          className="inline-flex min-h-[38px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-background px-2.5 text-xs font-semibold text-charcoal hover:border-accent-strong"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
          </div>
        )}

        {/* ================= SUPPORT INBOX ================= */}
        {subTab === 'messages' && (
          <div className="grid gap-3 md:grid-cols-2">
            {filteredMessages.length === 0 ? (
              <div className="rounded-2xl border border-border bg-white px-5 py-12 text-center md:col-span-2">
                <MessageSquare className="mx-auto h-8 w-8 text-[#A1A1AA]" />
                <p className="mt-2 text-sm font-bold text-charcoal">
                  No customer inquiries recorded
                </p>
                <p className="mt-1 text-xs text-[#71717A]">
                  Support messages and delivery tracking questions appear here.
                </p>
              </div>
            ) : (
              filteredMessages.map((msg) => (
                <article
                  key={msg.id}
                  className="min-w-0 space-y-3 overflow-hidden rounded-2xl border border-border bg-white p-4 sm:p-5"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-border pb-2.5">
                    <div>
                      <h3 className="text-xs font-bold text-charcoal">
                        {msg.customerName} ·{' '}
                        <span className="font-mono text-accent-strong">{msg.contact}</span>
                      </h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#71717A]">
                        <span>{msg.topic}</span>
                        {msg.orderId && (
                          <button
                            type="button"
                            onClick={() => {
                              setSubTab('orders');
                              setFocusedOrderId(msg.orderId!);
                            }}
                            className="rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-accent-strong underline"
                          >
                            #{msg.orderId}
                          </button>
                        )}
                        <span>· {new Date(msg.createdAt).toLocaleString()}</span>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        msg.status === 'resolved'
                          ? 'bg-[#DCFCE7] text-success'
                          : 'bg-[#FEF3C7] text-[#92400E]'
                      }`}
                    >
                      {msg.status}
                    </span>
                  </div>

                  <p className="rounded-lg bg-background px-3 py-2.5 text-xs text-charcoal">
                    {msg.message}
                  </p>

                  {msg.reply && (
                    <div className="rounded-lg bg-accent-soft px-3 py-2.5 text-xs text-accent-strong">
                      <strong>Staff Reply:</strong> {msg.reply}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <input
                      value={replyDrafts[msg.id] ?? msg.reply ?? ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [msg.id]: e.target.value }))
                      }
                      placeholder="Write customer reply…"
                      className="min-h-[40px] flex-1 rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const text =
                          (replyDrafts[msg.id] ?? '').trim() ||
                          msg.reply ||
                          'Checked by Belika team and resolved.';
                        const res = await onReplySupport(msg.id, text, 'resolved');
                        if (res.ok) {
                          setReplyDrafts((prev) => ({ ...prev, [msg.id]: '' }));
                          onToast('info', 'Support reply saved & marked resolved.');
                        } else {
                          onToast('error', res.error || 'Could not send reply.');
                        }
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-charcoal px-3.5 text-xs font-semibold text-white hover:bg-accent-strong"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Resolve</span>
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        )}

        {/* ================= CUSTOMERS CRM ================= */}
        {subTab === 'customers' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-border bg-white p-4">
                <p className="text-[11px] font-semibold text-[#71717A]">Total Customers</p>
                <p className="mt-1 font-mono text-xl font-bold text-charcoal tabular-nums">
                  {registeredCustomers.length}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-white p-4">
                <p className="text-[11px] font-semibold text-[#71717A]">Active Accounts</p>
                <p className="mt-1 font-mono text-xl font-bold text-success tabular-nums">
                  {registeredCustomers.filter((c) => c.active !== false).length}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-white p-4">
                <p className="text-[11px] font-semibold text-[#71717A]">Repeat Buyers</p>
                <p className="mt-1 font-mono text-xl font-bold text-accent-strong tabular-nums">
                  {
                    registeredCustomers.filter(
                      (c) => (customerStatsMap.get(c.id)?.orderCount ?? 0) >= 2,
                    ).length
                  }
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-white p-4">
                <p className="text-[11px] font-semibold text-[#71717A]">Customer Gross LTV</p>
                <p className="mt-1 font-mono text-xl font-bold text-charcoal tabular-nums">
                  ETB {totalCustomerLtv.toLocaleString('en-US')}
                </p>
              </div>
            </div>

            {filteredCustomers.length === 0 ? (
              <div className="rounded-2xl border border-border bg-white p-12 text-center">
                <Users className="mx-auto h-8 w-8 text-[#A1A1AA]" />
                <p className="mt-2 text-sm font-bold text-charcoal">
                  {searchQuery ? 'No matching customer accounts' : 'No registered customers yet'}
                </p>
                <p className="mt-1 text-xs text-[#71717A]">
                  Accounts appear automatically when shoppers register online or via mobile.
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-border bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-background text-[11px] font-bold uppercase tracking-[0.06em] text-[#71717A]">
                      <tr>
                        <th className="px-4 py-3 sm:px-5">Customer</th>
                        <th className="px-4 py-3 sm:px-5">Contact</th>
                        <th className="px-4 py-3 sm:px-5">Orders & LTV</th>
                        <th className="px-4 py-3 sm:px-5">Joined</th>
                        <th className="px-4 py-3 text-right sm:px-5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {filteredCustomers.map((cust) => {
                        const stats = customerStatsMap.get(cust.id) ?? {
                          orderCount: 0,
                          totalSpent: 0,
                          lastOrderDate: null,
                        };
                        const initials = (cust.name || 'CU')
                          .trim()
                          .split(/\s+/)
                          .map((n) => n[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase();

                        return (
                          <tr key={cust.id} className="hover:bg-background">
                            <td className="px-4 py-3.5 sm:px-5">
                              <div className="flex items-center gap-3">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft font-mono text-xs font-bold text-accent-strong">
                                  {initials}
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate font-bold text-charcoal">
                                    {cust.name || 'Customer'}
                                  </p>
                                  <p className="font-mono text-[10px] text-[#71717A]">
                                    ID: {cust.id}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 sm:px-5">
                              <div className="space-y-0.5">
                                {cust.email && (
                                  <p className="font-mono text-[11px] text-charcoal">
                                    {cust.email}
                                  </p>
                                )}
                                {(cust.phone || (!cust.email && cust.identifier)) && (
                                  <p className="flex items-center gap-1 font-mono text-[11px] text-[#71717A]">
                                    <Phone className="h-3 w-3 shrink-0" />
                                    <span>{cust.phone || cust.identifier}</span>
                                  </p>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 sm:px-5">
                              <p className="font-mono font-bold text-charcoal tabular-nums">
                                {stats.orderCount} {stats.orderCount === 1 ? 'order' : 'orders'}
                              </p>
                              <p className="font-mono text-[11px] font-semibold text-accent-strong tabular-nums">
                                ETB {stats.totalSpent.toLocaleString('en-US')}
                              </p>
                            </td>
                            <td className="px-4 py-3.5 text-[#71717A] sm:px-5 tabular-nums">
                              {cust.createdAt
                                ? new Date(cust.createdAt).toLocaleDateString()
                                : '—'}
                            </td>
                            <td className="px-4 py-3.5 text-right sm:px-5">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                  cust.active !== false
                                    ? 'bg-[#DCFCE7] text-success'
                                    : 'bg-[#FEF2F2] text-[#DC2626]'
                                }`}
                              >
                                {cust.active !== false ? 'Active' : 'Suspended'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= RESTOCK WAITLIST ================= */}
        {subTab === 'waitlist' && (
          <div className="rounded-2xl border border-border bg-white p-4 sm:p-5">
            <WaitlistManager
              mode="staff"
              language={language}
              products={products}
              activeBranchFilter={effectiveBranch ?? 'All'}
              branches={branches}
              onAdjustStock={onAdjustStock}
              onToast={(text) => onToast('info', text)}
            />
          </div>
        )}
      </div>

      {/* Order Dispatch & Customer Details Modal */}
      {activeDetailOrder && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal/65 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Order ${activeDetailOrder.id} Details`}
          onClick={() => setDetailOrderId(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-[#E5E7EB] bg-white shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs font-bold text-charcoal">
                    #{activeDetailOrder.id}
                  </span>
                  <span className="whitespace-nowrap rounded-full bg-accent-soft px-2.5 py-0.5 text-[10px] font-bold uppercase text-accent-strong">
                    {activeDetailOrder.fulfillment === 'pickup' ? t.pickup : t.delivery}
                  </span>
                  <span
                    className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      activeDetailOrder.status === 'completed'
                        ? 'bg-[#DCFCE7] text-success'
                        : activeDetailOrder.status === 'cancelled'
                          ? 'bg-[#FEF2F2] text-[#DC2626]'
                          : 'bg-[#FEF3C7] text-[#92400E]'
                    }`}
                  >
                    {activeDetailOrder.status}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#71717A]">
                  {new Date(activeDetailOrder.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailOrderId(null)}
                aria-label="Close order details"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-background text-charcoal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              {/* Customer & Contact */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#E5E7EB] bg-background p-3.5 text-xs">
                  <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#71717A]">
                    Customer & Contact
                  </p>
                  <p className="mt-1 text-sm font-bold text-charcoal">
                    {activeDetailOrder.customerName}
                  </p>
                  <a
                    href={`tel:${activeDetailOrder.customerPhone}`}
                    className="mt-1 inline-flex items-center gap-1.5 font-mono font-semibold text-accent-strong underline"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span>{activeDetailOrder.customerPhone}</span>
                  </a>
                  {activeDetailOrder.customerEmail && (
                    <p className="mt-1 font-mono text-[11px] text-[#52525B]">
                      {activeDetailOrder.customerEmail}
                    </p>
                  )}
                </div>

                {/* Payment Summary */}
                <div className="rounded-2xl border border-[#E5E7EB] bg-background p-3.5 text-xs">
                  <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#71717A]">
                    Payment & Total
                  </p>
                  <p className="mt-1 font-mono text-lg font-bold text-charcoal tabular-nums">
                    ETB {activeDetailOrder.total.toLocaleString('en-US')}
                  </p>
                  {activeDetailOrder.paymentMethod && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <PaymentLogoBadge
                        method={activeDetailOrder.paymentMethod}
                        customLogoUrl={resolveOrderBranchLogo(
                          activeDetailOrder,
                          activeDetailOrder.paymentMethod,
                        )}
                        size="xs"
                      />
                      <span className="font-semibold text-charcoal">
                        {formatPaymentMethodLabel(activeDetailOrder.paymentMethod, language)}
                      </span>
                      {activeDetailOrder.paymentReference && (
                        <span className="font-mono text-[11px] text-[#52525B]">
                          · {activeDetailOrder.paymentReference}
                        </span>
                      )}
                    </div>
                  )}
                  {activeDetailOrder.promoCode && (
                    <p className="mt-1 text-[11px] font-semibold text-success">
                      Promo {activeDetailOrder.promoCode} (−ETB{' '}
                      {(activeDetailOrder.discountAmount ?? 0).toLocaleString('en-US')})
                    </p>
                  )}
                </div>
              </div>

              {/* Delivery Location / Pickup Info */}
              <div className="rounded-2xl border border-[#E5E7EB] bg-background p-3.5 text-xs text-charcoal">
                <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#71717A]">
                  {activeDetailOrder.fulfillment === 'pickup'
                    ? 'Store Pickup Details'
                    : 'Delivery Dispatch Destination'}
                </p>
                {activeDetailOrder.fulfillment === 'pickup' ? (
                  <p className="mt-1 font-semibold">
                    In-store pickup at Belika Boutique (Megenagna · Genet Commercial Center)
                  </p>
                ) : (
                  <div className="mt-1 space-y-1">
                    <p className="font-semibold">
                      {activeDetailOrder.deliveryProvider
                        ? `[${activeDetailOrder.deliveryProvider.toUpperCase()}] `
                        : ''}
                      {[
                        activeDetailOrder.deliveryCity,
                        activeDetailOrder.deliverySubcity,
                        activeDetailOrder.deliveryAddress,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Address provided at dispatch'}
                    </p>
                    {activeDetailOrder.deliveryLandmark && (
                      <p className="text-[#52525B]">
                        Landmark: {activeDetailOrder.deliveryLandmark}
                      </p>
                    )}
                    {activeDetailOrder.deliveryCoords && (
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${activeDetailOrder.deliveryCoords.lat},${activeDetailOrder.deliveryCoords.lng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-accent-strong underline"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span>
                          Open Exact Pin in Google Maps
                          {activeDetailOrder.deliveryDistanceKm
                            ? ` (${activeDetailOrder.deliveryDistanceKm} km)`
                            : ''}
                        </span>
                      </a>
                    )}
                  </div>
                )}
              </div>

              {/* Clickable Items inside Order Details */}
              <div className="space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#71717A]">
                  Ordered Items ({activeDetailOrder.items.length}) — Tap any item for full preview
                </p>
                {activeDetailOrder.items.map((line) => {
                  const product = products.find((p) => p.id === line.productId);
                  const thumb = getProductThumbnail(product, 0);
                  return (
                    <button
                      key={`det-${activeDetailOrder.id}-${line.id}`}
                      type="button"
                      disabled={!product}
                      onClick={() => {
                        if (product) {
                          setPreviewTarget({
                            product,
                            focusVariant: {
                              size: line.size,
                              color: line.color,
                              quantity: line.quantity,
                              customNote: line.customNote,
                              variantId: line.variantId,
                            },
                          });
                        }
                      }}
                      className="flex w-full items-center gap-3 rounded-xl border border-[#E5E7EB] bg-white p-2.5 text-left transition-colors hover:border-accent-strong disabled:cursor-default"
                    >
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[#E5E7EB] bg-background">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={product?.name ?? 'Item'}
                            width={48}
                            height={48}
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
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-charcoal">
                          {product
                            ? language === 'en'
                              ? product.name
                              : product.nameAm || product.name
                            : line.productId}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#52525B]">
                          {product ? `${product.department} · ` : ''}
                          {line.color} · Size {line.size} · Qty {line.quantity}
                        </p>
                        {line.customNote && (
                          <p className="mt-0.5 text-[11px] font-medium text-accent-strong">
                            Note: {line.customNote}
                          </p>
                        )}
                      </div>
                      {product && (
                        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-accent-soft px-2.5 py-1 text-[11px] font-bold text-accent-strong">
                          <Eye className="h-3 w-3" />
                          <span>Preview</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {activeDetailOrder.paymentProofImage && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-accent-soft/50 p-3">
                  <span className="text-xs font-bold text-charcoal">
                    Transfer Receipt Image Attached
                  </span>
                  <button
                    type="button"
                    onClick={() => setProofModalOrder(activeDetailOrder)}
                    className="min-h-[36px] shrink-0 whitespace-nowrap rounded-xl bg-charcoal px-3 text-xs font-semibold text-white hover:bg-accent-strong"
                  >
                    Inspect Slip
                  </button>
                </div>
              )}

              {activeDetailOrder.deliveryRiderName && (
                <div className="flex items-center gap-2 rounded-xl border border-[#DCFCE7] bg-[#DCFCE7]/50 px-3 py-2 text-xs text-success">
                  <Truck className="h-4 w-4 shrink-0" />
                  <span>
                    Assigned Rider: <strong>{activeDetailOrder.deliveryRiderName}</strong> (
                    {activeDetailOrder.deliveryRiderPhone || '0917229698'})
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E5E7EB] bg-white px-4 py-3 sm:px-5">
              <button
                type="button"
                onClick={() => setSlipModalOrder(activeDetailOrder)}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-background px-3.5 text-xs font-semibold text-charcoal hover:border-accent-strong"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Delivery Slip</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyOrderSummary(activeDetailOrder)}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-background px-3.5 text-xs font-semibold text-charcoal hover:border-accent-strong"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Summary</span>
              </button>
              <button
                type="button"
                onClick={() => setDetailOrderId(null)}
                className="inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-xl bg-charcoal px-4 text-xs font-semibold text-white hover:bg-accent-strong"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transfer Receipt Preview Modal */}
      {proofModalOrder && proofModalOrder.paymentProofImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/60 p-4 backdrop-blur-[1px]"
          onClick={() => setProofModalOrder(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#E5E7EB] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <PaymentLogoBadge
                  method={proofModalOrder.paymentMethod}
                  customLogoUrl={resolveOrderBranchLogo(
                    proofModalOrder,
                    proofModalOrder.paymentMethod,
                  )}
                  size="xs"
                />
                <p className="font-mono text-xs font-bold text-charcoal">
                  #{proofModalOrder.id} · Transfer Receipt
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProofModalOrder(null)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#52525B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-background p-3">
              <img
                src={proofModalOrder.paymentProofImage}
                alt="Payment Slip"
                width={600}
                height={800}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="max-h-[60vh] w-full rounded-xl object-contain"
              />
            </div>
            {onVerifyOrderPayment && (
              <div className="flex gap-2 border-t border-[#E5E7EB] p-3">
                <button
                  type="button"
                  onClick={() => {
                    const id = proofModalOrder.id;
                    setProofModalOrder(null);
                    void handlePaymentVerify(id, 'verified');
                  }}
                  className="min-h-[44px] flex-1 whitespace-nowrap rounded-xl bg-charcoal text-xs font-semibold text-white hover:bg-accent-strong"
                >
                  Verify Payment
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = proofModalOrder.id;
                    setProofModalOrder(null);
                    void handlePaymentVerify(id, 'rejected');
                  }}
                  className="min-h-[44px] whitespace-nowrap rounded-xl bg-[#FEF2F2] px-4 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2]"
                >
                  Reject
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Printable Delivery Slip Modal (iframe-safe via @media print) */}
      {slipModalOrder && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-charcoal/65 p-3 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delivery-slip-title"
          onClick={() => setSlipModalOrder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="belika-print-sheet max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E5E7EB] bg-white p-5 text-charcoal shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-dashed border-[#D4D4D8] pb-3.5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-strong">
                  Belika Shop · Delivery Slip
                </p>
                <h2 id="delivery-slip-title" className="mt-0.5 font-mono text-base font-bold text-charcoal">
                  Order #{slipModalOrder.id}
                </h2>
                <p className="mt-0.5 text-[11px] text-[#52525B]">
                  {new Date(slipModalOrder.createdAt).toLocaleString()} · Status:{' '}
                  <span className="font-semibold uppercase">{slipModalOrder.status}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSlipModalOrder(null)}
                aria-label="Close delivery slip"
                className="belika-no-print inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] text-[#52525B] hover:text-charcoal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-[#E5E7EB] bg-background p-3.5 text-xs sm:grid-cols-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                  Customer
                </p>
                <p className="mt-1 font-bold text-charcoal">{slipModalOrder.customerName}</p>
                <p className="font-mono text-[#52525B]">{slipModalOrder.customerPhone}</p>
                {slipModalOrder.customerEmail && (
                  <p className="truncate text-[11px] text-[#52525B]">
                    {slipModalOrder.customerEmail}
                  </p>
                )}
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                  {slipModalOrder.fulfillment === 'pickup' ? 'Pickup Location' : 'Delivery Address'}
                </p>
                <p className="mt-1 text-charcoal">
                  {slipModalOrder.fulfillment === 'pickup'
                    ? 'In-store pickup (Megenagna · Genet Commercial Center)'
                    : [
                        slipModalOrder.deliveryAddress,
                        slipModalOrder.deliveryLandmark,
                        slipModalOrder.deliverySubcity,
                        slipModalOrder.deliveryCity,
                      ]
                        .filter(Boolean)
                        .join(', ') || 'Addis Ababa delivery'}
                </p>
                {slipModalOrder.deliveryRiderName && (
                  <p className="mt-1 text-[11px] text-[#52525B]">
                    Rider: <strong>{slipModalOrder.deliveryRiderName}</strong>
                    {slipModalOrder.deliveryRiderPhone
                      ? ` (${slipModalOrder.deliveryRiderPhone})`
                      : ''}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                    <th className="py-2 pr-2">Item</th>
                    <th className="px-2 py-2 text-center">Qty</th>
                    <th className="py-2 pl-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE8E2]">
                  {slipModalOrder.items.map((line, idx) => {
                    const prod = products.find((p) => p.id === line.productId);
                    const lineMeta = line as { productName?: string; unitPrice?: number };
                    const lineName = lineMeta.productName ?? prod?.name ?? line.productId;
                    const unitPrice = typeof lineMeta.unitPrice === 'number' && Number.isFinite(lineMeta.unitPrice) ? lineMeta.unitPrice : (prod?.price ?? 0);
                    return (
                      <tr key={`slip-line-${idx}`}>
                        <td className="py-2 pr-2">
                          <p className="font-semibold text-charcoal">{lineName}</p>
                          <p className="text-[11px] text-[#52525B]">
                            {line.color} · Size {line.size}
                            {line.customNote ? ` · Note: ${line.customNote}` : ''}
                          </p>
                        </td>
                        <td className="px-2 py-2 text-center font-mono tabular-nums">
                          {line.quantity}
                        </td>
                        <td className="py-2 pl-2 text-right font-mono font-semibold tabular-nums">
                          ETB {(unitPrice * line.quantity).toLocaleString('en-US')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-4 space-y-1.5 border-t border-dashed border-[#D4D4D8] pt-3 text-xs">
              {typeof slipModalOrder.subtotal === 'number' && (
                <div className="flex justify-between text-[#52525B]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">
                    ETB {slipModalOrder.subtotal.toLocaleString('en-US')}
                  </span>
                </div>
              )}
              {typeof slipModalOrder.estimatedDeliveryFee === 'number' &&
                slipModalOrder.estimatedDeliveryFee > 0 && (
                  <div className="flex justify-between text-[#52525B]">
                    <span>Delivery Fee</span>
                    <span className="font-mono tabular-nums">
                      ETB {slipModalOrder.estimatedDeliveryFee.toLocaleString('en-US')}
                    </span>
                  </div>
                )}
              {typeof slipModalOrder.discountAmount === 'number' &&
                slipModalOrder.discountAmount > 0 && (
                  <div className="flex justify-between text-success">
                    <span>
                      Discount{slipModalOrder.promoCode ? ` (${slipModalOrder.promoCode})` : ''}
                    </span>
                    <span className="font-mono tabular-nums">
                      -ETB {slipModalOrder.discountAmount.toLocaleString('en-US')}
                    </span>
                  </div>
                )}
              <div className="flex justify-between pt-1 text-sm font-bold text-charcoal">
                <span>Total</span>
                <span className="font-mono tabular-nums">
                  ETB {slipModalOrder.total.toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex justify-between text-[11px] text-[#52525B]">
                <span>Payment Method</span>
                <span className="font-semibold text-charcoal">
                  {slipModalOrder.paymentMethod
                    ? formatPaymentMethodLabel(slipModalOrder.paymentMethod, 'en')
                    : 'Cash on delivery'}
                  {slipModalOrder.paymentReference ? ` · Ref: ${slipModalOrder.paymentReference}` : ''}
                </span>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-6 border-t border-[#E5E7EB] pt-4 text-[10px] text-[#71717A]">
              <div>
                <div className="h-6 border-b border-[#D4D4D8]" />
                <p className="mt-1">Packed / Dispatched By</p>
              </div>
              <div>
                <div className="h-6 border-b border-[#D4D4D8]" />
                <p className="mt-1">Received By (Customer Signature)</p>
              </div>
            </div>

            <div className="belika-no-print mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => void handleCopyOrderSummary(slipModalOrder)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-background px-3.5 text-xs font-semibold text-charcoal hover:border-accent-strong"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Text</span>
              </button>
              <button
                type="button"
                onClick={() => triggerSheetPrint()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-charcoal px-4 text-xs font-semibold text-white hover:bg-accent-strong"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Slip</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Product Preview Modal when tapping an ordered line item */}
      <AdminProductPreviewModal
        product={previewTarget?.product ?? null}
        language={language}
        isOwner={isOwner}
        focusVariant={previewTarget?.focusVariant ?? null}
        onClose={() => setPreviewTarget(null)}
        onEdit={onInspectProduct ? (prod) => onInspectProduct(prod.id) : undefined}
        onToast={onToast}
      />
    </div>
  );
}
