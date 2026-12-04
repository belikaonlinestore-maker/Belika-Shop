import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  ClipboardCheck,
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
import { useWaitlist } from './WaitlistManager';
import { BelikaWordmark } from './BrandIcons';
import { safeReadJsonResponse } from '../utils/imageHelper';
import {
  AdminDashboardModule,
  AdminModuleTab,
} from './admin/AdminDashboardModule';
import { WorkspaceHubModule } from './admin/WorkspaceHubModule';
import {
  OrdersInboxModule,
  OrdersInboxSubTab,
} from './admin/OrdersInboxModule';
import {
  InventorySubTab,
  InventoryUploadModule,
} from './admin/InventoryUploadModule';
import { StaffDepartmentModule } from './admin/StaffDepartmentModule';
import {
  StoreControlSubTab,
  StoreSettingsModule,
} from './admin/StoreSettingsModule';
import { ProfileSettingsModule } from './admin/ProfileSettingsModule';
import { ProjectAuditCenterModule } from './admin/ProjectAuditCenterModule';

interface StaffConsoleProps {
  language: Language;
  currentUser: AuthUser;
  authToken: string | null;
  onSignOut: () => void;
  onUpdateProfile?: (
    updated: Partial<AuthUser> & { currentPassword?: string; newPassword?: string },
  ) => Promise<{ ok: boolean; message?: string }>;
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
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
  onRecordShopSale?: (payload: {
    productId: string;
    variantId: string;
    quantity: number;
    paymentMethod?: string;
    note?: string;
  }) => Promise<{ ok: boolean; message?: string; lowStockAlert?: boolean }>;
  onUpdateOrderStatus: (
    orderId: string,
    nextStatus: OrderStatus,
    meta?: { riderName?: string; riderPhone?: string; reason?: string },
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
}

export function StaffConsole({
  language,
  currentUser,
  authToken,
  onSignOut,
  onUpdateProfile,
  products,
  setProducts,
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
  onRecordShopSale,
  onUpdateOrderStatus,
  onVerifyOrderPayment,
  onAdjustStock,
  onBackToShop,
  onOpenDownloads,
  isModal = false,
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
  const [inventorySubTab, setInventorySubTab] = useState<InventorySubTab>('catalog');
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
  const [staffCount, setStaffCount] = useState<number>(0);
  const [exportingCsvType, setExportingCsvType] = useState<'sales' | 'inventory' | null>(null);

  const loadCustomers = useCallback(async () => {
    setCustomersLoading(true);
    try {
      const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/admin/customers', { credentials: 'include', headers });
      const parsed = await safeReadJsonResponse<{ customers?: AuthUser[] }>(res);
      if (parsed.ok && Array.isArray(parsed.data?.customers)) {
        setRegisteredCustomers(parsed.data.customers);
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
      const deptParam = scopedBranch ? `?department=${encodeURIComponent(scopedBranch)}` : '';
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
      URL.revokeObjectURL(url);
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
      (p) => (p.approvalStatus ?? 'approved') === 'pending_approval',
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
    <div className={isModal ? 'flex h-full flex-col bg-[#FAF7F2]' : 'min-h-[calc(100vh-4rem)] bg-[#FAF7F2]'}>
      <div className={`mx-auto flex w-full max-w-[1440px] flex-col lg:flex-row ${isModal ? 'min-h-0 flex-1 overflow-hidden' : ''}`}>
        {/* Desktop Sidebar with Clean Avatar Profile Card */}
        <aside
          className={`hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#E7E1DA] lg:bg-[#FFFFFF] ${
            isModal ? 'lg:h-full' : 'lg:sticky lg:top-0 lg:h-screen'
          }`}
        >
          {/* Editorial Brand Header */}
          <div className="flex items-center justify-between border-b border-[#E7E1DA] bg-[#FAF7F2]/80 px-4 py-3.5">
            <BelikaWordmark variant="light" size="sm" />
            <span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-[#70243A]">
              {isOwner
                ? language === 'en'
                  ? 'Admin'
                  : 'አስተዳዳሪ'
                : language === 'en'
                  ? 'Studio'
                  : 'ስቱዲዮ'}
            </span>
          </div>
          <div className="h-[1px] w-full bg-gradient-to-r from-[#C5A46D]/60 via-[#C5A46D]/20 to-transparent" />

          {/* Profile Card */}
          <button
            type="button"
            onClick={() => setStaffTab('profile')}
            className={`group flex w-full items-center gap-3 border-b border-[#E7E1DA] px-4 py-4 text-left transition-colors ${
              staffTab === 'profile' ? 'bg-[#F0E4E7]' : 'hover:bg-[#FAF7F2]'
            }`}
          >
            <div className="shrink-0">
              <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border border-[#E4CDD3] bg-[#F0E4E7] text-sm font-extrabold text-[#70243A]">
                {currentUser.avatarUrl ? (
                  <img
                    src={currentUser.avatarUrl}
                    alt={currentUser.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  userInitials
                )}
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#242024] group-hover:text-[#57192C]">
                {currentUser.name}
              </p>
              <p className="truncate text-[11px] font-medium text-[#71717A]">
                {currentUser.jobTitle || (isOwner ? 'Owner Admin' : 'Branch Merchant')}
              </p>
              <span className="mt-1 inline-block rounded-full border border-[#E4CDD3] bg-[#F0E4E7] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#70243A]">
                {currentUser.assignedBranch} Branch
              </span>
            </div>
          </button>

          {/* 7 Clean Grouped Nav Items */}
          <nav aria-label="Studio sections" className="flex-1 space-y-1 overflow-y-auto p-3">
            {navItems.map((tab) => {
              const active = staffTab === tab.id;
              return (
                <button
                  key={`side-${tab.id}`}
                  type="button"
                  onClick={() => setStaffTab(tab.id)}
                  className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#242024] text-white'
                      : 'text-[#52525B] hover:bg-[#FAF7F2] hover:text-[#242024]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {tab.icon}
                    <span>{tab.label}</span>
                  </span>
                  {tab.count !== null && (
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                        active
                          ? 'bg-[#70243A] text-white'
                          : (tab.id === 'dashboard' || tab.id === 'orders') && tab.count > 0
                            ? 'bg-[#FEF2F2] text-[#DC2626]'
                            : 'bg-[#F4F4F5] text-[#52525B]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Footer Actions */}
          <div className="space-y-1.5 border-t border-[#E5E7EB] p-3">
            <button
              type="button"
              onClick={onBackToShop}
              className="flex min-h-[40px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-3 text-xs font-semibold text-[#242024] transition-colors hover:border-[#242024]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t.backToShop}</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="flex min-h-[40px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#DC2626] transition-colors hover:bg-[#FEE2E2]"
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
          {/* Compact Mobile Admin Top Bar (Return to Shop + Profile + Sign Out) */}
          <div className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2.5 lg:hidden">
            <button
              type="button"
              onClick={onBackToShop}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-3 text-xs font-semibold text-[#242024] hover:border-[#242024]"
            >
              {isModal ? <X className="h-3.5 w-3.5 shrink-0" /> : <ArrowLeft className="h-3.5 w-3.5 shrink-0" />}
              <span>{language === 'en' ? 'Shop' : 'መደብር'}</span>
            </button>

            <button
              type="button"
              onClick={() => setStaffTab('profile')}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-2.5 py-1 hover:border-[#70243A]"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#F0E4E7] text-[10px] font-bold text-[#70243A]">
                {currentUser.avatarUrl ? (
                  <img
                    src={currentUser.avatarUrl}
                    alt={currentUser.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  userInitials
                )}
              </span>
              <span className="whitespace-nowrap text-xs font-bold text-[#242024]">
                {currentUser.name.split(' ')[0]}
              </span>
              <span className="whitespace-nowrap rounded-full border border-[#E4CDD3] bg-[#F0E4E7] px-2 py-0.5 text-[10px] font-bold text-[#70243A]">
                {activeDeptScope ? `Belika ${activeDeptScope}` : isOwner ? 'All Shops' : currentUser.assignedBranch}
              </span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              aria-label={language === 'en' ? 'Sign out' : 'ውጣ'}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#DC2626]"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span>{language === 'en' ? 'Exit' : 'ውጣ'}</span>
            </button>
          </div>

          {isModal && (
            <div className="hidden items-center justify-between border-b border-[#E5E7EB] bg-[#FFFFFF] px-6 py-2.5 lg:flex">
              <span className="text-xs font-semibold text-[#52525B]">
                {language === 'en'
                  ? 'Live Sync Mode — Updates to branches, channels, banks & hero pairings reflect immediately on the storefront'
                  : 'ቀጥታ ማመሳሰያ — ለውጦች ወዲያውኑ በመደብሩ ላይ ይታያሉ'}
              </span>
              <button
                type="button"
                onClick={onBackToShop}
                aria-label="Close Admin Dashboard"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#FAF7F2] px-3 text-xs font-semibold text-[#242024] transition-colors hover:border-[#242024]"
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
                    : 'border-[#DCFCE7] bg-[#DCFCE7]/80 text-[#166534]'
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
                setInventorySubTab('catalog');
                setStaffTab('inventory');
              }}
              onApproveProduct={onApproveProduct}
              onVerifyOrderPayment={onVerifyOrderPayment}
              onUpdateOrderStatus={onUpdateOrderStatus}
              onReplySupport={onReplySupport}
              onAdjustStock={onAdjustStock}
              onMarkNotificationsRead={onMarkNotificationsRead}
              onDownloadCsvReport={handleDownloadCsvReport}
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
              products={products}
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
                setInventorySubTab('catalog');
                setStaffTab('inventory');
              }}
              onVerifyOrderPayment={onVerifyOrderPayment}
              onUpdateOrderStatus={onUpdateOrderStatus}
              onReplySupport={onReplySupport}
              onAdjustStock={onAdjustStock}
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
              onStaffSetCategories={setCategories}
              onCreateCategory={onCreateCategory}
              onDeleteCategory={onDeleteCategory}
              onApproveProduct={onApproveProduct}
              onAdjustStock={onAdjustStock}
              onRecordShopSale={onRecordShopSale}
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
              onToast={(type, text) => setFeedback({ type, text })}
            />
          )}

          {/* 8. My Profile & Security */}
          {staffTab === 'profile' && (
            <ProfileSettingsModule
              language={language}
              currentUser={currentUser}
              onUpdateProfile={onUpdateProfile ?? (async () => ({ ok: true }))}
              onToast={(type, text) => setFeedback({ type, text })}
            />
          )}
        </div>
      </div>

      {/* Dedicated Mobile Admin Bottom Navigation Bar */}
      <nav
        aria-label={language === 'en' ? 'Admin bottom navigation' : 'የአስተዳዳሪ አሰሳ'}
        className={`${
          isModal ? 'sticky bottom-0 z-40 shrink-0' : 'fixed right-0 bottom-0 left-0 z-40'
        } grid min-h-[64px] grid-cols-5 border-t border-[#E7E1DA] bg-[#FFFFFF]/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(36,32,36,0.06)] backdrop-blur-md lg:hidden`}
      >
        {(
          [
            {
              id: 'dashboard' as AdminModuleTab,
              label: language === 'en' ? 'Hub' : 'ማዕከል',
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
                  ? 'text-[#70243A]'
                  : 'text-[#52525B] hover:text-[#242024]'
              }`}
            >
              {active && (
                <span className="absolute top-0 right-4 left-4 h-0.5 rounded-full bg-[#70243A]" />
              )}
              <span className="relative">
                {item.icon}
                {item.badge !== null && item.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 inline-flex min-w-[16px] items-center justify-center rounded-full bg-[#70243A] px-1 py-0.5 font-mono text-[9px] font-bold leading-none text-white tabular-nums">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
              <span className="whitespace-nowrap leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
