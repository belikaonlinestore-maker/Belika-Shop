import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Package,
  Store,
  UserCheck,
  Users,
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

  // Badge counts scoped cleanly to branch
  const scopedProducts = useMemo(
    () => (scopedBranch ? products.filter((p) => p.department === scopedBranch) : products),
    [products, scopedBranch],
  );
  const scopedOrders = useMemo(() => {
    if (!scopedBranch) return orders;
    const deptIds = new Set(scopedProducts.map((p) => p.id));
    return orders.filter((o) => o.items.some((line) => deptIds.has(line.productId)));
  }, [orders, scopedBranch, scopedProducts]);
  const scopedSupportMessages = useMemo(
    () =>
      scopedBranch
        ? supportMessages.filter((m) => m.department === scopedBranch || m.department === 'All')
        : supportMessages,
    [supportMessages, scopedBranch],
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
    <div className="min-h-[calc(100vh-4rem)] bg-[#F8FAFC]">
      <div className="mx-auto flex max-w-[1440px] flex-col lg:flex-row">
        {/* Desktop Sidebar with Clean Avatar Profile Card */}
        <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#E2E8F0] lg:bg-[#FFFFFF]">
          {/* Profile Card */}
          <button
            type="button"
            onClick={() => setStaffTab('profile')}
            className={`group flex w-full items-center gap-3 border-b border-[#E2E8F0] px-4 py-4 text-left transition-colors ${
              staffTab === 'profile' ? 'bg-[#EEF2FF]/60' : 'hover:bg-[#F8FAFC]'
            }`}
          >
            <div className="relative shrink-0">
              <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#EEF2FF] text-sm font-extrabold text-[#4F46E5]">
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
              <span
                className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-white bg-[#16A34A]"
                title="Online"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#0F172A] group-hover:text-[#4F46E5]">
                {currentUser.name}
              </p>
              <p className="truncate text-[11px] font-medium text-[#64748B]">
                {currentUser.jobTitle || (isOwner ? 'Owner Admin' : 'Branch Merchant')}
              </p>
              <span className="mt-1 inline-block rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#4F46E5]">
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
                      ? 'bg-[#0F172A] text-white'
                      : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    {tab.icon}
                    <span className="truncate">{tab.label}</span>
                  </span>
                  {tab.count !== null && (
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                        active
                          ? 'bg-[#4F46E5] text-white'
                          : (tab.id === 'dashboard' || tab.id === 'orders') && tab.count > 0
                            ? 'bg-[#FFE4E6] text-[#9F1239]'
                            : 'bg-[#F1F5F9] text-[#475569]'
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
          <div className="space-y-1.5 border-t border-[#E2E8F0] p-3">
            <button
              type="button"
              onClick={onBackToShop}
              className="flex min-h-[40px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#0F172A]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t.backToShop}</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="flex min-h-[40px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#FFE4E6] bg-[#FFE4E6]/40 px-3 text-xs font-semibold text-[#9F1239] transition-colors hover:bg-[#FFE4E6]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{language === 'en' ? 'Sign out' : 'ውጣ'}</span>
            </button>
          </div>
        </aside>

        {/* Main Workspace Canvas */}
        <div className="min-w-0 flex-1">
          {/* Mobile Header & Horizontal Pill Strip */}
          <div className="border-b border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2.5 lg:hidden">
            <div className="flex items-center justify-between gap-2 pb-2">
              <button
                type="button"
                onClick={onBackToShop}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-[11px] font-semibold text-[#0F172A]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{t.backToShop}</span>
              </button>

              <button
                type="button"
                onClick={() => setStaffTab('profile')}
                className="flex min-w-0 items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#EEF2FF] text-[9px] font-bold text-[#4F46E5]">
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
                <span className="truncate text-[11px] font-bold text-[#0F172A]">
                  {currentUser.name.split(' ')[0]} · {currentUser.assignedBranch}
                </span>
              </button>

              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-[#FFE4E6] px-2.5 text-[11px] font-semibold text-[#9F1239]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{language === 'en' ? 'Sign out' : 'ውጣ'}</span>
              </button>
            </div>

            <div className="scrollbar-none -mx-3.5 flex items-center gap-1.5 overflow-x-auto border-t border-[#E2E8F0] px-3.5 pt-2">
              {navItems.map((tab) => {
                const active = staffTab === tab.id;
                return (
                  <button
                    key={`mob-${tab.id}`}
                    type="button"
                    onClick={() => setStaffTab(tab.id)}
                    className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.count !== null && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                          active ? 'bg-[#4F46E5] text-white' : 'bg-[#E2E8F0] text-[#0F172A]'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dismissible Inline Toast Feedback Banner */}
          {feedback && (
            <div className="mx-auto max-w-6xl px-4 pt-3 sm:px-6">
              <div
                className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                  feedback.type === 'error'
                    ? 'border-[#FFE4E6] bg-[#FFE4E6]/70 text-[#9F1239]'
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
              onSaveBranches={onSaveBranches}
              promos={promos}
              setPromos={setPromos}
              initialSubTab={isOwner ? storeSubTab : 'promos'}
              onDownloadCsvReport={handleDownloadCsvReport}
              exportingCsvType={exportingCsvType}
              onOpenDownloads={onOpenDownloads}
              onToast={(type, text) => setFeedback({ type, text })}
            />
          )}

          {/* 7. My Profile & Security */}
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
    </div>
  );
}
