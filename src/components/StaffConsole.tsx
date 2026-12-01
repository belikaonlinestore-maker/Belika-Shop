import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FolderPlus,
  ImagePlus,
  KeyRound,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  MapPin,
  MessageSquare,
  Package,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shield,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Trash2,
  Truck,
  Users,
  X,
} from 'lucide-react';
import {
  AiGarmentAnalysis,
  AppNotification,
  AuthUser,
  BranchDepartment,
  BranchInfo,
  ColorSwatch,
  colorSwatchHex,
  COPY,
  createDefaultBankAccounts,
  Department,
  ETHIOPIAN_BANKS,
  EthiopianBankId,
  formatPaymentMethodLabel,
  getActivePaymentMethods,
  getBankAccountNumber,
  Language,
  OrderStatus,
  Product,
  ProductVariant,
  PromoCode,
  ShopSale,
  SIZE_PRESETS,
  StockMovement,
  StoreCategory,
  StoreOrder,
  SupportMessage,
} from '../data/belikaCatalog';
import { DeliveryAddressMap } from './DeliveryAddressMap';
import { useWaitlist, WaitlistManager } from './WaitlistManager';
import {
  downscaleDataUrlForAi,
  fetchAiJsonWithRetry,
  fileToOptimizedDataUrl,
  safeReadJsonResponse,
} from '../utils/imageHelper';
import { runBrowserGarmentAnalysis } from '../utils/browserVisionAi';
import {
  generateStudioProductPhoto,
  StudioBackdropPreset,
} from '../utils/studioPhotoPrep';
import {
  AdminDashboardModule,
  AdminModuleTab,
} from './admin/AdminDashboardModule';
import { WorkspaceHubModule } from './admin/WorkspaceHubModule';
import { StaffDepartmentModule } from './admin/StaffDepartmentModule';

interface StaffConsoleProps {
  language: Language;
  currentUser: AuthUser;
  authToken: string | null;
  onSignOut: () => void;
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  categories: StoreCategory[];
  setCategories: React.Dispatch<React.SetStateAction<StoreCategory[]>>;
  onCreateCategory?: (cat: StoreCategory) => void;
  onDeleteCategory?: (catId: string) => void;
  promos: PromoCode[];
  setPromos: React.Dispatch<React.SetStateAction<PromoCode[]>>;
  branches: Record<BranchDepartment, BranchInfo>;
  onSaveBranches: (next: Record<BranchDepartment, BranchInfo>) => Promise<{ ok: boolean; error?: string }>;
  orders: StoreOrder[];
  supportMessages: SupportMessage[];
  onReplySupport: (id: string, reply: string, status: 'open' | 'resolved') => Promise<{ ok: boolean; error?: string }>;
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
  const defaultBranch: Exclude<Department, 'All'> = scopedBranch ?? 'Women';

  const draftSectionRef = useRef<HTMLDivElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const editPhotoInputRef = useRef<HTMLInputElement>(null);

  const { pendingCount: waitlistPendingCount } = useWaitlist();
  const [registeredCustomers, setRegisteredCustomers] = useState<AuthUser[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customersLoading, setCustomersLoading] = useState(false);
  const [staffTab, setStaffTab] = useState<AdminModuleTab>('dashboard');
  const [feedback, setFeedback] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const [expandedProducts, setExpandedProducts] = useState<Record<string, boolean>>({});
  const [expandedSizes, setExpandedSizes] = useState<Record<string, boolean>>({});
  const [addColorInputs, setAddColorInputs] = useState<Record<string, { color: string; stock: string }>>({});
  const [showAddSizeForProduct, setShowAddSizeForProduct] = useState<string | null>(null);
  const [newSizeName, setNewSizeName] = useState('');
  const [newSizeColor, setNewSizeColor] = useState('');
  const [newSizeStock, setNewSizeStock] = useState('1');
  const [dispatchRiders, setDispatchRiders] = useState<Record<string, { name: string; phone: string }>>({});
  const [focusedOrderId, setFocusedOrderId] = useState<string | null>(null);

  // Stock filtering & search
  const [stockQuery, setStockQuery] = useState('');
  const [stockDeptFilter, setStockDeptFilter] = useState<Department>(
    scopedBranch ?? 'All',
  );
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [approvalFilter, setApprovalFilter] = useState<'all' | 'pending_approval' | 'rejected'>('all');

  // Owner approval controls
  const [rejectingProductId, setRejectingProductId] = useState<string | null>(null);
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});
  const [approvingProductId, setApprovingProductId] = useState<string | null>(null);

  // Walk-in Shop Sales POS state
  const [saleProductId, setSaleProductId] = useState<string>('');
  const [saleVariantId, setSaleVariantId] = useState<string>('');
  const [saleQty, setSaleQty] = useState<string>('1');
  const [salePaymentMethod, setSalePaymentMethod] = useState<string>('cod');
  const [saleNote, setSaleNote] = useState<string>('');
  const [saleSubmitting, setSaleSubmitting] = useState(false);
  const [saleDeptReportFilter, setSaleDeptReportFilter] = useState<Department>(
    scopedBranch ?? 'All',
  );
  const [exportingCsvType, setExportingCsvType] = useState<'sales' | 'inventory' | null>(null);

  // Edit product modal state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Upload New Item + AI Recognition State + Color->Size->Qty Matrix Builder
  const [uploadedPhotos, setUploadedPhotos] = useState<string[]>([]);
  const [originalUploadedPhotos, setOriginalUploadedPhotos] = useState<string[]>([]);
  const [studioBackdrop, setStudioBackdrop] = useState<StudioBackdropPreset>('ivory');
  const [studioPrepping, setStudioPrepping] = useState(false);
  const [studioAppliedMode, setStudioAppliedMode] = useState<'none' | 'cutout' | 'clean' | 'lookbook'>('none');
  const [perImageColors, setPerImageColors] = useState<string[]>([]);
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [batchAnalyzing, setBatchAnalyzing] = useState(false);
  const [aiPreferredProvider, setAiPreferredProvider] = useState<
    'auto' | 'gemini' | 'groq' | 'openrouter' | 'hf' | 'github' | 'browser'
  >('auto');
  const [aiNote, setAiNote] = useState('');
  const [aiSourceUsed, setAiSourceUsed] = useState<string | null>(null);
  const [aiOnlineMatches, setAiOnlineMatches] = useState<Array<{ title: string; uri: string }>>([]);
  const [newName, setNewName] = useState('');
  const [newNameAm, setNewNameAm] = useState('');
  const [newBrand, setNewBrand] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newComparePrice, setNewComparePrice] = useState('');
  const [newBadge, setNewBadge] = useState<NonNullable<Product['badge']> | ''>('New');
  const [newDepartment, setNewDepartment] = useState<Exclude<Department, 'All'>>(defaultBranch);
  const [newCategory, setNewCategory] = useState(
    categories.find((c) => c.department === defaultBranch)?.name ?? categories[0]?.name ?? 'Dresses & Kemis',
  );
  const [newSubcategory, setNewSubcategory] = useState('');
  // Color -> Size -> Qty Matrix
  const [variantMatrix, setVariantMatrix] = useState<Record<string, Record<string, number>>>({
    Black: { M: 4, L: 4 },
  });
  const [activeBuilderColor, setActiveBuilderColor] = useState<string>('Black');
  const [customColorInput, setCustomColorInput] = useState('');
  const [customSizeInput, setCustomSizeInput] = useState('');
  const [sizePresetGroup, setSizePresetGroup] = useState<'apparel' | 'shoes' | 'kidsApparel' | 'free'>('apparel');
  const [bulkQtyInput, setBulkQtyInput] = useState('4');

  const [detectedSwatches, setDetectedSwatches] = useState<ColorSwatch[]>([]);
  const [newFabric, setNewFabric] = useState('');
  const [newPattern, setNewPattern] = useState('');
  const [newCareInstructions, setNewCareInstructions] = useState('');
  const [newSizeGuidance, setNewSizeGuidance] = useState('');
  const [newSizeGuidanceAm, setNewSizeGuidanceAm] = useState('');
  const [newStyleTags, setNewStyleTags] = useState('');
  const [newCustomizable, setNewCustomizable] = useState(false);

  // Category Builder & Strict Department View
  const [catViewDept, setCatViewDept] = useState<BranchDepartment>(defaultBranch);
  const [catName, setCatName] = useState('');
  const [catNameAm, setCatNameAm] = useState('');
  const [catDepartment, setCatDepartment] = useState<BranchDepartment>(defaultBranch);
  const [catSubcategories, setCatSubcategories] = useState('');
  const [catAccent, setCatAccent] = useState('#111111');

  // Promo Manager State
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoType, setPromoType] = useState<'percent' | 'fixed'>('percent');
  const [promoValue, setPromoValue] = useState('10');
  const [promoMinSubtotal, setPromoMinSubtotal] = useState('1500');
  const [promoLabel, setPromoLabel] = useState('');

  // Support reply draft per support message id
  const [supportReplies, setSupportReplies] = useState<Record<string, string>>({});
  const [ordersSubTab, setOrdersSubTab] = useState<'orders' | 'messages'>('orders');

  const scopedProducts = useMemo(
    () =>
      isBranchScoped && scopedBranch
        ? products.filter((p) => p.department === scopedBranch)
        : products,
    [products, isBranchScoped, scopedBranch],
  );

  const pendingApprovalProducts = useMemo(
    () =>
      scopedProducts.filter(
        (p) => (p.approvalStatus ?? 'approved') === 'pending_approval',
      ),
    [scopedProducts],
  );

  const scopedOrders = useMemo(() => {
    if (!isBranchScoped || !scopedBranch) return orders;
    const deptIds = new Set(scopedProducts.map((p) => p.id));
    return orders.filter((o) =>
      o.items.some((line) => deptIds.has(line.productId)),
    );
  }, [orders, isBranchScoped, scopedBranch, scopedProducts]);

  const scopedSupportMessages = useMemo(() => {
    if (!isBranchScoped || !scopedBranch) return supportMessages;
    return supportMessages.filter(
      (m) => m.department === scopedBranch || m.department === 'All',
    );
  }, [supportMessages, isBranchScoped, scopedBranch]);

  const scopedShopSales = useMemo(() => {
    if (!isBranchScoped || !scopedBranch) return shopSales;
    return shopSales.filter((s) => s.department === scopedBranch);
  }, [shopSales, isBranchScoped, scopedBranch]);

  const openSupportMessages = useMemo(
    () => scopedSupportMessages.filter((m) => m.status === 'open'),
    [scopedSupportMessages],
  );
  const pendingOrders = useMemo(
    () => scopedOrders.filter((o) => o.status === 'requested'),
    [scopedOrders],
  );

  const unreadStaffNotifications = useMemo(
    () =>
      notifications.filter((n) => {
        if (n.isRead) return false;
        if (!isBranchScoped || !scopedBranch) return true;
        return !n.department || n.department === 'All' || n.department === scopedBranch;
      }),
    [notifications, isBranchScoped, scopedBranch],
  );

  // Owner Admin: Staff Management + Branch Editor
  const [staffAccounts, setStaffAccounts] = useState<AuthUser[]>([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffIdentifier, setNewStaffIdentifier] = useState('');
  const [newStaffPin, setNewStaffPin] = useState('');
  const [newStaffBranch, setNewStaffBranch] = useState<Department>('Women');
  const [editingBranchTab, setEditingBranchTab] = useState<BranchDepartment>('Women');
  const [adminSubTab, setAdminSubTab] = useState<'location' | 'payments' | 'social' | 'team'>('location');
  const [branchDrafts, setBranchDrafts] = useState<Record<BranchDepartment, BranchInfo>>(branches);
  const [savingBranches, setSavingBranches] = useState(false);
  const [systemCapacity, setSystemCapacity] = useState<{
    sqliteBytes: number;
    accountsCount: number;
    ordersCount: number;
    productsCount: number;
    notificationsCount: number;
    supportCount: number;
    waitlistCount: number;
    counts?: { shopSales?: number };
    freeResources?: {
      database: string;
      aiProviders: string[];
      emailConfigured: boolean;
      pushNotifications: string;
    };
  } | null>(null);

  // Sync branch drafts when branches prop updates
  React.useEffect(() => {
    setBranchDrafts(branches);
  }, [branches]);

  const loadCustomers = React.useCallback(async () => {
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
      // ignore
    } finally {
      setCustomersLoading(false);
    }
  }, [authToken]);

  const loadStaffAccounts = React.useCallback(async () => {
    if (!isOwner) return;
    setStaffLoading(true);
    try {
      const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const [staffRes, capRes, custRes] = await Promise.all([
        fetch('/api/admin/staff', {
          credentials: 'include',
          headers,
        }),
        fetch('/api/admin/system-capacity', {
          credentials: 'include',
          headers,
        }),
        fetch('/api/admin/customers', {
          credentials: 'include',
          headers,
        }),
      ]);
      const parsed = await safeReadJsonResponse<{ staff?: AuthUser[] }>(staffRes);
      if (parsed.ok && Array.isArray(parsed.data?.staff)) {
        setStaffAccounts(parsed.data.staff);
      }
      const capParsed = await safeReadJsonResponse<typeof systemCapacity>(capRes);
      if (capParsed.ok && capParsed.data) {
        setSystemCapacity(capParsed.data);
      }
      const custParsed = await safeReadJsonResponse<{ customers?: AuthUser[] }>(custRes);
      if (custParsed.ok && Array.isArray(custParsed.data?.customers)) {
        setRegisteredCustomers(custParsed.data.customers);
      }
    } catch {
      // Ignore offline error
    } finally {
      setStaffLoading(false);
    }
  }, [isOwner, authToken]);

  React.useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  React.useEffect(() => {
    if (staffTab === 'customers') {
      void loadCustomers();
    }
  }, [staffTab, loadCustomers]);

  React.useEffect(() => {
    if (staffTab === 'admin' && isOwner) {
      void loadStaffAccounts();
    }
  }, [staffTab, isOwner, loadStaffAccounts]);

  const customerStatsMap = useMemo(() => {
    const map = new Map<string, { orderCount: number; totalSpent: number; lastOrderDate: string | null }>();
    const cleanDigits = (s?: string) => (s ?? '').replace(/\D+/g, '');
    for (const cust of registeredCustomers) {
      const custPhone = cleanDigits(cust.phone || cust.identifier);
      const custEmail = (cust.email || (cust.identifier.includes('@') ? cust.identifier : '')).trim().toLowerCase();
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
          orderCount++;
          if (ord.status !== 'cancelled') {
            totalSpent += ord.total;
          }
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
    const q = customerSearch.trim().toLowerCase();
    if (!q) return registeredCustomers;
    return registeredCustomers.filter((c) => {
      const name = (c.name || '').toLowerCase();
      const ident = (c.identifier || '').toLowerCase();
      const email = (c.email || '').toLowerCase();
      const phone = (c.phone || '').toLowerCase();
      return name.includes(q) || ident.includes(q) || email.includes(q) || phone.includes(q);
    });
  }, [registeredCustomers, customerSearch]);

  // Analytics KPIs
  const kpis = useMemo(() => {
    const onlineRevenue = scopedOrders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + o.total, 0);
    const walkInRevenue = scopedShopSales.reduce((sum, s) => sum + s.totalAmount, 0);
    const activeOrdersRevenue = onlineRevenue + walkInRevenue;
    const pendingOrdersCount = scopedOrders.filter(
      (o) => o.status === 'requested' || o.status === 'confirmed' || o.status === 'out-for-delivery',
    ).length;
    const lowStockVariants = scopedProducts.reduce((count, p) => {
      return count + (p.variants ?? []).filter((v) => v.stock <= 2).length;
    }, 0);
    const publishedCount = scopedProducts.filter(
      (p) => p.status !== 'draft' && (p.approvalStatus ?? 'approved') === 'approved',
    ).length;
    return { activeOrdersRevenue, pendingOrdersCount, lowStockVariants, publishedCount };
  }, [scopedOrders, scopedShopSales, scopedProducts]);

  const filteredStockProducts = useMemo(() => {
    const q = stockQuery.trim().toLowerCase();
    return scopedProducts.filter((p) => {
      const effectiveDeptFilter = isBranchScoped && scopedBranch ? scopedBranch : stockDeptFilter;
      const matchesDept = effectiveDeptFilter === 'All' || p.department === effectiveDeptFilter;
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.nameAm.toLowerCase().includes(q) ||
        (p.brand ?? '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      const hasLowStock = (p.variants ?? []).some((v) => v.stock <= 2);
      const approval = p.approvalStatus ?? 'approved';
      const matchesApproval =
        approvalFilter === 'all' || approval === approvalFilter;
      return matchesDept && matchesSearch && (!lowStockOnly || hasLowStock) && matchesApproval;
    });
  }, [scopedProducts, isBranchScoped, scopedBranch, stockQuery, stockDeptFilter, lowStockOnly, approvalFilter]);

  const strictDepartmentCategories = useMemo(
    () => categories.filter((cat) => cat.department === catViewDept),
    [categories, catViewDept],
  );

  const uploadDepartmentCategories = useMemo(
    () => categories.filter((cat) => cat.department === newDepartment || cat.department === 'All'),
    [categories, newDepartment],
  );

  const departmentLabel = (item: Exclude<Department, 'All'>) => {
    if (language === 'en') return item;
    return { Men: t.men, Women: t.women, Kids: t.kids }[item];
  };

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).slice(0, 8 - uploadedPhotos.length);
    if (!files.length) return;
    try {
      // Process sequentially to avoid Android Chrome memory spikes on multi-photo uploads
      const converted: string[] = [];
      for (const file of files) {
        const optimized = await fileToOptimizedDataUrl(file, 768, 0.76);
        converted.push(optimized);
      }
      const nextPhotos = [...uploadedPhotos, ...converted].slice(0, 8);
      const nextOriginals = [...originalUploadedPhotos, ...converted].slice(0, 8);
      setUploadedPhotos(nextPhotos);
      setOriginalUploadedPhotos(nextOriginals);
      setStudioAppliedMode('none');
      setFeedback({
        type: 'info',
        text:
          language === 'en'
            ? `${nextPhotos.length} photo(s) attached. Running AI recognition…`
            : `${nextPhotos.length} ፎቶዎች ተጭነዋል። AI በመተንተን ላይ ነው…`,
      });
      void handleAnalyzeWithAi(nextPhotos);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to process selected image.',
      });
    } finally {
      event.target.value = '';
    }
  };

  const handleEditPhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!editingProduct) return;
    const current = editingProduct.images ?? [];
    const files = Array.from(event.target.files ?? []).slice(0, 8 - current.length);
    if (!files.length) return;
    try {
      const converted: string[] = [];
      for (const file of files) {
        converted.push(await fileToOptimizedDataUrl(file, 768, 0.76));
      }
      setEditingProduct({
        ...editingProduct,
        images: [...current, ...converted].slice(0, 8),
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to process image.',
      });
    } finally {
      event.target.value = '';
    }
  };

  const analyzeGarmentWithAutoSwitch = async (
    targetPhotos: string[],
  ): Promise<AiGarmentAnalysis> => {
    const aiReadyImages = await Promise.all(
      targetPhotos.map((img) => downscaleDataUrlForAi(img, 448, 0.65)),
    );
    if (aiPreferredProvider === 'browser') {
      return runBrowserGarmentAnalysis({
        images: aiReadyImages,
        note: aiNote,
        existingCategories: categories.map((c) => c.name),
      });
    }
    const parsed = await fetchAiJsonWithRetry<AiGarmentAnalysis & { error?: string }>(
      '/api/ai/analyze-garment',
      {
        images: aiReadyImages,
        note: aiNote,
        existingCategories: categories.map((c) => c.name),
        preferredProvider: aiPreferredProvider,
      },
      1,
      authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
    );

    if (parsed.ok && parsed.data) {
      return parsed.data;
    }

    const serverReason =
      parsed.data?.error || parsed.errorText || `Server AI unavailable (HTTP ${parsed.status})`;
    return runBrowserGarmentAnalysis({
      images: aiReadyImages,
      note: aiNote,
      existingCategories: categories.map((c) => c.name),
      switchedFromReason: serverReason,
    });
  };

  const handleAnalyzeWithAi = async (overridePhotos?: string[]) => {
    const targetPhotos = overridePhotos ?? uploadedPhotos;
    if (targetPhotos.length === 0) {
      setFeedback({
        type: 'error',
        text:
          language === 'en'
            ? 'Upload at least one garment photo first.'
            : 'መጀመሪያ ቢያንስ አንድ የልብስ ፎቶ ይጫኑ።',
      });
      return;
    }

    setAiAnalyzing(true);
    try {
      const analysis = await analyzeGarmentWithAutoSwitch(targetPhotos);
      const sourceLabel = analysis.aiSource?.label || 'Belika AI';
      setAiSourceUsed(sourceLabel);
      setAiOnlineMatches(Array.isArray(analysis.onlineMatches) ? analysis.onlineMatches : []);

      setNewName(analysis.name || '');
      setNewNameAm(analysis.nameAm || '');
      setNewBrand(analysis.brand || '');
      if (isBranchScoped && scopedBranch) {
        setNewDepartment(scopedBranch);
      } else if (
        analysis.department === 'Men' ||
        analysis.department === 'Women' ||
        analysis.department === 'Kids'
      ) {
        setNewDepartment(analysis.department);
      }
      if (analysis.category) {
        const matchedCat = categories.find(
          (c) => c.name.toLowerCase() === analysis.category.toLowerCase(),
        );
        if (matchedCat) {
          setNewCategory(matchedCat.name);
        } else {
          const createdCat: StoreCategory = {
            id: `cat-${Date.now()}`,
            name: analysis.category,
            nameAm: analysis.category,
            department: analysis.department || 'All',
            subcategories: analysis.subcategory ? [analysis.subcategory] : [],
            accentColor: '#111111',
            isCustom: true,
          };
          setCategories((prev) => [...prev, createdCat]);
          setNewCategory(analysis.category);
        }
      }
      setNewSubcategory(analysis.subcategory || '');
      if (analysis.colors?.length) {
        setDetectedSwatches(analysis.colors);
        const firstColor = analysis.colors[0].name;
        const nextMatrix: Record<string, Record<string, number>> = {};
        const defaultQty = Math.max(1, Number.parseInt(bulkQtyInput, 10) || 4);
        const defaultSizes = analysis.category?.toLowerCase().includes('shoe')
          ? ['38', '39', '40']
          : analysis.department === 'Kids'
            ? ['6Y', '8Y']
            : ['M', 'L'];
        analysis.colors.forEach((c) => {
          nextMatrix[c.name] = {};
          defaultSizes.forEach((sz) => {
            nextMatrix[c.name][sz] = defaultQty;
          });
        });
        setVariantMatrix(nextMatrix);
        setActiveBuilderColor(firstColor);
        if (analysis.category?.toLowerCase().includes('shoe')) {
          setSizePresetGroup('shoes');
        } else if (analysis.department === 'Kids') {
          setSizePresetGroup('kidsApparel');
        } else {
          setSizePresetGroup('apparel');
        }
      }
      if (Array.isArray(analysis.perImageColors) && analysis.perImageColors.length) {
        setPerImageColors(analysis.perImageColors);
      } else {
        setPerImageColors([]);
      }
      setNewFabric(analysis.fabric || '');
      setNewPattern(analysis.pattern || '');
      setNewSizeGuidance(analysis.sizeGuidance || '');
      setNewSizeGuidanceAm(analysis.sizeGuidanceAm || '');
      setNewStyleTags((analysis.styleTags ?? []).join(', '));
      setNewCustomizable(Boolean(analysis.customizable));

      const switchNote = analysis.aiSource?.switchedFrom?.length
        ? ` (auto-switched to ${sourceLabel})`
        : ` (${sourceLabel})`;

      setFeedback({
        type: 'info',
        text:
          language === 'en'
            ? `AI identified "${analysis.name}" · Material: ${analysis.fabric}${switchNote}. Enter Price and select Color → Size → Quantity below.`
            : `AI "${analysis.nameAm}" እና ${analysis.fabric} ለይቷል${switchNote}። አሁን ዋጋ እና በቀለም መጠን/ብዛት ይምረጡ።`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'AI analysis error.',
      });
    } finally {
      setAiAnalyzing(false);
    }
  };

  const handleBatchCreateSeparateProducts = async () => {
    if (uploadedPhotos.length < 2) return;
    setBatchAnalyzing(true);
    setFeedback(null);
    let createdCount = 0;
    let lastSourceLabel = '';

    try {
      const createdProducts: Product[] = [];
      for (let i = 0; i < uploadedPhotos.length; i += 1) {
        const photo = uploadedPhotos[i];
        const analysis = await analyzeGarmentWithAutoSwitch([photo]);
        lastSourceLabel = analysis.aiSource?.label || lastSourceLabel;
        const sizeList = analysis.recommendedSizes?.length
          ? analysis.recommendedSizes
          : ['M', 'L', 'XL'];
        const colorList = analysis.colors?.length
          ? analysis.colors.map((c) => c.name)
          : ['Classic'];
        const id = `item-${Date.now()}-${i}`;
        const stockNum = Math.max(1, Number.parseInt(bulkQtyInput, 10) || 4);
        const variants = sizeList.flatMap((size, sIdx) =>
          colorList.map((color, cIdx) => ({
            id: `${id}-v${sIdx}-${cIdx}`,
            size,
            color,
            stock: stockNum,
          })),
        );
        createdProducts.push({
          id,
          department: scopedBranch ?? analysis.department ?? 'Women',
          category: analysis.category || 'Apparel',
          subcategory: analysis.subcategory || undefined,
          name: analysis.name || `Item ${i + 1}`,
          nameAm: analysis.nameAm || analysis.name || `እቃ ${i + 1}`,
          brand: analysis.brand || undefined,
          price: analysis.suggestedPriceEtb > 0 ? analysis.suggestedPriceEtb : 2500,
          badge: 'New',
          sizes: sizeList.length > 1 ? `${sizeList[0]}–${sizeList[sizeList.length - 1]}` : sizeList[0],
          sizeGuidance: analysis.sizeGuidance || 'Standard boutique fit. Confirm size with Belika staff.',
          sizeGuidanceAm: analysis.sizeGuidanceAm || 'ልኩን ከቤሊካ ሰራተኞች ጋር ያረጋግጡ።',
          fabric: analysis.fabric || undefined,
          pattern: analysis.pattern || undefined,
          styleTags: analysis.styleTags ?? [],
          colorSwatches: analysis.colors ?? [],
          customizable: Boolean(analysis.customizable),
          rating: 5.0,
          reviewCount: 0,
          tint: analysis.colors?.[0]?.hex ? `${analysis.colors[0].hex}22` : '#F7F7F5',
          images: [photo],
          imageLabels: [analysis.perImageColors?.[0] || colorList[0]],
          variants,
          status: 'published',
          approvalStatus: isOwner ? 'approved' : 'pending_approval',
          submittedBy: currentUser.name,
          approvedBy: isOwner ? currentUser.name : undefined,
          approvedAt: isOwner ? new Date().toISOString() : undefined,
          isSample: false,
          createdAt: new Date().toISOString(),
        });
        createdCount += 1;
      }

      if (createdProducts.length > 0) {
        setProducts((current) => [...createdProducts.reverse(), ...current]);
        setUploadedPhotos([]);
        setOriginalUploadedPhotos([]);
        setStudioAppliedMode('none');
        setPerImageColors([]);
        setDetectedSwatches([]);
        setAiSourceUsed(lastSourceLabel || null);
        setAiOnlineMatches([]);
        setFeedback({
          type: 'info',
          text: isOwner
            ? language === 'en'
              ? `Batch AI created & published ${createdCount} separate products${lastSourceLabel ? ` via ${lastSourceLabel}` : ''}.`
              : `AI ${createdCount} የተለያዩ ምርቶችን ፈጥሮ አትሟል።`
            : language === 'en'
              ? `Batch AI created ${createdCount} products and submitted them for Owner approval.`
              : `AI ${createdCount} ምርቶችን ፈጥሮ ለባለቤት ማረጋገጫ ልኳል።`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Batch AI import error.',
      });
    } finally {
      setBatchAnalyzing(false);
    }
  };

  const handleApplyStudioPrep = async (mode: 'cutout' | 'clean' | 'lookbook') => {
    const sourceSet =
      originalUploadedPhotos.length === uploadedPhotos.length && originalUploadedPhotos.length > 0
        ? originalUploadedPhotos
        : uploadedPhotos;
    if (sourceSet.length === 0) return;

    setStudioPrepping(true);
    try {
      const numericPrice = Number(newPrice);
      const parsedSwatches =
        detectedSwatches.length > 0
          ? detectedSwatches.map((s) => ({ name: s.name, hex: s.hex }))
          : Object.keys(variantMatrix).map((name) => ({ name, hex: '#111111' }));

      const processed: string[] = [];
      for (let i = 0; i < sourceSet.length; i += 1) {
        const out = await generateStudioProductPhoto(sourceSet[i], {
          backdrop: studioBackdrop,
          removeBackground: mode === 'cutout',
          addLookbookOverlay: mode === 'lookbook' && i === 0,
          title: newName.trim() || 'Belika Boutique Item',
          subtitle:
            [newFabric.trim(), newDepartment, newCategory].filter(Boolean).join(' · ') ||
            'Authentic Original Product',
          priceEtb: Number.isFinite(numericPrice) && numericPrice > 0 ? numericPrice : undefined,
          colors: parsedSwatches,
        });
        processed.push(out);
      }
      if (originalUploadedPhotos.length === 0) {
        setOriginalUploadedPhotos(sourceSet);
      }
      setUploadedPhotos(processed);
      setStudioAppliedMode(mode);
      setFeedback({
        type: 'info',
        text:
          language === 'en'
            ? mode === 'lookbook'
              ? 'Studio Lookbook post ready! Original product preserved.'
              : mode === 'cutout'
                ? 'Outer background stripped onto clean boutique studio canvas.'
                : 'Framed onto clean boutique studio canvas (original photo uncropped).'
            : 'ፎቶው በንጹህ የስቱዲዮ ዳራ ተዘጋጅቷል (ዋናው ምርት አልተቀየረም)።',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not prepare studio photo.',
      });
    } finally {
      setStudioPrepping(false);
    }
  };

  const handleRestoreOriginalPhotos = () => {
    if (originalUploadedPhotos.length === 0) return;
    setUploadedPhotos(originalUploadedPhotos);
    setStudioAppliedMode('none');
  };

  const handleDownloadPrimaryPhoto = () => {
    const primary = uploadedPhotos[0];
    if (!primary) return;
    const link = document.createElement('a');
    link.href = primary;
    link.download = `${(newName.trim() || 'belika-studio-post').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleAddBuilderColor = (colorRaw: string) => {
    const clean = colorRaw.trim();
    if (!clean) return;
    setVariantMatrix((prev) => {
      if (prev[clean]) return prev;
      const defaultQty = Math.max(1, Number.parseInt(bulkQtyInput, 10) || 4);
      const starterSize = sizePresetGroup === 'shoes' ? '38' : sizePresetGroup === 'free' ? 'Free size' : 'M';
      return { ...prev, [clean]: { [starterSize]: defaultQty } };
    });
    setActiveBuilderColor(clean);
    setCustomColorInput('');
  };

  const handleToggleBuilderSize = (color: string, size: string) => {
    const defaultQty = Math.max(1, Number.parseInt(bulkQtyInput, 10) || 4);
    setVariantMatrix((prev) => {
      const colorMap = { ...(prev[color] || {}) };
      if (colorMap[size] !== undefined) {
        delete colorMap[size];
      } else {
        colorMap[size] = defaultQty;
      }
      return { ...prev, [color]: colorMap };
    });
  };

  const handleSetBuilderQty = (color: string, size: string, qty: number) => {
    setVariantMatrix((prev) => ({
      ...prev,
      [color]: {
        ...(prev[color] || {}),
        [size]: Math.max(0, qty),
      },
    }));
  };

  const handleSaveProduct = (publishImmediately: boolean) => {
    const price = Number(newPrice);
    const compareAt = newComparePrice.trim() ? Number(newComparePrice) : undefined;
    const id = `item-${Date.now()}`;

    const builtVariants: ProductVariant[] = [];
    const colorList: string[] = [];
    const uniqueSizes: string[] = [];

    Object.entries(variantMatrix).forEach(([colorName, sizeMap], cIdx) => {
      const entries = Object.entries(sizeMap).filter(([, qty]) => publishImmediately ? qty >= 0 : true);
      if (entries.length > 0 && !colorList.includes(colorName)) {
        colorList.push(colorName);
      }
      entries.forEach(([sz, qty], sIdx) => {
        if (!uniqueSizes.includes(sz)) uniqueSizes.push(sz);
        builtVariants.push({
          id: `${id}-v${cIdx}-${sIdx}`,
          size: sz,
          color: colorName,
          stock: publishImmediately ? Math.max(1, qty) : Math.max(0, qty),
        });
      });
    });

    if (
      !newName.trim() ||
      !Number.isFinite(price) ||
      price <= 0 ||
      builtVariants.length === 0
    ) {
      setFeedback({ type: 'error', text: t.productFieldsRequired });
      return;
    }

    const swatches: ColorSwatch[] = colorList.map((colorName) => {
      const matched = detectedSwatches.find(
        (s) => s.name.toLowerCase() === colorName.toLowerCase(),
      );
      return (
        matched ?? {
          name: colorName,
          hex: colorSwatchHex(colorName),
        }
      );
    });

    const product: Product = {
      id,
      department: scopedBranch ?? newDepartment,
      category: newCategory || 'Apparel',
      subcategory: newSubcategory.trim() || undefined,
      name: newName.trim(),
      nameAm: newNameAm.trim() || newName.trim(),
      brand: newBrand.trim() || undefined,
      price,
      compareAtPrice: compareAt && compareAt > price ? compareAt : undefined,
      badge: newBadge || (publishImmediately ? 'New' : undefined),
      sizes: uniqueSizes.length > 1 ? `${uniqueSizes[0]}–${uniqueSizes[uniqueSizes.length - 1]}` : uniqueSizes[0],
      sizeGuidance:
        newSizeGuidance.trim() || 'Standard boutique fit. Confirm size with Belika staff.',
      sizeGuidanceAm:
        newSizeGuidanceAm.trim() || 'ልኩን ከቤሊካ ሰራተኞች ጋር ያረጋግጡ።',
      fabric: newFabric.trim() || undefined,
      pattern: newPattern.trim() || undefined,
      careInstructions: newCareInstructions.trim() || undefined,
      soldCount: 0,
      styleTags: newStyleTags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
      colorSwatches: swatches,
      customizable: newCustomizable,
      rating: 5.0,
      reviewCount: 0,
      tint: swatches[0]?.hex ? `${swatches[0].hex}22` : '#F7F7F5',
      images: uploadedPhotos.length > 0 ? uploadedPhotos : undefined,
      imageLabels:
        perImageColors.length === uploadedPhotos.length && perImageColors.length > 0
          ? perImageColors
          : colorList,
      variants: builtVariants,
      status: publishImmediately ? 'published' : 'draft',
      approvalStatus: isOwner ? 'approved' : 'pending_approval',
      submittedBy: currentUser.name,
      approvedBy: isOwner ? currentUser.name : undefined,
      approvedAt: isOwner ? new Date().toISOString() : undefined,
      isSample: false,
      createdAt: new Date().toISOString(),
    };

    setProducts((current) => [product, ...current]);
    setUploadedPhotos([]);
    setOriginalUploadedPhotos([]);
    setStudioAppliedMode('none');
    setPerImageColors([]);
    setDetectedSwatches([]);
    setAiNote('');
    setAiSourceUsed(null);
    setAiOnlineMatches([]);
    setNewName('');
    setNewNameAm('');
    setNewBrand('');
    setNewPrice('');
    setNewComparePrice('');
    setNewSubcategory('');
    setVariantMatrix({ Black: { M: 4, L: 4 } });
    setActiveBuilderColor('Black');
    setNewFabric('');
    setNewPattern('');
    setNewCareInstructions('');
    setNewSizeGuidance('');
    setNewSizeGuidanceAm('');
    setNewStyleTags('');
    setNewCustomizable(false);

    setFeedback({
      type: 'info',
      text: publishImmediately
        ? isOwner
          ? language === 'en'
            ? `"${product.name}" is now live in the Belika Shop catalog.`
            : `"${product.nameAm}" በመደብሩ ውስጥ ታትሟል።`
          : language === 'en'
            ? `"${product.name}" submitted for Owner approval before customers see it.`
            : `"${product.nameAm}" ለባለቤት ማረጋገጫ ተልኳል።`
        : language === 'en'
          ? `Draft "${product.name}" saved.`
          : `ረቂቅ "${product.nameAm}" ተቀምጧል።`,
    });
  };

  const handleSaveEditedProduct = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingProduct) return;
    if (!editingProduct.name.trim() || !Number.isFinite(editingProduct.price) || editingProduct.price <= 0) {
      setFeedback({ type: 'error', text: t.productFieldsRequired });
      return;
    }
    const cleanCompare =
      editingProduct.compareAtPrice && editingProduct.compareAtPrice > editingProduct.price
        ? editingProduct.compareAtPrice
        : undefined;
    const nextDepartment = scopedBranch ?? editingProduct.department;
    setProducts((prev) =>
      prev.map((p) =>
        p.id === editingProduct.id
          ? {
              ...editingProduct,
              department: nextDepartment,
              compareAtPrice: cleanCompare,
            }
          : p,
      ),
    );
    setFeedback({
      type: 'info',
      text:
        language === 'en'
          ? `Updated "${editingProduct.name}" details & pricing.`
          : `የ"${editingProduct.nameAm}" መረጃ ተዘምኗል።`,
    });
    setEditingProduct(null);
  };

  const handleAddCategory = (event: React.FormEvent) => {
    event.preventDefault();
    if (!catName.trim()) {
      setFeedback({
        type: 'error',
        text: language === 'en' ? 'Enter a category name.' : 'የምድብ ስም ያስገቡ።',
      });
      return;
    }
    const targetDept = scopedBranch ?? catDepartment;
    const created: StoreCategory = {
      id: `cat-${Date.now()}`,
      name: catName.trim(),
      nameAm: catNameAm.trim() || catName.trim(),
      department: targetDept,
      subcategories: catSubcategories
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      accentColor: catAccent,
      isCustom: true,
    };
    if (onCreateCategory) {
      onCreateCategory(created);
    } else {
      setCategories((prev) => [...prev, created]);
    }
    setNewCategory(created.name);
    setCatName('');
    setCatNameAm('');
    setCatSubcategories('');
    setFeedback({
      type: 'info',
      text:
        language === 'en'
          ? `Category "${created.name}" added to ${targetDept} navigation.`
          : `"${created.nameAm}" ምድብ ወደ ${targetDept} ተጨምሯል።`,
    });
  };

  const handleAddPromo = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanCode = promoCodeInput.trim().toUpperCase().replace(/\s+/g, '');
    const numericValue = Number(promoValue);
    const minSub = Number(promoMinSubtotal) || 0;
    if (!cleanCode || !Number.isFinite(numericValue) || numericValue <= 0) {
      setFeedback({
        type: 'error',
        text:
          language === 'en'
            ? 'Enter a valid promo code and positive discount value.'
            : 'ትክክለኛ የቅናሽ ኮድ እና ዋጋ ያስገቡ።',
      });
      return;
    }
    const nextPromo: PromoCode = {
      code: cleanCode,
      type: promoType,
      value: numericValue,
      minSubtotal: minSub > 0 ? minSub : undefined,
      label:
        promoLabel.trim() ||
        (promoType === 'percent'
          ? `${numericValue}% off${minSub ? ` over ETB ${minSub.toLocaleString('en-US')}` : ''}`
          : `ETB ${numericValue} off${minSub ? ` over ETB ${minSub.toLocaleString('en-US')}` : ''}`),
      labelAm: promoLabel.trim() || `${cleanCode} ቅናሽ`,
      active: true,
    };
    setPromos((prev) => [nextPromo, ...prev.filter((p) => p.code !== cleanCode)]);
    setPromoCodeInput('');
    setPromoLabel('');
    setFeedback({
      type: 'info',
      text:
        language === 'en'
          ? `Promo code "${cleanCode}" saved and active.`
          : `የቅናሽ ኮድ "${cleanCode}" ገብቷል።`,
    });
  };

  const handleCopyOrderSummary = async (order: StoreOrder) => {
    const lines = order.items
      .map((line) => {
        const prod = products.find((p) => p.id === line.productId);
        return `• ${prod?.name ?? line.productId} (${line.size} / ${line.color}) × ${line.quantity}${line.customNote ? ` [${line.customNote}]` : ''}`;
      })
      .join('\n');
    const summary = [
      `BELIKA ORDER ${order.id} (${order.status.toUpperCase()})`,
      `Customer: ${order.customerName} (${order.customerPhone})`,
      `Receiving: ${order.fulfillment === 'pickup' ? 'Shop Pickup (Megenagna · Genet Commercial Center)' : `Delivery: ${order.deliveryAddress ?? ''}`}`,
      order.paymentMethod
        ? `Payment: ${formatPaymentMethodLabel(order.paymentMethod, 'en')}${order.paymentReference ? ` · Ref: ${order.paymentReference}` : ''}`
        : null,
      lines,
      order.promoCode ? `Promo: ${order.promoCode} (-ETB ${order.discountAmount ?? 0})` : null,
      `Total: ETB ${order.total.toLocaleString('en-US')}`,
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      setFeedback({
        type: 'info',
        text:
          language === 'en'
            ? `Copied ${order.id} dispatch summary for WhatsApp / Telegram.`
            : `የ${order.id} ትዕዛዝ ማጠቃለያ ተቀድቷል።`,
      });
    } catch {
      setFeedback({ type: 'error', text: 'Clipboard unavailable in this browser.' });
    }
  };

  const handleAddColorToSize = (productId: string, sizeName: string) => {
    const key = `${productId}::${sizeName}`;
    const input = addColorInputs[key];
    const colorName = input?.color?.trim();
    if (!colorName) {
      setFeedback({
        type: 'error',
        text: language === 'en' ? 'Please enter or select a color name.' : 'እባክዎ የቀለም ስም ያስገቡ ወይም ይምረጡ።',
      });
      return;
    }
    const stockNum = Math.max(0, parseInt(input?.stock || '1', 10) || 0);

    setProducts((prev) =>
      prev.map((prod) => {
        if (prod.id !== productId) return prod;
        const existingVariants = prod.variants || [];
        const existingIndex = existingVariants.findIndex(
          (v) =>
            v.size.trim().toLowerCase() === sizeName.trim().toLowerCase() &&
            v.color.trim().toLowerCase() === colorName.toLowerCase(),
        );

        let nextVariants: ProductVariant[];
        if (existingIndex >= 0) {
          nextVariants = existingVariants.map((v, i) =>
            i === existingIndex ? { ...v, stock: v.stock + stockNum } : v,
          );
        } else {
          const newVariant: ProductVariant = {
            id: `${prod.id}-${sizeName.toLowerCase().replace(/\s+/g, '-')}-${colorName.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`,
            size: sizeName,
            color: colorName,
            stock: stockNum,
          };
          nextVariants = [...existingVariants, newVariant];
        }

        const swatchHex = colorSwatchHex(colorName);
        const swatchExists = prod.colorSwatches?.some(
          (s) => s.name.toLowerCase() === colorName.toLowerCase(),
        );
        const updatedSwatches = swatchExists
          ? prod.colorSwatches
          : [...(prod.colorSwatches || []), { name: colorName, hex: swatchHex }];

        return {
          ...prod,
          variants: nextVariants,
          colorSwatches: updatedSwatches,
        };
      }),
    );

    setAddColorInputs((prev) => ({
      ...prev,
      [key]: { color: '', stock: '1' },
    }));

    setFeedback({
      type: 'info',
      text:
        language === 'en'
          ? `Added color "${colorName}" (${stockNum} in stock) to Size ${sizeName}.`
          : `ቀለም "${colorName}" (${stockNum} በክምችት) ወደ መጠን ${sizeName} ተጨምሯል።`,
    });
  };

  const handleRemoveVariant = (
    productId: string,
    variantId: string,
    sizeName: string,
    colorName: string,
  ) => {
    setProducts((prev) =>
      prev.map((prod) => {
        if (prod.id !== productId) return prod;
        return {
          ...prod,
          variants: (prod.variants || []).filter((v) => v.id !== variantId),
        };
      }),
    );
    setFeedback({
      type: 'info',
      text:
        language === 'en'
          ? `Removed variant Size ${sizeName} - Color ${colorName}.`
          : `መጠን ${sizeName} - ቀለም ${colorName} ተወግዷል።`,
    });
  };

  const handleAddSizeToProduct = (productId: string) => {
    const size = newSizeName.trim();
    if (!size) {
      setFeedback({
        type: 'error',
        text:
          language === 'en'
            ? 'Please enter a size name (e.g. S, M, XL, 38).'
            : 'እባክዎ የመጠን ስም ያስገቡ (ለምሳሌ S, M, XL, 38)።',
      });
      return;
    }
    const color = newSizeColor.trim() || 'Standard';
    const stock = Math.max(0, parseInt(newSizeStock || '1', 10) || 0);

    setProducts((prev) =>
      prev.map((prod) => {
        if (prod.id !== productId) return prod;
        const newVariant: ProductVariant = {
          id: `${prod.id}-${size.toLowerCase().replace(/\s+/g, '-')}-${color.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`,
          size,
          color,
          stock,
        };
        const swatchHex = colorSwatchHex(color);
        const swatchExists = prod.colorSwatches?.some(
          (s) => s.name.toLowerCase() === color.toLowerCase(),
        );
        const updatedSwatches = swatchExists
          ? prod.colorSwatches
          : [...(prod.colorSwatches || []), { name: color, hex: swatchHex }];

        return {
          ...prod,
          variants: [...(prod.variants || []), newVariant],
          colorSwatches: updatedSwatches,
        };
      }),
    );

    setExpandedSizes((prev) => ({
      ...prev,
      [`${productId}::${size}`]: true,
    }));

    setNewSizeName('');
    setNewSizeColor('');
    setNewSizeStock('1');
    setShowAddSizeForProduct(null);

    setFeedback({
      type: 'info',
      text:
        language === 'en'
          ? `Added Size "${size}" with color "${color}" (${stock} in stock).`
          : `መጠን "${size}" ከቀለም "${color}" ጋር (${stock} በክምችት) ተጨምሯል።`,
    });
  };

  const orderStatusBadgeText = (status: OrderStatus) => {
    if (status === 'requested') return t.requested;
    if (status === 'confirmed') return t.confirmed;
    if (status === 'out-for-delivery') return t.outForDelivery;
    if (status === 'completed') return t.completed;
    return t.cancelled;
  };

  const handleCreateOrUpdateStaff = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isOwner) {
      setFeedback({ type: 'error', text: 'Owner session required.' });
      return;
    }
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/admin/staff', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          name: newStaffName,
          identifier: newStaffIdentifier,
          pin: newStaffPin,
          assignedBranch: newStaffBranch,
        }),
      });
      const parsed = await safeReadJsonResponse<{ staff?: AuthUser; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.staff) {
        throw new Error(parsed.data?.error || parsed.errorText || 'Could not save staff account.');
      }
      setNewStaffName('');
      setNewStaffIdentifier('');
      setNewStaffPin('');
      await loadStaffAccounts();
      setFeedback({
        type: 'info',
        text: `Merchant account "${parsed.data.staff.name}" (${parsed.data.staff.assignedBranch}) saved.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save merchant account.',
      });
    }
  };

  const handleToggleStaffActive = async (staff: AuthUser) => {
    if (!isOwner) return;
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch(`/api/admin/staff/${staff.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers,
        body: JSON.stringify({ active: !staff.active }),
      });
      if (res.ok) {
        await loadStaffAccounts();
      }
    } catch {
      // ignore
    }
  };

  const handleDeleteStaff = async (staff: AuthUser) => {
    if (!isOwner) return;
    try {
      const headers: Record<string, string> = {
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch(`/api/admin/staff/${staff.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers,
      });
      if (res.ok) {
        await loadStaffAccounts();
        setFeedback({ type: 'info', text: `Removed staff account ${staff.name}.` });
      }
    } catch {
      // ignore
    }
  };

  const handleCommitBranches = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBranches(true);
    const res = await onSaveBranches(branchDrafts);
    setSavingBranches(false);
    if (res.ok) {
      setFeedback({
        type: 'info',
        text:
          language === 'en'
            ? `Saved updated Belika ${editingBranchTab} address, phones, Telegram & TikTok links.`
            : `የቤሊካ ${editingBranchTab} አድራሻ እና ቻናሎች ተዘምነዋል።`,
      });
    } else {
      setFeedback({ type: 'error', text: res.error || 'Could not save branch settings.' });
    }
  };

  const handleApplySharedSettingsToAllBranches = (scope: 'location' | 'payments' | 'contacts') => {
    const source = branchDrafts[editingBranchTab];
    setBranchDrafts((prev) => {
      const next = { ...prev };
      (['Women', 'Men', 'Kids'] as BranchDepartment[]).forEach((dep) => {
        if (scope === 'location') {
          next[dep] = {
            ...next[dep],
            address: source.address,
            addressAm: source.addressAm,
            landmark: source.landmark,
            landmarkAm: source.landmarkAm,
            hours: source.hours,
            hoursAm: source.hoursAm,
            mapsUrl: source.mapsUrl,
            coords: source.coords,
          };
        } else if (scope === 'payments') {
          next[dep] = {
            ...next[dep],
            telebirrAccount: source.telebirrAccount,
            cbeAccount: source.cbeAccount,
            bankAccounts: {
              ...createDefaultBankAccounts(),
              ...(source.bankAccounts ?? {}),
            },
          };
        } else {
          next[dep] = {
            ...next[dep],
            salesPhone: source.salesPhone,
            supportPhone: source.supportPhone,
          };
        }
      });
      return next;
    });
    setFeedback({
      type: 'info',
      text:
        scope === 'location'
          ? 'Applied location, coordinates & hours from ' + editingBranchTab + ' to all 3 branches. Click Save Changes to publish.'
          : scope === 'payments'
            ? 'Copied Telebirr & all bank accounts from ' + editingBranchTab + ' to all 3 branches. Click Save Changes to publish.'
            : 'Copied sales & support numbers from ' + editingBranchTab + ' to all 3 branches. Click Save Changes to publish.',
    });
  };

  const navItems: Array<{
    id: typeof staffTab;
    label: string;
    count: number | null;
    icon: React.ReactNode;
  }> = [
    {
      id: 'dashboard',
      label: language === 'en' ? 'Dashboard' : 'ዳሽቦርድ',
      count:
        pendingApprovalProducts.length + pendingOrders.length + openSupportMessages.length > 0
          ? pendingApprovalProducts.length + pendingOrders.length + openSupportMessages.length
          : null,
      icon: <LayoutDashboard className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'workspace',
      label: language === 'en' ? 'Workspace Hub' : 'የስራ ማዕከል',
      count: null,
      icon: <Briefcase className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'staff',
      label: language === 'en' ? 'Staff & Depts' : 'ሰራተኞች እና ክፍሎች',
      count: isOwner && staffAccounts.length > 0 ? staffAccounts.length : null,
      icon: <Users className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'inventory',
      label: language === 'en' ? 'Upload & Stock' : `${t.uploadPhotos} እና ${t.stock}`,
      count: scopedProducts.length,
      icon: <Package className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'sales',
      label: language === 'en' ? 'Walk-In Sales' : 'የሱቅ ሽያጭ',
      count: scopedShopSales.length,
      icon: <Store className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'orders',
      label: language === 'en' ? 'Orders & Inbox' : t.orders,
      count: scopedOrders.length,
      icon: <MessageSquare className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'waitlist',
      label: language === 'en' ? 'Waitlist' : 'ተጠባባቂ ዝርዝር',
      count: waitlistPendingCount,
      icon: <Layers className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'categories',
      label: t.categories,
      count: isBranchScoped && scopedBranch
        ? categories.filter((c) => c.department === scopedBranch || c.department === 'All').length
        : categories.length,
      icon: <FolderPlus className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'promos',
      label: language === 'en' ? 'Promos' : 'ቅናሾች',
      count: promos.length,
      icon: <Tag className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'customers',
      label: language === 'en' ? 'Customers' : 'ደንበኞች',
      count: registeredCustomers.length,
      icon: <Users className="h-4 w-4 shrink-0" />,
    },
    ...(isOwner
      ? [
          {
            id: 'admin' as const,
            label: language === 'en' ? 'Owner Admin' : 'አስተዳዳሪ',
            count: pendingApprovalProducts.length > 0 ? pendingApprovalProducts.length : null,
            icon: <Building2 className="h-4 w-4 shrink-0" />,
          },
        ]
      : []),
  ];

  const handleDownloadCsvReport = async (reportType: 'sales' | 'inventory') => {
    setExportingCsvType(reportType);
    try {
      const deptParam =
        !isBranchScoped && stockDeptFilter !== 'All'
          ? `?department=${encodeURIComponent(stockDeptFilter)}`
          : '';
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
        text: language === 'en' ? 'Network error exporting CSV report.' : 'የCSV ሪፖርት ማውረድ አልተቻለም።',
      });
    } finally {
      setExportingCsvType(null);
    }
  };

  const activeNavMeta = navItems.find((n) => n.id === staffTab) ?? navItems[0];

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F8FAFC]">
      <div className="mx-auto flex max-w-[1440px] flex-col lg:flex-row">
        {/* Desktop Sidebar Navigation */}
        <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#E2E8F0] lg:bg-[#FFFFFF]">
          <div className="border-b border-[#E2E8F0] px-5 py-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#4F46E5]">
              Belika Operations Studio
            </p>
            <p className="mt-1 truncate text-sm font-bold text-[#0F172A]">
              {currentUser.name}
            </p>
            <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#64748B]">
              <span className="font-semibold text-[#0F172A]">
                {isOwner ? 'Owner Admin' : 'Branch Staff'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{currentUser.assignedBranch}</span>
            </div>
          </div>

          <nav aria-label="Studio sections" className="flex-1 space-y-1 p-3">
            {navItems.map((tab) => {
              const active = staffTab === tab.id;
              return (
                <button
                  key={`side-${tab.id}`}
                  type="button"
                  onClick={() => setStaffTab(tab.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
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
                          : (tab.id === 'dashboard' || tab.id === 'orders' || tab.id === 'waitlist') && tab.count > 0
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

          <div className="space-y-1.5 border-t border-[#E2E8F0] p-3">
            <button
              type="button"
              onClick={onBackToShop}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#0F172A] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t.backToShop}</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#FFE4E6] bg-[#FFE4E6]/40 px-3 py-2 text-xs font-semibold text-[#9F1239] transition-colors hover:bg-[#FFE4E6] whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{language === 'en' ? 'Sign out' : 'ውጣ'}</span>
            </button>
          </div>
        </aside>

        {/* Main Workspace Canvas */}
        <div className="min-w-0 flex-1">
          {/* Mobile Horizontal Sub-Navigation Pill Strip (Visible on all views for instant module switching) */}
          <div className="border-b border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2 lg:hidden">
            <div className="flex items-center justify-between gap-2 pb-2">
              <button
                type="button"
                onClick={onBackToShop}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-[11px] font-semibold text-[#0F172A]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{t.backToShop}</span>
              </button>
              <span className="truncate text-[11px] font-bold text-[#4F46E5]">
                {currentUser.name} · {currentUser.assignedBranch}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[#FFE4E6] px-2.5 text-[11px] font-semibold text-[#9F1239]"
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

          {/* Desktop / Non-Dashboard Top Utility Bar */}
          {staffTab !== 'dashboard' && staffTab !== 'workspace' && staffTab !== 'staff' && (
          <div className="border-b border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-3.5 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#57534E]">
                  <span>Belika Studio</span>
                  <span className="mx-1.5">/</span>
                  <span className="font-semibold text-[#0B0B0A]">{activeNavMeta.label}</span>
                  {staffTab === 'admin' && isOwner && (
                    <>
                      <span className="mx-1.5">/</span>
                      <span className="font-semibold text-[#9A6B2F]">{editingBranchTab}</span>
                    </>
                  )}
                </p>
                <h1 className="mt-0.5 font-display text-xl font-semibold tracking-tight text-[#0B0B0A] sm:text-2xl">
                  {staffTab === 'admin' ? (language === 'en' ? 'Owner Store Control' : t.staffTitle) : t.staffTitle}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={exportingCsvType !== null}
                  onClick={() => void handleDownloadCsvReport('sales')}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap border border-[#E3DFD8] bg-[#F7F5F0] px-3 py-1.5 text-[11px] font-semibold text-[#0B0B0A] transition-colors hover:border-[#0B0B0A] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>
                    {exportingCsvType === 'sales'
                      ? 'Exporting…'
                      : language === 'en'
                        ? 'Sales CSV'
                        : 'የሽያጭ CSV'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={exportingCsvType !== null}
                  onClick={() => void handleDownloadCsvReport('inventory')}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap border border-[#E3DFD8] bg-[#F7F5F0] px-3 py-1.5 text-[11px] font-semibold text-[#0B0B0A] transition-colors hover:border-[#0B0B0A] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>
                    {exportingCsvType === 'inventory'
                      ? 'Exporting…'
                      : language === 'en'
                        ? 'Stock CSV'
                        : 'የክምችት CSV'}
                  </span>
                </button>

                {staffTab === 'admin' && isOwner && adminSubTab !== 'team' && (
                  <button
                    type="button"
                    disabled={savingBranches}
                    onClick={(e) => void handleCommitBranches(e as unknown as React.FormEvent)}
                    className="hidden lg:inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap bg-[#0B0B0A] px-4 py-1.5 text-xs font-bold uppercase tracking-[0.06em] text-white transition-colors hover:bg-[#C5A059] hover:text-[#0B0B0A] disabled:opacity-60"
                  >
                    <Shield className="h-3.5 w-3.5" />
                    <span>{savingBranches ? 'Saving…' : 'Save Store Settings'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Desktop/Mobile Legacy Tab Navigation removed above when dashboard active; keep mobile spacer */}
          </div>
          )}

          {staffTab === 'dashboard' && (
            <>
              {feedback && (
                <div className="mx-auto max-w-6xl px-4 pt-3 sm:px-6">
                  <div
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                      feedback.type === 'error'
                        ? 'border-[#FFE4E6] bg-[#FFE4E6]/60 text-[#9F1239]'
                        : 'border-[#DCFCE7] bg-[#DCFCE7]/70 text-[#166534]'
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
                  if (options?.approvalFilter) setApprovalFilter(options.approvalFilter);
                  if (typeof options?.lowStockOnly === 'boolean') setLowStockOnly(options.lowStockOnly);
                  if (options?.focusedOrderId) setFocusedOrderId(options.focusedOrderId);
                  if (options?.adminSubTab) setAdminSubTab(options.adminSubTab);
                  if (options?.focusUpload) {
                    window.setTimeout(() => {
                      draftSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 80);
                  }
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
            </>
          )}

          {staffTab === 'workspace' && (
            <>
              {feedback && (
                <div className="mx-auto max-w-6xl px-4 pt-3 sm:px-6">
                  <div
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                      feedback.type === 'error'
                        ? 'border-[#FFE4E6] bg-[#FFE4E6]/60 text-[#9F1239]'
                        : 'border-[#DCFCE7] bg-[#DCFCE7]/70 text-[#166534]'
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
              <WorkspaceHubModule
                language={language}
                currentUser={currentUser}
                authToken={authToken}
                movements={movements}
                onToast={(type, text) => setFeedback({ type, text })}
              />
            </>
          )}

          {staffTab === 'staff' && (
            <>
              {feedback && (
                <div className="mx-auto max-w-6xl px-4 pt-3 sm:px-6">
                  <div
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                      feedback.type === 'error'
                        ? 'border-[#FFE4E6] bg-[#FFE4E6]/60 text-[#9F1239]'
                        : 'border-[#DCFCE7] bg-[#DCFCE7]/70 text-[#166534]'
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
              <StaffDepartmentModule
                language={language}
                currentUser={currentUser}
                authToken={authToken}
                onToast={(type, text) => setFeedback({ type, text })}
                onStaffChanged={() => void loadStaffAccounts()}
              />
            </>
          )}

          <div
            className={
              staffTab === 'dashboard' || staffTab === 'workspace' || staffTab === 'staff'
                ? 'hidden'
                : 'p-3.5 sm:p-6'
            }
          >
            {/* Compact KPI Strip (Single-Elevation, Tabular Numerals) */}
            <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="border border-[#E3DFD8] bg-white px-4 py-3.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#57534E]">
                  {language === 'en' ? 'Active Sales' : 'አጠቃላይ ሽያጭ'}
                </p>
                <p className="mt-1 font-mono text-base font-bold text-[#0B0B0A] tabular-nums sm:text-lg">
                  ETB {kpis.activeOrdersRevenue.toLocaleString('en-US')}
                </p>
              </div>
              <div className="border border-[#E3DFD8] bg-white px-4 py-3.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#57534E]">
                  {language === 'en' ? 'Open Orders' : 'በሂደት ላይ'}
                </p>
                <p
                  className={`mt-1 font-mono text-base font-bold tabular-nums sm:text-lg ${
                    kpis.pendingOrdersCount > 0 ? 'text-[#9E3B2B]' : 'text-[#0B0B0A]'
                  }`}
                >
                  {kpis.pendingOrdersCount}
                </p>
              </div>
              <div className="border border-[#E3DFD8] bg-white px-4 py-3.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#57534E]">
                  {language === 'en' ? 'Low Stock Variants' : 'አነስተኛ ክምችት'}
                </p>
                <p
                  className={`mt-1 font-mono text-base font-bold tabular-nums sm:text-lg ${
                    kpis.lowStockVariants > 0 ? 'text-[#D97706]' : 'text-[#2E5A44]'
                  }`}
                >
                  {kpis.lowStockVariants}
                </p>
              </div>
              <div className="border border-[#E3DFD8] bg-white px-4 py-3.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#57534E]">
                  {language === 'en' ? 'Published Items' : 'የታተሙ'}
                </p>
                <p className="mt-1 font-mono text-base font-bold text-[#0B0B0A] tabular-nums sm:text-lg">
                  {kpis.publishedCount}
                </p>
              </div>
            </div>

            {/* Merchant Studio Clickable Live Store Alerts Bar */}
            {(unreadStaffNotifications.length > 0 ||
              openSupportMessages.length > 0 ||
              pendingOrders.length > 0 ||
              (isOwner && pendingApprovalProducts.length > 0)) && (
              <div className="mb-4 border border-[#0B0B0A] bg-[#0B0B0A] p-3.5 text-white">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Bell className="h-4 w-4 shrink-0 text-[#C5A059]" />
                    <span className="text-xs font-bold uppercase tracking-[0.08em] text-white">
                      {language === 'en' ? 'Live Store Alerts' : 'የመደብር ማሳወቂያዎች'}
                    </span>
                    {unreadStaffNotifications.length > 0 && (
                      <span className="bg-[#9E3B2B] px-2 py-0.5 text-[10px] font-bold tabular-nums text-white">
                        {unreadStaffNotifications.length} {language === 'en' ? 'Unread' : 'አዲስ'}
                      </span>
                    )}
                    {isOwner && pendingApprovalProducts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setStaffTab('inventory');
                          setApprovalFilter('pending_approval');
                        }}
                        className="bg-[#C5A059] px-2 py-0.5 text-[10px] font-bold text-[#0B0B0A] hover:opacity-90"
                      >
                        {pendingApprovalProducts.length}{' '}
                        {language === 'en' ? 'Pending Approval' : 'ማረጋገጫ የሚጠብቅ'}
                      </button>
                    )}
                    {openSupportMessages.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setStaffTab('orders');
                          setOrdersSubTab('messages');
                        }}
                        className="border border-white/25 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-white/20"
                      >
                        {openSupportMessages.length}{' '}
                        {language === 'en' ? 'Customer Inquiries' : 'የደንበኛ ጥያቄዎች'}
                      </button>
                    )}
                    {pendingOrders.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setStaffTab('orders');
                          setOrdersSubTab('orders');
                        }}
                        className="border border-white/25 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-white/20"
                      >
                        {pendingOrders.length}{' '}
                        {language === 'en' ? 'Pending Orders' : 'አዳዲስ ትዕዛዞች'}
                      </button>
                    )}
                  </div>
                  {unreadStaffNotifications.length > 0 && onMarkNotificationsRead && (
                    <button
                      type="button"
                      onClick={() => onMarkNotificationsRead()}
                      className="text-[11px] font-semibold text-[#C5A059] underline hover:text-white"
                    >
                      {language === 'en' ? 'Mark all read' : 'ሁሉንም አንብብ'}
                    </button>
                  )}
                </div>

                {unreadStaffNotifications.length > 0 && (
                  <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                    {unreadStaffNotifications.slice(0, 4).map((alert) => {
                      const linkedProd = alert.productId
                        ? products.find((p) => p.id === alert.productId)
                        : undefined;
                      const thumb = alert.itemSummary?.thumbnail || linkedProd?.images?.[0];
                      const itemTitle =
                        alert.itemSummary?.productName ||
                        linkedProd?.name ||
                        (language === 'en' ? alert.title : alert.titleAm);
                      const variantText = alert.itemSummary
                        ? [
                            alert.itemSummary.color,
                            alert.itemSummary.size ? `Size ${alert.itemSummary.size}` : '',
                            alert.itemSummary.quantity ? `×${alert.itemSummary.quantity}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        : '';

                      return (
                        <button
                          key={alert.id}
                          type="button"
                          onClick={() => {
                            onMarkNotificationsRead?.(alert.id);
                            if (alert.kind === 'support') {
                              setStaffTab('orders');
                              setOrdersSubTab('messages');
                              if (alert.orderId) setFocusedOrderId(alert.orderId);
                            } else if (alert.kind === 'approval') {
                              setStaffTab('inventory');
                              setApprovalFilter('pending_approval');
                              if (alert.productId) {
                                setExpandedProducts((prev) => ({
                                  ...prev,
                                  [alert.productId!]: true,
                                }));
                              }
                            } else if (alert.kind === 'sale') {
                              setStaffTab('sales');
                            } else if (alert.kind === 'stock') {
                              setStaffTab('inventory');
                              setLowStockOnly(true);
                              if (alert.productId) {
                                setExpandedProducts((prev) => ({
                                  ...prev,
                                  [alert.productId!]: true,
                                }));
                              }
                            } else if (alert.orderId) {
                              setStaffTab('orders');
                              setOrdersSubTab('orders');
                              setFocusedOrderId(alert.orderId);
                              window.setTimeout(() => {
                                document
                                  .getElementById(`staff-order-${alert.orderId}`)
                                  ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              }, 80);
                            } else {
                              setStaffTab('orders');
                              setOrdersSubTab('orders');
                            }
                          }}
                          className="flex items-center gap-2.5 border border-white/15 bg-white/5 p-2 text-left transition hover:border-[#C5A059] hover:bg-white/10"
                        >
                          <div className="h-11 w-11 shrink-0 overflow-hidden border border-white/20 bg-white">
                            {thumb ? (
                              <img
                                src={thumb}
                                alt={itemTitle}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center bg-[#1D1D1B] text-[9px] font-bold text-[#C5A059]">
                                BELIKA
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="truncate text-[11px] font-bold text-white">
                                {language === 'en' ? alert.title : alert.titleAm}
                              </span>
                              {alert.department && alert.department !== 'All' && (
                                <span className="shrink-0 bg-[#C5A059] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#0B0B0A]">
                                  {alert.department}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-[#E3DFD8]">
                              {itemTitle}
                              {variantText ? ` · ${variantText}` : ''}
                            </p>
                            <p className="mt-0.5 truncate text-[10px] text-[#B5B5B0]">
                              {alert.orderId ? `#${alert.orderId} · ` : ''}
                              {alert.itemSummary?.price
                                ? `ETB ${alert.itemSummary.price.toLocaleString('en-US')} · `
                                : ''}
                              {language === 'en' ? 'Tap to open →' : 'ለመክፈት ይንኩ →'}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {feedback && (
              <div
                className={`mb-4 flex items-center justify-between gap-3 border px-3.5 py-2.5 text-xs ${
                  feedback.type === 'error'
                    ? 'border-[#DC2626]/35 bg-[#FDF2F2] text-[#DC2626]'
                    : 'border-[#16A34A]/35 bg-[#EBF5EE] text-[#15803D]'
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
            )}

      {/* ORDERS & DISPATCH TAB */}
      {staffTab === 'orders' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E6E2] pb-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOrdersSubTab('orders')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.05em] transition ${
                  ordersSubTab === 'orders'
                    ? 'bg-[#111111] text-white'
                    : 'border border-[#E6E6E2] bg-white text-[#555555] hover:text-[#111111]'
                }`}
              >
                <Package className="h-3.5 w-3.5" />
                <span>{language === 'en' ? 'Orders & Dispatch' : 'ትዕዛዞች'}</span>
                  <span
                  className={`ml-1 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                    ordersSubTab === 'orders' ? 'bg-white/20 text-white' : 'bg-[#F7F7F5] text-[#555555]'
                  }`}
                >
                  {scopedOrders.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setOrdersSubTab('messages')}
                className={`relative inline-flex min-h-[36px] items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.05em] transition ${
                  ordersSubTab === 'messages'
                    ? 'bg-[#111111] text-white'
                    : 'border border-[#E6E6E2] bg-white text-[#555555] hover:text-[#111111]'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>{language === 'en' ? 'Customer Messages' : 'የደንበኛ መልእክቶች'}</span>
                <span
                  className={`ml-1 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                    ordersSubTab === 'messages' ? 'bg-white/20 text-white' : 'bg-[#F7F7F5] text-[#555555]'
                  }`}
                >
                  {scopedSupportMessages.length}
                </span>
                {openSupportMessages.length > 0 && (
                  <span className="ml-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C83228] px-1 text-[9px] font-bold text-white">
                    {openSupportMessages.length}
                  </span>
                )}
              </button>
            </div>
          </div>
          {ordersSubTab === 'orders' && (
            scopedOrders.length === 0 ? (
              <div className="border border-[#E6E6E2] bg-white p-10 text-center text-xs text-[#767676]">
                {t.noOrders}
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
              {scopedOrders.map((order) => (
                <div
                  key={order.id}
                  id={`staff-order-${order.id}`}
                  className={`border bg-white p-4 transition ${
                    focusedOrderId === order.id
                      ? 'border-[#C5A059] ring-2 ring-[#C5A059]/35'
                      : 'border-[#E6E6E2]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 border-b border-[#E6E6E2] pb-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#111111] tabular-nums">
                        <span>{order.id}</span>
                        <span aria-hidden="true">·</span>
                        <span className="uppercase tracking-[0.04em] text-[#C83228]">
                          {orderStatusBadgeText(order.status)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-[#111111]">
                        {order.customerName} · <span className="tabular-nums">{order.customerPhone}</span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#767676]">
                        {order.fulfillment === 'pickup' ? t.pickup : t.delivery} ·{' '}
                        {new Date(order.createdAt).toLocaleString()}
                      </p>
                      {order.paymentMethod && (
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-[#111111]">
                          <span>
                            {language === 'en' ? 'Payment:' : 'ክፍያ:'}{' '}
                            {formatPaymentMethodLabel(order.paymentMethod, language)}
                            {order.paymentReference ? ` · Ref: ${order.paymentReference}` : ''}
                          </span>
                          {order.paymentMethod !== 'cod' && (
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                order.paymentStatus === 'merchant_verified' ||
                                order.paymentStatus === 'gateway_verified'
                                  ? 'bg-[#EBF5EE] text-[#1F5E3B]'
                                  : order.paymentStatus === 'rejected'
                                    ? 'bg-[#FDF2F2] text-[#C83228]'
                                    : 'bg-[#FAF6EC] text-[#8B6418]'
                              }`}
                            >
                              {order.paymentStatus === 'merchant_verified' ||
                              order.paymentStatus === 'gateway_verified'
                                ? language === 'en'
                                  ? 'Payment Verified'
                                  : 'ክፍያ ተረጋግጧል'
                                : order.paymentStatus === 'rejected'
                                  ? language === 'en'
                                    ? 'Payment Rejected'
                                    : 'ክፍያ ተቀባይነት አጣ'
                                  : language === 'en'
                                    ? 'Pending Verification'
                                    : 'ማረጋገጫ ይጠብቃል'}
                            </span>
                          )}
                        </div>
                      )}
                      {order.paymentProofImage && (
                        <a
                          href={order.paymentProofImage}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1.5 inline-flex items-center gap-2 border border-[#DCDCD7] bg-[#F7F7F5] px-2 py-1 text-[11px] font-semibold text-[#111111] hover:border-[#111111]"
                        >
                          <img
                            src={order.paymentProofImage}
                            alt="Payment receipt"
                            className="h-6 w-6 object-cover"
                          />
                          <span>{language === 'en' ? 'View Payment Receipt' : 'የክፍያ ደረሰኝ እይ'}</span>
                        </a>
                      )}
                      {order.promoCode && (
                        <p className="mt-0.5 text-xs font-semibold text-[#1F5E3B]">
                          Promo {order.promoCode}: −ETB {(order.discountAmount ?? 0).toLocaleString('en-US')}
                        </p>
                      )}
                      {order.fulfillment === 'delivery' && (order.deliveryAddress || order.deliveryCity || order.deliverySubcity) && (
                        <div className="mt-1.5 space-y-1 text-xs text-[#333333]">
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
                              className="inline-flex items-center gap-1 font-semibold text-[#C83228] underline"
                            >
                              <MapPin className="h-3 w-3" />
                              <span>
                                {language === 'en' ? 'Open GPS pin in Google Maps' : 'በGoogle Maps ክፈት'}
                                {order.deliveryDistanceKm ? ` (${order.deliveryDistanceKm} km)` : ''}
                              </span>
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="shrink-0 text-right text-sm font-bold text-[#111111] tabular-nums">
                      ETB {order.total.toLocaleString('en-US')}
                      {order.estimatedDeliveryFee ? (
                        <p className="text-[10px] font-normal text-[#767676]">
                          incl. ETB {order.estimatedDeliveryFee} courier
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-3.5 space-y-2">
                    <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#767676]">
                      {language === 'en' ? 'Ordered Items & Variants' : 'የታዘዙ ዕቃዎች'} ({order.items.length})
                    </p>
                    <div className="space-y-2">
                      {order.items.map((line) => {
                        const product = products.find((item) => item.id === line.productId);
                        const thumb = product?.images?.[0];
                        const unitPrice = ('price' in line && typeof (line as { price?: unknown }).price === 'number')
                          ? ((line as { price: number }).price)
                          : (product?.price ?? 0);
                        const lineTotal = unitPrice * line.quantity;
                        return (
                          <div
                            key={`${order.id}-${line.id}`}
                            className="flex items-center gap-3 border border-[#E6E6E2] bg-[#FAF9F5] p-2.5 transition hover:border-[#111111]/30"
                          >
                            {/* Product Thumbnail */}
                            <div className="relative h-14 w-14 shrink-0 overflow-hidden border border-[#DCDCD7] bg-white">
                              {thumb ? (
                                <img
                                  src={thumb}
                                  alt={product?.name ?? 'Item'}
                                  className="h-full w-full object-cover"
                                  loading="lazy"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center bg-[#F0EFEB] text-[10px] font-bold text-[#767676]">
                                  BELIKA
                                </div>
                              )}
                            </div>

                            {/* Details */}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-bold text-[#111111] line-clamp-1">
                                  {product
                                    ? language === 'en'
                                      ? product.name
                                      : product.nameAm || product.name
                                    : line.productId}
                                </span>
                                {product?.department && (
                                  <span className="bg-[#111111] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                                    {product.department}
                                  </span>
                                )}
                              </div>

                              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#555555]">
                                <span className="inline-flex items-center gap-1 border border-[#DCDCD7] bg-white px-2 py-0.5 font-medium text-[#111111]">
                                  <span
                                    className="h-2 w-2 rounded-full border border-black/20"
                                    style={{ backgroundColor: colorSwatchHex(line.color) }}
                                  />
                                  <span>{line.color}</span>
                                  <span className="text-[#888888]">·</span>
                                  <span className="font-bold">Size {line.size}</span>
                                </span>

                                <span className="font-bold text-[#111111] tabular-nums">
                                  Qty: {line.quantity}
                                </span>

                                {unitPrice > 0 && (
                                  <span className="font-mono text-xs font-bold text-[#111111] tabular-nums">
                                    ETB {lineTotal.toLocaleString('en-US')}
                                  </span>
                                )}
                              </div>

                              {line.customNote && (
                                <p className="mt-1 text-[11px] font-medium text-[#C83228]">
                                  Note: {line.customNote}
                                </p>
                              )}
                            </div>

                            {/* Quick Edit / Inspect Product */}
                            {product && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingProduct({ ...product });
                                  setStaffTab('inventory');
                                }}
                                title="Inspect or edit this product in inventory"
                                className="inline-flex min-h-[30px] shrink-0 items-center gap-1 border border-[#DCDCD7] bg-white px-2 py-1 text-[10px] font-semibold text-[#111111] hover:border-[#111111] hover:bg-[#F0EFEB]"
                              >
                                <Pencil className="h-3 w-3" />
                                <span className="hidden sm:inline">Inspect</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {order.deliveryRiderName && (
                    <div className="mt-3 flex items-center gap-1.5 border border-[#16A34A]/30 bg-[#EBF5EE] px-3 py-1.5 text-xs text-[#16A34A]">
                      <Truck className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Assigned Delivery Rider: <strong className="text-[#111111]">{order.deliveryRiderName}</strong> ({order.deliveryRiderPhone || '0916084404'})
                      </span>
                    </div>
                  )}

                  {order.status === 'confirmed' && (
                    <div className="mt-3 grid grid-cols-1 gap-2 border border-[#E6E6E2] bg-[#F7F7F5] p-2.5 sm:grid-cols-2">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-[#555555]">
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
                                phone: prev[order.id]?.phone ?? order.deliveryRiderPhone ?? '0916084404',
                              },
                            }));
                          }}
                          className="mt-1 w-full border border-[#DCDCD7] bg-white px-2.5 py-1 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-[#555555]">
                          Rider Phone Number
                        </label>
                        <input
                          type="text"
                          placeholder="0911223344"
                          value={dispatchRiders[order.id]?.phone ?? order.deliveryRiderPhone ?? '0916084404'}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDispatchRiders((prev) => ({
                              ...prev,
                              [order.id]: {
                                name: prev[order.id]?.name ?? order.deliveryRiderName ?? 'Store Delivery Rider',
                                phone: val,
                              },
                            }));
                          }}
                          className="mt-1 w-full border border-[#DCDCD7] bg-white px-2.5 py-1 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2 border-t border-[#F1F1EE] pt-3">
                    {onVerifyOrderPayment &&
                      order.paymentMethod &&
                      order.paymentMethod !== 'cod' &&
                      order.status !== 'cancelled' &&
                      order.paymentStatus !== 'merchant_verified' &&
                      order.paymentStatus !== 'gateway_verified' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              void onVerifyOrderPayment(order.id, 'verified').then((res) => {
                                setFeedback({
                                  type: res.ok ? 'info' : 'error',
                                  text:
                                    res.message ||
                                    (res.ok
                                      ? `Payment confirmed for ${order.id}.`
                                      : 'Could not confirm payment.'),
                                });
                              });
                            }}
                            className="min-h-[36px] bg-[#1F5E3B] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#174A2E]"
                          >
                            {language === 'en' ? 'Confirm Payment' : 'ክፍያ አረጋግጥ'}
                          </button>
                          {order.paymentStatus !== 'rejected' && (
                            <button
                              type="button"
                              onClick={() => {
                                void onVerifyOrderPayment(order.id, 'rejected').then((res) => {
                                  setFeedback({
                                    type: res.ok ? 'info' : 'error',
                                    text:
                                      res.message ||
                                      (res.ok
                                        ? `Payment marked rejected for ${order.id}.`
                                        : 'Could not reject payment.'),
                                  });
                                });
                              }}
                              className="min-h-[36px] border border-[#C83228]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#C83228] transition-colors hover:bg-[#FDF2F2]"
                            >
                              {language === 'en' ? 'Reject Payment' : 'ክፍያ ውድቅ አድርግ'}
                            </button>
                          )}
                        </>
                      )}
                    {order.status === 'requested' && (
                      <button
                        type="button"
                        onClick={() => {
                          void Promise.resolve(onUpdateOrderStatus(order.id, 'confirmed')).then((res) => {
                            if (!res.ok && res.message) {
                              setFeedback({ type: 'error', text: res.message });
                            }
                          });
                        }}
                        className="min-h-[36px] bg-[#111111] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#2B2B2B]"
                      >
                        {t.confirmOrder}
                      </button>
                    )}
                    {order.status === 'confirmed' && (
                      <button
                        type="button"
                        onClick={() => {
                          const rider = dispatchRiders[order.id] || {
                            name: order.deliveryRiderName || 'Store Delivery Rider',
                            phone: order.deliveryRiderPhone || '0916084404',
                          };
                          void Promise.resolve(
                            onUpdateOrderStatus(order.id, 'out-for-delivery', {
                              riderName: rider.name.trim() || 'Store Delivery Rider',
                              riderPhone: rider.phone.trim() || '0916084404',
                            }),
                          ).then((res) => {
                            if (!res.ok && res.message) {
                              setFeedback({ type: 'error', text: res.message });
                            }
                          });
                        }}
                        className="min-h-[36px] bg-[#C83228] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#A6251D]"
                      >
                        {t.dispatchOrder}
                      </button>
                    )}
                    {(order.status === 'confirmed' || order.status === 'out-for-delivery') && (
                      <button
                        type="button"
                        onClick={() => {
                          void Promise.resolve(onUpdateOrderStatus(order.id, 'completed')).then((res) => {
                            if (!res.ok && res.message) {
                              setFeedback({ type: 'error', text: res.message });
                            }
                          });
                        }}
                        className="min-h-[36px] bg-[#111111] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#2B2B2B]"
                      >
                        {t.completeOrder}
                      </button>
                    )}
                    {(order.status === 'requested' || order.status === 'confirmed') && (
                      <button
                        type="button"
                        onClick={() => {
                          void Promise.resolve(onUpdateOrderStatus(order.id, 'cancelled')).then((res) => {
                            if (!res.ok && res.message) {
                              setFeedback({ type: 'error', text: res.message });
                            }
                          });
                        }}
                        className="min-h-[36px] border border-[#C83228]/35 bg-[#FDF2F2] px-3.5 py-1.5 text-xs font-semibold text-[#C83228] transition-colors hover:bg-[#FCE8E8]"
                      >
                        {t.cancelOrder}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyOrderSummary(order)}
                      className="ml-auto inline-flex min-h-[36px] items-center gap-1.5 border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#111111]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>{language === 'en' ? 'Copy Summary' : 'ቅዳ'}</span>
                    </button>
                  </div>
                </div>
              ))}
              </div>
            )
          )}

          {/* Customer Support Messages Inbox (prominently when 'messages' subtab is active, or below orders if messages exist) */}
          {(ordersSubTab === 'messages' || (ordersSubTab === 'orders' && scopedSupportMessages.length > 0)) && (
            <div className={`border-t border-[#E6E6E2] ${ordersSubTab === 'messages' ? 'pt-2' : 'mt-6 pt-5'}`}>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-[#C83228]" />
                  <h2 className="text-sm font-bold uppercase tracking-[0.08em] text-[#111111]">
                    {language === 'en' ? 'Customer Support & Tracking Inquiries' : 'የደንበኞች ድጋፍና ክትትል መልዕክቶች'} ({scopedSupportMessages.length})
                  </h2>
                </div>
                {openSupportMessages.length > 0 && (
                  <span className="bg-[#C83228] px-2 py-0.5 text-[10px] font-bold text-white">
                    {openSupportMessages.length} {language === 'en' ? 'Unresolved' : 'ያልተመለሱ'}
                  </span>
                )}
              </div>
            {scopedSupportMessages.length === 0 ? (
              <div className="border border-[#E6E6E2] bg-white p-6 text-center text-xs text-[#767676]">
                {language === 'en' ? 'No customer support inquiries yet.' : 'ገና የደንበኛ መልዕክት የለም።'}
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {scopedSupportMessages.map((msg) => (
                  <div key={msg.id} className="space-y-2 border border-[#E6E6E2] bg-white p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#111111]">
                          {msg.customerName} · <span className="text-[#C83228]">{msg.contact}</span>
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#767676]">
                          <span>{msg.topic}</span>
                          {msg.orderId && (
                            <button
                              type="button"
                              onClick={() => {
                                setOrdersSubTab('orders');
                                setFocusedOrderId(msg.orderId!);
                                window.setTimeout(() => {
                                  document
                                    .getElementById(`staff-order-${msg.orderId}`)
                                    ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                }, 80);
                              }}
                              className="bg-[#F7F5F0] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0B0B0A] underline hover:bg-[#C5A059]/25"
                            >
                              Order #{msg.orderId}
                            </button>
                          )}
                          <span>· {new Date(msg.createdAt).toLocaleString()}</span>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                          msg.status === 'resolved' ? 'bg-[#EBF5EE] text-[#1F5E3B]' : 'bg-[#FDF2F2] text-[#C83228]'
                        }`}
                      >
                        {msg.status}
                      </span>
                    </div>
                    <p className="border border-[#E6E6E2] bg-[#F7F7F5] p-2.5 text-xs text-[#111111]">{msg.message}</p>
                    {msg.reply && (
                      <p className="border border-[#1F5E3B]/25 bg-[#EBF5EE] p-2.5 text-xs text-[#1F5E3B]">
                        <strong>Staff Reply:</strong> {msg.reply}
                      </p>
                    )}
                    <div className="flex gap-2">
                      <input
                        value={supportReplies[msg.id] ?? msg.reply ?? ''}
                        onChange={(e) =>
                          setSupportReplies((prev) => ({ ...prev, [msg.id]: e.target.value }))
                        }
                        placeholder={language === 'en' ? 'Write reply for customer…' : 'ምላሽ ይጻፉ…'}
                        className="min-w-0 flex-1 border border-[#DCDCD7] bg-[#F7F7F5] px-2.5 py-1.5 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await onReplySupport(
                            msg.id,
                            supportReplies[msg.id] ?? msg.reply ?? 'Approved & checked by Belika team.',
                            'resolved',
                          );
                          if (res.ok) {
                            setFeedback({ type: 'info', text: 'Support reply saved & marked resolved.' });
                          }
                        }}
                        className="shrink-0 bg-[#111111] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2B2B2B]"
                      >
                        {language === 'en' ? 'Reply & Resolve' : 'መልስ ላክ'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          )}
        </section>
      )}

      {/* RESTOCK WAITLIST TAB */}
      {staffTab === 'waitlist' && (
        <WaitlistManager
          mode="staff"
          language={language}
          products={products}
          onAdjustStock={onAdjustStock}
          onToast={(text) => setFeedback({ type: 'info', text })}
        />
      )}

      {/* CATEGORIES TAB — Strictly separated & filtered by selected branch */}
      {staffTab === 'categories' && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border border-[#E6E6E2] bg-white p-4">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-[0.08em] text-[#111111]">
                {language === 'en' ? 'Branch Category Explorer' : 'የክፍል ምድቦች'}
              </h2>
              <p className="mt-0.5 text-xs text-[#767676]">
                {language === 'en'
                  ? 'Select a shop branch to view and edit only that branch’s categories.'
                  : 'የአንድ ክፍል ምድቦችን ብቻ ለማየት ክፍሉን ይምረጡ።'}
              </p>
            </div>
            <div className="flex gap-1 border border-[#DCDCD7] bg-[#F7F7F5] p-0.5">
              {(isBranchScoped && scopedBranch ? [scopedBranch] : (['Women', 'Men', 'Kids'] as const)).map((dep) => (
                <button
                  key={`cat-branch-${dep}`}
                  type="button"
                  onClick={() => {
                    setCatViewDept(dep);
                    setCatDepartment(dep);
                  }}
                  className={`min-h-[34px] px-3.5 text-xs font-bold transition-colors ${
                    catViewDept === dep
                      ? 'bg-[#111111] text-white'
                      : 'text-[#555555] hover:text-[#111111]'
                  }`}
                >
                  {departmentLabel(dep)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleAddCategory}
              className="h-fit border border-[#E6E6E2] bg-white p-4 sm:p-5 lg:col-span-5"
            >
              <div className="flex items-center gap-2">
                <FolderPlus className="h-4 w-4 text-[#C83228]" />
                <h3 className="text-sm font-bold uppercase tracking-[0.06em] text-[#111111]">
                  {language === 'en' ? `Add Category to ${departmentLabel(catDepartment)}` : `ወደ ${departmentLabel(catDepartment)} ምድብ ጨምር`}
                </h3>
              </div>

              <div className="mt-3.5 space-y-3">
                <input
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder={language === 'en' ? 'Category name (e.g. Evening Kemis)' : 'የምድብ ስም'}
                  className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                />
                <input
                  value={catNameAm}
                  onChange={(e) => setCatNameAm(e.target.value)}
                  placeholder={language === 'en' ? 'Amharic name (optional)' : 'የአማርኛ ስም'}
                  className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                />
                <div>
                  <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.05em] text-[#555555]">
                    {t.department}
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['Women', 'Men', 'Kids'] as const).map((choice) => {
                      const lockedOut = Boolean(isBranchScoped && scopedBranch && choice !== scopedBranch);
                      return (
                        <button
                          key={choice}
                          type="button"
                          disabled={lockedOut}
                          onClick={() => {
                            setCatDepartment(choice);
                            setCatViewDept(choice);
                          }}
                          className={`min-h-[36px] border px-2 py-1.5 text-xs font-semibold ${
                            catDepartment === choice
                              ? 'border-[#111111] bg-[#111111] text-white'
                              : lockedOut
                                ? 'cursor-not-allowed border-[#E6E6E2] bg-[#F7F7F5] text-[#A0A09C]'
                                : 'border-[#DCDCD7] bg-white text-[#111111]'
                          }`}
                        >
                          {departmentLabel(choice)}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <input
                  value={catSubcategories}
                  onChange={(e) => setCatSubcategories(e.target.value)}
                  placeholder={
                    language === 'en'
                      ? 'Subcategories (comma separated)'
                      : 'ንዑስ ምድቦች (በኮማ ይለዩ)'
                  }
                  className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                />
                <div className="flex items-center gap-3">
                  <label className="text-xs font-semibold text-[#555555]">
                    {language === 'en' ? 'Accent color' : 'መለያ ቀለም'}
                  </label>
                  <input
                    type="color"
                    value={catAccent}
                    onChange={(e) => setCatAccent(e.target.value)}
                    className="h-8 w-11 cursor-pointer border border-[#DCDCD7] bg-white p-0.5"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[42px] w-full bg-[#111111] px-4 py-2 text-xs font-bold uppercase tracking-[0.06em] text-white transition-colors hover:bg-[#2B2B2B]"
                >
                  {language === 'en' ? 'Add Category' : 'ምድብ ጨምር'}
                </button>
              </div>
            </form>

            <div className="space-y-3 lg:col-span-7">
              <h3 className="text-sm font-bold uppercase tracking-[0.08em] text-[#111111]">
                {departmentLabel(catViewDept)} · {strictDepartmentCategories.length}{' '}
                {language === 'en' ? 'Categories' : 'ምድቦች'}
              </h3>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {strictDepartmentCategories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex flex-col justify-between border border-[#E6E6E2] bg-white p-3.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-3 w-3 shrink-0 rounded-full border border-black/15"
                            style={{ backgroundColor: cat.accentColor }}
                          />
                          <h4 className="text-sm font-bold text-[#111111]">
                            {language === 'en' ? cat.name : cat.nameAm}
                          </h4>
                        </div>
                        <span className="bg-[#F7F7F5] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.05em] text-[#767676]">
                          {cat.department}
                        </span>
                      </div>
                      {cat.subcategories.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {cat.subcategories.map((sub) => (
                            <span
                              key={sub}
                              className="border border-[#E6E6E2] bg-[#F7F7F5] px-2 py-0.5 text-[11px] font-medium text-[#555555]"
                            >
                              {sub}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    {cat.isCustom && (
                      <button
                        type="button"
                        onClick={() => {
                          if (onDeleteCategory) {
                            onDeleteCategory(cat.id);
                          } else {
                            setCategories((prev) => prev.filter((item) => item.id !== cat.id));
                          }
                        }}
                        className="mt-3 inline-flex items-center gap-1 self-start text-xs font-semibold text-[#C83228] hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t.remove}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* WALK-IN STORE SALES POS & REPORT TAB */}
      {staffTab === 'sales' && (() => {
        const saleCandidateProducts = scopedProducts.filter((p) =>
          (p.variants ?? []).some((v) => v.stock > 0),
        );
        const activeSaleProduct =
          saleCandidateProducts.find((p) => p.id === saleProductId) ??
          saleCandidateProducts[0] ??
          null;
        const inStockVariants = (activeSaleProduct?.variants ?? []).filter((v) => v.stock > 0);
        const activeSaleVariant =
          inStockVariants.find((v) => v.id === saleVariantId) ?? inStockVariants[0] ?? null;
        const qtyInt = Math.max(1, Number.parseInt(saleQty || '1', 10) || 1);
        const previewTotal = (activeSaleProduct?.price ?? 0) * qtyInt;

        const filteredSalesReport = scopedShopSales.filter((s) =>
          isBranchScoped && scopedBranch
            ? s.department === scopedBranch
            : saleDeptReportFilter === 'All' || s.department === saleDeptReportFilter,
        );
        const totalWalkInRevenue = filteredSalesReport.reduce((sum, s) => sum + s.totalAmount, 0);
        const totalWalkInUnits = filteredSalesReport.reduce((sum, s) => sum + s.quantity, 0);

        const deptBreakdown = (['Women', 'Men', 'Kids'] as const).map((dept) => {
          const rows = scopedShopSales.filter((s) => s.department === dept);
          return {
            dept,
            revenue: rows.reduce((sum, s) => sum + s.totalAmount, 0),
            units: rows.reduce((sum, s) => sum + s.quantity, 0),
            count: rows.length,
          };
        });

        const handleSubmitWalkInSale = async (e: React.FormEvent) => {
          e.preventDefault();
          if (!activeSaleProduct || !activeSaleVariant || !onRecordShopSale) {
            setFeedback({
              type: 'error',
              text: language === 'en' ? 'Select an in-stock item and variant.' : 'በክምችት ያለ እቃ ይምረጡ።',
            });
            return;
          }
          if (qtyInt > activeSaleVariant.stock) {
            setFeedback({
              type: 'error',
              text: `Only ${activeSaleVariant.stock} left in stock for ${activeSaleVariant.color} / ${activeSaleVariant.size}.`,
            });
            return;
          }
          setSaleSubmitting(true);
          try {
            const res = await onRecordShopSale({
              productId: activeSaleProduct.id,
              variantId: activeSaleVariant.id,
              quantity: qtyInt,
              paymentMethod: salePaymentMethod,
              note: saleNote.trim() || undefined,
            });
            if (!res.ok) {
              setFeedback({ type: 'error', text: res.message || 'Could not record sale.' });
              return;
            }
            setSaleQty('1');
            setSaleNote('');
            setFeedback({
              type: 'info',
              text: res.message || 'Walk-in shop sale recorded and stock updated.',
            });
          } finally {
            setSaleSubmitting(false);
          }
        };

        return (
          <section className="grid gap-6 lg:grid-cols-12">
            {/* Left: Walk-In Sale POS Recorder */}
            <form
              onSubmit={handleSubmitWalkInSale}
              className="h-fit space-y-3.5 border border-[#E3DFD8] bg-white p-4 sm:p-5 lg:col-span-5"
            >
              <div className="flex items-center justify-between border-b border-[#E3DFD8] pb-3">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="h-4 w-4 text-[#9E3B2B]" />
                  <h2 className="text-sm font-bold uppercase tracking-[0.06em] text-[#0B0B0A]">
                    {language === 'en' ? 'Record Walk-In Shop Sale' : 'የሱቅ ውስጥ ሽያጭ መዝግብ'}
                  </h2>
                </div>
                {isBranchScoped && scopedBranch && (
                  <span className="bg-[#0B0B0A] px-2 py-0.5 text-[10px] font-bold uppercase text-[#C5A059]">
                    {scopedBranch}
                  </span>
                )}
              </div>

              <p className="text-xs text-[#666664]">
                {language === 'en'
                  ? 'Deducts physical shop stock immediately, logs inventory movement, and notifies Owner if stock hits ≤2.'
                  : 'የሱቁን ክምችት ወዲያውኑ ይቀንሳል፣ እንቅስቃሴ ይመዘግባል፣ ክምችቱ ሲያንስ ለባለቤት ያሳውቃል።'}
              </p>

              {saleCandidateProducts.length === 0 ? (
                <div className="border border-dashed border-[#E3DFD8] bg-[#F7F5F0] p-4 text-xs text-[#666664]">
                  {language === 'en'
                    ? 'No in-stock products available for walk-in sale.'
                    : 'ለሽያጭ የሚሆን በክምችት ያለ ምርት የለም።'}
                </div>
              ) : (
                <>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.05em] text-[#555555]">
                      {language === 'en' ? 'Product' : 'ምርት'}
                    </label>
                    <select
                      value={activeSaleProduct?.id ?? ''}
                      onChange={(e) => {
                        setSaleProductId(e.target.value);
                        setSaleVariantId('');
                      }}
                      className="min-h-[38px] w-full border border-[#DCDCD7] bg-[#F7F5F0] px-2.5 text-xs font-semibold text-[#0B0B0A] focus:border-[#0B0B0A] focus:bg-white focus:outline-none"
                    >
                      {saleCandidateProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.department}] {p.name} — ETB {p.price.toLocaleString('en-US')}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.05em] text-[#555555]">
                      {language === 'en' ? 'Size & Color Variant' : 'መጠን እና ቀለም'}
                    </label>
                    <select
                      value={activeSaleVariant?.id ?? ''}
                      onChange={(e) => setSaleVariantId(e.target.value)}
                      className="min-h-[38px] w-full border border-[#DCDCD7] bg-[#F7F5F0] px-2.5 text-xs font-semibold text-[#0B0B0A] focus:border-[#0B0B0A] focus:bg-white focus:outline-none"
                    >
                      {inStockVariants.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.color} · Size {v.size} ({v.stock} in stock)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.05em] text-[#555555]">
                        {language === 'en' ? 'Quantity Sold' : 'ብዛት'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={activeSaleVariant?.stock ?? 99}
                        value={saleQty}
                        onChange={(e) => setSaleQty(e.target.value)}
                        className="min-h-[38px] w-full border border-[#DCDCD7] bg-[#F7F5F0] px-3 text-xs font-bold text-[#0B0B0A] tabular-nums focus:border-[#0B0B0A] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.05em] text-[#555555]">
                        {language === 'en' ? 'Payment Method' : 'የክፍያ አይነት'}
                      </label>
                      <select
                        value={salePaymentMethod}
                        onChange={(e) => setSalePaymentMethod(e.target.value)}
                        className="min-h-[38px] w-full border border-[#DCDCD7] bg-[#F7F5F0] px-2.5 text-xs font-semibold text-[#0B0B0A] focus:border-[#0B0B0A] focus:bg-white focus:outline-none"
                      >
                        <option value="cod">Cash at Counter</option>
                        <option value="telebirr">Telebirr</option>
                        <option value="cbe">CBE Transfer</option>
                        <option value="dashen">Dashen Bank</option>
                        <option value="awash">Awash Bank</option>
                        <option value="boa">Bank of Abyssinia</option>
                      </select>
                    </div>
                  </div>

                  <input
                    value={saleNote}
                    onChange={(e) => setSaleNote(e.target.value)}
                    placeholder={language === 'en' ? 'Customer name or receipt note (optional)' : 'ማስታወሻ (አማራጭ)'}
                    className="w-full border border-[#DCDCD7] bg-[#F7F5F0] px-3 py-2 text-xs text-[#0B0B0A] focus:border-[#0B0B0A] focus:bg-white focus:outline-none"
                  />

                  <div className="flex items-center justify-between border border-[#E3DFD8] bg-[#F7F5F0] px-3 py-2.5 text-xs">
                    <span className="font-semibold text-[#555555]">
                      {language === 'en' ? 'Counter Total' : 'ጠቅላላ ዋጋ'}
                    </span>
                    <span className="font-mono text-sm font-bold text-[#0B0B0A] tabular-nums">
                      ETB {previewTotal.toLocaleString('en-US')}
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={saleSubmitting || !activeSaleVariant}
                    className="min-h-[42px] w-full bg-[#0B0B0A] px-4 py-2 text-xs font-bold uppercase tracking-[0.06em] text-white transition hover:bg-[#2E5A44] disabled:opacity-50"
                  >
                    {saleSubmitting
                      ? 'Recording Sale…'
                      : language === 'en'
                        ? 'Complete Walk-In Sale & Deduct Stock'
                        : 'ሽያጩን መዝግብ እና ክምችት ቀንስ'}
                  </button>
                </>
              )}
            </form>

            {/* Right: Walk-In Sales Summary & Receipts */}
            <div className="space-y-4 lg:col-span-7">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="border border-[#E3DFD8] bg-white p-3.5">
                  <p className="text-[10px] font-bold uppercase tracking-[0.07em] text-[#767676]">
                    {language === 'en' ? 'Walk-In Revenue' : 'የሱቅ ገቢ'}
                  </p>
                  <p className="mt-1 font-mono text-base font-bold text-[#0B0B0A] tabular-nums">
                    ETB {totalWalkInRevenue.toLocaleString('en-US')}
                  </p>
                </div>
                <div className="border border-[#E3DFD8] bg-white p-3.5">
                  <p className="text-[10px] font-bold uppercase tracking-[0.07em] text-[#767676]">
                    {language === 'en' ? 'Units Sold' : 'የተሸጡ ዕቃዎች'}
                  </p>
                  <p className="mt-1 font-mono text-base font-bold text-[#2E5A44] tabular-nums">
                    {totalWalkInUnits}
                  </p>
                </div>
                <div className="border border-[#E3DFD8] bg-white p-3.5">
                  <p className="text-[10px] font-bold uppercase tracking-[0.07em] text-[#767676]">
                    {language === 'en' ? 'Receipts' : 'ደረሰኞች'}
                  </p>
                  <p className="mt-1 font-mono text-base font-bold text-[#0B0B0A] tabular-nums">
                    {filteredSalesReport.length}
                  </p>
                </div>
              </div>

              {isOwner && (
                <div className="border border-[#E3DFD8] bg-white p-4">
                  <div className="mb-2.5 flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[#0B0B0A]">
                      {language === 'en' ? 'Department Breakdown' : 'በክፍል የተከፋፈለ ሽያጭ'}
                    </h3>
                    <div className="flex gap-1">
                      {(['All', 'Women', 'Men', 'Kids'] as const).map((dep) => (
                        <button
                          key={`sale-filter-${dep}`}
                          type="button"
                          onClick={() => setSaleDeptReportFilter(dep)}
                          className={`border px-2 py-0.5 text-[10px] font-bold uppercase ${
                            saleDeptReportFilter === dep
                              ? 'border-[#0B0B0A] bg-[#0B0B0A] text-white'
                              : 'border-[#E3DFD8] bg-[#F7F5F0] text-[#555555]'
                          }`}
                        >
                          {dep}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {deptBreakdown.map((d) => (
                      <div key={d.dept} className="border border-[#E3DFD8] bg-[#F7F5F0] p-2.5 text-xs">
                        <p className="font-bold text-[#0B0B0A]">{d.dept}</p>
                        <p className="mt-0.5 font-mono text-xs font-bold text-[#2E5A44] tabular-nums">
                          ETB {d.revenue.toLocaleString('en-US')}
                        </p>
                        <p className="text-[10px] text-[#666664] tabular-nums">
                          {d.units} units · {d.count} sales
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="border border-[#E3DFD8] bg-white p-4">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.08em] text-[#0B0B0A]">
                  {language === 'en' ? 'Recent Walk-In Sales' : 'የቅርብ ጊዜ የሱቅ ሽያጮች'}
                </h3>
                {filteredSalesReport.length === 0 ? (
                  <div className="border border-dashed border-[#E3DFD8] bg-[#F7F5F0] p-6 text-center text-xs text-[#666664]">
                    {language === 'en' ? 'No walk-in shop sales recorded yet.' : 'እስካሁን የሱቅ ሽያጭ አልተመዘገበም።'}
                  </div>
                ) : (
                  <div className="divide-y divide-[#E3DFD8]">
                    {filteredSalesReport.map((sale) => {
                      const prod = products.find((p) => p.id === sale.productId);
                      return (
                        <div key={sale.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                          <div className="flex min-w-0 items-center gap-2.5">
                            {prod?.images?.[0] ? (
                              <img
                                src={prod.images[0]}
                                alt={sale.productName}
                                className="h-10 w-10 shrink-0 border border-[#E3DFD8] object-cover"
                              />
                            ) : (
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#E3DFD8] bg-[#F7F5F0] text-[9px] font-bold text-[#666664]">
                                POS
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-bold text-[#0B0B0A]">{sale.productName}</span>
                                <span className="bg-[#0B0B0A] px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                                  {sale.department}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] text-[#666664]">
                                {sale.color} · Size {sale.size} · ×{sale.quantity} · {formatPaymentMethodLabel(sale.paymentMethod as any, language)}
                                {sale.staffName ? ` · by ${sale.staffName}` : ''}
                              </p>
                              {sale.customerNote && (
                                <p className="text-[10px] text-[#555555]">Note: {sale.customerNote}</p>
                              )}
                            </div>
                          </div>
                          <div className="shrink-0 text-right tabular-nums">
                            <p className="font-mono font-bold text-[#0B0B0A]">
                              ETB {sale.totalAmount.toLocaleString('en-US')}
                            </p>
                            <p className="text-[10px] text-[#767676]">
                              {new Date(sale.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>
        );
      })()}

      {/* PROMOS TAB — Dedicated Promo & Voucher Manager */}
      {staffTab === 'promos' && (
        <section className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleAddPromo}
            className="h-fit border border-[#E6E6E2] bg-white p-4 sm:p-5 lg:col-span-5"
          >
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-[#C83228]" />
              <h2 className="text-sm font-bold uppercase tracking-[0.06em] text-[#111111]">
                {language === 'en' ? 'Create Promo / Voucher Code' : 'አዲስ የቅናሽ ኮድ ፍጠር'}
              </h2>
            </div>
            <div className="mt-3.5 space-y-3">
              <input
                value={promoCodeInput}
                onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                placeholder={language === 'en' ? 'Code (e.g. HOLIDAY20)' : 'ኮድ (ለምሳሌ HOLIDAY20)'}
                className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs font-bold uppercase text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <select
                  value={promoType}
                  onChange={(e) => setPromoType(e.target.value as 'percent' | 'fixed')}
                  className="min-h-[38px] border border-[#DCDCD7] bg-[#F7F7F5] px-2.5 py-2 text-xs font-semibold text-[#111111] focus:border-[#111111] focus:outline-none"
                >
                  <option value="percent">% Off</option>
                  <option value="fixed">ETB Off</option>
                </select>
                <input
                  type="number"
                  min={1}
                  value={promoValue}
                  onChange={(e) => setPromoValue(e.target.value)}
                  placeholder="Value"
                  className="min-h-[38px] border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] tabular-nums focus:border-[#111111] focus:bg-white focus:outline-none"
                />
                <input
                  type="number"
                  min={0}
                  value={promoMinSubtotal}
                  onChange={(e) => setPromoMinSubtotal(e.target.value)}
                  placeholder="Min ETB"
                  className="min-h-[38px] border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] tabular-nums focus:border-[#111111] focus:bg-white focus:outline-none"
                />
              </div>
              <input
                value={promoLabel}
                onChange={(e) => setPromoLabel(e.target.value)}
                placeholder={language === 'en' ? 'Short description (optional)' : 'ማብራሪያ (አማራጭ)'}
                className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[42px] w-full bg-[#C83228] px-4 py-2 text-xs font-bold uppercase tracking-[0.06em] text-white transition-colors hover:bg-[#A6251D]"
              >
                {language === 'en' ? 'Save Promo Code' : 'የቅናሽ ኮድ አስቀምጥ'}
              </button>
            </div>
          </form>

          <div className="space-y-3 lg:col-span-7">
            <h2 className="text-sm font-bold uppercase tracking-[0.08em] text-[#111111]">
              {language === 'en' ? 'Active Vouchers & Coupons' : 'የሚሰሩ የቅናሽ ኮዶች'}
            </h2>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {promos.map((promo) => (
                <div
                  key={promo.code}
                  className="flex items-center justify-between gap-3 border border-[#E6E6E2] bg-white p-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#111111]">
                        {promo.code}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                          promo.active
                            ? 'bg-[#EBF5EE] text-[#1F5E3B]'
                            : 'bg-[#F7F7F5] text-[#767676]'
                        }`}
                      >
                        {promo.active ? 'Active' : 'Paused'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#555555]">
                      {language === 'en' ? promo.label : promo.labelAm}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setPromos((prev) =>
                          prev.map((item) =>
                            item.code === promo.code ? { ...item, active: !item.active } : item,
                          ),
                        )
                      }
                      className="border border-[#DCDCD7] bg-[#F7F7F5] px-2.5 py-1.5 text-[11px] font-semibold text-[#111111] hover:border-[#111111]"
                    >
                      {promo.active ? 'Pause' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPromos((prev) => prev.filter((item) => item.code !== promo.code))
                      }
                      aria-label={`Delete ${promo.code}`}
                      className="p-1.5 text-[#C83228] hover:bg-[#FDF2F2]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* REGISTERED CUSTOMERS TAB */}
      {staffTab === 'customers' && (
        <section className="space-y-4">
          {/* Header Bar & Search / Actions */}
          <div className="border border-[#E3DFD8] bg-white p-4 sm:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold tracking-tight text-[#0B0B0A] sm:text-xl">
                  {language === 'en' ? 'Registered Customer Directory' : 'የተመዘገቡ ደንበኞች ማውጫ'}
                </h2>
                <p className="mt-1 text-xs text-[#57534E]">
                  {language === 'en'
                    ? 'Inspect customer profiles, login credentials contact info, registration dates, order frequency, and total boutique spend.'
                    : 'የደንበኞች መረጃ፣ የተመዘገቡበት ቀን፣ የስልክና ኢሜይል አድራሻ እንዲሁም ያዘዟቸው ትዕዛዞች ድምር።'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadCustomers()}
                  disabled={customersLoading}
                  className="inline-flex min-h-[38px] items-center gap-1.5 border border-[#E3DFD8] bg-[#F7F5F0] px-3 py-1.5 text-xs font-semibold text-[#0B0B0A] transition-colors hover:border-[#0B0B0A] hover:bg-[#0B0B0A] hover:text-white disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${customersLoading ? 'animate-spin' : ''}`} />
                  <span>{language === 'en' ? 'Refresh' : 'አድስ'}</span>
                </button>
              </div>
            </div>

            {/* 4 Summary Stats Tiles */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
              <div className="border border-[#E3DFD8] bg-[#F7F5F0] p-3">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#57534E]">
                  {language === 'en' ? 'Total Customers' : 'ጠቅላላ ደንበኞች'}
                </span>
                <p className="mt-1 font-mono text-xl font-bold text-[#0B0B0A] tabular-nums">
                  {registeredCustomers.length}
                </p>
              </div>
              <div className="border border-[#E3DFD8] bg-[#F7F5F0] p-3">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#57534E]">
                  {language === 'en' ? 'Active Accounts' : 'ንቁ አካውንቶች'}
                </span>
                <p className="mt-1 font-mono text-xl font-bold text-[#0B0B0A] tabular-nums">
                  {registeredCustomers.filter((c) => c.active !== false).length}
                </p>
              </div>
              <div className="border border-[#E3DFD8] bg-[#F7F5F0] p-3">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#57534E]">
                  {language === 'en' ? 'Repeat Buyers' : 'ተደጋጋሚ ገዢዎች'}
                </span>
                <p className="mt-1 font-mono text-xl font-bold text-[#0B0B0A] tabular-nums">
                  {registeredCustomers.filter((c) => (customerStatsMap.get(c.id)?.orderCount ?? 0) >= 2).length}
                </p>
              </div>
              <div className="border border-[#E3DFD8] bg-[#F7F5F0] p-3">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#57534E]">
                  {language === 'en' ? 'Customer Gross LTV' : 'ጠቅላላ ሽያጭ'}
                </span>
                <p className="mt-1 font-mono text-xl font-bold text-[#9A6B2F] tabular-nums">
                  ETB{' '}
                  {Array.from(customerStatsMap.values())
                    .reduce((sum, s) => sum + s.totalSpent, 0)
                    .toLocaleString()}
                </p>
              </div>
            </div>

            {/* Search Filter Bar */}
            <div className="mt-4 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#57534E]" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder={
                    language === 'en'
                      ? 'Search customers by name, phone (+2519…), or email address…'
                      : 'በስም፣ በስልክ ቁጥር ወይም በኢሜይል ይፈልጉ…'
                  }
                  className="w-full border border-[#E3DFD8] bg-white py-2.5 pr-8 pl-9 text-xs text-[#0B0B0A] placeholder-[#8E8E89] focus:border-[#0B0B0A] focus:outline-none"
                />
                {customerSearch && (
                  <button
                    type="button"
                    onClick={() => setCustomerSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8E8E89] hover:text-[#0B0B0A]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              {customerSearch && (
                <span className="text-xs text-[#57534E] tabular-nums">
                  {filteredCustomers.length} of {registeredCustomers.length}
                </span>
              )}
            </div>
          </div>

          {/* Customer Table / List */}
          {filteredCustomers.length === 0 ? (
            <div className="border border-[#E3DFD8] bg-white p-10 text-center">
              <Users className="mx-auto h-8 w-8 text-[#8E8E89]" />
              <p className="mt-3 font-semibold text-[#0B0B0A]">
                {customerSearch
                  ? language === 'en'
                    ? 'No matching customer accounts found'
                    : 'ምንም ተዛማጅ ደንበኛ አልተገኘም'
                  : language === 'en'
                    ? 'No customer accounts registered yet'
                    : 'እስካሁን ምንም የተመዘገበ ደንበኛ የለም'}
              </p>
              <p className="mt-1 text-xs text-[#57534E]">
                {customerSearch
                  ? language === 'en'
                    ? 'Try adjusting your search query or clear the filter.'
                    : 'የፍለጋ ቃሉን ይቀይሩ ወይም ያጽዱ።'
                  : language === 'en'
                    ? 'Customer accounts will appear here automatically when shoppers sign up online or via the mobile app.'
                    : 'ደንበኞች በመተግበሪያው ወይም በዌብሳይቱ ሲመዘገቡ እዚህ ይታያሉ።'}
              </p>
              {customerSearch && (
                <button
                  type="button"
                  onClick={() => setCustomerSearch('')}
                  className="mt-4 border border-[#E3DFD8] bg-[#F7F5F0] px-4 py-1.5 text-xs font-semibold text-[#0B0B0A] hover:border-[#0B0B0A]"
                >
                  {language === 'en' ? 'Clear Search' : 'ፍለጋውን አጽዳ'}
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-hidden border border-[#E3DFD8] bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E3DFD8] bg-[#F7F5F0] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#57534E]">
                    <tr>
                      <th className="px-4 py-3 sm:px-5">
                        {language === 'en' ? 'Customer' : 'ደንበኛ'}
                      </th>
                      <th className="px-4 py-3 sm:px-5">
                        {language === 'en' ? 'Contact' : 'አድራሻ'}
                      </th>
                      <th className="px-4 py-3 sm:px-5">
                        {language === 'en' ? 'Orders & Spend' : 'ትዕዛዞች እና ክፍያ'}
                      </th>
                      <th className="px-4 py-3 sm:px-5">
                        {language === 'en' ? 'Joined' : 'የተመዘገበበት'}
                      </th>
                      <th className="px-4 py-3 sm:px-5 text-right">
                        {language === 'en' ? 'Status' : 'ሁኔታ'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3DFD8]">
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
                        <tr key={cust.id} className="transition-colors hover:bg-[#FAF9F5]">
                          <td className="px-4 py-3.5 sm:px-5">
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#E3DFD8] bg-[#F7F5F0] font-mono text-xs font-bold text-[#0B0B0A]">
                                {initials}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-[#0B0B0A] truncate">
                                  {cust.name || (language === 'en' ? 'Customer' : 'ደንበኛ')}
                                </p>
                                <p className="font-mono text-[10px] text-[#8E8E89]">
                                  ID: {cust.id}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 sm:px-5">
                            <div className="space-y-0.5">
                              {cust.email && (
                                <p className="flex items-center gap-1.5 text-[#0B0B0A]">
                                  <span className="text-[#8E8E89]">✉</span>
                                  <span className="font-mono text-[11px]">{cust.email}</span>
                                </p>
                              )}
                              {(cust.phone || (!cust.email && cust.identifier)) && (
                                <p className="flex items-center gap-1.5 text-[#57534E]">
                                  <Phone className="h-3 w-3 shrink-0 text-[#8E8E89]" />
                                  <span className="font-mono text-[11px]">
                                    {cust.phone || cust.identifier}
                                  </span>
                                </p>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 sm:px-5">
                            <div>
                              <p className="font-mono font-bold text-[#0B0B0A] tabular-nums">
                                {stats.orderCount}{' '}
                                <span className="font-sans text-[11px] font-normal text-[#57534E]">
                                  {stats.orderCount === 1 ? 'order' : 'orders'}
                                </span>
                              </p>
                              <p className="font-mono text-[11px] font-semibold text-[#9A6B2F] tabular-nums">
                                ETB {stats.totalSpent.toLocaleString()}
                              </p>
                              {stats.lastOrderDate && (
                                <p className="text-[10px] text-[#8E8E89]">
                                  {language === 'en' ? 'Latest: ' : 'የቅርብ፦ '}
                                  {new Date(stats.lastOrderDate).toLocaleDateString()}
                                </p>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 sm:px-5 text-[#57534E]">
                            <p className="tabular-nums">
                              {cust.createdAt
                                ? new Date(cust.createdAt).toLocaleDateString(undefined, {
                                    year: 'numeric',
                                    month: 'short',
                                    day: 'numeric',
                                  })
                                : '—'}
                            </p>
                            {cust.createdAt && (
                              <p className="font-mono text-[10px] text-[#8E8E89]">
                                {new Date(cust.createdAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 sm:px-5 text-right">
                            <span
                              className={`text-[11px] font-semibold tracking-wide ${
                                cust.active !== false ? 'text-[#1F5E3B]' : 'text-[#8E8E89]'
                              }`}
                            >
                              {cust.active !== false
                                ? language === 'en'
                                  ? 'Active'
                                  : 'ንቁ'
                                : language === 'en'
                                  ? 'Deactivated'
                                  : 'የተዘጋ'}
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
        </section>
      )}

      {/* OWNER ADMIN TAB — Clean 4-Section Store Control Console */}
      {staffTab === 'admin' && isOwner && (
        <section className="space-y-4">
          {/* Sub-navigation + Active Branch Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 border border-[#E6E6E2] bg-white px-4 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    id: 'location',
                    label: language === 'en' ? 'Store & Google Map' : 'አድራሻ እና ካርታ',
                    icon: <MapPin className="h-3.5 w-3.5" />,
                  },
                  {
                    id: 'payments',
                    label: language === 'en' ? 'Banks & Payments' : 'ባንኮች እና ክፍያ',
                    icon: <CreditCard className="h-3.5 w-3.5" />,
                  },
                  {
                    id: 'social',
                    label: language === 'en' ? 'Social & Support' : 'ስልክ እና ቻናሎች',
                    icon: <Send className="h-3.5 w-3.5" />,
                  },
                  {
                    id: 'team',
                    label: language === 'en' ? 'Team & Storage' : 'ሰራተኞች እና ዳታቤዝ',
                    icon: <Users className="h-3.5 w-3.5" />,
                  },
                ] as const
              ).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setAdminSubTab(sub.id)}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap border px-3 py-1 text-xs font-semibold transition-colors ${
                    adminSubTab === sub.id
                      ? 'border-[#111111] bg-[#111111] text-white'
                      : 'border-[#E6E6E2] bg-[#F7F7F5] text-[#4A4A48] hover:border-[#111111] hover:text-[#111111]'
                  }`}
                >
                  {sub.icon}
                  <span>{sub.label}</span>
                </button>
              ))}
            </div>

              {adminSubTab !== 'team' && (
              <div className="flex items-center gap-1 border border-[#DCDCD7] bg-[#F7F7F5] p-0.5">
                {(['Women', 'Men', 'Kids'] as const).map((dep) => (
                  <button
                    key={`br-edit-${dep}`}
                    type="button"
                    onClick={() => setEditingBranchTab(dep)}
                    className={`min-h-[30px] px-3 text-xs font-bold transition-colors ${
                      editingBranchTab === dep
                        ? 'bg-[#111111] text-white'
                        : 'text-[#555555] hover:text-[#111111]'
                    }`}
                  >
                    {departmentLabel(dep)}
                  </button>
                ))}
              </div>
            )}

            {onOpenDownloads && (
              <button
                type="button"
                onClick={onOpenDownloads}
                className="inline-flex min-h-[34px] items-center gap-1.5 bg-[#0B0B0A] px-3 py-1.5 text-xs font-bold text-[#C5A059] transition hover:bg-[#1A1917]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{language === 'en' ? 'Download Expo / Project ZIP' : 'የExpo እና ፕሮጀክት ZIP አውርድ'}</span>
              </button>
            )}
          </div>

          {adminSubTab !== 'team' ? (
            <form
              onSubmit={handleCommitBranches}
              className="space-y-4 border border-[#E6E6E2] bg-white p-4 sm:p-5"
            >
              {(() => {
                const b = branchDrafts[editingBranchTab];
                const patchBranch = (patch: Partial<BranchInfo>) =>
                  setBranchDrafts((prev) => ({
                    ...prev,
                    [editingBranchTab]: { ...prev[editingBranchTab], ...patch },
                  }));

                const setBankAccount = (bankId: EthiopianBankId, value: string) => {
                  setBranchDrafts((prev) => {
                    const current = prev[editingBranchTab];
                    const nextBanks = {
                      ...createDefaultBankAccounts(),
                      ...(current.bankAccounts ?? {}),
                      [bankId]: value,
                    };
                    return {
                      ...prev,
                      [editingBranchTab]: {
                        ...current,
                        bankAccounts: nextBanks,
                        cbeAccount: bankId === 'cbe' ? value : nextBanks.cbe ?? '',
                      },
                    };
                  });
                };

                if (adminSubTab === 'location') {
                  return (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E6E2] pb-3">
                        <div>
                          <h2 className="text-sm font-bold uppercase tracking-[0.06em] text-[#111111]">
                            {editingBranchTab} · Store Location & Google Maps Pin
                          </h2>
                          <p className="text-xs text-[#767676]">
                            Search or tap on Google Maps, then click Activate Exact Map Address to bind coordinates and Google Maps link.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleApplySharedSettingsToAllBranches('location')}
                          className="min-h-[34px] shrink-0 whitespace-nowrap border border-[#111111] bg-white px-3 py-1.5 text-[11px] font-bold text-[#111111] hover:bg-[#F7F7F5]"
                        >
                          Apply Location to All 3 Branches
                        </button>
                      </div>

                      <DeliveryAddressMap
                        language={language}
                        mode="branch"
                        address={b.address}
                        focusCoords={b.coords}
                        onLocationChange={(loc) => {
                          patchBranch({
                            coords: loc.coords,
                            mapsUrl: `https://www.google.com/maps/search/?api=1&query=${loc.coords.lat.toFixed(6)},${loc.coords.lng.toFixed(6)}`,
                          });
                        }}
                        onActivateBranchLocation={(loc) => {
                          patchBranch({
                            address: loc.address,
                            coords: loc.coords,
                            mapsUrl: loc.mapsUrl,
                          });
                          setFeedback({
                            type: 'info',
                            text: `Activated Google Maps address (${loc.coords.lat.toFixed(5)}, ${loc.coords.lng.toFixed(5)}) on ${editingBranchTab}. Click Save Store Settings to publish.`,
                          });
                        }}
                      />

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#555555]">
                            Shop Title (English)
                          </label>
                          <input
                            value={b.title}
                            onChange={(e) => patchBranch({ title: e.target.value })}
                            className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#555555]">
                            Shop Title (Amharic)
                          </label>
                          <input
                            value={b.titleAm}
                            onChange={(e) => patchBranch({ titleAm: e.target.value })}
                            className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#555555]">
                            Store Location / Building & Floor (English)
                          </label>
                          <input
                            value={b.address}
                            onChange={(e) => patchBranch({ address: e.target.value })}
                            className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#555555]">
                            Store Location (Amharic)
                          </label>
                          <input
                            value={b.addressAm}
                            onChange={(e) => patchBranch({ addressAm: e.target.value })}
                            className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#555555]">
                            Google Maps Link
                          </label>
                          <div className="flex gap-1.5">
                            <input
                              value={b.mapsUrl}
                              onChange={(e) => patchBranch({ mapsUrl: e.target.value })}
                              className="min-w-0 flex-1 border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 font-mono text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                            />
                            <a
                              href={b.mapsUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex shrink-0 items-center gap-1 border border-[#DCDCD7] bg-white px-2.5 text-[11px] font-semibold text-[#111111] hover:border-[#111111]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>Open</span>
                            </a>
                          </div>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#555555]">
                            Opening Hours
                          </label>
                          <input
                            value={b.hours}
                            onChange={(e) => patchBranch({ hours: e.target.value })}
                            className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#555555]">
                            Latitude
                          </label>
                          <input
                            type="number"
                            step="0.00001"
                            value={b.coords?.lat ?? 9.0205}
                            onChange={(e) =>
                              patchBranch({
                                coords: {
                                  lat: Number(e.target.value) || 9.0205,
                                  lng: b.coords?.lng ?? 38.8022,
                                },
                              })
                            }
                            className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 font-mono text-xs text-[#111111] tabular-nums focus:border-[#111111] focus:bg-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#555555]">
                            Longitude
                          </label>
                          <input
                            type="number"
                            step="0.00001"
                            value={b.coords?.lng ?? 38.8022}
                            onChange={(e) =>
                              patchBranch({
                                coords: {
                                  lat: b.coords?.lat ?? 9.0205,
                                  lng: Number(e.target.value) || 38.8022,
                                },
                              })
                            }
                            className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 font-mono text-xs text-[#111111] tabular-nums focus:border-[#111111] focus:bg-white focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  );
                }

                if (adminSubTab === 'payments') {
                  const activeCount = getActivePaymentMethods(b, language).length;
                  return (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E6E2] pb-3">
                        <div>
                          <h2 className="text-sm font-bold uppercase tracking-[0.06em] text-[#111111]">
                            {editingBranchTab} · Telebirr & All Ethiopian Local Banks
                          </h2>
                          <p className="text-xs text-[#767676]">
                            Checkout automatically shows Cash on Delivery plus only the payment accounts filled in below ({activeCount} currently active).
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleApplySharedSettingsToAllBranches('payments')}
                          className="min-h-[34px] shrink-0 whitespace-nowrap border border-[#111111] bg-white px-3 py-1.5 text-[11px] font-bold text-[#111111] hover:bg-[#F7F7F5]"
                        >
                          Copy Accounts to All 3 Branches
                        </button>
                      </div>

                      {/* Telebirr Merchant Row */}
                      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#E6E6E2] bg-[#F7F7F5] p-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-[#111111]">Telebirr Merchant</span>
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                                b.telebirrAccount.trim()
                                  ? 'bg-[#EBF5EE] text-[#16A34A]'
                                  : 'bg-white text-[#767676]'
                              }`}
                            >
                              {b.telebirrAccount.trim() ? 'Active at Checkout' : 'Hidden'}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#767676]">
                            Mobile wallet number displayed to shoppers at checkout.
                          </p>
                        </div>
                        <input
                          value={b.telebirrAccount}
                          onChange={(e) => patchBranch({ telebirrAccount: e.target.value })}
                          placeholder="0917229698"
                          className="w-full border border-[#DCDCD7] bg-white px-3 py-2 font-mono text-xs text-[#111111] tabular-nums focus:border-[#111111] focus:outline-none sm:w-56"
                        />
                      </div>

                      {/* All 15 Local Ethiopian Banks Table */}
                      <div className="overflow-hidden border border-[#E6E6E2]">
                        <div className="grid grid-cols-12 border-b border-[#E6E6E2] bg-[#F7F7F5] px-3 py-2 text-[10px] font-bold uppercase tracking-[0.06em] text-[#767676]">
                          <span className="col-span-5">Ethiopian Bank</span>
                          <span className="col-span-5">Account Number</span>
                          <span className="col-span-2 text-right">Status</span>
                        </div>
                        <div className="divide-y divide-[#E6E6E2]">
                          {ETHIOPIAN_BANKS.map((bank) => {
                            const val = getBankAccountNumber(b, bank.id);
                            const active = val.length > 0;
                            return (
                              <div
                                key={bank.id}
                                className="grid grid-cols-1 items-center gap-2 px-3 py-2 text-xs hover:bg-[#F7F7F5]/60 sm:grid-cols-12"
                              >
                                <div className="sm:col-span-5 flex items-center gap-2 min-w-0">
                                  <span className="inline-flex w-14 shrink-0 justify-center border border-[#DCDCD7] bg-[#F7F7F5] py-0.5 font-mono text-[10px] font-bold text-[#111111]">
                                    {bank.shortName}
                                  </span>
                                  <span className="truncate font-semibold text-[#111111]">
                                    {language === 'en' ? bank.name : bank.nameAm}
                                  </span>
                                </div>
                                <div className="sm:col-span-5">
                                  <input
                                    value={val}
                                    onChange={(e) => setBankAccount(bank.id, e.target.value)}
                                    placeholder="Leave empty to hide at checkout"
                                    className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-2.5 py-1.5 font-mono text-xs text-[#111111] tabular-nums focus:border-[#111111] focus:bg-white focus:outline-none"
                                  />
                                </div>
                                <div className="sm:col-span-2 flex sm:justify-end">
                                  <span
                                    className={`px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap ${
                                      active
                                        ? 'bg-[#EBF5EE] text-[#16A34A]'
                                        : 'bg-[#F7F7F5] text-[#767676]'
                                    }`}
                                  >
                                    {active ? 'Active' : 'Hidden'}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E6E2] pb-3">
                      <div>
                        <h2 className="text-sm font-bold uppercase tracking-[0.06em] text-[#111111]">
                          {editingBranchTab} · Phones, Telegram & TikTok Channels
                        </h2>
                        <p className="text-xs text-[#767676]">
                          Leave TikTok empty to automatically hide TikTok links for this branch until ready.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleApplySharedSettingsToAllBranches('contacts')}
                        className="min-h-[34px] shrink-0 whitespace-nowrap border border-[#111111] bg-white px-3 py-1.5 text-[11px] font-bold text-[#111111] hover:bg-[#F7F7F5]"
                      >
                        Copy Phones to All 3 Branches
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-[#555555]">
                          <Phone className="h-3 w-3" />
                          <span>Sales Phone Number</span>
                        </label>
                        <input
                          value={b.salesPhone}
                          onChange={(e) => patchBranch({ salesPhone: e.target.value })}
                          className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 font-mono text-xs text-[#111111] tabular-nums focus:border-[#111111] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-[#555555]">
                          <Phone className="h-3 w-3" />
                          <span>Customer Support Phone</span>
                        </label>
                        <input
                          value={b.supportPhone}
                          onChange={(e) => patchBranch({ supportPhone: e.target.value })}
                          className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 font-mono text-xs text-[#111111] tabular-nums focus:border-[#111111] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#555555]">
                          Telegram Channel URL ({editingBranchTab})
                        </label>
                        <input
                          value={b.telegramChannel}
                          onChange={(e) =>
                            patchBranch({
                              telegramChannel: e.target.value,
                              telegramSupport: e.target.value,
                            })
                          }
                          placeholder="https://t.me/belikawomen"
                          className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 font-mono text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#555555]">
                          <span>TikTok Channel URL (Optional)</span>
                          <span className="text-[10px] font-normal text-[#767676]">
                            {b.tiktokUrl.trim() ? 'Visible' : 'Hidden while empty'}
                          </span>
                        </label>
                        <input
                          value={b.tiktokUrl}
                          onChange={(e) => patchBranch({ tiktokUrl: e.target.value })}
                          placeholder="https://www.tiktok.com/@belika..."
                          className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 font-mono text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E6E2] pt-3">
                <p className="text-[11px] text-[#767676]">
                  Changes sync across Customer Checkout, Footer, and Expo Mobile App.
                </p>
                <button
                  type="submit"
                  disabled={savingBranches}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap bg-[#C83228] px-5 py-2 text-xs font-bold uppercase tracking-[0.06em] text-white transition-colors hover:bg-[#A6251D] disabled:opacity-60"
                >
                  <Shield className="h-4 w-4" />
                  <span>{savingBranches ? 'Saving…' : 'Save Store Settings'}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {/* Merchant Staff Provisioning */}
              <div className="grid gap-4 lg:grid-cols-12">
                <form
                  onSubmit={handleCreateOrUpdateStaff}
                  className="h-fit space-y-3 border border-[#E6E6E2] bg-white p-4 sm:p-5 lg:col-span-5"
                >
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#C83228]" />
                    <h2 className="text-sm font-bold uppercase tracking-[0.06em] text-[#111111]">
                      {language === 'en' ? 'Add / Update Merchant Account' : 'የነጋዴ መለያ ፍጠር / አርም'}
                    </h2>
                  </div>
                  <p className="text-xs text-[#767676]">
                    {language === 'en'
                      ? 'Merchants sign in with their phone/email & PIN to unlock Merchant Studio inside the unified app.'
                      : 'ነጋዴዎች በስልክ ወይም በኢሜይል እና PIN በመግባት የነጋዴ ክፍሉን መጠቀም ይችላሉ።'}
                  </p>
                  <input
                    value={newStaffName}
                    onChange={(e) => setNewStaffName(e.target.value)}
                    placeholder={language === 'en' ? 'Merchant Full Name' : 'ሙሉ ስም'}
                    className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                  <input
                    value={newStaffIdentifier}
                    onChange={(e) => setNewStaffIdentifier(e.target.value)}
                    placeholder={language === 'en' ? 'Login Phone or Email' : 'ስልክ ወይም ኢሜይል'}
                    className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#767676]" />
                      <input
                        type="password"
                        value={newStaffPin}
                        onChange={(e) => setNewStaffPin(e.target.value)}
                        placeholder={language === 'en' ? 'PIN / Password (4+)' : 'ሚስጥር ቁጥር (4+)'}
                        className="w-full border border-[#DCDCD7] bg-[#F7F7F5] py-2 pr-3 pl-8 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <select
                      value={newStaffBranch}
                      onChange={(e) => setNewStaffBranch(e.target.value as Department)}
                      className="min-h-[36px] border border-[#DCDCD7] bg-[#F7F7F5] px-2.5 py-2 text-xs font-semibold text-[#111111] focus:border-[#111111] focus:outline-none"
                    >
                      <option value="Women">Belika Women</option>
                      <option value="Men">Belika Man</option>
                      <option value="Kids">Belika Kids</option>
                      <option value="All">All Shops</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="min-h-[40px] w-full bg-[#111111] px-4 py-2 text-xs font-bold uppercase tracking-[0.06em] text-white transition-colors hover:bg-[#2B2B2B]"
                  >
                    {language === 'en' ? 'Save Merchant Account' : 'መለያ አስቀምጥ'}
                  </button>
                </form>

                <div className="border border-[#E6E6E2] bg-white p-4 sm:p-5 lg:col-span-7">
                  <div className="mb-3 flex items-center justify-between border-b border-[#E6E6E2] pb-2.5">
                    <h2 className="text-sm font-bold uppercase tracking-[0.08em] text-[#111111]">
                      {language === 'en' ? 'Authorized Merchants & Admin' : 'የተፈቀደላቸው ነጋዴዎች'}
                    </h2>
                    {staffLoading && <Loader2 className="h-4 w-4 animate-spin text-[#C83228]" />}
                  </div>
                  <div className="divide-y divide-[#E6E6E2]">
                    {staffAccounts.map((stf) => (
                      <div key={stf.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#111111]">{stf.name}</p>
                          <p className="font-mono text-[11px] text-[#767676]">{stf.identifier}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="border border-[#E6E6E2] bg-[#F7F7F5] px-2 py-0.5 text-[10px] font-bold uppercase text-[#111111]">
                            {stf.role} · {stf.assignedBranch}
                          </span>
                          {stf.role !== 'owner' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleToggleStaffActive(stf)}
                                className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  stf.active
                                    ? 'bg-[#EBF5EE] text-[#16A34A]'
                                    : 'bg-[#FDF2F2] text-[#DC2626]'
                                }`}
                              >
                                {stf.active ? 'Active' : 'Disabled'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteStaff(stf)}
                                className="text-[11px] font-semibold text-[#C83228] hover:underline"
                              >
                                {t.remove}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {systemCapacity && (
                <div className="border border-[#E6E6E2] bg-white p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E6E2] pb-3">
                    <div>
                      <h2 className="text-sm font-bold uppercase tracking-[0.06em] text-[#111111]">
                        {language === 'en' ? 'SQLite Storage & Capacity' : 'የዳታቤዝ እና አቅም ሁኔታ'}
                      </h2>
                      <p className="text-xs text-[#767676]">
                        {systemCapacity.freeResources?.database || 'Node 22 SQLite persistent storage'}
                      </p>
                    </div>
                    <span className="bg-[#EBF5EE] px-2.5 py-1 font-mono text-[11px] font-bold text-[#16A34A] tabular-nums">
                      {Math.max(1, Math.round(systemCapacity.sqliteBytes / 1024))} KB used
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-px border border-[#E6E6E2] bg-[#E6E6E2] text-xs sm:grid-cols-4 lg:grid-cols-7">
                    {[
                      { label: 'Accounts', value: systemCapacity.accountsCount },
                      { label: 'Orders', value: systemCapacity.ordersCount },
                      { label: 'Shop Sales', value: systemCapacity.counts?.shopSales ?? scopedShopSales.length },
                      { label: 'Products', value: systemCapacity.productsCount },
                      { label: 'Notifications', value: systemCapacity.notificationsCount },
                      { label: 'Support', value: systemCapacity.supportCount },
                      { label: 'Waitlist', value: systemCapacity.waitlistCount },
                    ].map((stat) => (
                      <div key={stat.label} className="bg-white p-3">
                        <p className="text-[11px] text-[#767676]">{stat.label}</p>
                        <p className="mt-0.5 font-mono text-base font-bold text-[#111111] tabular-nums">
                          {stat.value}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-[#555555]">
                    <span>
                      Email:{' '}
                      <strong>
                        {systemCapacity.freeResources?.emailConfigured
                          ? 'Live SMTP/API Configured'
                          : 'Demo OTP Fallback'}
                      </strong>
                    </span>
                    <span>·</span>
                    <span>
                      Push: <strong>{systemCapacity.freeResources?.pushNotifications || 'Expo Push'}</strong>
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* INVENTORY & STOCK TAB */}
      {staffTab === 'inventory' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div ref={draftSectionRef} className="lg:col-span-5">
            <div className="border border-[#E6E6E2] bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Plus className="h-4 w-4 text-[#C83228]" />
                  <h2 className="text-sm font-bold uppercase tracking-[0.06em] text-[#111111]">
                    {language === 'en' ? 'Upload New Item (with AI)' : 'አዲስ እቃ ይጫኑ (በAI)'}
                  </h2>
                </div>
                <span className="bg-[#F7F7F5] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-[#767676] tabular-nums">
                  {uploadedPhotos.length}/8
                </span>
              </div>
              <p className="mt-1 text-xs text-[#767676]">{t.addProductHelp}</p>

              {/* Multi-Photo Upload + AI Recognition Box */}
              <div className="mt-3.5 border border-dashed border-[#DCDCD7] bg-[#F7F7F5] p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 border border-[#DCDCD7] bg-white px-3 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#111111]"
                  >
                    <ImagePlus className="h-4 w-4 text-[#C83228]" />
                    <span>
                      {language === 'en'
                        ? `Select Photos (${uploadedPhotos.length}/8)`
                        : `ፎቶ ይምረጡ (${uploadedPhotos.length}/8)`}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={aiAnalyzing || batchAnalyzing || uploadedPhotos.length === 0}
                    onClick={() => void handleAnalyzeWithAi()}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 bg-[#0B0B0A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#2B2B2B] disabled:opacity-45"
                  >
                    {aiAnalyzing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 text-[#C5A059]" />
                    )}
                    <span>{t.analyzeWithAi}</span>
                  </button>

                  <div className="sm:col-span-2 flex items-center justify-between gap-2 border border-[#E3DFD8] bg-white px-2.5 py-1.5">
                    <span className="text-[11px] font-semibold text-[#555553]">
                      {language === 'en' ? 'AI Engine:' : 'AI ሞተር:'}
                    </span>
                    <select
                      value={aiPreferredProvider}
                      onChange={(e) =>
                        setAiPreferredProvider(
                          e.target.value as
                            | 'auto'
                            | 'gemini'
                            | 'groq'
                            | 'openrouter'
                            | 'hf'
                            | 'github'
                            | 'browser',
                        )
                      }
                      className="flex-1 bg-transparent text-right text-[11px] font-bold text-[#0B0B0A] focus:outline-none"
                    >
                      <option value="auto">
                        {language === 'en' ? 'Auto-Switch (All Free AIs)' : 'ራስ-ሰር (ሁሉም AI)'}
                      </option>
                      <option value="gemini">Gemini 4 Vision (Free)</option>
                      <option value="groq">Groq Llama 4 Vision (Free)</option>
                      <option value="openrouter">OpenRouter Qwen/Gemma VL (Free)</option>
                      <option value="hf">HuggingFace Qwen 2.5 VL (Free)</option>
                      <option value="github">GitHub GPT-4o Mini (Free)</option>
                      <option value="browser">
                        {language === 'en' ? 'On-Device MobileNet (Offline)' : 'በስልክ ላይ ብቻ'}
                      </option>
                    </select>
                  </div>

                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => void handlePhotoUpload(e)}
                    className="hidden"
                  />
                </div>

                {uploadedPhotos.length > 1 && (
                  <button
                    type="button"
                    disabled={aiAnalyzing || batchAnalyzing}
                    onClick={() => void handleBatchCreateSeparateProducts()}
                    className="mt-2 flex w-full items-center justify-center gap-1.5 border border-[#111111] bg-white px-3 py-2 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#F7F7F5] disabled:opacity-50"
                  >
                    {batchAnalyzing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Package className="h-3.5 w-3.5 text-[#C83228]" />
                    )}
                    <span>
                      {language === 'en'
                        ? `Or Batch AI: Create ${uploadedPhotos.length} Separate Products`
                        : `ወይም ${uploadedPhotos.length} የተለያዩ ምርቶችን በAI አንድ ላይ ፍጠር`}
                    </span>
                  </button>
                )}

                {uploadedPhotos.length > 0 && (
                  <>
                    <div className="mt-3 grid grid-cols-4 gap-2">
                      {uploadedPhotos.map((src, idx) => (
                        <div
                          key={`upload-${idx}`}
                          className="relative aspect-square overflow-hidden border border-[#DCDCD7] bg-white"
                        >
                          <img src={src} alt={`Upload ${idx + 1}`} className="h-full w-full object-cover" />
                          {perImageColors[idx] && (
                            <span className="absolute right-1 bottom-1 left-1 truncate bg-black/75 px-1 py-0.5 text-center text-[9px] font-medium text-white">
                              {perImageColors[idx]}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setUploadedPhotos((prev) => prev.filter((_, i) => i !== idx));
                              setOriginalUploadedPhotos((prev) => prev.filter((_, i) => i !== idx));
                              setPerImageColors((prev) => prev.filter((_, i) => i !== idx));
                            }}
                            aria-label="Remove photo"
                            className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center bg-black/75 text-[10px] font-bold text-white"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* Free Studio Photo Prep (Original Garment Unchanged) */}
                    <div className="mt-2.5 border border-[#E6E6E2] bg-white p-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#111111]">
                          {language === 'en'
                            ? 'Studio Prep (Original Product Unchanged · Free)'
                            : 'የስቱዲዮ ማስተካከያ (ምርቱን ሳይቀይር)'}
                        </span>
                        <div className="flex items-center gap-1">
                          {(['white', 'ivory', 'stone', 'editorial'] as const).map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setStudioBackdrop(preset)}
                              className={`border px-1.5 py-0.5 text-[10px] font-semibold capitalize ${
                                studioBackdrop === preset
                                  ? 'border-[#111111] bg-[#111111] text-white'
                                  : 'border-[#DCDCD7] bg-[#F7F7F5] text-[#555555]'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={studioPrepping}
                          onClick={() => void handleApplyStudioPrep('cutout')}
                          className="inline-flex items-center gap-1 border border-[#0B0B0A] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B0B0A] hover:bg-[#F7F5F0] disabled:opacity-50"
                        >
                          {studioPrepping ? 'Preparing…' : language === 'en' ? 'Clean BG Cutout' : 'ዳራ አጽዳ'}
                        </button>
                        <button
                          type="button"
                          disabled={studioPrepping}
                          onClick={() => void handleApplyStudioPrep('clean')}
                          className="inline-flex items-center gap-1 border border-[#DCDCD7] bg-[#F7F5F0] px-2.5 py-1 text-[11px] font-semibold text-[#0B0B0A] hover:border-[#0B0B0A] disabled:opacity-50"
                        >
                          {language === 'en' ? 'Frame Original' : 'በፍሬም አስውብ'}
                        </button>
                        <button
                          type="button"
                          disabled={studioPrepping}
                          onClick={() => void handleApplyStudioPrep('lookbook')}
                          className="inline-flex items-center gap-1 bg-[#0B0B0A] px-2.5 py-1 text-[11px] font-semibold text-[#C5A059] hover:opacity-90 disabled:opacity-50"
                        >
                          {language === 'en' ? 'Lookbook Post Card' : 'የማስታወቂያ ፖስት'}
                        </button>
                        {studioAppliedMode !== 'none' && (
                          <>
                            <button
                              type="button"
                              onClick={handleDownloadPrimaryPhoto}
                              className="inline-flex items-center gap-1 border border-[#DCDCD7] bg-[#F7F7F5] px-2 py-1 text-[11px] font-semibold text-[#111111]"
                            >
                              {language === 'en' ? 'Save Post' : 'አውርድ'}
                            </button>
                            <button
                              type="button"
                              onClick={handleRestoreOriginalPhotos}
                              className="inline-flex items-center gap-1 border border-[#DCDCD7] bg-white px-2 py-1 text-[11px] font-semibold text-[#555555]"
                            >
                              {language === 'en' ? 'Restore Original' : 'ዋናውን መልስ'}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </>
                )}

                <input
                  value={aiNote}
                  onChange={(e) => setAiNote(e.target.value)}
                  placeholder={
                    language === 'en'
                      ? 'Optional AI hint (e.g. kids sneakers size 30–35)'
                      : 'አማራጭ የAI ማብራሪያ (ለምሳሌ የልጆች ጫማ)'
                  }
                  className="mt-2.5 w-full border border-[#DCDCD7] bg-white px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
                />

                {detectedSwatches.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[#555555]">
                      {language === 'en' ? 'Detected colors:' : 'የተለዩ ቀለሞች:'}
                    </span>
                    {detectedSwatches.map((swatch, idx) => (
                      <span
                        key={`${swatch.name}-${idx}`}
                        className="inline-flex items-center gap-1 border border-[#DCDCD7] bg-white px-2 py-0.5 text-[11px] font-medium text-[#111111]"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-black/20"
                          style={{ backgroundColor: swatch.hex }}
                        />
                        {swatch.name}
                      </span>
                    ))}
                  </div>
                )}

                {aiSourceUsed && (
                  <p className="mt-2 text-[11px] font-medium text-[#1F5E3B]">
                    {language === 'en' ? `Active AI Source: ${aiSourceUsed}` : `የተጠቀመው AI: ${aiSourceUsed}`}
                  </p>
                )}
                {aiOnlineMatches.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[#555555]">
                      {language === 'en' ? 'Verified Online:' : 'በኦንላይን የተረጋገጠ:'}
                    </span>
                    {aiOnlineMatches.map((match, idx) => (
                      <a
                        key={`${match.uri}-${idx}`}
                        href={match.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="max-w-[180px] truncate border border-[#DCDCD7] bg-white px-2 py-0.5 text-[10px] font-medium text-[#111111] underline hover:border-[#111111]"
                      >
                        {match.title || 'Online match'}
                      </a>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-3.5 space-y-2.5">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={t.productName}
                    className="min-w-0 w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                  <input
                    value={newBrand}
                    onChange={(e) => setNewBrand(e.target.value)}
                    placeholder={language === 'en' ? 'Brand (e.g. Belika Studio)' : 'ብራንድ'}
                    className="min-w-0 w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                </div>
                <input
                  value={newNameAm}
                  onChange={(e) => setNewNameAm(e.target.value)}
                  placeholder={t.productNameAm}
                  className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                />

                <div>
                  <span className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.05em] text-[#555555]">
                    <span>{t.department}</span>
                    {isBranchScoped && scopedBranch && (
                      <span className="text-[10px] font-semibold normal-case text-[#9E3B2B]">
                        Locked to {scopedBranch} staff
                      </span>
                    )}
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['Men', 'Women', 'Kids'] as const).map((choice) => {
                      const lockedOut = Boolean(isBranchScoped && scopedBranch && choice !== scopedBranch);
                      return (
                        <button
                          key={choice}
                          type="button"
                          disabled={lockedOut}
                          onClick={() => setNewDepartment(choice)}
                          className={`min-h-[36px] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            newDepartment === choice
                              ? 'border-[#111111] bg-[#111111] text-white'
                              : lockedOut
                                ? 'cursor-not-allowed border-[#E6E6E2] bg-[#F7F7F5] text-[#A0A09C]'
                                : 'border-[#DCDCD7] bg-white text-[#111111] hover:border-[#111111]'
                          }`}
                        >
                          {departmentLabel(choice)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="min-w-0">
                    <label className="mb-1 block text-[11px] font-semibold text-[#555555]">
                      {t.categoryLabel}
                    </label>
                    <select
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      className="min-h-[38px] w-full border border-[#DCDCD7] bg-[#F7F7F5] px-2.5 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                    >
                      {uploadDepartmentCategories.map((cat) => (
                        <option key={cat.id} value={cat.name}>
                          {language === 'en' ? cat.name : cat.nameAm}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="mb-1 block text-[11px] font-semibold text-[#555555]">
                      {language === 'en' ? 'Badge' : 'መለያ'}
                    </label>
                    <select
                      value={newBadge}
                      onChange={(e) => setNewBadge(e.target.value as any)}
                      className="min-h-[38px] w-full border border-[#DCDCD7] bg-[#F7F7F5] px-2.5 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                    >
                      <option value="New">New</option>
                      <option value="Trending">Trending</option>
                      <option value="Flash Drop">Flash Drop</option>
                      <option value="Staple">Staple</option>
                      <option value="Handmade">Handmade</option>
                      <option value="">None</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    value={newFabric}
                    onChange={(e) => setNewFabric(e.target.value)}
                    placeholder={language === 'en' ? 'Material / Fabric' : 'የጨርቅ አይነት'}
                    className="min-w-0 w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                  <input
                    value={newCareInstructions}
                    onChange={(e) => setNewCareInstructions(e.target.value)}
                    placeholder={language === 'en' ? 'Care instructions (opt.)' : 'የማጠቢያ መመሪያ'}
                    className="min-w-0 w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                </div>

                {/* Manual Merchant Details: Price + Interactive Color → Size → Quantity Builder */}
                <div className="space-y-3 border border-[#E6E6E2] bg-[#F7F7F5] p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#C83228]">
                    {language === 'en'
                      ? 'Manual Pricing & Color → Size → Qty Builder'
                      : 'ዋጋ እና በቀለም መጠን እና ብዛት መምረጫ'}
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      value={newPrice}
                      onChange={(e) => setNewPrice(e.target.value)}
                      placeholder={t.priceETB}
                      type="number"
                      min={1}
                      className="min-w-0 w-full border border-[#DCDCD7] bg-white px-3 py-2 text-xs text-[#111111] tabular-nums focus:border-[#111111] focus:outline-none"
                    />
                    <input
                      value={newComparePrice}
                      onChange={(e) => setNewComparePrice(e.target.value)}
                      placeholder={language === 'en' ? 'Old price (opt.)' : 'የቀድሞ ዋጋ'}
                      type="number"
                      min={1}
                      className="min-w-0 w-full border border-[#DCDCD7] bg-white px-3 py-2 text-xs text-[#111111] tabular-nums focus:border-[#111111] focus:outline-none"
                    />
                  </div>

                  {/* Step 1: Select / Add Color */}
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-bold text-[#111111]">
                      {language === 'en' ? '1. Select or Add Color:' : '1. ቀለም ይምረጡ ወይም ይጨምሩ፡'}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.keys(variantMatrix).map((clr) => (
                        <div key={clr} className="inline-flex items-center">
                          <button
                            type="button"
                            onClick={() => setActiveBuilderColor(clr)}
                            className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-[11px] font-semibold ${
                              activeBuilderColor === clr
                                ? 'border-[#111111] bg-[#111111] text-white'
                                : 'border-[#DCDCD7] bg-white text-[#111111]'
                            }`}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full border border-black/20"
                              style={{ backgroundColor: colorSwatchHex(clr) }}
                            />
                            <span>{clr}</span>
                          </button>
                          {Object.keys(variantMatrix).length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setVariantMatrix((prev) => {
                                  const next = { ...prev };
                                  delete next[clr];
                                  return next;
                                });
                                const remaining = Object.keys(variantMatrix).filter((k) => k !== clr);
                                if (activeBuilderColor === clr && remaining[0]) {
                                  setActiveBuilderColor(remaining[0]);
                                }
                              }}
                              className="border border-l-0 border-[#DCDCD7] bg-white px-1.5 py-1 text-[11px] font-bold text-[#C83228]"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {['Black', 'White', 'Ivory Cream', 'Tan', 'Navy', 'Olive Green', 'Terracotta', 'Grey']
                        .filter((c) => !variantMatrix[c])
                        .slice(0, 5)
                        .map((quickClr) => (
                          <button
                            key={quickClr}
                            type="button"
                            onClick={() => handleAddBuilderColor(quickClr)}
                            className="inline-flex items-center gap-1 border border-dashed border-[#DCDCD7] bg-white px-2 py-0.5 text-[10px] font-medium text-[#555555] hover:border-[#111111] hover:text-[#111111]"
                          >
                            + {quickClr}
                          </button>
                        ))}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        value={customColorInput}
                        onChange={(e) => setCustomColorInput(e.target.value)}
                        placeholder={language === 'en' ? 'Custom color name…' : 'ሌላ ቀለም…'}
                        className="min-w-0 flex-1 border border-[#DCDCD7] bg-white px-2.5 py-1.5 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddBuilderColor(customColorInput)}
                        className="shrink-0 bg-[#111111] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#2B2B2B]"
                      >
                        + {language === 'en' ? 'Add' : 'ጨምር'}
                      </button>
                    </div>
                  </div>

                  {/* Step 2: Toggle Sizes for Selected Color + Set Qty */}
                  {activeBuilderColor && (
                    <div className="space-y-2 border-t border-[#E6E6E2] pt-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#111111]">
                          {language === 'en'
                            ? `2. Sizes & Qty for ${activeBuilderColor}:`
                            : `2. ለ${activeBuilderColor} መጠን እና ብዛት፡`}
                        </span>
                        <select
                          value={sizePresetGroup}
                          onChange={(e) =>
                            setSizePresetGroup(e.target.value as typeof sizePresetGroup)
                          }
                          className="border border-[#DCDCD7] bg-white px-2 py-1 text-[10px] font-semibold text-[#111111]"
                        >
                          <option value="apparel">Apparel (XS–3XL)</option>
                          <option value="shoes">Shoes (EU 28–43)</option>
                          <option value="kidsApparel">Kids (2Y–12Y)</option>
                          <option value="free">Free Size</option>
                        </select>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {SIZE_PRESETS[sizePresetGroup].map((sz) => {
                          const selected = variantMatrix[activeBuilderColor]?.[sz] !== undefined;
                          return (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => handleToggleBuilderSize(activeBuilderColor, sz)}
                              className={`min-w-[34px] border px-2 py-1 text-[11px] font-bold transition-colors ${
                                selected
                                  ? 'border-[#C83228] bg-[#C83228] text-white'
                                  : 'border-[#DCDCD7] bg-white text-[#555555] hover:border-[#111111] hover:text-[#111111]'
                              }`}
                            >
                              {sz}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          value={customSizeInput}
                          onChange={(e) => setCustomSizeInput(e.target.value)}
                          placeholder={language === 'en' ? 'Other size…' : 'ሌላ መጠን…'}
                          className="w-24 border border-[#DCDCD7] bg-white px-2 py-1 text-[11px] text-[#111111] focus:border-[#111111] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (customSizeInput.trim()) {
                              handleToggleBuilderSize(activeBuilderColor, customSizeInput.trim());
                              setCustomSizeInput('');
                            }
                          }}
                          className="border border-[#DCDCD7] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#111111] hover:border-[#111111]"
                        >
                          + Size
                        </button>
                        <div className="ml-auto flex items-center gap-1">
                          <span className="text-[10px] text-[#767676]">Default qty:</span>
                          <input
                            type="number"
                            min={1}
                            value={bulkQtyInput}
                            onChange={(e) => setBulkQtyInput(e.target.value)}
                            className="w-12 border border-[#DCDCD7] bg-white px-1.5 py-1 text-center text-[11px] tabular-nums"
                          />
                        </div>
                      </div>

                      {/* Quantity steppers per chosen size for this color */}
                      {Object.keys(variantMatrix[activeBuilderColor] || {}).length > 0 && (
                        <div className="grid grid-cols-2 gap-1.5 pt-1">
                          {Object.entries(variantMatrix[activeBuilderColor] || {}).map(([sz, qty]) => (
                            <div
                              key={`${activeBuilderColor}-${sz}`}
                              className="flex items-center justify-between border border-[#E6E6E2] bg-white px-2.5 py-1 text-[11px]"
                            >
                              <span className="font-bold text-[#111111]">{sz}</span>
                              <div className="flex items-center gap-1">
                                <span className="text-[10px] text-[#767676]">Qty:</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={qty}
                                  onChange={(e) =>
                                    handleSetBuilderQty(
                                      activeBuilderColor,
                                      sz,
                                      Number.parseInt(e.target.value || '0', 10) || 0,
                                    )
                                  }
                                  className="w-12 border border-[#DCDCD7] bg-[#F7F7F5] px-1 py-0.5 text-center font-bold tabular-nums"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <input
                  value={newStyleTags}
                  onChange={(e) => setNewStyleTags(e.target.value)}
                  placeholder={
                    language === 'en' ? 'Style tags (comma separated)' : 'መለያ ቃላት (በኮማ)'
                  }
                  className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                />



                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleSaveProduct(false)}
                    className="min-h-[42px] border border-[#111111] bg-white px-3 py-2 text-xs font-bold uppercase tracking-[0.05em] text-[#111111] transition-colors hover:bg-[#F7F7F5]"
                  >
                    {t.addDraft}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveProduct(true)}
                    className="min-h-[42px] bg-[#C83228] px-3 py-2 text-xs font-bold uppercase tracking-[0.05em] text-white transition-colors hover:bg-[#A6251D]"
                  >
                    {isOwner
                      ? t.publishNow
                      : language === 'en'
                        ? 'Submit for Approval'
                        : 'ለማረጋገጫ ላክ'}
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-5 border border-[#E6E6E2] bg-white p-4">
              <h3 className="text-xs font-bold uppercase tracking-[0.07em] text-[#111111]">
                {t.inventoryHistory}
              </h3>
              {movements.length === 0 ? (
                <p className="mt-2 text-xs text-[#767676]">{t.noMovements}</p>
              ) : (
                <ul className="mt-2.5 divide-y divide-[#F1F1EE] text-xs">
                  {movements.slice(0, 15).map((movement) => {
                    const product = products.find((item) => item.id === movement.productId);
                    const variant = product?.variants?.find((item) => item.id === movement.variantId);
                    return (
                      <li key={movement.id} className="flex items-center justify-between gap-2 py-2">
                        <div className="min-w-0 truncate">
                          <span className="font-semibold text-[#111111]">
                            {product?.name ?? movement.productId}
                          </span>
                          <span className="text-[#767676]">
                            {' '}
                            · {variant?.size ?? ''} {variant?.color ?? ''} ({movement.kind})
                          </span>
                        </div>
                        <span
                          className={`shrink-0 font-bold tabular-nums ${
                            movement.quantity > 0 ? 'text-[#1F5E3B]' : 'text-[#C83228]'
                          }`}
                        >
                          {movement.quantity > 0 ? '+' : ''}
                          {movement.quantity}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          <div className="space-y-3 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-[0.08em] text-[#111111]">{t.stock}</h2>
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                <select
                  value={isBranchScoped && scopedBranch ? scopedBranch : stockDeptFilter}
                  disabled={isBranchScoped}
                  onChange={(e) => setStockDeptFilter(e.target.value as Department)}
                  className="min-h-[36px] border border-[#DCDCD7] bg-white px-2.5 text-xs font-semibold text-[#111111] disabled:bg-[#F7F7F5]"
                >
                  {isBranchScoped && scopedBranch ? (
                    <option value={scopedBranch}>{scopedBranch}</option>
                  ) : (
                    <>
                      <option value="All">{t.all}</option>
                      <option value="Women">{t.women}</option>
                      <option value="Men">{t.men}</option>
                      <option value="Kids">{t.kids}</option>
                    </>
                  )}
                </select>
                <div className="relative min-w-0 flex-1 sm:w-44 sm:flex-initial">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#767676]" />
                  <input
                    value={stockQuery}
                    onChange={(e) => setStockQuery(e.target.value)}
                    placeholder={language === 'en' ? 'Filter stock…' : 'ክምችት ፈልግ…'}
                    className="min-h-[36px] w-full border border-[#DCDCD7] bg-white pr-3 pl-8 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setApprovalFilter((cur) => (cur === 'pending_approval' ? 'all' : 'pending_approval'))
                  }
                  className={`min-h-[36px] border px-3 text-xs font-semibold transition-colors ${
                    approvalFilter === 'pending_approval'
                      ? 'border-[#C5A059] bg-[#C5A059] text-[#0B0B0A]'
                      : pendingApprovalProducts.length > 0
                        ? 'border-[#C5A059] bg-[#FAF6EC] text-[#8B6418]'
                        : 'border-[#DCDCD7] bg-white text-[#555555] hover:border-[#111111]'
                  }`}
                >
                  {language === 'en'
                    ? `Pending Approval (${pendingApprovalProducts.length})`
                    : `ማረጋገጫ (${pendingApprovalProducts.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setLowStockOnly((v) => !v)}
                  className={`min-h-[36px] border px-3 text-xs font-semibold transition-colors ${
                    lowStockOnly
                      ? 'border-[#C83228] bg-[#FDF2F2] text-[#C83228]'
                      : 'border-[#DCDCD7] bg-white text-[#555555] hover:border-[#111111]'
                  }`}
                >
                  {language === 'en' ? 'Low Stock ≤2' : 'ዝቅተኛ ክምችት'}
                </button>
              </div>
            </div>

            {filteredStockProducts.map((product) => {
              const isExpanded = Boolean(expandedProducts[product.id]);
              const totalStock = (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0);
              const approval = product.approvalStatus ?? 'approved';
              return (
                <div
                  key={product.id}
                  className="overflow-hidden border border-[#E6E6E2] bg-white transition-colors"
                >
                  <div
                    onClick={() =>
                      setExpandedProducts((prev) => ({ ...prev, [product.id]: !prev[product.id] }))
                    }
                    className="flex cursor-pointer flex-wrap items-center justify-between gap-2.5 p-3.5 transition-colors hover:bg-[#F7F7F5]/70"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {product.images?.[0] && (
                        <img
                          src={product.images[0]}
                          alt={product.name}
                          className="h-14 w-11 shrink-0 border border-[#E6E6E2] object-cover"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="truncate text-sm font-bold text-[#111111]">
                            {language === 'en' ? product.name : product.nameAm}
                          </h3>
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                              totalStock <= 2
                                ? 'bg-[#FDF2F2] text-[#C83228]'
                                : 'bg-[#F7F7F5] text-[#111111]'
                            }`}
                          >
                            Stock: {totalStock}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                              approval === 'approved'
                                ? 'bg-[#EBF5EE] text-[#2E5A44]'
                                : approval === 'rejected'
                                  ? 'bg-[#FDF2F2] text-[#9E3B2B]'
                                  : 'bg-[#FAF6EC] text-[#8B6418]'
                            }`}
                          >
                            {approval === 'approved'
                              ? 'Approved'
                              : approval === 'rejected'
                                ? 'Rejected'
                                : 'Pending Approval'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#767676]">
                          {product.department} · {product.category} ·{' '}
                          {product.status === 'draft' ? t.draft : t.published} ·{' '}
                          <span className="font-bold text-[#111111] tabular-nums">
                            ETB {product.price.toLocaleString('en-US')}
                          </span>
                        </p>
                        {approval === 'rejected' && product.approvalNote && (
                          <p className="mt-0.5 text-[11px] font-medium text-[#9E3B2B]">
                            Rejection note: {product.approvalNote}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      {isOwner && approval !== 'approved' && onApproveProduct && (
                        <>
                          <button
                            type="button"
                            disabled={approvingProductId === product.id}
                            onClick={async () => {
                              setApprovingProductId(product.id);
                              const res = await onApproveProduct(product.id, 'approved');
                              setApprovingProductId(null);
                              if (!res.ok && res.message) {
                                setFeedback({ type: 'error', text: res.message });
                              } else {
                                setFeedback({
                                  type: 'info',
                                  text: `Approved & published "${product.name}" to customer catalog.`,
                                });
                              }
                            }}
                            className="inline-flex min-h-[34px] items-center gap-1 bg-[#2E5A44] px-2.5 py-1 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{language === 'en' ? 'Approve & Publish' : 'አጽድቅ'}</span>
                          </button>
                          {approval === 'pending_approval' && (
                            <button
                              type="button"
                              onClick={() =>
                                setRejectingProductId((cur) => (cur === product.id ? null : product.id))
                              }
                              className="inline-flex min-h-[34px] items-center gap-1 border border-[#9E3B2B]/40 bg-[#FDF2F2] px-2.5 py-1 text-xs font-semibold text-[#9E3B2B] hover:bg-[#FCE8E8]"
                            >
                              <span>{language === 'en' ? 'Reject' : 'ውድቅ'}</span>
                            </button>
                          )}
                        </>
                      )}
                      {product.status === 'draft' && (isOwner || approval === 'approved') && (
                        <button
                          type="button"
                          onClick={() =>
                            setProducts((current) =>
                              current.map((item) =>
                                item.id === product.id ? { ...item, status: 'published' } : item,
                              ),
                            )
                          }
                          className="inline-flex min-h-[34px] items-center gap-1 bg-[#111111] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#2B2B2B]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{t.verifyPublish}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingProduct({ ...product })}
                        className="inline-flex min-h-[34px] items-center gap-1 border border-[#DCDCD7] bg-[#F7F7F5] px-2.5 py-1 text-xs font-semibold text-[#111111] hover:border-[#111111]"
                        title="Edit product"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{language === 'en' ? 'Edit' : 'አርም'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setProducts((current) => current.filter((item) => item.id !== product.id));
                          setFeedback({
                            type: 'info',
                            text:
                              language === 'en'
                                ? `Deleted "${product.name}" from catalog.`
                                : `"${product.nameAm}" ተሰርዟል።`,
                          });
                        }}
                        className="inline-flex min-h-[34px] items-center gap-1 border border-[#C83228]/30 bg-[#FDF2F2] px-2.5 py-1 text-xs font-semibold text-[#C83228] hover:bg-[#FCE8E8]"
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedProducts((prev) => ({ ...prev, [product.id]: !prev[product.id] }))
                        }
                        className="min-h-[34px] border border-[#E6E6E2] bg-[#F7F7F5] px-2.5 py-1 text-xs font-bold text-[#555555] transition-colors hover:border-[#111111] hover:text-[#111111]"
                      >
                        {isExpanded ? '▲ Hide' : '▼ Stock'}
                      </button>
                    </div>
                  </div>

                  {isOwner && rejectingProductId === product.id && onApproveProduct && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-[#E6E6E2] bg-[#FDF2F2] px-3.5 py-2.5 text-xs">
                      <input
                        value={rejectNotes[product.id] ?? ''}
                        onChange={(e) =>
                          setRejectNotes((prev) => ({ ...prev, [product.id]: e.target.value }))
                        }
                        placeholder="Reason for rejection (e.g. unclear photo, adjust price)"
                        className="min-w-[200px] flex-1 border border-[#9E3B2B]/40 bg-white px-2.5 py-1.5 text-xs text-[#0B0B0A] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await onApproveProduct(
                            product.id,
                            'rejected',
                            rejectNotes[product.id]?.trim() || 'Needs revision before publishing',
                          );
                          if (res.ok) {
                            setRejectingProductId(null);
                            setFeedback({ type: 'info', text: `Marked "${product.name}" as rejected.` });
                          } else if (res.message) {
                            setFeedback({ type: 'error', text: res.message });
                          }
                        }}
                        className="bg-[#9E3B2B] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90"
                      >
                        Confirm Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectingProductId(null)}
                        className="border border-[#DCDCD7] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#555555]"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {isExpanded && (() => {
                    const variants = product.variants ?? [];
                    const sizeGroups: Record<string, ProductVariant[]> = {};
                    variants.forEach((v) => {
                      const s = v.size?.trim() || 'Standard';
                      if (!sizeGroups[s]) sizeGroups[s] = [];
                      sizeGroups[s].push(v);
                    });
                    const sizeNames = Object.keys(sizeGroups);

                    return (
                      <div className="space-y-3 border-t border-[#E6E6E2] bg-[#F7F7F5]/60 p-3.5">
                        <div className="flex items-center justify-between text-xs text-[#555555]">
                          <span className="font-bold text-[#111111]">
                            {language === 'en'
                              ? `Sizes (${sizeNames.length}) · Tap size for colors`
                              : `መጠኖች (${sizeNames.length}) · ቀለሞችን ለማየት መጠንን ጠቅ ያድርጉ`}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setShowAddSizeForProduct((cur) => (cur === product.id ? null : product.id))
                            }
                            className="inline-flex items-center gap-1 border border-[#DCDCD7] bg-white px-2.5 py-1 text-xs font-semibold text-[#111111] hover:border-[#111111]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>{language === 'en' ? 'Add Size' : 'አዲስ መጠን'}</span>
                          </button>
                        </div>

                        {showAddSizeForProduct === product.id && (
                          <div className="space-y-2.5 border border-[#DCDCD7] bg-white p-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-[#111111]">
                                {language === 'en' ? 'Add New Size Variant' : 'አዲስ መጠን ጨምር'}
                              </span>
                              <button
                                type="button"
                                onClick={() => setShowAddSizeForProduct(null)}
                                className="text-[11px] font-semibold text-[#767676] hover:text-[#111111]"
                              >
                                {language === 'en' ? 'Cancel' : 'ይቅር'}
                              </button>
                            </div>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                              <div>
                                <label className="mb-1 block text-[10px] font-semibold text-[#767676]">
                                  {language === 'en' ? 'Size (e.g. S, M, XL, 38)' : 'መጠን'}
                                </label>
                                <input
                                  type="text"
                                  placeholder="e.g. XL"
                                  value={newSizeName}
                                  onChange={(e) => setNewSizeName(e.target.value)}
                                  className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-2.5 py-1.5 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-[10px] font-semibold text-[#767676]">
                                  {language === 'en' ? 'Initial Color' : 'የመጀመሪያ ቀለም'}
                                </label>
                                <input
                                  type="text"
                                  placeholder="e.g. Black / Navy"
                                  value={newSizeColor}
                                  onChange={(e) => setNewSizeColor(e.target.value)}
                                  className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-2.5 py-1.5 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-[10px] font-semibold text-[#767676]">
                                  {language === 'en' ? 'Stock Quantity' : 'ብዛት'}
                                </label>
                                <div className="flex gap-1.5">
                                  <input
                                    type="number"
                                    min="0"
                                    value={newSizeStock}
                                    onChange={(e) => setNewSizeStock(e.target.value)}
                                    className="w-20 border border-[#DCDCD7] bg-[#F7F7F5] px-2 py-1.5 text-xs text-[#111111] tabular-nums focus:border-[#111111] focus:bg-white focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleAddSizeToProduct(product.id)}
                                    className="flex-1 bg-[#111111] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2B2B2B]"
                                  >
                                    {language === 'en' ? 'Save' : 'አስቀምጥ'}
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

                        {sizeNames.length === 0 ? (
                          <div className="border border-dashed border-[#DCDCD7] bg-white p-4 text-center text-xs text-[#767676]">
                            {language === 'en' ? 'No sizes or stock variants yet.' : 'ምንም መጠኖች ወይም ቀለሞች አልተጨመሩም።'}
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {sizeNames.map((sizeName) => {
                              const sizeKey = `${product.id}::${sizeName}`;
                              const isSizeExpanded = Boolean(expandedSizes[sizeKey]);
                              const colorVariants = sizeGroups[sizeName];
                              const sizeTotalStock = colorVariants.reduce((sum, v) => sum + v.stock, 0);
                              const addInput = addColorInputs[sizeKey] || { color: '', stock: '1' };

                              return (
                                <div
                                  key={sizeKey}
                                  className="overflow-hidden border border-[#E6E6E2] bg-white transition-colors"
                                >
                                  <div
                                    onClick={() =>
                                      setExpandedSizes((prev) => ({
                                        ...prev,
                                        [sizeKey]: !prev[sizeKey],
                                      }))
                                    }
                                    className="flex cursor-pointer select-none items-center justify-between gap-2 p-2.5 transition-colors hover:bg-[#F7F7F5]"
                                  >
                                    <div className="flex items-center gap-2">
                                      <div className="flex h-6 w-6 items-center justify-center border border-[#E6E6E2] bg-[#F7F7F5] text-[#111111]">
                                        {isSizeExpanded ? (
                                          <ChevronDown className="h-3.5 w-3.5 text-[#111111]" />
                                        ) : (
                                          <ChevronRight className="h-3.5 w-3.5 text-[#767676]" />
                                        )}
                                      </div>
                                      <span className="bg-[#111111] px-2 py-0.5 text-xs font-bold tracking-wide text-white">
                                        {sizeName}
                                      </span>
                                      <span className="text-xs font-medium text-[#555555]">
                                        {colorVariants.length} {colorVariants.length === 1 ? 'color' : 'colors'}
                                      </span>
                                      <div className="ml-1 hidden items-center gap-1 sm:flex">
                                        {colorVariants.map((v) => (
                                          <span
                                            key={v.id}
                                            title={`${v.color} (${v.stock})`}
                                            className="h-2.5 w-2.5 rounded-full border border-black/20"
                                            style={{ backgroundColor: colorSwatchHex(v.color) }}
                                          />
                                        ))}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                      <span
                                        className={`px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                                          sizeTotalStock > 0
                                            ? 'bg-[#EBF5EE] text-[#1F5E3B]'
                                            : 'bg-[#FDF2F2] text-[#C83228]'
                                        }`}
                                      >
                                        Total: {sizeTotalStock}
                                      </span>
                                      <span className="text-[11px] font-semibold text-[#767676]">
                                        {isSizeExpanded ? '▲ Fold' : '▼ Colors'}
                                      </span>
                                    </div>
                                  </div>

                                  {isSizeExpanded && (
                                    <div className="space-y-3 border-t border-[#E6E6E2] bg-[#F7F7F5]/50 p-3">
                                      <div className="divide-y divide-[#E6E6E2] space-y-1.5">
                                        {colorVariants.map((variant) => (
                                          <div
                                            key={variant.id}
                                            className="flex items-center justify-between gap-2 pt-1.5 text-xs first:pt-0"
                                          >
                                            <div className="flex items-center gap-2">
                                              <span
                                                className="h-4 w-4 shrink-0 rounded-full border border-black/25"
                                                style={{ backgroundColor: colorSwatchHex(variant.color) }}
                                              />
                                              <div>
                                                <span className="font-semibold text-[#111111]">
                                                  {variant.color}
                                                </span>
                                                <span
                                                  className={`ml-2 px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                                                    variant.stock > 0
                                                      ? 'bg-[#EBF5EE] text-[#1F5E3B]'
                                                      : 'bg-[#FDF2F2] text-[#C83228]'
                                                  }`}
                                                >
                                                  {t.stock}: {variant.stock}
                                                </span>
                                              </div>
                                            </div>

                                            <div className="flex items-center gap-1.5">
                                              <button
                                                type="button"
                                                title="Add 1 to stock"
                                                onClick={() => {
                                                  const res = onAdjustStock(product.id, variant.id, 1, 'restock');
                                                  if (!res.ok && res.message) {
                                                    setFeedback({ type: 'error', text: res.message });
                                                  }
                                                }}
                                                className="min-h-[28px] min-w-[32px] bg-[#EBF5EE] px-2 py-0.5 text-xs font-bold text-[#1F5E3B] hover:bg-[#DCEEE2] active:scale-95"
                                              >
                                                +1
                                              </button>
                                              <button
                                                type="button"
                                                title="Decrease stock by 1"
                                                onClick={() => {
                                                  const res = onAdjustStock(product.id, variant.id, -1, 'sale');
                                                  if (!res.ok && res.message) {
                                                    setFeedback({ type: 'error', text: res.message });
                                                  }
                                                }}
                                                className="min-h-[28px] min-w-[32px] bg-[#FDF2F2] px-2 py-0.5 text-xs font-bold text-[#C83228] hover:bg-[#FCE8E8] active:scale-95"
                                              >
                                                −1
                                              </button>
                                              <button
                                                type="button"
                                                title="Remove this color variant"
                                                onClick={() =>
                                                  handleRemoveVariant(
                                                    product.id,
                                                    variant.id,
                                                    variant.size,
                                                    variant.color,
                                                  )
                                                }
                                                className="p-1 text-[#C83228] hover:bg-[#FDF2F2]"
                                              >
                                                <Trash2 className="h-3 w-3" />
                                              </button>
                                            </div>
                                          </div>
                                        ))}
                                      </div>

                                      <div className="mt-2 border border-[#DCDCD7] bg-white p-2.5">
                                        <div className="mb-1.5 flex items-center justify-between">
                                          <span className="text-[11px] font-bold text-[#111111]">
                                            {language === 'en'
                                              ? `+ Add Color to Size ${sizeName}`
                                              : `+ ወደ መጠን ${sizeName} ቀለም ጨምር`}
                                          </span>
                                        </div>

                                        {product.colorSwatches && product.colorSwatches.length > 0 && (
                                          <div className="mb-2 flex flex-wrap items-center gap-1.5">
                                            <span className="text-[10px] text-[#767676]">Quick pick:</span>
                                            {product.colorSwatches.map((swatch) => {
                                              const alreadyInSize = colorVariants.some(
                                                (v) => v.color.toLowerCase() === swatch.name.toLowerCase(),
                                              );
                                              return (
                                                <button
                                                  key={swatch.name}
                                                  type="button"
                                                  onClick={() =>
                                                    setAddColorInputs((prev) => ({
                                                      ...prev,
                                                      [sizeKey]: {
                                                        color: swatch.name,
                                                        stock: prev[sizeKey]?.stock || '1',
                                                      },
                                                    }))
                                                  }
                                                  className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                                                    addInput.color.toLowerCase() === swatch.name.toLowerCase()
                                                      ? 'border-[#111111] bg-[#111111] text-white'
                                                      : alreadyInSize
                                                        ? 'border-[#E6E6E2] bg-[#F7F7F5] text-[#767676]'
                                                        : 'border-[#DCDCD7] bg-[#F7F7F5] text-[#111111] hover:border-[#111111]'
                                                  }`}
                                                >
                                                  <span
                                                    className="h-2 w-2 rounded-full border border-black/20"
                                                    style={{ backgroundColor: swatch.hex }}
                                                  />
                                                  <span>{swatch.name}</span>
                                                </button>
                                              );
                                            })}
                                          </div>
                                        )}

                                        <div className="flex flex-wrap items-center gap-2">
                                          <input
                                            type="text"
                                            placeholder={
                                              language === 'en'
                                                ? 'Color name (e.g. Navy, Beige)'
                                                : 'የቀለም ስም'
                                            }
                                            value={addInput.color}
                                            onChange={(e) =>
                                              setAddColorInputs((prev) => ({
                                                ...prev,
                                                [sizeKey]: {
                                                  color: e.target.value,
                                                  stock: prev[sizeKey]?.stock || '1',
                                                },
                                              }))
                                            }
                                            className="min-w-[130px] flex-1 border border-[#DCDCD7] bg-[#F7F7F5] px-2.5 py-1 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                                          />
                                          <div className="flex items-center gap-1">
                                            <span className="text-[10px] text-[#767676]">Qty:</span>
                                            <input
                                              type="number"
                                              min="0"
                                              value={addInput.stock}
                                              onChange={(e) =>
                                                setAddColorInputs((prev) => ({
                                                  ...prev,
                                                  [sizeKey]: {
                                                    color: prev[sizeKey]?.color || '',
                                                    stock: e.target.value,
                                                  },
                                                }))
                                              }
                                              className="w-14 border border-[#DCDCD7] bg-[#F7F7F5] px-2 py-1 text-center text-xs text-[#111111] tabular-nums focus:border-[#111111] focus:bg-white focus:outline-none"
                                            />
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => handleAddColorToSize(product.id, sizeName)}
                                            className="inline-flex items-center gap-1 bg-[#111111] px-3 py-1 text-xs font-semibold text-white hover:bg-[#2B2B2B] active:scale-95"
                                          >
                                            <Plus className="h-3 w-3" />
                                            <span>{language === 'en' ? 'Add Color' : 'ቀለም ጨምር'}</span>
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Edit Existing Product Modal */}
      {editingProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-4 backdrop-blur-xs"
          onClick={() => setEditingProduct(null)}
        >
          <form
            onSubmit={handleSaveEditedProduct}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto border border-[#E6E6E2] bg-white p-4 sm:p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#E6E6E2] pb-3">
              <h3 className="font-display text-xl font-semibold text-[#111111]">
                {language === 'en' ? 'Edit Product Details' : 'ምርት ያርሙ'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="flex h-8 w-8 items-center justify-center border border-[#DCDCD7] bg-white text-[#111111] hover:border-[#111111]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              {/* Photos */}
              <div className="border border-[#E6E6E2] bg-[#F7F7F5] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#555555]">
                    {language === 'en' ? 'Product Photos' : 'የምርት ፎቶዎች'}
                  </span>
                  <button
                    type="button"
                    onClick={() => editPhotoInputRef.current?.click()}
                    className="inline-flex items-center gap-1 border border-[#DCDCD7] bg-white px-2.5 py-1 text-xs font-semibold text-[#111111] hover:border-[#111111]"
                  >
                    <ImagePlus className="h-3.5 w-3.5 text-[#C83228]" />
                    <span>+ {language === 'en' ? 'Add Photo' : 'ፎቶ ጨምር'}</span>
                  </button>
                  <input
                    ref={editPhotoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => void handleEditPhotoUpload(e)}
                    className="hidden"
                  />
                </div>
                {(editingProduct.images ?? []).length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {(editingProduct.images ?? []).map((src, idx) => (
                      <div key={`edit-img-${idx}`} className="relative h-16 w-16 overflow-hidden border border-[#DCDCD7] bg-white">
                        <img src={src} alt="Product" className="h-full w-full object-cover" />
                        <button
                          type="button"
                          onClick={() =>
                            setEditingProduct({
                              ...editingProduct,
                              images: (editingProduct.images ?? []).filter((_, i) => i !== idx),
                            })
                          }
                          className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center bg-black/75 text-[10px] text-white"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#555555]">{t.productName}</label>
                  <input
                    value={editingProduct.name}
                    onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                    className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#555555]">{t.productNameAm}</label>
                  <input
                    value={editingProduct.nameAm}
                    onChange={(e) => setEditingProduct({ ...editingProduct, nameAm: e.target.value })}
                    className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#555555]">
                    {language === 'en' ? 'Brand' : 'ብራንድ'}
                  </label>
                  <input
                    value={editingProduct.brand ?? ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, brand: e.target.value })}
                    className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#555555]">{t.priceETB}</label>
                  <input
                    type="number"
                    min={1}
                    value={editingProduct.price}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, price: Number(e.target.value) })
                    }
                    className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] tabular-nums focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#555555]">
                    {language === 'en' ? 'Compare-at Price' : 'የቀድሞ ዋጋ'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingProduct.compareAtPrice ?? ''}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        compareAtPrice: e.target.value ? Number(e.target.value) : undefined,
                      })
                    }
                    className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] tabular-nums focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#555555]">{t.department}</label>
                  <select
                    disabled={isBranchScoped}
                    value={scopedBranch ?? editingProduct.department}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        department: e.target.value as Exclude<Department, 'All'>,
                      })
                    }
                    className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-2.5 py-2 text-xs text-[#111111] focus:border-[#111111] focus:outline-none disabled:opacity-70"
                  >
                    {isBranchScoped && scopedBranch ? (
                      <option value={scopedBranch}>{scopedBranch}</option>
                    ) : (
                      <>
                        <option value="Women">Women</option>
                        <option value="Men">Men</option>
                        <option value="Kids">Kids</option>
                      </>
                    )}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#555555]">{t.categoryLabel}</label>
                  <select
                    value={editingProduct.category}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, category: e.target.value })
                    }
                    className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-2.5 py-2 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.name}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#555555]">
                    {language === 'en' ? 'Badge' : 'መለያ'}
                  </label>
                  <select
                    value={editingProduct.badge ?? ''}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        badge: (e.target.value || undefined) as Product['badge'],
                      })
                    }
                    className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-2.5 py-2 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
                  >
                    <option value="">None</option>
                    <option value="New">New</option>
                    <option value="Trending">Trending</option>
                    <option value="Flash Drop">Flash Drop</option>
                    <option value="Staple">Staple</option>
                    <option value="Handmade">Handmade</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#555555]">
                    {language === 'en' ? 'Fabric / Material' : 'ጨርቅ'}
                  </label>
                  <input
                    value={editingProduct.fabric ?? ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, fabric: e.target.value })}
                    className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#555555]">
                    {language === 'en' ? 'Care Instructions' : 'የማጠቢያ መመሪያ'}
                  </label>
                  <input
                    value={editingProduct.careInstructions ?? ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, careInstructions: e.target.value })
                    }
                    className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#555555]">
                  {language === 'en' ? 'Fit Guidance (English)' : 'የልክ መመሪያ'}
                </label>
                <input
                  value={editingProduct.sizeGuidance}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, sizeGuidance: e.target.value })
                  }
                  className="w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                />
              </div>



              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="min-h-[42px] flex-1 border border-[#111111] bg-white text-xs font-bold uppercase tracking-[0.05em] text-[#111111] hover:bg-[#F7F7F5]"
                >
                  {language === 'en' ? 'Cancel' : 'ይቅር'}
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] flex-1 bg-[#111111] text-xs font-bold uppercase tracking-[0.05em] text-white hover:bg-[#2B2B2B]"
                >
                  {language === 'en' ? 'Save Changes' : 'ለውጦችን አስቀምጥ'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
          </div>
        </div>
      </div>
    </div>
  );
}
