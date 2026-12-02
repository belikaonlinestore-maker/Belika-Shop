import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  CreditCard,
  Layers,
  MapPin,
  MessageSquare,
  Package,
  Pencil,
  Phone,
  RefreshCw,
  Search,
  Send,
  ShoppingBag,
  Truck,
  Users,
  X,
} from 'lucide-react';
import {
  AuthUser,
  colorSwatchHex,
  COPY,
  Department,
  formatPaymentMethodLabel,
  Language,
  OrderStatus,
  Product,
  StockMovement,
  StoreOrder,
  SupportMessage,
} from '../../data/belikaCatalog';
import { WaitlistManager } from '../WaitlistManager';

export type OrdersInboxSubTab = 'orders' | 'messages' | 'customers' | 'waitlist';

export interface OrdersInboxModuleProps {
  language: Language;
  currentUser: AuthUser;
  products: Product[];
  orders: StoreOrder[];
  supportMessages: SupportMessage[];
  registeredCustomers: AuthUser[];
  customersLoading?: boolean;
  waitlistPendingCount?: number;
  initialSubTab?: OrdersInboxSubTab;
  initialFocusedOrderId?: string | null;
  onRefreshCustomers?: () => Promise<void> | void;
  onInspectProduct?: (productId: string) => void;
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
  onToast: (type: 'info' | 'error', text: string) => void;
}

export function OrdersInboxModule({
  language,
  currentUser,
  products,
  orders,
  supportMessages,
  registeredCustomers,
  customersLoading = false,
  waitlistPendingCount = 0,
  initialSubTab = 'orders',
  initialFocusedOrderId = null,
  onRefreshCustomers,
  onInspectProduct,
  onVerifyOrderPayment,
  onUpdateOrderStatus,
  onReplySupport,
  onAdjustStock,
  onToast,
}: OrdersInboxModuleProps) {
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

  const [subTab, setSubTab] = useState<OrdersInboxSubTab>(initialSubTab);
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedOrderId, setFocusedOrderId] = useState<string | null>(initialFocusedOrderId);
  const [proofModalOrder, setProofModalOrder] = useState<StoreOrder | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [dispatchRiders, setDispatchRiders] = useState<
    Record<string, { name: string; phone: string }>
  >({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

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
    () => (scopedBranch ? products.filter((p) => p.department === scopedBranch) : products),
    [products, scopedBranch],
  );

  const scopedOrders = useMemo(() => {
    if (!scopedBranch) return orders;
    const deptIds = new Set(scopedProducts.map((p) => p.id));
    return orders.filter((o) => o.items.some((line) => deptIds.has(line.productId)));
  }, [orders, scopedBranch, scopedProducts]);

  const scopedSupport = useMemo(
    () =>
      scopedBranch
        ? supportMessages.filter((m) => m.department === scopedBranch || m.department === 'All')
        : supportMessages,
    [supportMessages, scopedBranch],
  );

  const openSupportCount = useMemo(
    () => scopedSupport.filter((m) => m.status === 'open').length,
    [scopedSupport],
  );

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
    meta?: { riderName?: string; riderPhone?: string; reason?: string },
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
    <div className="min-h-screen bg-[#F8FAFC] pb-24 text-[#0F172A]">
      {/* Sticky Header & 4 Unified CRM/Dispatch Sub-Tabs */}
      <header className="sticky top-0 z-20 border-b border-[#E2E8F0] bg-[#FFFFFF]/95 px-4 py-3 backdrop-blur sm:px-6">
        <div className="mx-auto max-w-6xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2 w-2 rounded-full bg-[#4F46E5]" />
                <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#4F46E5]">
                  {language === 'en' ? 'Fulfillment & CRM Hub' : 'ትዕዛዝ እና ደንበኛ ማዕከል'}
                </span>
              </div>
              <h1 className="text-lg font-bold tracking-tight text-[#0F172A] sm:text-xl">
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

            {subTab === 'customers' && onRefreshCustomers && (
              <button
                type="button"
                disabled={customersLoading}
                onClick={() => void onRefreshCustomers()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] hover:border-[#4F46E5] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${customersLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            )}
          </div>

          <div className="scrollbar-none -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:px-0">
            <button
              type="button"
              onClick={() => setSubTab('orders')}
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                subTab === 'orders'
                  ? 'bg-[#0F172A] text-white'
                  : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Orders ({scopedOrders.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('messages')}
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                subTab === 'messages'
                  ? 'bg-[#0F172A] text-white'
                  : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Inbox ({scopedSupport.length})</span>
              {openSupportCount > 0 && (
                <span className="rounded-full bg-[#FFE4E6] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#9F1239]">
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
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                subTab === 'customers'
                  ? 'bg-[#0F172A] text-white'
                  : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Customers ({registeredCustomers.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('waitlist')}
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                subTab === 'waitlist'
                  ? 'bg-[#0F172A] text-white'
                  : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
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
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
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
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-white py-2 pr-9 pl-10 text-xs text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus:border-[#4F46E5] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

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
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setStatusFilter(pill.id)}
                    className={`min-h-[32px] shrink-0 rounded-xl px-3 text-xs font-semibold transition-colors ${
                      statusFilter === pill.id
                        ? 'bg-[#4F46E5] text-white'
                        : 'border border-[#E2E8F0] bg-white text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= ORDERS & DISPATCH ================= */}
        {subTab === 'orders' && (
          <div className="grid gap-4 lg:grid-cols-2">
            {filteredOrders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white px-5 py-12 text-center lg:col-span-2">
                <ShoppingBag className="mx-auto h-8 w-8 text-[#94A3B8]" />
                <p className="mt-2 text-sm font-bold text-[#0F172A]">
                  {t.noOrders}
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Customer checkout orders will appear here in real time.
                </p>
              </div>
            ) : (
              filteredOrders.map((order) => {
                const isBusy = busyOrderId === order.id;
                const isFocused = focusedOrderId === order.id;
                return (
                  <article
                    key={order.id}
                    id={`staff-order-${order.id}`}
                    className={`rounded-2xl border bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5 ${
                      isFocused
                        ? 'border-[#4F46E5] ring-2 ring-[#4F46E5]/20'
                        : 'border-[#E2E8F0]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-[#0F172A]">
                            #{order.id}
                          </span>
                          <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-bold uppercase text-[#4F46E5]">
                            {order.fulfillment === 'pickup' ? t.pickup : t.delivery}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              order.status === 'completed'
                                ? 'bg-[#DCFCE7] text-[#166534]'
                                : order.status === 'cancelled'
                                  ? 'bg-[#FFE4E6] text-[#9F1239]'
                                  : 'bg-[#FEF3C7] text-[#92400E]'
                            }`}
                          >
                            {order.status}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-bold text-[#0F172A]">
                          {order.customerName} ·{' '}
                          <span className="font-mono font-medium text-[#475569]">
                            {order.customerPhone}
                          </span>
                        </p>
                        {order.paymentMethod && (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#475569]">
                            <span>
                              {formatPaymentMethodLabel(order.paymentMethod, language)}
                              {order.paymentReference ? ` · Ref: ${order.paymentReference}` : ''}
                            </span>
                            {order.paymentMethod !== 'cod' && (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  order.paymentStatus === 'merchant_verified' ||
                                  order.paymentStatus === 'gateway_verified'
                                    ? 'bg-[#DCFCE7] text-[#166534]'
                                    : order.paymentStatus === 'rejected'
                                      ? 'bg-[#FFE4E6] text-[#9F1239]'
                                      : 'bg-[#FEF3C7] text-[#92400E]'
                                }`}
                              >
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

                      <div className="shrink-0 text-right tabular-nums">
                        <p className="font-mono text-sm font-bold text-[#0F172A]">
                          ETB {order.total.toLocaleString('en-US')}
                        </p>
                        <p className="text-[10px] text-[#64748B]">
                          {new Date(order.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    {/* Delivery Address & GPS Pin */}
                    {order.fulfillment === 'delivery' &&
                      (order.deliveryAddress || order.deliveryCity || order.deliverySubcity) && (
                        <div className="mt-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#475569]">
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
                              className="mt-1 inline-flex items-center gap-1 font-semibold text-[#4F46E5] underline"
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

                    {/* Line Items with Product Lookup */}
                    <div className="mt-3 space-y-2">
                      {order.items.map((line) => {
                        const product = products.find((p) => p.id === line.productId);
                        const thumb = product?.images?.[0];
                        const unitPrice = product?.price ?? 0;
                        return (
                          <div
                            key={`${order.id}-${line.id}`}
                            className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5"
                          >
                            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
                              {thumb ? (
                                <img
                                  src={thumb}
                                  alt={product?.name ?? 'Item'}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-[#94A3B8]">
                                  <Package className="h-4 w-4" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-[#0F172A]">
                                {product
                                  ? language === 'en'
                                    ? product.name
                                    : product.nameAm || product.name
                                  : line.productId}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#64748B]">
                                <span
                                  className="h-2 w-2 rounded-full border border-black/15"
                                  style={{ backgroundColor: colorSwatchHex(line.color) }}
                                />
                                <span>
                                  {line.color} · Size {line.size} · Qty {line.quantity}
                                </span>
                                {unitPrice > 0 && (
                                  <span className="font-mono font-bold text-[#0F172A] tabular-nums">
                                    ETB {(unitPrice * line.quantity).toLocaleString('en-US')}
                                  </span>
                                )}
                              </div>
                              {line.customNote && (
                                <p className="mt-0.5 text-[11px] font-medium text-[#4F46E5]">
                                  Note: {line.customNote}
                                </p>
                              )}
                            </div>
                            {product && onInspectProduct && (
                              <button
                                type="button"
                                onClick={() => onInspectProduct(product.id)}
                                className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2 text-[11px] font-semibold text-[#0F172A] hover:border-[#4F46E5]"
                              >
                                <Pencil className="h-3 w-3" />
                                <span className="hidden sm:inline">Edit</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Transfer Proof */}
                    {order.paymentProofImage && (
                      <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#EEF2FF]/40 p-3">
                        <div className="flex items-center gap-2">
                          <CreditCard className="h-4 w-4 text-[#4F46E5]" />
                          <span className="text-xs font-bold text-[#0F172A]">
                            Transfer Receipt Uploaded
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setProofModalOrder(order)}
                          className="min-h-[34px] rounded-xl bg-[#0F172A] px-3 text-xs font-semibold text-white hover:bg-[#4F46E5]"
                        >
                          Inspect Slip
                        </button>
                      </div>
                    )}

                    {/* Assigned Rider */}
                    {order.deliveryRiderName && (
                      <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#DCFCE7] bg-[#DCFCE7]/50 px-3 py-2 text-xs text-[#166534]">
                        <Truck className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Rider: <strong>{order.deliveryRiderName}</strong> (
                          {order.deliveryRiderPhone || '0916084404'})
                        </span>
                      </div>
                    )}

                    {/* Rider Inputs for Confirmed Orders */}
                    {order.status === 'confirmed' && (
                      <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-[#64748B]">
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
                                    '0916084404',
                                },
                              }));
                            }}
                            className="mt-1 min-h-[36px] w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-[#64748B]">
                            Rider Phone
                          </label>
                          <input
                            type="text"
                            placeholder="0911223344"
                            value={
                              dispatchRiders[order.id]?.phone ??
                              order.deliveryRiderPhone ??
                              '0916084404'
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
                            className="mt-1 min-h-[36px] w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 font-mono text-xs"
                          />
                        </div>
                      </div>
                    )}

                    {/* Action Bar */}
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-3">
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
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#166534] px-3 text-xs font-semibold text-white disabled:opacity-50"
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
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#0F172A] px-3.5 text-xs font-semibold text-white hover:bg-[#4F46E5] disabled:opacity-50"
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
                              phone: order.deliveryRiderPhone || '0916084404',
                            };
                            void handleStatusTransition(order.id, 'out-for-delivery', {
                              riderName: rider.name.trim() || 'Store Delivery Rider',
                              riderPhone: rider.phone.trim() || '0916084404',
                            });
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#4F46E5] px-3.5 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          <Truck className="h-3.5 w-3.5" />
                          <span>{t.dispatchOrder}</span>
                        </button>
                      )}

                      {(order.status === 'confirmed' || order.status === 'out-for-delivery') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleStatusTransition(order.id, 'completed')}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#166534] px-3.5 text-xs font-semibold text-white disabled:opacity-50"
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
                          className="inline-flex min-h-[38px] items-center rounded-xl border border-[#FFE4E6] bg-[#FFE4E6]/50 px-3 text-xs font-semibold text-[#9F1239] disabled:opacity-50"
                        >
                          {t.cancelOrder}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void handleCopyOrderSummary(order)}
                        className="ml-auto inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] hover:border-[#4F46E5]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        {/* ================= SUPPORT INBOX ================= */}
        {subTab === 'messages' && (
          <div className="grid gap-3 md:grid-cols-2">
            {filteredMessages.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white px-5 py-12 text-center md:col-span-2">
                <MessageSquare className="mx-auto h-8 w-8 text-[#94A3B8]" />
                <p className="mt-2 text-sm font-bold text-[#0F172A]">
                  No customer inquiries recorded
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Support messages and delivery tracking questions appear here.
                </p>
              </div>
            ) : (
              filteredMessages.map((msg) => (
                <article
                  key={msg.id}
                  className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
                    <div>
                      <h3 className="text-xs font-bold text-[#0F172A]">
                        {msg.customerName} ·{' '}
                        <span className="font-mono text-[#4F46E5]">{msg.contact}</span>
                      </h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#64748B]">
                        <span>{msg.topic}</span>
                        {msg.orderId && (
                          <button
                            type="button"
                            onClick={() => {
                              setSubTab('orders');
                              setFocusedOrderId(msg.orderId!);
                            }}
                            className="rounded bg-[#EEF2FF] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#4F46E5] underline"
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
                          ? 'bg-[#DCFCE7] text-[#166534]'
                          : 'bg-[#FEF3C7] text-[#92400E]'
                      }`}
                    >
                      {msg.status}
                    </span>
                  </div>

                  <p className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#0F172A]">
                    {msg.message}
                  </p>

                  {msg.reply && (
                    <div className="rounded-xl bg-[#EEF2FF] p-3 text-xs text-[#4F46E5]">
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
                      className="min-h-[40px] flex-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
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
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#0F172A] px-3.5 text-xs font-semibold text-white hover:bg-[#4F46E5]"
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
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                <p className="text-[11px] font-semibold text-[#64748B]">Total Customers</p>
                <p className="mt-1 font-mono text-xl font-bold text-[#0F172A] tabular-nums">
                  {registeredCustomers.length}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                <p className="text-[11px] font-semibold text-[#64748B]">Active Accounts</p>
                <p className="mt-1 font-mono text-xl font-bold text-[#166534] tabular-nums">
                  {registeredCustomers.filter((c) => c.active !== false).length}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                <p className="text-[11px] font-semibold text-[#64748B]">Repeat Buyers</p>
                <p className="mt-1 font-mono text-xl font-bold text-[#4F46E5] tabular-nums">
                  {
                    registeredCustomers.filter(
                      (c) => (customerStatsMap.get(c.id)?.orderCount ?? 0) >= 2,
                    ).length
                  }
                </p>
              </div>
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                <p className="text-[11px] font-semibold text-[#64748B]">Customer Gross LTV</p>
                <p className="mt-1 font-mono text-xl font-bold text-[#0F172A] tabular-nums">
                  ETB {totalCustomerLtv.toLocaleString('en-US')}
                </p>
              </div>
            </div>

            {filteredCustomers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-12 text-center">
                <Users className="mx-auto h-8 w-8 text-[#94A3B8]" />
                <p className="mt-2 text-sm font-bold text-[#0F172A]">
                  {searchQuery ? 'No matching customer accounts' : 'No registered customers yet'}
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Accounts appear automatically when shoppers register online or via mobile.
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                      <tr>
                        <th className="px-4 py-3 sm:px-5">Customer</th>
                        <th className="px-4 py-3 sm:px-5">Contact</th>
                        <th className="px-4 py-3 sm:px-5">Orders & LTV</th>
                        <th className="px-4 py-3 sm:px-5">Joined</th>
                        <th className="px-4 py-3 text-right sm:px-5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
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
                          <tr key={cust.id} className="hover:bg-[#F8FAFC]">
                            <td className="px-4 py-3.5 sm:px-5">
                              <div className="flex items-center gap-3">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF2FF] font-mono text-xs font-bold text-[#4F46E5]">
                                  {initials}
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate font-bold text-[#0F172A]">
                                    {cust.name || 'Customer'}
                                  </p>
                                  <p className="font-mono text-[10px] text-[#64748B]">
                                    ID: {cust.id}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 sm:px-5">
                              <div className="space-y-0.5">
                                {cust.email && (
                                  <p className="font-mono text-[11px] text-[#0F172A]">
                                    {cust.email}
                                  </p>
                                )}
                                {(cust.phone || (!cust.email && cust.identifier)) && (
                                  <p className="flex items-center gap-1 font-mono text-[11px] text-[#64748B]">
                                    <Phone className="h-3 w-3 shrink-0" />
                                    <span>{cust.phone || cust.identifier}</span>
                                  </p>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 sm:px-5">
                              <p className="font-mono font-bold text-[#0F172A] tabular-nums">
                                {stats.orderCount} {stats.orderCount === 1 ? 'order' : 'orders'}
                              </p>
                              <p className="font-mono text-[11px] font-semibold text-[#4F46E5] tabular-nums">
                                ETB {stats.totalSpent.toLocaleString('en-US')}
                              </p>
                            </td>
                            <td className="px-4 py-3.5 text-[#64748B] sm:px-5 tabular-nums">
                              {cust.createdAt
                                ? new Date(cust.createdAt).toLocaleDateString()
                                : '—'}
                            </td>
                            <td className="px-4 py-3.5 text-right sm:px-5">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                  cust.active !== false
                                    ? 'bg-[#DCFCE7] text-[#166534]'
                                    : 'bg-[#FFE4E6] text-[#9F1239]'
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
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5">
            <WaitlistManager
              mode="staff"
              language={language}
              products={products}
              onAdjustStock={onAdjustStock}
              onToast={(text) => onToast('info', text)}
            />
          </div>
        )}
      </div>

      {/* Transfer Receipt Preview Modal */}
      {proofModalOrder && proofModalOrder.paymentProofImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4 backdrop-blur-[1px]"
          onClick={() => setProofModalOrder(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <p className="font-mono text-xs font-bold text-[#0F172A]">
                #{proofModalOrder.id} · Transfer Receipt
              </p>
              <button
                type="button"
                onClick={() => setProofModalOrder(null)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-[#F8FAFC] p-3">
              <img
                src={proofModalOrder.paymentProofImage}
                alt="Payment Slip"
                className="max-h-[60vh] w-full rounded-xl object-contain"
              />
            </div>
            {onVerifyOrderPayment && (
              <div className="flex gap-2 border-t border-[#E2E8F0] p-3">
                <button
                  type="button"
                  onClick={() => {
                    const id = proofModalOrder.id;
                    setProofModalOrder(null);
                    void handlePaymentVerify(id, 'verified');
                  }}
                  className="min-h-[44px] flex-1 rounded-xl bg-[#0F172A] text-xs font-semibold text-white"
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
