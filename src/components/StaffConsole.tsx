import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Briefcase,
  ClipboardCheck,
  KeyRound,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Package,
  Store,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  AppNotification,
  AuthUser,
  BranchDepartment,
  BranchInfo,
  COPY,
  Department,
  Language,
  OrderStatus,
  Product,
  PromoCode,
  ShopSale,
  StockMovement,
  StoreCategory,
  StoreOrder,
  SupportMessage,
} from '../data/belikaCatalog';
import { DEFAULT_STOREFRONT_ANNOUNCEMENT } from '../../shared/belikaDomain';
import { useWaitlist } from './WaitlistManager';
import belikaLogoWhiteText from '../assets/belika_logo_white_text.png';
import { safeReadJsonResponse } from '../utils/imageHelper';
import type { AdminModuleTab } from './admin/AdminDashboardModule';
import type { OrdersInboxSubTab } from './admin/OrdersInboxModule';
import type { InventorySubTab } from './admin/InventoryUploadModule';
import type { StoreControlSubTab } from './admin/StoreSettingsModule';

const AdminDashboardModule = lazy(() =>
  import('./admin/AdminDashboardModule').then((m) => ({ default: m.AdminDashboardModule })),
);
const WorkspaceHubModule = lazy(() =>
  import('./admin/WorkspaceHubModule').then((m) => ({ default: m.WorkspaceHubModule })),
);
const OrdersInboxModule = lazy(() =>
  import('./admin/OrdersInboxModule').then((m) => ({ default: m.OrdersInboxModule })),
);
const InventoryUploadModule = lazy(() =>
  import('./admin/InventoryUploadModule').then((m) => ({ default: m.InventoryUploadModule })),
);
const StaffDepartmentModule = lazy(() =>
  import('./admin/StaffDepartmentModule').then((m) => ({ default: m.StaffDepartmentModule })),
);
const StoreSettingsModule = lazy(() =>
  import('./admin/StoreSettingsModule').then((m) => ({ default: m.StoreSettingsModule })),
);
const ProfileSettingsModule = lazy(() =>
  import('./admin/ProfileSettingsModule').then((m) => ({ default: m.ProfileSettingsModule })),
);
const ProjectAuditCenterModule = lazy(() =>
  import('./admin/ProjectAuditCenterModule').then((m) => ({ default: m.ProjectAuditCenterModule })),
);

interface StaffConsoleProps {
  language: Language;
  currentUser: AuthUser;
  authToken: string | null;
  onSignOut: () => void;
  onUpdateProfile?: (
    updated: Partial<AuthUser> & { currentPassword?: string; newPassword?: string },
  ) => Promise<{ ok: boolean; message?: string }>;
  onUserUpdated?: (user: AuthUser) => void;
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  onRefreshCatalog?: () => Promise<Product[] | null>;
  onSaveProduct?: (product: Product) => Promise<{ ok: boolean; product?: Product; error?: string }>;
  onSaveProductsBatch?: (products: Product[]) => Promise<{ ok: boolean; products?: Product[]; error?: string }>;
  categories: StoreCategory[];
  setCategories: React.Dispatch<React.SetStateAction<StoreCategory[]>>;
  onCreateCategory?: (cat: StoreCategory) => void;
  onDeleteCategory?: (catId: string) => void;
  promos: PromoCode[];
  setPromos: React.Dispatch<React.SetStateAction<PromoCode[]>>;
  branches: Record<BranchDepartment, BranchInfo>;
  onSaveBranches: (
    next: Record<BranchDepartment, BranchInfo>,
  ) => Promise<{ ok: boolean; error?: string }>;
  orders: StoreOrder[];
  supportMessages: SupportMessage[];
  onReplySupport: (
    id: string,
    reply: string,
    status: 'open' | 'resolved',
  ) => Promise<{ ok: boolean; error?: string }>;
  movements: StockMovement[];
  shopSales?: ShopSale[];
  notifications?: AppNotification[];
  onMarkNotificationsRead?: (id?: string) => void;
  onApproveProduct?: (
    productId: string,
    decision: 'approved' | 'rejected',
    note?: string,
  ) => Promise<{ ok: boolean; message?: string }>;
  onDeleteProduct?: (productId: string) => Promise<{ ok: boolean; message?: string } | void>;
  onClearUploadedProducts?: () => Promise<{ ok: boolean; count?: number; message?: string } | void>;
  onRecordShopSale?: (payload: {
    productId: string;
    variantId: string;
    quantity: number;
    paymentMethod?: string;
    note?: string;
  }) => Promise<{ ok: boolean; message?: string; lowStockAlert?: boolean; sale?: ShopSale }>;
  onVoidShopSale?: (
    saleId: string,
    reason?: string,
  ) => Promise<{ ok: boolean; message?: string; sale?: ShopSale }>;
  newOrderAlertCount?: number;
  orderSoundEnabled?: boolean;
  onToggleOrderSound?: (enabled: boolean) => void;
  onDismissNewOrderAlerts?: () => void;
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
  onVerifyOrderPayment?: (
    orderId: string,
    decision: 'verified' | 'rejected',
  ) => Promise<{ ok: boolean; message?: string }>;
  onAdjustStock: (
    productId: string,
    variantId: string,
    difference: number,
    kind: StockMovement['kind'],
  ) => { ok: boolean; message?: string };
  onBackToShop: () => void;
  onOpenDownloads?: () => void;
  isModal?: boolean;
  offlineQueueCount?: number;
  isOffline?: boolean;
  onSyncOfflineQueue?: () => void;
}

export function StaffConsole({
  language,
  currentUser,
  authToken,
  onSignOut,
  onUpdateProfile,
  onUserUpdated,
  products,
  setProducts,
  onRefreshCatalog,
  onSaveProduct,
  onSaveProductsBatch,
  categories,
  setCategories,
  onCreateCategory,
  onDeleteCategory,
  promos,
  setPromos,
  branches,
  onSaveBranches,
  orders,
  supportMessages,
  onReplySupport,
  movements,
  shopSales = [],
  notifications = [],
  onMarkNotificationsRead,
  onApproveProduct,
  onDeleteProduct,
  onClearUploadedProducts,
  onRecordShopSale,
  onVoidShopSale,
  newOrderAlertCount = 0,
  orderSoundEnabled = false,
  onToggleOrderSound,
  onDismissNewOrderAlerts,
  onUpdateOrderStatus,
  onVerifyOrderPayment,
  onAdjustStock,
  onBackToShop,
  onOpenDownloads,
  isModal = false,
  offlineQueueCount = 0,
  isOffline = false,
  onSyncOfflineQueue,
}: StaffConsoleProps) {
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

  const { pendingCount: waitlistPendingCount } = useWaitlist();

  // Top-level navigation across the 7 streamlined modules
  const [staffTab, setStaffTab] = useState<AdminModuleTab>('dashboard');
  const [ownerBranchFilter, setOwnerBranchFilter] = useState<Department>('All');
  const effectiveBranchFilter: Department = scopedBranch ?? ownerBranchFilter;
  const activeDeptScope: Exclude<Department, 'All'> | null =
    effectiveBranchFilter !== 'All' ? effectiveBranchFilter : null;

  const [feedback, setFeedback] = useState<{ type: 'info' | 'error'; text: string } | null>(null);

  // Sub-tab coordination for deep linking from Dashboard / Notifications
  const [ordersSubTab, setOrdersSubTab] = useState<OrdersInboxSubTab>('orders');
  const [focusedOrderId, setFocusedOrderId] = useState<string | null>(null);
  const [inventorySubTab, setInventorySubTab] = useState<InventorySubTab>('upload');
  const [approvalFilter, setApprovalFilter] = useState<'all' | 'pending_approval' | 'rejected'>(
    'all',
  );
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [focusUploadSignal, setFocusUploadSignal] = useState(0);
  const [inspectProductId, setInspectProductId] = useState<string | null>(null);
  const [storeSubTab, setStoreSubTab] = useState<StoreControlSubTab>(
    isOwner ? 'location' : 'promos',
  );

  // Remote directory & export state
  const [registeredCustomers, setRegisteredCustomers] = useState<AuthUser[]>([]);
  const [customersLoading, setCustomersLoading] = useState(false);
  const [customersTotal, setCustomersTotal] = useState<number>(0);
  const [staffCount, setStaffCount] = useState<number>(0);
  const [exportingCsvType, setExportingCsvType] = useState<'sales' | 'inventory' | null>(null);
  const [openNotificationsSignal, setOpenNotificationsSignal] = useState<number>(0);

  const unreadNotificationCount = useMemo(
    () =>
      notifications.filter((n) => {
        if (n.isRead) return false;
        if (!scopedBranch) return true;
        return !n.department || n.department === 'All' || n.department === scopedBranch;
      }).length,
    [notifications, scopedBranch],
  );

  const loadCustomers = useCallback(async () => {
    setCustomersLoading(true);
    try {
      const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/admin/customers?page=1&limit=50', {
        credentials: 'include',
        headers,
      });
      const parsed = await safeReadJsonResponse<{
        customers?: AuthUser[];
        pagination?: { page: number; limit: number; total: number; totalPages: number; hasMore: boolean };
      }>(res);
      if (parsed.ok && Array.isArray(parsed.data?.customers)) {
        setRegisteredCustomers(parsed.data.customers);
        setCustomersTotal(typeof parsed.data?.pagination?.total === 'number' ? parsed.data.pagination.total : parsed.data.customers.length);
      }
    } catch {
      // ignore offline error
    } finally {
      setCustomersLoading(false);
    }
  }, [authToken]);

  const loadStaffCount = useCallback(async () => {
    if (!isOwner) return;
    try {
      const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/admin/staff', { credentials: 'include', headers });
      const parsed = await safeReadJsonResponse<{ staff?: AuthUser[] }>(res);
      if (parsed.ok && Array.isArray(parsed.data?.staff)) {
        setStaffCount(parsed.data.staff.length);
      }
    } catch {
      // ignore
    }
  }, [isOwner, authToken]);

  useEffect(() => {
    void loadCustomers();
    void loadStaffCount();
  }, [loadCustomers, loadStaffCount]);

  const handleDownloadCsvReport = async (reportType: 'sales' | 'inventory') => {
    setExportingCsvType(reportType);
    try {
      const exportScope = scopedBranch ?? activeDeptScope;
      const deptParam = exportScope ? `?department=${encodeURIComponent(exportScope)}` : '';
      const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch(`/api/admin/reports/${reportType}.csv${deptParam}`, {
        credentials: 'include',
        headers,
      });
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text:
            language === 'en'
              ? `Could not export ${reportType} CSV (${res.status}).`
              : 'ሪፖርቱን ማውረድ አልተቻለም።',
        });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `belika-${reportType}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setFeedback({
        type: 'info',
        text:
          language === 'en'
            ? `Exported ${reportType === 'sales' ? 'Sales' : 'Inventory'} CSV ready for Google Sheets.`
            : `${reportType === 'sales' ? 'የሽያጭ' : 'የክምችት'} CSV ሪፖርት ወርዷል።`,
      });
    } catch {
      setFeedback({
        type: 'error',
        text: language === 'en' ? 'Network error exporting CSV.' : 'የCSV ሪፖርት ማውረድ አልተቻለም።',
      });
    } finally {
      setExportingCsvType(null);
    }
  };

  // Badge counts scoped cleanly to active branch filter
  const scopedProducts = useMemo(
    () => (activeDeptScope ? products.filter((p) => p.department === activeDeptScope) : products),
    [products, activeDeptScope],
  );
  const scopedOrders = useMemo(() => {
    if (!activeDeptScope) return orders;
    const deptIds = new Set(scopedProducts.map((p) => p.id));
    return orders.filter((o) => o.items.some((line) => deptIds.has(line.productId)));
  }, [orders, activeDeptScope, scopedProducts]);
  const scopedSupportMessages = useMemo(
    () =>
      activeDeptScope
        ? supportMessages.filter((m) => m.department === activeDeptScope || m.department === 'All')
        : supportMessages,
    [supportMessages, activeDeptScope],
  );

  const pendingActionBadge = useMemo(() => {
    const pendingProds = scopedProducts.filter(
      (p) => (p.approvalStatus ?? 'pending_approval') === 'pending_approval',
    ).length;
    const reqOrders = scopedOrders.filter((o) => o.status === 'requested').length;
    const openInbox = scopedSupportMessages.filter((m) => m.status === 'open').length;
    return pendingProds + reqOrders + openInbox;
  }, [scopedProducts, scopedOrders, scopedSupportMessages]);

  const navItems: Array<{
    id: AdminModuleTab;
    label: string;
    count: number | null;
    icon: React.ReactNode;
  }> = [
    {
      id: 'dashboard',
      label: language === 'en' ? 'Dashboard' : 'ዳሽቦርድ',
      count: pendingActionBadge > 0 ? pendingActionBadge : null,
      icon: <LayoutDashboard className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'workspace',
      label: language === 'en' ? 'Workspace Hub' : 'የስራ ማዕከል',
      count: null,
      icon: <Briefcase className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'orders',
      label: language === 'en' ? 'Orders & CRM' : t.orders,
      count:
        scopedOrders.length + scopedSupportMessages.filter((m) => m.status === 'open').length,
      icon: <MessageSquare className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'inventory',
      label: language === 'en' ? 'Inventory & POS' : 'ክምችት እና ሽያጭ',
      count: scopedProducts.length,
      icon: <Package className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'staff',
      label: language === 'en' ? 'Staff & Teams' : 'ሰራተኞች',
      count: isOwner && staffCount > 0 ? staffCount : null,
      icon: <Users className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'store',
      label: language === 'en' ? 'Store & Promos' : 'መደብር እና ቅናሾች',
      count: promos.filter((p) => p.active).length || null,
      icon: <Store className="h-4 w-4 shrink-0" />,
    },
    ...(isOwner
      ? [
          {
            id: 'audit' as AdminModuleTab,
            label: language === 'en' ? 'Audit & Upgrades' : 'ኦዲት እና ማሻሻያ',
            count: null,
            icon: <ClipboardCheck className="h-4 w-4 shrink-0" />,
          },
        ]
      : []),
    {
      id: 'profile',
      label: language === 'en' ? 'My Profile' : 'የግል መገለጫ',
      count: null,
      icon: <UserCheck className="h-4 w-4 shrink-0" />,
    },
  ];

  const userInitials = (currentUser.name || 'BL')
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className={isModal ? 'flex h-full flex-col bg-background' : 'min-h-[calc(100vh-4rem)] bg-background'}>
      <div className={`mx-auto flex w-full max-w-[1440px] flex-col lg:flex-row ${isModal ? 'min-h-0 flex-1 overflow-hidden' : ''}`}>
        {/* Desktop Sidebar with Clean Avatar Profile Card */}
        <aside
          className={`hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-border lg:bg-[#FFFFFF] ${
            isModal ? 'lg:h-full' : 'lg:sticky lg:top-0 lg:h-screen'
          }`}
        >
          {/* Editorial Brand Header */}
          <div className="flex items-center justify-between border-b border-accent/60 bg-charcoal px-4 py-3 text-white">
            <img
              src={belikaLogoWhiteText}
              alt="Belika"
              className="h-7 w-auto shrink-0 object-contain"
              draggable={false}
            />
            <span className="text-[10px] font-medium tracking-wide text-white/80">
              {isOwner
                ? language === 'en'
                  ? 'Admin'
                  : 'አስተዳዳሪ'
                : language === 'en'
                  ? 'Studio'
                  : 'ስቱዲዮ'}
            </span>
          </div>

          {/* Compact Profile Card (Zero-Pill Metadata) */}
          <button
            type="button"
            onClick={() => setStaffTab('profile')}
            className={`group flex w-full items-center gap-3 border-b border-border px-4 py-3.5 text-left transition-colors ${
              staffTab === 'profile' ? 'bg-accent-soft/70' : 'hover:bg-background'
            }`}
          >
            <div className="shrink-0">
              <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg border border-accent-border bg-charcoal text-xs font-bold text-white">
                {currentUser.avatarUrl ? (
                  <img
                    src={currentUser.avatarUrl}
                    alt={currentUser.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  userInitials
                )}
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-charcoal group-hover:text-accent-strong">
                {currentUser.name}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-[#52525B]">
                {currentUser.jobTitle || (isOwner ? 'Store Owner' : 'Branch Merchant')}
                <span className="mx-1 text-accent" aria-hidden="true">·</span>
                {currentUser.assignedBranch === 'All' ? 'All Shops' : currentUser.assignedBranch}
              </p>
            </div>
          </button>

          {/* Clean Grouped Nav Items */}
          <nav aria-label="Studio sections" className="flex-1 space-y-0.5 overflow-y-auto p-2.5">
            {navItems.map((tab) => {
              const active = staffTab === tab.id;
              return (
                <button
                  key={`side-${tab.id}`}
                  type="button"
                  onClick={() => setStaffTab(tab.id)}
                  className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-charcoal text-white'
                      : 'text-[#52525B] hover:bg-background hover:text-charcoal'
                  }`}
                >
                  <span className="flex items-center gap-2.5 whitespace-nowrap">
                    {tab.icon}
                    <span>{tab.label}</span>
                  </span>
                  {tab.id === 'orders' && newOrderAlertCount > 0 ? (
                    <span className="inline-flex shrink-0 items-center rounded-full bg-[#DC2626] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-white tabular-nums">
                      +{newOrderAlertCount > 99 ? '99' : newOrderAlertCount}
                    </span>
                  ) : (
                    tab.count !== null && (
                      <span
                        className={`shrink-0 font-mono text-[11px] font-semibold tabular-nums ${
                          active
                            ? 'text-accent-soft'
                            : (tab.id === 'dashboard' || tab.id === 'orders') && tab.count > 0
                              ? 'text-[#DC2626]'
                              : 'text-[#71717A]'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )
                  )}
                </button>
              );
            })}
          </nav>

          {/* Footer Actions */}
          <div className="space-y-1.5 border-t border-border p-3">
            <button
              type="button"
              onClick={onBackToShop}
              className="flex min-h-[40px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-background px-3 text-xs font-semibold text-charcoal transition-colors hover:border-accent-strong hover:text-accent-strong"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t.backToShop}</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="flex min-h-[40px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-transparent px-3 text-xs font-semibold text-[#DC2626] transition-colors hover:border-[#FECACA] hover:bg-[#FEF2F2]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{language === 'en' ? 'Sign out' : 'ውጣ'}</span>
            </button>
          </div>
        </aside>

        {/* Main Workspace Canvas */}
        <div
          className={`min-w-0 flex-1 ${
            isModal ? 'h-full overflow-y-auto pb-20 lg:pb-8' : 'pb-24 lg:pb-8'
          }`}
        >
          {/* Single Compact 54px Sticky Charcoal Mobile Admin Top Bar (<= 15% sticky height cap with bottom nav) */}
          <header className="sticky top-0 z-30 flex h-[54px] items-center justify-between gap-2 border-b border-accent bg-charcoal px-3 text-white lg:hidden">
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onBackToShop}
                aria-label={language === 'en' ? 'Return to storefront' : 'ወደ መደብር ተመለስ'}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-white/90 transition-colors hover:bg-white/15 hover:text-white focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
              >
                {isModal ? <X className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
              </button>
              <div className="flex min-w-0 items-center">
                <img
                  src={belikaLogoWhiteText}
                  alt="Belika"
                  className="h-7 w-auto shrink-0 object-contain"
                  draggable={false}
                />
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setStaffTab('dashboard');
                  setOpenNotificationsSignal((n) => n + 1);
                }}
                aria-label={language === 'en' ? 'Open notifications' : 'ማሳወቂያዎችን ክፈት'}
                className="relative inline-flex h-11 w-11 items-center justify-center rounded-lg text-white/90 transition-colors hover:bg-white/15 hover:text-white focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
              >
                <Bell className="h-[19px] w-[19px]" strokeWidth={1.85} />
                {unreadNotificationCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 inline-flex min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 py-0.5 font-mono text-[9px] font-bold leading-none text-white ring-1 ring-accent-strong tabular-nums">
                    {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setStaffTab('profile')}
                aria-label={language === 'en' ? 'My Executive Profile' : 'የግል መገለጫ'}
                className={`inline-flex h-11 w-11 items-center justify-center rounded-lg transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${
                  staffTab === 'profile' ? 'bg-white/15' : ''
                }`}
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center overflow-hidden rounded-md bg-white text-[10px] font-bold text-accent-strong ${
                    staffTab === 'profile' ? 'ring-2 ring-accent' : 'ring-1 ring-white/40'
                  }`}
                >
                  {currentUser.avatarUrl ? (
                    <img
                      src={currentUser.avatarUrl}
                      alt={currentUser.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    userInitials
                  )}
                </span>
              </button>
            </div>
          </header>

          <div className="scrollbar-none flex items-center gap-1.5 overflow-x-auto border-b border-border bg-[#FFFFFF] px-3 py-2 lg:hidden">
            {([{ id: 'workspace' as AdminModuleTab, label: language === 'en' ? 'Workspace' : 'የስራ ማዕከል' }, ...(isOwner ? [{ id: 'staff' as AdminModuleTab, label: language === 'en' ? 'Staff & Teams' : 'ሰራተኞች' }, { id: 'audit' as AdminModuleTab, label: language === 'en' ? 'Audit Center' : 'ኦዲት' }] : [])] as const).map((pill) => (
              <button key={'mob-q-' + pill.id} type="button" onClick={() => setStaffTab(pill.id)} className={"min-h-[38px] shrink-0 whitespace-nowrap rounded-lg px-3 text-[11px] font-semibold transition-colors " + (staffTab === pill.id ? "bg-charcoal text-white" : "border border-border bg-background text-charcoal hover:border-accent-strong")}>{pill.label}</button>
            ))}
          </div>

          {isModal && (
            <div className="hidden items-center justify-between border-b border-border bg-[#FFFFFF] px-6 py-2 lg:flex">
              <span className="text-xs text-[#52525B]">
                {language === 'en'
                  ? 'Live Sync · Storefront updates immediately when saved'
                  : 'ቀጥታ ማመሳሰያ · ለውጦች ወዲያውኑ ይታያሉ'}
              </span>
              <button
                type="button"
                onClick={onBackToShop}
                aria-label="Close Admin Dashboard"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-charcoal transition-colors hover:border-accent-strong hover:text-accent-strong"
              >
                <X className="h-3.5 w-3.5" />
                <span>{language === 'en' ? 'Close' : 'ዝጋ'}</span>
              </button>
            </div>
          )}

          {/* Dismissible Inline Toast Feedback Banner */}
          {feedback && (
            <div className="mx-auto max-w-6xl px-4 pt-3 sm:px-6">
              <div
                className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                  feedback.type === 'error'
                    ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                    : 'border-[#DCFCE7] bg-[#DCFCE7]/80 text-success'
                }`}
              >
                <span className="font-medium">{feedback.text}</span>
                <button
                  type="button"
                  onClick={() => setFeedback(null)}
                  className="shrink-0 whitespace-nowrap text-[11px] font-bold uppercase tracking-[0.05em] underline"
                >
                  {language === 'en' ? 'Dismiss' : 'ዝጋ'}
                </button>
              </div>
            </div>
          )}

          {/* Global In-App New Order Alert Banner when viewing other Admin tabs */}
          {newOrderAlertCount > 0 && staffTab !== 'orders' && (
            <div className="mx-auto max-w-6xl px-4 pt-3 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]">
                <span className="flex min-w-0 items-center gap-2 font-semibold">
                  <Bell className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
                  <span>
                    {language === 'en'
                      ? `${newOrderAlertCount} new ${newOrderAlertCount === 1 ? 'order' : 'orders'} received`
                      : `${newOrderAlertCount} አዲስ ${newOrderAlertCount === 1 ? 'ትዕዛዝ' : 'ትዕዛዞች'} ደርሰዋል`}
                  </span>
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOrdersSubTab('orders');
                      setStaffTab('orders');
                    }}
                    className="rounded-lg bg-[#DC2626] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#B91C1C]"
                  >
                    {language === 'en' ? 'View Orders' : 'ትዕዛዞችን እይ'}
                  </button>
                  {onDismissNewOrderAlerts && (
                    <button
                      type="button"
                      onClick={onDismissNewOrderAlerts}
                      className="text-[11px] font-semibold text-[#991B1B] underline"
                    >
                      {language === 'en' ? 'Dismiss' : 'ዝጋ'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          <Suspense
            fallback={
              <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
                <div className="rounded-2xl border border-border bg-white p-6 text-center text-xs font-medium text-[#71717A] shadow-[0_1px_2px_rgba(36,36,44,0.04)]">
                  {language === 'en' ? 'Loading studio workspace…' : 'የአስተዳዳሪ ገጽ በመጫን ላይ…'}
                </div>
              </div>
            }
          >
          {/* 1. Executive Dashboard */}
          {staffTab === 'dashboard' && (
            <AdminDashboardModule
              language={language}
              currentUser={currentUser}
              products={products}
              orders={orders}
              shopSales={shopSales}
              supportMessages={supportMessages}
              categories={categories}
              promos={promos}
              branches={branches}
              activeBranchFilter={effectiveBranchFilter}
              onChangeBranchFilter={isOwner ? setOwnerBranchFilter : undefined}
              registeredCustomers={registeredCustomers}
              registeredCustomersTotal={customersTotal}
              notifications={notifications}
              movements={movements}
              waitlistPendingCount={waitlistPendingCount}
              exportingCsvType={exportingCsvType}
              onNavigateTab={(tab, options) => {
                setStaffTab(tab);
                if (options?.ordersSubTab) setOrdersSubTab(options.ordersSubTab);
                if (options?.focusedOrderId) setFocusedOrderId(options.focusedOrderId);
                if (options?.inventorySubTab) setInventorySubTab(options.inventorySubTab);
                if (options?.approvalFilter) setApprovalFilter(options.approvalFilter);
                if (typeof options?.lowStockOnly === 'boolean') {
                  setLowStockOnly(options.lowStockOnly);
                }
                if (options?.focusUpload) {
                  setFocusUploadSignal((n) => n + 1);
                }
                if (options?.storeSubTab) setStoreSubTab(options.storeSubTab);
              }}
              onInspectProduct={(productId) => {
                setInspectProductId(productId);
                setInventorySubTab('stocks');
                setStaffTab('inventory');
              }}
              onApproveProduct={onApproveProduct}
              onVerifyOrderPayment={onVerifyOrderPayment}
              onUpdateOrderStatus={onUpdateOrderStatus}
              onReplySupport={onReplySupport}
              onAdjustStock={onAdjustStock}
              onMarkNotificationsRead={onMarkNotificationsRead}
              onDownloadCsvReport={handleDownloadCsvReport}
              openNotificationsSignal={openNotificationsSignal}
              onToast={(type, text) => setFeedback({ type, text })}
            />
          )}

          {/* 2. Workspace Hub */}
          {staffTab === 'workspace' && (
            <WorkspaceHubModule
              language={language}
              currentUser={currentUser}
              authToken={authToken}
              movements={movements}
              onToast={(type, text) => setFeedback({ type, text })}
            />
          )}

          {/* 3. Orders, Inbox, Customers CRM & Waitlist */}
          {staffTab === 'orders' && (
            <OrdersInboxModule
              language={language}
              currentUser={currentUser}
              authToken={authToken}
              products={products}
              onProductsSynced={(updated) => setProducts(updated)}
              orders={orders}
              supportMessages={supportMessages}
              registeredCustomers={registeredCustomers}
              customersLoading={customersLoading}
              waitlistPendingCount={waitlistPendingCount}
              branches={branches}
              activeBranchFilter={effectiveBranchFilter}
              initialSubTab={ordersSubTab}
              initialFocusedOrderId={focusedOrderId}
              onRefreshCustomers={loadCustomers}
              onInspectProduct={(productId) => {
                setInspectProductId(productId);
                setInventorySubTab('stocks');
                setStaffTab('inventory');
              }}
              onVerifyOrderPayment={onVerifyOrderPayment}
              onUpdateOrderStatus={onUpdateOrderStatus}
              onReplySupport={onReplySupport}
              onAdjustStock={onAdjustStock}
              newOrderAlertCount={newOrderAlertCount}
              orderSoundEnabled={orderSoundEnabled}
              onToggleOrderSound={
                onToggleOrderSound ? () => onToggleOrderSound(!orderSoundEnabled) : undefined
              }
              onDismissNewOrderAlerts={onDismissNewOrderAlerts}
              onToast={(type, text) => setFeedback({ type, text })}
            />
          )}

          {/* 4. Inventory, AI Upload, Walk-In POS & Categories */}
          {staffTab === 'inventory' && (
            <InventoryUploadModule
              language={language}
              currentUser={currentUser}
              authToken={authToken}
              products={products}
              categories={categories}
              movements={movements}
              shopSales={shopSales}
              branches={branches}
              activeBranchFilter={effectiveBranchFilter}
              initialSubTab={inventorySubTab}
              initialApprovalFilter={approvalFilter}
              initialLowStockOnly={lowStockOnly}
              focusUploadSignal={focusUploadSignal}
              inspectProductId={inspectProductId}
              onClearInspectProduct={() => setInspectProductId(null)}
              exportingCsvType={exportingCsvType}
              onDownloadCsvReport={handleDownloadCsvReport}
              onStaffSetProducts={setProducts}
              onRefreshCatalog={onRefreshCatalog}
              onSaveProduct={onSaveProduct}
              onSaveProductsBatch={onSaveProductsBatch}
              onStaffSetCategories={setCategories}
              onCreateCategory={onCreateCategory}
              onDeleteCategory={onDeleteCategory}
              onApproveProduct={onApproveProduct}
              onDeleteProduct={onDeleteProduct}
              onClearUploadedProducts={onClearUploadedProducts}
              onToggleHideDemoProducts={
                isOwner
                  ? async (nextHide: boolean) => {
                      const updated: Record<BranchDepartment, BranchInfo> = {
                        Women: {
                          ...branches.Women,
                          storefrontAnnouncement: {
                            ...DEFAULT_STOREFRONT_ANNOUNCEMENT,
                            ...(branches.Women?.storefrontAnnouncement ?? {}),
                            hideDemoProducts: nextHide,
                          },
                        },
                        Men: {
                          ...branches.Men,
                          storefrontAnnouncement: {
                            ...DEFAULT_STOREFRONT_ANNOUNCEMENT,
                            ...(branches.Men?.storefrontAnnouncement ?? {}),
                            hideDemoProducts: nextHide,
                          },
                        },
                        Kids: {
                          ...branches.Kids,
                          storefrontAnnouncement: {
                            ...DEFAULT_STOREFRONT_ANNOUNCEMENT,
                            ...(branches.Kids?.storefrontAnnouncement ?? {}),
                            hideDemoProducts: nextHide,
                          },
                        },
                      };
                      return onSaveBranches(updated);
                    }
                  : undefined
              }
              onAdjustStock={onAdjustStock}
              onRecordShopSale={onRecordShopSale}
              onVoidShopSale={onVoidShopSale}
              offlineQueueCount={offlineQueueCount}
              isOffline={isOffline}
              onSyncOfflineQueue={onSyncOfflineQueue}
              onToast={(type, text) => setFeedback({ type, text })}
            />
          )}

          {/* 5. Staff & Departments */}
          {staffTab === 'staff' && (
            <StaffDepartmentModule
              language={language}
              currentUser={currentUser}
              authToken={authToken}
              onToast={(type, text) => setFeedback({ type, text })}
              onStaffChanged={() => void loadStaffCount()}
            />
          )}

          {/* 6. Store Control, Banks, Social & Promos */}
          {staffTab === 'store' && (
            <StoreSettingsModule
              language={language}
              currentUser={currentUser}
              authToken={authToken}
              branches={branches}
              products={products}
              onRefreshCatalog={onRefreshCatalog}
              onSaveBranches={onSaveBranches}
              promos={promos}
              setPromos={setPromos}
              initialSubTab={isOwner ? storeSubTab : 'promos'}
              onDownloadCsvReport={handleDownloadCsvReport}
              exportingCsvType={exportingCsvType}
              onOpenDownloads={onOpenDownloads}
              onOpenAuditCenter={isOwner ? () => setStaffTab('audit') : undefined}
              onToast={(type, text) => setFeedback({ type, text })}
            />
          )}

          {/* 7. Owner-Only Project Audit & Upgrade Center */}
          {isOwner && staffTab === 'audit' && (
            <ProjectAuditCenterModule
              language={language}
              currentUser={currentUser}
              authToken={authToken}
              onBackToStore={() => setStaffTab('store')}
              onToast={(type, text) => setFeedback({ type, text })}
            />
          )}

          {/* 8. My Profile & Security (Unified Executive Profile) */}
          {staffTab === 'profile' && (
            <ProfileSettingsModule
              language={language}
              currentUser={currentUser}
              authToken={authToken}
              onUpdateProfile={onUpdateProfile ?? (async () => ({ ok: true }))}
              onUserUpdated={onUserUpdated}
              onBackToShop={onBackToShop}
              onSignOut={onSignOut}
              onToast={(type, text) => setFeedback({ type, text })}
            />
          )}
          </Suspense>
        </div>
      </div>

      {/* Dedicated Compact Mobile Admin Bottom Navigation Bar (58px) */}
      <nav
        aria-label={language === 'en' ? 'Admin bottom navigation' : 'የአስተዳዳሪ አሰሳ'}
        className={`${
          isModal ? 'sticky bottom-0 z-40 shrink-0' : 'fixed right-0 bottom-0 left-0 z-40'
        } grid min-h-[58px] grid-cols-5 border-t border-border bg-[#FFFFFF]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden`}
      >
        {(
          [
            {
              id: 'dashboard' as AdminModuleTab,
              label: language === 'en' ? 'Dashboard' : 'ዳሽቦርድ',
              icon: <LayoutDashboard className="h-4 w-4 shrink-0" />,
              badge: pendingActionBadge > 0 ? pendingActionBadge : null,
            },
            {
              id: 'inventory' as AdminModuleTab,
              label: language === 'en' ? 'Catalog' : 'እቃዎች',
              icon: <Package className="h-4 w-4 shrink-0" />,
              badge: null,
            },
            {
              id: 'orders' as AdminModuleTab,
              label: language === 'en' ? 'Orders' : 'ትዕዛዝ',
              icon: <MessageSquare className="h-4 w-4 shrink-0" />,
              badge:
                scopedOrders.filter((o) => o.status === 'requested').length +
                  scopedSupportMessages.filter((m) => m.status === 'open').length || null,
            },
            {
              id: (isOwner ? 'staff' : 'workspace') as AdminModuleTab,
              label: isOwner
                ? language === 'en'
                  ? 'Staff'
                  : 'ሰራተኛ'
                : language === 'en'
                  ? 'Tasks'
                  : 'ስራዎች',
              icon: isOwner ? (
                <Users className="h-4 w-4 shrink-0" />
              ) : (
                <Briefcase className="h-4 w-4 shrink-0" />
              ),
              badge: null,
            },
            {
              id: 'store' as AdminModuleTab,
              label: language === 'en' ? 'Store' : 'መደብር',
              icon: <Store className="h-4 w-4 shrink-0" />,
              badge: null,
            },
          ] as const
        ).map((item) => {
          const active = staffTab === item.id;
          return (
            <button
              key={`admin-btm-${item.id}`}
              type="button"
              onClick={() => setStaffTab(item.id)}
              className={`relative flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold transition-colors ${
                active
                  ? 'text-accent-strong'
                  : 'text-[#52525B] hover:text-charcoal'
              }`}
            >
              {active && (
                <span className="absolute top-0 right-4 left-4 h-0.5 rounded-full bg-charcoal" />
              )}
              <span className="relative">
                {item.icon}
                {item.badge !== null && item.badge > 0 && (
                  <span
                    className={`absolute -top-1.5 -right-2.5 inline-flex min-w-[16px] items-center justify-center rounded-full px-1 py-0.5 font-mono text-[9px] font-bold leading-none text-white tabular-nums ${
                      item.id === 'orders' && newOrderAlertCount > 0 ? 'bg-[#DC2626]' : 'bg-charcoal'
                    }`}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
              <span className="whitespace-nowrap leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mandatory First-Login Temporary PIN Change Modal for Invited Staff */}
      {currentUser.role === 'merchant' && currentUser.mustChangePin && (
        <StaffFirstLoginPinModal
          language={language}
          authToken={authToken}
          staffName={currentUser.name}
          onSignOut={onSignOut}
          onPinChanged={(updated) => {
            onUserUpdated?.(updated);
            setFeedback({
              type: 'info',
              text:
                language === 'en'
                  ? 'PIN updated. Welcome to the Belika Staff Studio!'
                  : 'ፒን ተቀይሯል። እንኳን ደህና መጡ!',
            });
          }}
        />
      )}
    </div>
  );
}

function StaffFirstLoginPinModal({
  language,
  authToken,
  staffName,
  onPinChanged,
  onSignOut,
}: {
  language: Language;
  authToken: string | null;
  staffName: string;
  onPinChanged: (updated: AuthUser) => void;
  onSignOut: () => void;
}) {
  const isEn = language === 'en';
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!currentPin) {
      setError(isEn ? 'Enter your temporary PIN.' : 'ጊዜያዊ ፒንዎን ያስገቡ።');
      return;
    }
    if (newPin.length < 6) {
      setError(isEn ? 'New PIN must be at least 6 characters.' : 'አዲሱ ፒን ቢያንስ 6 ቁምፊ መሆን አለበት።');
      return;
    }
    if (newPin === currentPin) {
      setError(
        isEn
          ? 'Choose a different PIN from your temporary PIN.'
          : 'ከጊዜያዊው ፒን የተለየ አዲስ ፒን ይምረጡ።',
      );
      return;
    }
    if (newPin !== confirmPin) {
      setError(isEn ? 'New PIN entries do not match.' : 'አዲሶቹ ፒኖች አይመሳሰሉም።');
      return;
    }
    setSubmitting(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/auth/change-pin', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ currentPin, newPin }),
      });
      const parsed = await safeReadJsonResponse<{ ok?: boolean; user?: AuthUser; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.user) {
        setError(parsed.data?.error || parsed.errorText || 'Could not update PIN.');
        return;
      }
      onPinChanged(parsed.data.user);
    } catch {
      setError(isEn ? 'Network error updating PIN. Please try again.' : 'የኔትወርክ ችግር።');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-charcoal/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="first-login-pin-title"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 id="first-login-pin-title" className="text-base font-bold text-charcoal">
              {isEn ? 'Change your temporary PIN' : 'ጊዜያዊ ፒንዎን ይቀይሩ'}
            </h2>
            <p className="mt-0.5 text-xs text-[#52525B]">
              {isEn
                ? `Welcome, ${staffName}. Set your own PIN (minimum 6 characters) before opening the staff studio.`
                : `እንኳን ደህና መጡ ${staffName}። ከመጀመርዎ በፊት አዲስ ፒን (ቢያንስ 6 ቁምፊ) ያዘጋጁ።`}
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#DC2626]">
            {error}
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-charcoal">
              {isEn ? 'Temporary PIN' : 'ጊዜያዊ ፒን'}
            </label>
            <input
              type="password"
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value)}
              autoComplete="current-password"
              required
              autoFocus
              className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-sm text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-charcoal">
              {isEn ? 'New PIN (6+ characters)' : 'አዲስ ፒን (6+ ቁምፊ)'}
            </label>
            <input
              type="password"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              minLength={6}
              autoComplete="new-password"
              required
              className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-sm text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-charcoal">
              {isEn ? 'Confirm New PIN' : 'አዲሱን ፒን ያረጋግጡ'}
            </label>
            <input
              type="password"
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value)}
              minLength={6}
              autoComplete="new-password"
              required
              className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-sm text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[42px] rounded-xl border border-[#E5E7EB] px-3.5 text-xs font-semibold text-[#52525B] hover:text-charcoal"
          >
            {isEn ? 'Sign out' : 'ውጣ'}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[42px] flex-1 rounded-xl bg-charcoal px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-strong disabled:opacity-50"
          >
            {submitting
              ? isEn
                ? 'Saving PIN…'
                : 'በማስቀመጥ ላይ…'
              : isEn
                ? 'Save New PIN & Continue'
                : 'አዲስ ፒን አስቀምጥ'}
          </button>
        </div>
      </form>
    </div>
  );
}
