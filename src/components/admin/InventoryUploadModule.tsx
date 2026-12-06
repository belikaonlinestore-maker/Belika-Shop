import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FolderPlus,
  History,
  ImagePlus,
  Layers,
  Loader2,
  Package,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Share2,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  AiGarmentAnalysis,
  AuthUser,
  BranchDepartment,
  BranchInfo,
  ColorSwatch,
  colorSwatchHex,
  COPY,
  Department,
  formatPaymentMethodLabel,
  getProductThumbnail,
  isPaymentMethodActive,
  Language,
  PAYMENT_CATALOG,
  PaymentMethod,
  Product,
  ProductVariant,
  ShopSale,
  SIZE_PRESETS,
  StockMovement,
  StoreCategory,
} from '../../data/belikaCatalog';
import { triggerSheetPrint } from '../../utils/adminPrintAndSound';
import { PaymentLogoBadge } from '../PaymentLogoBadge';
import { AdminProductPreviewModal } from './AdminProductPreviewModal';
import {
  dataUrlToThumbnail,
  downscaleDataUrlForAi,
  fetchAiJsonWithRetry,
  fileToCompressedPhotoPair,
} from '../../utils/imageHelper';
import {
  generateStudioProductPhoto,
  StudioBackdropPreset,
} from '../../utils/studioPhotoPrep';

export type InventorySubTab = 'catalog' | 'pos' | 'categories';

export interface InventoryUploadModuleProps {
  language: Language;
  currentUser: AuthUser;
  authToken: string | null;
  products: Product[];
  categories: StoreCategory[];
  movements: StockMovement[];
  shopSales: ShopSale[];
  branches?: Record<BranchDepartment, BranchInfo>;
  activeBranchFilter?: Department;
  initialSubTab?: InventorySubTab;
  initialApprovalFilter?: 'all' | 'pending_approval' | 'rejected';
  initialLowStockOnly?: boolean;
  focusUploadSignal?: number;
  inspectProductId?: string | null;
  onClearInspectProduct?: () => void;
  exportingCsvType: 'sales' | 'inventory' | null;
  onDownloadCsvReport: (reportType: 'sales' | 'inventory') => Promise<void>;
  onStaffSetProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  onStaffSetCategories: React.Dispatch<React.SetStateAction<StoreCategory[]>>;
  onCreateCategory?: (cat: StoreCategory) => void;
  onDeleteCategory?: (catId: string) => void;
  onApproveProduct?: (
    productId: string,
    decision: 'approved' | 'rejected',
    note?: string,
  ) => Promise<{ ok: boolean; message?: string }>;
  onAdjustStock: (
    productId: string,
    variantId: string,
    difference: number,
    kind: StockMovement['kind'],
  ) => { ok: boolean; message?: string };
  onRecordShopSale?: (payload: {
    productId: string;
    variantId: string;
    quantity: number;
    paymentMethod?: string;
    note?: string;
    forceOffline?: boolean;
  }) => Promise<{ ok: boolean; message?: string; lowStockAlert?: boolean; sale?: ShopSale; offlineQueued?: boolean }>;
  onVoidShopSale?: (
    saleId: string,
    reason?: string,
  ) => Promise<{ ok: boolean; message?: string; sale?: ShopSale }>;
  onToast: (type: 'info' | 'error', text: string) => void;
  offlineQueueCount?: number;
  isOffline?: boolean;
  onSyncOfflineQueue?: () => void;
}

export function InventoryUploadModule({
  language,
  currentUser,
  authToken,
  products,
  categories,
  movements,
  shopSales,
  branches,
  activeBranchFilter = 'All',
  initialSubTab = 'catalog',
  initialApprovalFilter = 'all',
  initialLowStockOnly = false,
  focusUploadSignal = 0,
  inspectProductId = null,
  onClearInspectProduct,
  exportingCsvType,
  onDownloadCsvReport,
  onStaffSetProducts,
  onStaffSetCategories,
  onCreateCategory,
  onDeleteCategory,
  onApproveProduct,
  onAdjustStock,
  onRecordShopSale,
  onVoidShopSale,
  onToast,
  offlineQueueCount = 0,
  isOffline = false,
  onSyncOfflineQueue,
}: InventoryUploadModuleProps) {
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

  const photoInputRef = useRef<HTMLInputElement>(null);
  const editPhotoInputRef = useRef<HTMLInputElement>(null);
  const uploadCardRef = useRef<HTMLDivElement>(null);

  const [subTab, setSubTab] = useState<InventorySubTab>(initialSubTab);

  // Catalog Filters & Accordions
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState<Department>(scopedBranch ?? 'All');
  const [lowStockOnly, setLowStockOnly] = useState(initialLowStockOnly);
  const [approvalFilter, setApprovalFilter] = useState<'all' | 'pending_approval' | 'rejected'>(
    initialApprovalFilter,
  );
  const [expandedProducts, setExpandedProducts] = useState<Record<string, boolean>>({});
  const [expandedSizes, setExpandedSizes] = useState<Record<string, boolean>>({});
  const [addColorInputs, setAddColorInputs] = useState<
    Record<string, { color: string; stock: string }>
  >({});
  const [showAddSizeForProduct, setShowAddSizeForProduct] = useState<string | null>(null);
  const [newSizeName, setNewSizeName] = useState('');
  const [newSizeColor, setNewSizeColor] = useState('');
  const [newSizeStock, setNewSizeStock] = useState('1');
  const [showMovementsCard, setShowMovementsCard] = useState(false);

  // Owner approval, Preview & Edit modal
  const [rejectingProductId, setRejectingProductId] = useState<string | null>(null);
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});
  const [approvingProductId, setApprovingProductId] = useState<string | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [previewProduct, setPreviewProduct] = useState<Product | null>(null);

  // AI Studio & Multi-Photo Upload State
  const [showUploadStudio, setShowUploadStudio] = useState(true);
  const [uploadedPhotos, setUploadedPhotos] = useState<string[]>([]);
  const [uploadedThumbnails, setUploadedThumbnails] = useState<string[]>([]);
  const [originalUploadedPhotos, setOriginalUploadedPhotos] = useState<string[]>([]);
  const [originalUploadedThumbnails, setOriginalUploadedThumbnails] = useState<string[]>([]);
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

  // Garment fields + Color->Size->Qty Matrix
  const [newName, setNewName] = useState('');
  const [newNameAm, setNewNameAm] = useState('');
  const [newBrand, setNewBrand] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newComparePrice, setNewComparePrice] = useState('');
  const [newBadge, setNewBadge] = useState<NonNullable<Product['badge']> | ''>('New');
  const [newDepartment, setNewDepartment] = useState<Exclude<Department, 'All'>>(defaultBranch);
  const [newCategory, setNewCategory] = useState(
    categories.find((c) => c.department === defaultBranch)?.name ??
      categories[0]?.name ??
      'Dresses & Kemis',
  );
  const [newSubcategory, setNewSubcategory] = useState('');
  const [variantMatrix, setVariantMatrix] = useState<Record<string, Record<string, number>>>({
    Black: { M: 4, L: 4 },
  });
  const [activeBuilderColor, setActiveBuilderColor] = useState<string>('Black');
  const [customColorInput, setCustomColorInput] = useState('');
  const [customSizeInput, setCustomSizeInput] = useState('');
  const [sizePresetGroup, setSizePresetGroup] = useState<
    'apparel' | 'shoes' | 'kidsApparel' | 'free'
  >('apparel');
  const [bulkQtyInput, setBulkQtyInput] = useState('4');
  const [detectedSwatches, setDetectedSwatches] = useState<ColorSwatch[]>([]);
  const [newFabric, setNewFabric] = useState('');
  const [newPattern, setNewPattern] = useState('');
  const [newCareInstructions, setNewCareInstructions] = useState('');
  const [newSizeGuidance, setNewSizeGuidance] = useState('');
  const [newSizeGuidanceAm, setNewSizeGuidanceAm] = useState('');
  const [newStyleTags, setNewStyleTags] = useState('');
  const [newCustomizable, setNewCustomizable] = useState(false);

  // Walk-In Shop POS state
  const [saleProductId, setSaleProductId] = useState('');
  const [saleVariantId, setSaleVariantId] = useState('');
  const [saleQty, setSaleQty] = useState('1');
  const [salePaymentMethod, setSalePaymentMethod] = useState('cod');
  const [saleNote, setSaleNote] = useState('');
  const [saleSubmitting, setSaleSubmitting] = useState(false);
  const [saleDeptReportFilter, setSaleDeptReportFilter] = useState<Department>(scopedBranch ?? 'All');
  const [receiptSale, setReceiptSale] = useState<ShopSale | null>(null);
  const [voidTargetSaleId, setVoidTargetSaleId] = useState<string | null>(null);
  const [voidReasonInput, setVoidReasonInput] = useState('');
  const [voidSubmitting, setVoidSubmitting] = useState(false);
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const effectiveOffline = isOffline || simulatedOffline;

  // Categories Builder State
  const [catViewDept, setCatViewDept] = useState<BranchDepartment>(defaultBranch);
  const [catName, setCatName] = useState('');
  const [catNameAm, setCatNameAm] = useState('');
  const [catDepartment, setCatDepartment] = useState<BranchDepartment>(defaultBranch);
  const [catSubcategories, setCatSubcategories] = useState('');
  const [catAccent, setCatAccent] = useState('#24242C');

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    setApprovalFilter(initialApprovalFilter);
  }, [initialApprovalFilter]);

  useEffect(() => {
    setLowStockOnly(initialLowStockOnly);
  }, [initialLowStockOnly]);

  useEffect(() => {
    if (focusUploadSignal > 0) {
      setSubTab('catalog');
      setShowUploadStudio(true);
      window.setTimeout(() => {
        uploadCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  }, [focusUploadSignal]);

  useEffect(() => {
    if (!inspectProductId) return;
    const found = products.find((p) => p.id === inspectProductId);
    if (found) {
      setSubTab('catalog');
      setEditingProduct({ ...found });
      onClearInspectProduct?.();
    }
  }, [inspectProductId, products, onClearInspectProduct]);

  useEffect(() => {
    if (!isBranchScoped) {
      setDeptFilter(activeBranchFilter);
      setSaleDeptReportFilter(activeBranchFilter);
      if (
        activeBranchFilter === 'Men' ||
        activeBranchFilter === 'Women' ||
        activeBranchFilter === 'Kids'
      ) {
        setNewDepartment(activeBranchFilter);
        setCatViewDept(activeBranchFilter);
        setCatDepartment(activeBranchFilter);
      }
    }
  }, [activeBranchFilter, isBranchScoped]);

  const scopedProducts = useMemo(
    () => (scopedBranch ? products.filter((p) => p.department === scopedBranch) : products),
    [products, scopedBranch],
  );

  const pendingApprovalProducts = useMemo(
    () => scopedProducts.filter((p) => (p.approvalStatus ?? 'approved') === 'pending_approval'),
    [scopedProducts],
  );

  const filteredStockProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedProducts.filter((p) => {
      const effectiveDept = scopedBranch ?? deptFilter;
      if (effectiveDept !== 'All' && p.department !== effectiveDept) return false;
      const approval = p.approvalStatus ?? 'approved';
      if (approvalFilter !== 'all' && approval !== approvalFilter) return false;
      const hasLowStock = (p.variants ?? []).some((v) => v.stock <= 2);
      if (lowStockOnly && !hasLowStock) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.nameAm.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.brand ?? '').toLowerCase().includes(q)
      );
    });
  }, [scopedProducts, scopedBranch, deptFilter, approvalFilter, lowStockOnly, searchQuery]);

  const uploadDepartmentCategories = useMemo(
    () => categories.filter((c) => c.department === newDepartment || c.department === 'All'),
    [categories, newDepartment],
  );

  const strictDepartmentCategories = useMemo(
    () => categories.filter((c) => c.department === catViewDept),
    [categories, catViewDept],
  );

  const scopedShopSales = useMemo(
    () => (scopedBranch ? shopSales.filter((s) => s.department === scopedBranch) : shopSales),
    [shopSales, scopedBranch],
  );

  const departmentLabel = (item: Exclude<Department, 'All'>) => {
    if (language === 'en') return item;
    return { Men: t.men, Women: t.women, Kids: t.kids }[item];
  };

  // ---------- AI Studio & Photo Handlers ----------
  const analyzeGarmentWithAutoSwitch = async (targetPhotos: string[]): Promise<AiGarmentAnalysis> => {
    const aiReadyImages = await Promise.all(
      targetPhotos.map((img) => downscaleDataUrlForAi(img, 448, 0.65)),
    );
    if (aiPreferredProvider === 'browser') {
      const { runBrowserGarmentAnalysis } = await import('../../utils/browserVisionAi');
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
    const { runBrowserGarmentAnalysis } = await import('../../utils/browserVisionAi');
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
      onToast(
        'error',
        language === 'en' ? 'Upload at least one garment photo first.' : 'መጀመሪያ ቢያንስ አንድ የልብስ ፎቶ ይጫኑ።',
      );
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
      if (scopedBranch) {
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
            accentColor: '#24242C',
            isCustom: true,
          };
          onStaffSetCategories((prev) => [...prev, createdCat]);
          setNewCategory(analysis.category);
        }
      }
      setNewSubcategory(analysis.subcategory || '');
      if (analysis.suggestedPriceEtb && analysis.suggestedPriceEtb > 0 && !newPrice) {
        setNewPrice(String(analysis.suggestedPriceEtb));
      }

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

      setPerImageColors(Array.isArray(analysis.perImageColors) ? analysis.perImageColors : []);
      setNewFabric(analysis.fabric || '');
      setNewPattern(analysis.pattern || '');
      setNewSizeGuidance(analysis.sizeGuidance || '');
      setNewSizeGuidanceAm(analysis.sizeGuidanceAm || '');
      setNewStyleTags((analysis.styleTags ?? []).join(', '));
      setNewCustomizable(Boolean(analysis.customizable));

      const switchNote = analysis.aiSource?.switchedFrom?.length
        ? ` (auto-switched to ${sourceLabel})`
        : ` (${sourceLabel})`;
      onToast(
        'info',
        language === 'en'
          ? `AI identified "${analysis.name}" · Material: ${analysis.fabric}${switchNote}.`
          : `AI "${analysis.nameAm}" እና ${analysis.fabric} ለይቷል${switchNote}።`,
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'AI analysis failed.');
    } finally {
      setAiAnalyzing(false);
    }
  };

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).slice(0, 8 - uploadedPhotos.length);
    event.target.value = '';
    if (!files.length) return;
    try {
      const convertedFull: string[] = [];
      const convertedThumbs: string[] = [];
      for (const file of files) {
        const pair = await fileToCompressedPhotoPair(file, {
          maxWidth: 1200,
          quality: 0.82,
          thumbWidth: 400,
          thumbQuality: 0.76,
        });
        convertedFull.push(pair.full);
        convertedThumbs.push(pair.thumbnail);
      }
      const nextPhotos = [...uploadedPhotos, ...convertedFull].slice(0, 8);
      const nextThumbs = [...uploadedThumbnails, ...convertedThumbs].slice(0, 8);
      const nextOriginals = [...originalUploadedPhotos, ...convertedFull].slice(0, 8);
      const nextOrigThumbs = [...originalUploadedThumbnails, ...convertedThumbs].slice(0, 8);
      setUploadedPhotos(nextPhotos);
      setUploadedThumbnails(nextThumbs);
      setOriginalUploadedPhotos(nextOriginals);
      setOriginalUploadedThumbnails(nextOrigThumbs);
      setStudioAppliedMode('none');
      onToast(
        'info',
        language === 'en'
          ? `${nextPhotos.length} photo(s) attached. Running AI recognition…`
          : `${nextPhotos.length} ፎቶዎች ተጭነዋል። AI በመተንተን ላይ ነው…`,
      );
      void handleAnalyzeWithAi(nextPhotos);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to process selected image.');
    }
  };

  const handleBatchCreateSeparateProducts = async () => {
    if (uploadedPhotos.length < 2) return;
    setBatchAnalyzing(true);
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
          sizes:
            sizeList.length > 1
              ? `${sizeList[0]}–${sizeList[sizeList.length - 1]}`
              : sizeList[0],
          sizeGuidance:
            analysis.sizeGuidance || 'Standard boutique fit. Confirm size with Belika staff.',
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
          thumbnail: uploadedThumbnails[i] || photo,
          thumbnails: [uploadedThumbnails[i] || photo],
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
        onStaffSetProducts((current) => [...createdProducts.reverse(), ...current]);
        setUploadedPhotos([]);
        setUploadedThumbnails([]);
        setOriginalUploadedPhotos([]);
        setOriginalUploadedThumbnails([]);
        setStudioAppliedMode('none');
        setPerImageColors([]);
        setDetectedSwatches([]);
        setAiSourceUsed(lastSourceLabel || null);
        setAiOnlineMatches([]);
        onToast(
          'info',
          isOwner
            ? `Batch AI created & published ${createdCount} separate products.`
            : `Batch AI created ${createdCount} products and submitted for Owner approval.`,
        );
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Batch AI import error.');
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
          : Object.keys(variantMatrix).map((name) => ({ name, hex: colorSwatchHex(name) }));

      const processed: string[] = [];
      const processedThumbs: string[] = [];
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
        processedThumbs.push(await dataUrlToThumbnail(out, 400, 0.76));
      }
      if (originalUploadedPhotos.length === 0) {
        setOriginalUploadedPhotos(sourceSet);
        setOriginalUploadedThumbnails(uploadedThumbnails);
      }
      setUploadedPhotos(processed);
      setUploadedThumbnails(processedThumbs);
      setStudioAppliedMode(mode);
      onToast(
        'info',
        mode === 'lookbook'
          ? 'Studio Lookbook post ready! Original product preserved.'
          : mode === 'cutout'
            ? 'Outer background cleaned onto boutique studio canvas.'
            : 'Framed onto clean boutique studio canvas.',
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not prepare studio photo.');
    } finally {
      setStudioPrepping(false);
    }
  };

  const handleDownloadPrimaryPhoto = () => {
    const primary = uploadedPhotos[0];
    if (!primary) return;
    const link = document.createElement('a');
    link.href = primary;
    link.download = `${(newName.trim() || 'belika-studio-post')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // ---------- Matrix Builder Helpers ----------
  const handleAddBuilderColor = (colorRaw: string) => {
    const clean = colorRaw.trim();
    if (!clean) return;
    setVariantMatrix((prev) => {
      if (prev[clean]) return prev;
      const defaultQty = Math.max(1, Number.parseInt(bulkQtyInput, 10) || 4);
      const starterSize =
        sizePresetGroup === 'shoes' ? '38' : sizePresetGroup === 'free' ? 'Free size' : 'M';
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
      const entries = Object.entries(sizeMap).filter(([, qty]) =>
        publishImmediately ? qty >= 0 : true,
      );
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
      onToast('error', t.productFieldsRequired);
      return;
    }

    const swatches: ColorSwatch[] = colorList.map((colorName) => {
      const matched = detectedSwatches.find(
        (s) => s.name.toLowerCase() === colorName.toLowerCase(),
      );
      return matched ?? { name: colorName, hex: colorSwatchHex(colorName) };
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
      sizes:
        uniqueSizes.length > 1
          ? `${uniqueSizes[0]}–${uniqueSizes[uniqueSizes.length - 1]}`
          : uniqueSizes[0],
      sizeGuidance:
        newSizeGuidance.trim() || 'Standard boutique fit. Confirm size with Belika staff.',
      sizeGuidanceAm: newSizeGuidanceAm.trim() || 'ልኩን ከቤሊካ ሰራተኞች ጋር ያረጋግጡ።',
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
      thumbnail:
        uploadedThumbnails[0] || uploadedPhotos[0] || undefined,
      thumbnails:
        uploadedPhotos.length > 0
          ? uploadedPhotos.map((img, i) => uploadedThumbnails[i] || img)
          : undefined,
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

    onStaffSetProducts((current) => [product, ...current]);
    setUploadedPhotos([]);
    setUploadedThumbnails([]);
    setOriginalUploadedPhotos([]);
    setOriginalUploadedThumbnails([]);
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

    onToast(
      'info',
      publishImmediately
        ? isOwner
          ? `"${product.name}" is now live in the Belika Shop catalog.`
          : `"${product.name}" submitted for Owner approval.`
        : `Draft "${product.name}" saved.`,
    );
  };

  // ---------- Variant & Product Maintenance ----------
  const handleAddColorToSize = (productId: string, sizeName: string) => {
    const key = `${productId}::${sizeName}`;
    const input = addColorInputs[key];
    const colorName = input?.color?.trim();
    if (!colorName) {
      onToast('error', language === 'en' ? 'Enter or select a color name.' : 'የቀለም ስም ያስገቡ።');
      return;
    }
    const stockNum = Math.max(0, Number.parseInt(input?.stock || '1', 10) || 0);
    onStaffSetProducts((prev) =>
      prev.map((prod) => {
        if (prod.id !== productId) return prod;
        const existing = prod.variants || [];
        const existingIndex = existing.findIndex(
          (v) =>
            v.size.trim().toLowerCase() === sizeName.trim().toLowerCase() &&
            v.color.trim().toLowerCase() === colorName.toLowerCase(),
        );
        const nextVariants =
          existingIndex >= 0
            ? existing.map((v, i) => (i === existingIndex ? { ...v, stock: v.stock + stockNum } : v))
            : [
                ...existing,
                {
                  id: `${prod.id}-${sizeName.toLowerCase().replace(/\s+/g, '-')}-${colorName
                    .toLowerCase()
                    .replace(/\s+/g, '-')}-${Date.now()}`,
                  size: sizeName,
                  color: colorName,
                  stock: stockNum,
                },
              ];
        const swatchExists = prod.colorSwatches?.some(
          (s) => s.name.toLowerCase() === colorName.toLowerCase(),
        );
        return {
          ...prod,
          variants: nextVariants,
          colorSwatches: swatchExists
            ? prod.colorSwatches
            : [...(prod.colorSwatches || []), { name: colorName, hex: colorSwatchHex(colorName) }],
        };
      }),
    );
    setAddColorInputs((prev) => ({ ...prev, [key]: { color: '', stock: '1' } }));
    onToast('info', `Added "${colorName}" (${stockNum}) to Size ${sizeName}.`);
  };

  const handleRemoveVariant = (
    productId: string,
    variantId: string,
    sizeName: string,
    colorName: string,
  ) => {
    onStaffSetProducts((prev) =>
      prev.map((prod) =>
        prod.id === productId
          ? { ...prod, variants: (prod.variants || []).filter((v) => v.id !== variantId) }
          : prod,
      ),
    );
    onToast('info', `Removed variant Size ${sizeName} - ${colorName}.`);
  };

  const handleAddSizeToProduct = (productId: string) => {
    const size = newSizeName.trim();
    if (!size) {
      onToast('error', 'Enter a size name (e.g. S, M, XL, 38).');
      return;
    }
    const color = newSizeColor.trim() || 'Standard';
    const stock = Math.max(0, Number.parseInt(newSizeStock || '1', 10) || 0);
    onStaffSetProducts((prev) =>
      prev.map((prod) => {
        if (prod.id !== productId) return prod;
        const newVariant: ProductVariant = {
          id: `${prod.id}-${size.toLowerCase().replace(/\s+/g, '-')}-${color
            .toLowerCase()
            .replace(/\s+/g, '-')}-${Date.now()}`,
          size,
          color,
          stock,
        };
        const swatchExists = prod.colorSwatches?.some(
          (s) => s.name.toLowerCase() === color.toLowerCase(),
        );
        return {
          ...prod,
          variants: [...(prod.variants || []), newVariant],
          colorSwatches: swatchExists
            ? prod.colorSwatches
            : [...(prod.colorSwatches || []), { name: color, hex: colorSwatchHex(color) }],
        };
      }),
    );
    setExpandedSizes((prev) => ({ ...prev, [`${productId}::${size}`]: true }));
    setNewSizeName('');
    setNewSizeColor('');
    setNewSizeStock('1');
    setShowAddSizeForProduct(null);
    onToast('info', `Added Size "${size}" with color "${color}" (${stock} stock).`);
  };

  const handleEditPhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!editingProduct) return;
    const current = editingProduct.images ?? [];
    const files = Array.from(event.target.files ?? []).slice(0, 8 - current.length);
    event.target.value = '';
    if (!files.length) return;
    try {
      const convertedFull: string[] = [];
      const convertedThumbs: string[] = [];
      for (const file of files) {
        const pair = await fileToCompressedPhotoPair(file, {
          maxWidth: 1200,
          quality: 0.82,
          thumbWidth: 400,
          thumbQuality: 0.76,
        });
        convertedFull.push(pair.full);
        convertedThumbs.push(pair.thumbnail);
      }
      const baseThumbs = current.map((img, i) => editingProduct.thumbnails?.[i] || img);
      const nextImages = [...current, ...convertedFull].slice(0, 8);
      const nextThumbs = [...baseThumbs, ...convertedThumbs].slice(0, 8);
      setEditingProduct({
        ...editingProduct,
        images: nextImages,
        thumbnail: nextThumbs[0] || nextImages[0],
        thumbnails: nextThumbs,
      });
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load photo.');
    }
  };

  const handleSaveEditedProduct = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingProduct) return;
    if (
      !editingProduct.name.trim() ||
      !Number.isFinite(editingProduct.price) ||
      editingProduct.price <= 0
    ) {
      onToast('error', t.productFieldsRequired);
      return;
    }
    const cleanCompare =
      editingProduct.compareAtPrice && editingProduct.compareAtPrice > editingProduct.price
        ? editingProduct.compareAtPrice
        : undefined;
    const nextDepartment = scopedBranch ?? editingProduct.department;
    onStaffSetProducts((prev) =>
      prev.map((p) =>
        p.id === editingProduct.id
          ? { ...editingProduct, department: nextDepartment, compareAtPrice: cleanCompare }
          : p,
      ),
    );
    onToast('info', `Updated "${editingProduct.name}" details & pricing.`);
    setEditingProduct(null);
  };

  // ---------- Categories Handler ----------
  const handleAddCategory = (event: React.FormEvent) => {
    event.preventDefault();
    if (!catName.trim()) {
      onToast('error', language === 'en' ? 'Enter a category name.' : 'የምድብ ስም ያስገቡ።');
      return;
    }
    const targetDept = (scopedBranch ?? catDepartment) as BranchDepartment;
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
      onStaffSetCategories((prev) => [...prev, created]);
    }
    setNewCategory(created.name);
    setCatName('');
    setCatNameAm('');
    setCatSubcategories('');
    onToast('info', `Category "${created.name}" added to ${targetDept}.`);
  };

  // ---------- Walk-in POS Computations ----------
  const saleCandidateProducts = useMemo(
    () => scopedProducts.filter((p) => (p.variants ?? []).some((v) => v.stock > 0)),
    [scopedProducts],
  );
  const activeSaleProduct =
    saleCandidateProducts.find((p) => p.id === saleProductId) ?? saleCandidateProducts[0] ?? null;
  const inStockVariants = (activeSaleProduct?.variants ?? []).filter((v) => v.stock > 0);
  const activeSaleVariant =
    inStockVariants.find((v) => v.id === saleVariantId) ?? inStockVariants[0] ?? null;
  const qtyInt = Math.max(1, Number.parseInt(saleQty || '1', 10) || 1);
  const previewTotal = (activeSaleProduct?.price ?? 0) * qtyInt;

  const activeSaleBranch: BranchInfo | undefined =
    activeSaleProduct &&
    (activeSaleProduct.department === 'Women' ||
      activeSaleProduct.department === 'Men' ||
      activeSaleProduct.department === 'Kids')
      ? branches?.[activeSaleProduct.department]
      : branches?.[defaultBranch];

  const posPaymentMethods = useMemo(
    () =>
      PAYMENT_CATALOG.filter(
        (entry) =>
          entry.id === 'cod' ||
          (activeSaleBranch
            ? isPaymentMethodActive(activeSaleBranch, entry.id as PaymentMethod)
            : false),
      ),
    [activeSaleBranch],
  );

  useEffect(() => {
    if (!posPaymentMethods.some((entry) => entry.id === salePaymentMethod)) {
      setSalePaymentMethod('cod');
    }
  }, [posPaymentMethods, salePaymentMethod]);

  const filteredSalesReport = scopedShopSales.filter((s) =>
    scopedBranch
      ? s.department === scopedBranch
      : saleDeptReportFilter === 'All' || s.department === saleDeptReportFilter,
  );
  const activeFilteredSales = filteredSalesReport.filter((s) => !s.voided);
  const totalWalkInRevenue = activeFilteredSales.reduce((sum, s) => sum + s.totalAmount, 0);
  const totalWalkInUnits = activeFilteredSales.reduce((sum, s) => sum + s.quantity, 0);
  const deptBreakdown = (['Women', 'Men', 'Kids'] as const).map((dept) => {
    const rows = scopedShopSales.filter((s) => s.department === dept && !s.voided);
    return {
      dept,
      revenue: rows.reduce((sum, s) => sum + s.totalAmount, 0),
      units: rows.reduce((sum, s) => sum + s.quantity, 0),
      count: rows.length,
    };
  });

  const buildSaleReceiptText = (sale: ShopSale) => {
    const methodLabel =
      sale.paymentMethod === 'cod'
        ? 'Cash at Counter'
        : formatPaymentMethodLabel(sale.paymentMethod as PaymentMethod, language);
    const lines = [
      `BELIKA SHOP · ${sale.department.toUpperCase()}`,
      `Walk-In Sales Receipt${sale.voided ? ' (VOIDED)' : ''}`,
      `Receipt #: ${sale.id}`,
      `Date: ${new Date(sale.createdAt).toLocaleString()}`,
      `--------------------------------`,
      `${sale.productName}`,
      `Variant: ${sale.color} · Size ${sale.size}`,
      `Qty: ${sale.quantity} × ETB ${sale.unitPrice.toLocaleString('en-US')}`,
      `Total: ETB ${sale.totalAmount.toLocaleString('en-US')}`,
      `Payment: ${methodLabel}`,
      ...(sale.staffName ? [`Cashier: ${sale.staffName}`] : []),
      ...(sale.customerNote ? [`Note: ${sale.customerNote}`] : []),
      ...(sale.voided
        ? [
            `VOIDED${sale.voidedBy ? ` by ${sale.voidedBy}` : ''}${
              sale.voidReason ? ` — ${sale.voidReason}` : ''
            }`,
          ]
        : []),
      `--------------------------------`,
      `Thank you for shopping at Belika Shop.`,
    ];
    return lines.join('\n');
  };

  const handleCopySaleReceipt = async (sale: ShopSale) => {
    try {
      await navigator.clipboard.writeText(buildSaleReceiptText(sale));
      onToast('info', 'Receipt copied to clipboard.');
    } catch {
      onToast('error', 'Could not copy receipt.');
    }
  };

  const handleShareSaleReceipt = async (sale: ShopSale) => {
    const text = buildSaleReceiptText(sale);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Belika Receipt #${sale.id}`,
          text,
        });
        return;
      } catch {
        // user dismissed or share unavailable — fall through to copy
      }
    }
    await handleCopySaleReceipt(sale);
  };

  const handleConfirmVoidSale = async (sale: ShopSale) => {
    if (!onVoidShopSale) return;
    setVoidSubmitting(true);
    try {
      const res = await onVoidShopSale(sale.id, voidReasonInput.trim() || undefined);
      if (!res.ok) {
        onToast('error', res.message || 'Could not void sale.');
        return;
      }
      setVoidTargetSaleId(null);
      setVoidReasonInput('');
      if (receiptSale?.id === sale.id && res.sale) {
        setReceiptSale(res.sale);
      }
      onToast('info', res.message || `Voided sale #${sale.id} and restored stock.`);
    } finally {
      setVoidSubmitting(false);
    }
  };

  const handleSubmitWalkInSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSaleProduct || !activeSaleVariant || !onRecordShopSale) {
      onToast('error', 'Select an in-stock item and variant.');
      return;
    }
    if (qtyInt > activeSaleVariant.stock) {
      onToast(
        'error',
        `Only ${activeSaleVariant.stock} left in stock for ${activeSaleVariant.color} / ${activeSaleVariant.size}.`,
      );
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
        forceOffline: effectiveOffline,
      });
      if (!res.ok) {
        onToast('error', res.message || 'Could not record sale.');
        return;
      }
      setSaleQty('1');
      setSaleNote('');
      if (res.sale) {
        setReceiptSale(res.sale);
      } else if (res.offlineQueued) {
        const offlineReceipt: ShopSale = {
          id: `POS-OFFLINE-${Date.now().toString().slice(-6)}`,
          productId: activeSaleProduct.id,
          productName: activeSaleProduct.name,
          variantId: activeSaleVariant.id,
          size: activeSaleVariant.size,
          color: activeSaleVariant.color,
          department: activeSaleProduct.department as BranchDepartment,
          quantity: qtyInt,
          unitPrice: activeSaleProduct.price,
          totalAmount: activeSaleProduct.price * qtyInt,
          paymentMethod: salePaymentMethod as PaymentMethod,
          customerNote: saleNote.trim() || undefined,
          staffName: currentUser.name,
          createdAt: new Date().toISOString(),
        };
        setReceiptSale(offlineReceipt);
      }
      onToast('info', res.message || 'Walk-in shop sale recorded.');
    } finally {
      setSaleSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-24 text-charcoal">
      {/* Sticky Header + Sub-Tab Strip */}
      <header className="sticky top-0 z-20 border-b border-[#E5E7EB] bg-[#FFFFFF]/95 px-4 py-3 backdrop-blur sm:px-6">
        <div className="mx-auto max-w-6xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2 w-2 rounded-full bg-charcoal" />
                <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-accent-strong">
                  {language === 'en' ? 'Inventory, AI Studio & POS' : 'ክምችት፣ AI እና ሽያጭ'}
                </span>
              </div>
              <h1 className="text-lg font-bold tracking-tight text-charcoal sm:text-xl">
                {subTab === 'pos'
                  ? language === 'en'
                    ? 'Walk-In Shop POS & Receipts'
                    : 'የሱቅ ውስጥ ሽያጭ'
                  : subTab === 'categories'
                    ? language === 'en'
                      ? 'Branch Categories Manager'
                      : 'የክፍል ምድቦች'
                    : language === 'en'
                      ? 'Catalog, AI Upload & Stock Ledger'
                      : 'ምርት ጭነት እና ክምችት'}
              </h1>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={exportingCsvType !== null}
                onClick={() =>
                  void onDownloadCsvReport(subTab === 'pos' ? 'sales' : 'inventory')
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal hover:border-accent-strong disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {exportingCsvType
                    ? 'Exporting…'
                    : subTab === 'pos'
                      ? 'Sales CSV'
                      : 'Stock CSV'}
                </span>
              </button>
              {subTab === 'catalog' && (
                <button
                  type="button"
                  onClick={() => {
                    setShowUploadStudio(true);
                    window.setTimeout(() => {
                      uploadCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 40);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-charcoal px-3.5 text-xs font-semibold text-white hover:bg-accent-strong"
                >
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">Upload Item</span>
                </button>
              )}
            </div>
          </div>

          {/* 3 Clean Sub-Tabs */}
          <div className="scrollbar-none -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:px-0">
            <button
              type="button"
              onClick={() => setSubTab('catalog')}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                subTab === 'catalog'
                  ? 'bg-charcoal text-white'
                  : 'border border-[#E5E7EB] bg-background text-[#52525B] hover:text-charcoal'
              }`}
            >
              <Package className="h-3.5 w-3.5 shrink-0" />
              <span>Catalog & AI Upload ({scopedProducts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('pos')}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                subTab === 'pos'
                  ? 'bg-charcoal text-white'
                  : 'border border-[#E5E7EB] bg-background text-[#52525B] hover:text-charcoal'
              }`}
            >
              <Store className="h-3.5 w-3.5 shrink-0" />
              <span>Walk-In POS ({scopedShopSales.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('categories')}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                subTab === 'categories'
                  ? 'bg-charcoal text-white'
                  : 'border border-[#E5E7EB] bg-background text-[#52525B] hover:text-charcoal'
              }`}
            >
              <Layers className="h-3.5 w-3.5 shrink-0" />
              <span>Categories ({categories.length})</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-5 px-4 pt-4 sm:px-6">
        {/* ================= SUB-TAB 1: CATALOG & AI UPLOAD ================= */}
        {subTab === 'catalog' && (
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left Column: AI Upload Studio + Stock Movement Log */}
            <div ref={uploadCardRef} className="space-y-4 lg:col-span-5">
              <section className="rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_1px_2px_rgba(36,36,44,0.04)]">
                <button
                  type="button"
                  onClick={() => setShowUploadStudio((prev) => !prev)}
                  className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left sm:px-5"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-charcoal">
                        {language === 'en' ? 'Upload New Item (AI Studio)' : 'አዲስ እቃ ይጫኑ (AI)'}
                      </h2>
                      <p className="text-[11px] text-[#71717A]">
                        {uploadedPhotos.length}/8 photos · Matrix & Studio photo prep
                      </p>
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-[#71717A] transition-transform ${
                      showUploadStudio ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {showUploadStudio && (
                  <div className="space-y-4 border-t border-[#E5E7EB] p-4 sm:p-5">
                    {/* Photo Upload + AI Engine */}
                    <div className="space-y-3 rounded-xl border border-dashed border-[#D4D4D8] bg-background p-3.5">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => photoInputRef.current?.click()}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-charcoal hover:border-accent-strong"
                        >
                          <ImagePlus className="h-4 w-4 text-accent-strong" />
                          <span>Select Photos ({uploadedPhotos.length}/8)</span>
                        </button>
                        <button
                          type="button"
                          disabled={aiAnalyzing || batchAnalyzing || uploadedPhotos.length === 0}
                          onClick={() => void handleAnalyzeWithAi()}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-charcoal px-3 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-45"
                        >
                          {aiAnalyzing ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          <span>{t.analyzeWithAi}</span>
                        </button>
                      </div>

                      <input
                        ref={photoInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={(e) => void handlePhotoUpload(e)}
                        className="hidden"
                      />

                      <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2">
                        <span className="text-[11px] font-semibold text-[#71717A]">AI Engine:</span>
                        <select
                          value={aiPreferredProvider}
                          onChange={(e) =>
                            setAiPreferredProvider(e.target.value as typeof aiPreferredProvider)
                          }
                          className="flex-1 bg-transparent text-right text-xs font-bold text-charcoal focus:outline-none"
                        >
                          <option value="auto">Auto-Switch (All Free AIs)</option>
                          <option value="gemini">Gemini 4 Vision (Free)</option>
                          <option value="groq">Groq Llama 4 Vision (Free)</option>
                          <option value="openrouter">OpenRouter Qwen/Gemma VL (Free)</option>
                          <option value="hf">HuggingFace Qwen 2.5 VL (Free)</option>
                          <option value="github">GitHub GPT-4o Mini (Free)</option>
                          <option value="browser">On-Device MobileNet (Offline)</option>
                        </select>
                      </div>

                      {uploadedPhotos.length > 1 && (
                        <button
                          type="button"
                          disabled={aiAnalyzing || batchAnalyzing}
                          onClick={() => void handleBatchCreateSeparateProducts()}
                          className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-charcoal bg-white px-3 text-xs font-semibold text-charcoal hover:bg-[#F4F4F5] disabled:opacity-50"
                        >
                          {batchAnalyzing ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Package className="h-3.5 w-3.5 text-accent-strong" />
                          )}
                          <span>
                            Batch AI: Create {uploadedPhotos.length} Separate Products
                          </span>
                        </button>
                      )}

                      {uploadedPhotos.length > 0 && (
                        <>
                          <div className="grid grid-cols-4 gap-2">
                            {uploadedPhotos.map((src, idx) => (
                              <div
                                key={`upload-${idx}`}
                                className="relative aspect-square overflow-hidden rounded-xl border border-[#E5E7EB] bg-white"
                              >
                                <img
                                  src={uploadedThumbnails[idx] || src}
                                  alt={`Upload ${idx + 1}`}
                                  width={160}
                                  height={160}
                                  loading="lazy"
                                  decoding="async"
                                  className="h-full w-full object-cover"
                                />
                                {perImageColors[idx] && (
                                  <span className="absolute right-1 bottom-1 left-1 truncate rounded bg-charcoal/80 px-1 py-0.5 text-center text-[9px] font-medium text-white">
                                    {perImageColors[idx]}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setUploadedPhotos((prev) => prev.filter((_, i) => i !== idx));
                                    setUploadedThumbnails((prev) =>
                                      prev.filter((_, i) => i !== idx),
                                    );
                                    setOriginalUploadedPhotos((prev) =>
                                      prev.filter((_, i) => i !== idx),
                                    );
                                    setOriginalUploadedThumbnails((prev) =>
                                      prev.filter((_, i) => i !== idx),
                                    );
                                    setPerImageColors((prev) => prev.filter((_, i) => i !== idx));
                                  }}
                                  aria-label="Remove photo"
                                  className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-charcoal/80 text-[10px] font-bold text-white hover:bg-[#DC2626]"
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                          </div>

                          {/* Studio Photo Prep */}
                          <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-white p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-[0.06em] text-charcoal">
                                Studio Canvas Prep
                              </span>
                              <div className="flex items-center gap-1">
                                {(['white', 'ivory', 'stone', 'editorial'] as const).map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() => setStudioBackdrop(preset)}
                                    className={`rounded-lg border px-2 py-0.5 text-[10px] font-semibold capitalize ${
                                      studioBackdrop === preset
                                        ? 'border-charcoal bg-charcoal text-white'
                                        : 'border-[#E5E7EB] bg-background text-[#52525B]'
                                    }`}
                                  >
                                    {preset}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                disabled={studioPrepping}
                                onClick={() => void handleApplyStudioPrep('cutout')}
                                className="rounded-lg border border-[#E5E7EB] bg-background px-2.5 py-1 text-[11px] font-semibold text-charcoal hover:border-accent-strong disabled:opacity-50"
                              >
                                {studioPrepping ? 'Preparing…' : 'Clean BG Cutout'}
                              </button>
                              <button
                                type="button"
                                disabled={studioPrepping}
                                onClick={() => void handleApplyStudioPrep('clean')}
                                className="rounded-lg border border-[#E5E7EB] bg-background px-2.5 py-1 text-[11px] font-semibold text-charcoal hover:border-accent-strong disabled:opacity-50"
                              >
                                Frame Original
                              </button>
                              <button
                                type="button"
                                disabled={studioPrepping}
                                onClick={() => void handleApplyStudioPrep('lookbook')}
                                className="rounded-lg bg-charcoal px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-accent-strong disabled:opacity-50"
                              >
                                Lookbook Card
                              </button>
                              {studioAppliedMode !== 'none' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={handleDownloadPrimaryPhoto}
                                    className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-charcoal"
                                  >
                                    Save Post
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setUploadedPhotos(originalUploadedPhotos);
                                      setUploadedThumbnails(originalUploadedThumbnails);
                                      setStudioAppliedMode('none');
                                    }}
                                    className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#71717A]"
                                  >
                                    Restore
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
                        placeholder="Optional AI hint (e.g. kids sneakers size 30–35)"
                        className="min-h-[38px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                      />

                      {detectedSwatches.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-[#71717A]">
                            Detected:
                          </span>
                          {detectedSwatches.map((sw, idx) => (
                            <span
                              key={`${sw.name}-${idx}`}
                              className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 text-[10px] font-semibold text-charcoal"
                            >
                              <span
                                className="h-2.5 w-2.5 rounded-full border border-black/20"
                                style={{ backgroundColor: sw.hex }}
                              />
                              {sw.name}
                            </span>
                          ))}
                        </div>
                      )}

                      {aiSourceUsed && (
                        <p className="text-[11px] font-semibold text-success">
                          Active AI Source: {aiSourceUsed}
                        </p>
                      )}
                      {aiOnlineMatches.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase text-[#71717A]">
                            Verified:
                          </span>
                          {aiOnlineMatches.slice(0, 3).map((m, i) => (
                            <a
                              key={`${m.uri}-${i}`}
                              href={m.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="max-w-[160px] truncate rounded-lg border border-[#E5E7EB] bg-white px-2 py-0.5 text-[10px] font-medium text-accent-strong underline"
                            >
                              {m.title || 'Online match'}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Garment Metadata Fields */}
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <input
                          value={newName}
                          onChange={(e) => setNewName(e.target.value)}
                          placeholder={t.productName}
                          className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                        />
                        <input
                          value={newBrand}
                          onChange={(e) => setNewBrand(e.target.value)}
                          placeholder="Brand (e.g. Belika Studio)"
                          className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                        />
                      </div>

                      <input
                        value={newNameAm}
                        onChange={(e) => setNewNameAm(e.target.value)}
                        placeholder={t.productNameAm}
                        className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                      />

                      <div>
                        <div className="mb-1.5 flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-[#71717A]">
                            {t.department}
                          </span>
                          {scopedBranch && (
                            <span className="text-[10px] font-semibold text-[#DC2626]">
                              Locked to {scopedBranch}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(['Men', 'Women', 'Kids'] as const).map((choice) => {
                            const lockedOut = Boolean(scopedBranch && choice !== scopedBranch);
                            return (
                              <button
                                key={choice}
                                type="button"
                                disabled={lockedOut}
                                onClick={() => setNewDepartment(choice)}
                                className={`min-h-[38px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                                  newDepartment === choice
                                    ? 'border-charcoal bg-charcoal text-white'
                                    : lockedOut
                                      ? 'cursor-not-allowed border-[#E5E7EB] bg-background text-[#A1A1AA]'
                                      : 'border-[#E5E7EB] bg-white text-charcoal hover:border-accent-strong'
                                }`}
                              >
                                {departmentLabel(choice)}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                            {t.categoryLabel}
                          </label>
                          <select
                            value={newCategory}
                            onChange={(e) => setNewCategory(e.target.value)}
                            className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-2.5 text-xs font-medium text-charcoal focus:border-accent-strong focus:outline-none"
                          >
                            {uploadDepartmentCategories.map((cat) => (
                              <option key={cat.id} value={cat.name}>
                                {language === 'en' ? cat.name : cat.nameAm}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                            Badge
                          </label>
                          <select
                            value={newBadge}
                            onChange={(e) => setNewBadge(e.target.value as any)}
                            className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-2.5 text-xs font-medium text-charcoal focus:border-accent-strong focus:outline-none"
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
                          placeholder="Material / Fabric"
                          className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                        />
                        <input
                          value={newCareInstructions}
                          onChange={(e) => setNewCareInstructions(e.target.value)}
                          placeholder="Care instructions (opt.)"
                          className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                        />
                      </div>

                      {/* Manual Pricing + Color -> Size -> Qty Matrix Builder */}
                      <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-background p-3.5">
                        <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-accent-strong">
                          Pricing & Color → Size → Qty Builder
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            value={newPrice}
                            onChange={(e) => setNewPrice(e.target.value)}
                            placeholder={t.priceETB}
                            type="number"
                            min={1}
                            className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 font-mono text-xs text-charcoal tabular-nums focus:border-accent-strong focus:outline-none"
                          />
                          <input
                            value={newComparePrice}
                            onChange={(e) => setNewComparePrice(e.target.value)}
                            placeholder="Compare price (opt.)"
                            type="number"
                            min={1}
                            className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 font-mono text-xs text-charcoal tabular-nums focus:border-accent-strong focus:outline-none"
                          />
                        </div>

                        {/* Color chips */}
                        <div className="space-y-1.5">
                          <span className="block text-[11px] font-bold text-charcoal">
                            1. Select or Add Color:
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {Object.keys(variantMatrix).map((clr) => (
                              <div key={clr} className="inline-flex items-center">
                                <button
                                  type="button"
                                  onClick={() => setActiveBuilderColor(clr)}
                                  className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-[11px] font-semibold ${
                                    activeBuilderColor === clr
                                      ? 'rounded-l-lg border-charcoal bg-charcoal text-white'
                                      : 'rounded-l-lg border-[#E5E7EB] bg-white text-charcoal'
                                  } ${Object.keys(variantMatrix).length === 1 ? 'rounded-r-lg' : ''}`}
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
                                      const next = { ...variantMatrix };
                                      delete next[clr];
                                      setVariantMatrix(next);
                                      const rem = Object.keys(next);
                                      if (activeBuilderColor === clr && rem[0]) {
                                        setActiveBuilderColor(rem[0]);
                                      }
                                    }}
                                    className="rounded-r-lg border border-l-0 border-[#E5E7EB] bg-white px-1.5 py-1 text-[11px] font-bold text-[#DC2626]"
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {['Black', 'White', 'Ivory Cream', 'Tan', 'Navy', 'Olive Green']
                              .filter((c) => !variantMatrix[c])
                              .slice(0, 4)
                              .map((quickClr) => (
                                <button
                                  key={quickClr}
                                  type="button"
                                  onClick={() => handleAddBuilderColor(quickClr)}
                                  className="rounded-lg border border-dashed border-[#D4D4D8] bg-white px-2 py-0.5 text-[10px] font-medium text-[#52525B] hover:border-accent-strong hover:text-accent-strong-hover"
                                >
                                  + {quickClr}
                                </button>
                              ))}
                          </div>
                          <div className="flex gap-1.5">
                            <input
                              value={customColorInput}
                              onChange={(e) => setCustomColorInput(e.target.value)}
                              placeholder="Custom color name…"
                              className="min-h-[34px] min-w-0 flex-1 rounded-xl border border-[#E5E7EB] bg-white px-2.5 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddBuilderColor(customColorInput)}
                              className="shrink-0 rounded-xl bg-charcoal px-3 text-[11px] font-semibold text-white hover:bg-accent-strong"
                            >
                              + Add
                            </button>
                          </div>
                        </div>

                        {/* Sizes & Qty for selected color */}
                        {activeBuilderColor && (
                          <div className="space-y-2 border-t border-[#E5E7EB] pt-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-charcoal">
                                2. Sizes & Qty for {activeBuilderColor}:
                              </span>
                              <select
                                value={sizePresetGroup}
                                onChange={(e) =>
                                  setSizePresetGroup(e.target.value as typeof sizePresetGroup)
                                }
                                className="rounded-lg border border-[#E5E7EB] bg-white px-2 py-1 text-[10px] font-semibold text-charcoal"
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
                                    className={`min-w-[34px] rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors ${
                                      selected
                                        ? 'border-charcoal bg-charcoal text-white'
                                        : 'border-[#E5E7EB] bg-white text-[#52525B] hover:border-charcoal'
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
                                placeholder="Other size…"
                                className="min-h-[32px] w-24 rounded-lg border border-[#E5E7EB] bg-white px-2 text-[11px] text-charcoal"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (customSizeInput.trim()) {
                                    handleToggleBuilderSize(activeBuilderColor, customSizeInput.trim());
                                    setCustomSizeInput('');
                                  }
                                }}
                                className="min-h-[32px] rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[11px] font-semibold text-charcoal"
                              >
                                + Size
                              </button>
                              <div className="ml-auto flex items-center gap-1">
                                <span className="text-[10px] text-[#71717A]">Default qty:</span>
                                <input
                                  type="number"
                                  min={1}
                                  value={bulkQtyInput}
                                  onChange={(e) => setBulkQtyInput(e.target.value)}
                                  className="w-12 rounded-lg border border-[#E5E7EB] bg-white px-1.5 py-1 text-center font-mono text-[11px] tabular-nums"
                                />
                              </div>
                            </div>

                            {Object.keys(variantMatrix[activeBuilderColor] || {}).length > 0 && (
                              <div className="grid grid-cols-2 gap-1.5 pt-1">
                                {Object.entries(variantMatrix[activeBuilderColor] || {}).map(
                                  ([sz, qty]) => (
                                    <div
                                      key={`${activeBuilderColor}-${sz}`}
                                      className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11px]"
                                    >
                                      <span className="font-bold text-charcoal">{sz}</span>
                                      <div className="flex items-center gap-1">
                                        <span className="text-[10px] text-[#71717A]">Qty:</span>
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
                                          className="w-12 rounded-lg border border-[#E5E7EB] bg-background px-1 py-0.5 text-center font-mono font-bold tabular-nums"
                                        />
                                      </div>
                                    </div>
                                  ),
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <input
                        value={newStyleTags}
                        onChange={(e) => setNewStyleTags(e.target.value)}
                        placeholder="Style tags (comma separated)"
                        className="min-h-[38px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                      />

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleSaveProduct(false)}
                          className="min-h-[44px] rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-charcoal hover:border-charcoal"
                        >
                          {t.addDraft}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveProduct(true)}
                          className="min-h-[44px] rounded-xl bg-charcoal px-3 text-xs font-semibold text-white hover:bg-accent-strong"
                        >
                          {isOwner ? t.publishNow : 'Submit Approval'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* Collapsible Inventory History Card */}
              <section className="rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_1px_2px_rgba(36,36,44,0.04)]">
                <button
                  type="button"
                  onClick={() => setShowMovementsCard((prev) => !prev)}
                  className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-3 text-left sm:px-5"
                >
                  <div className="flex items-center gap-2">
                    <History className="h-4 w-4 text-accent-strong" />
                    <span className="text-xs font-bold text-charcoal">{t.inventoryHistory}</span>
                  </div>
                  <span className="rounded-full bg-[#F4F4F5] px-2 py-0.5 font-mono text-[10px] font-bold text-[#52525B]">
                    {movements.length}
                  </span>
                </button>
                {showMovementsCard && (
                  <div className="border-t border-[#E5E7EB] px-4 py-3 sm:px-5">
                    {movements.length === 0 ? (
                      <p className="text-xs text-[#71717A]">{t.noMovements}</p>
                    ) : (
                      <ul className="divide-y divide-[#E5E7EB] text-xs">
                        {movements.slice(0, 15).map((movement) => {
                          const product = products.find((item) => item.id === movement.productId);
                          const variant = product?.variants?.find(
                            (item) => item.id === movement.variantId,
                          );
                          return (
                            <li
                              key={movement.id}
                              className="flex items-center justify-between gap-2 py-2"
                            >
                              <div className="min-w-0 truncate">
                                <span className="font-semibold text-charcoal">
                                  {product?.name ?? movement.productId}
                                </span>
                                <span className="text-[#71717A]">
                                  {' '}
                                  · {variant?.size ?? ''} {variant?.color ?? ''} ({movement.kind})
                                </span>
                              </div>
                              <span
                                className={`shrink-0 font-mono font-bold tabular-nums ${
                                  movement.quantity > 0 ? 'text-success' : 'text-[#DC2626]'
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
                )}
              </section>
            </div>

            {/* Right Column: Store Catalog & Stock Accordion */}
            <div className="space-y-3 lg:col-span-7">
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_1px_2px_rgba(36,36,44,0.04)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-charcoal">{t.stock}</h2>
                    <p className="text-[11px] text-[#71717A]">
                      {filteredStockProducts.length} items shown
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <select
                      value={scopedBranch ?? deptFilter}
                      disabled={isBranchScoped}
                      onChange={(e) => setDeptFilter(e.target.value as Department)}
                      className="min-h-[36px] rounded-xl border border-[#E5E7EB] bg-background px-2.5 text-xs font-semibold text-charcoal disabled:opacity-60"
                    >
                      {scopedBranch ? (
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
                    <button
                      type="button"
                      onClick={() =>
                        setApprovalFilter((cur) =>
                          cur === 'pending_approval' ? 'all' : 'pending_approval',
                        )
                      }
                      className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold transition-colors ${
                        approvalFilter === 'pending_approval'
                          ? 'border-charcoal bg-charcoal text-white'
                          : pendingApprovalProducts.length > 0
                            ? 'border-[#FEF3C7] bg-[#FEF3C7] text-[#92400E]'
                            : 'border-[#E5E7EB] bg-background text-[#52525B]'
                      }`}
                    >
                      Pending ({pendingApprovalProducts.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setLowStockOnly((v) => !v)}
                      className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold transition-colors ${
                        lowStockOnly
                          ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                          : 'border-[#E5E7EB] bg-background text-[#52525B]'
                      }`}
                    >
                      Low Stock ≤2
                    </button>
                  </div>
                </div>

                <div className="relative mt-3">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter stock by product name, brand, or category…"
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background py-2 pr-8 pl-10 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {filteredStockProducts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#E5E7EB] bg-white px-5 py-12 text-center text-xs text-[#71717A]">
                  No catalog items match your active filters.
                </div>
              ) : (
                filteredStockProducts.map((product) => {
                  const isExpanded = Boolean(expandedProducts[product.id]);
                  const totalStock = (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0);
                  const approval = product.approvalStatus ?? 'approved';
                  return (
                    <article
                      key={product.id}
                      className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_1px_2px_rgba(36,36,44,0.04)]"
                    >
                      <div className="flex flex-col gap-3 p-3.5 transition-colors hover:bg-background/60 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
                        {/* Row 1 (mobile) / Left (desktop): Thumbnail + full-width product title, badges & metadata */}
                        <div
                          onClick={() => setPreviewProduct(product)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setPreviewProduct(product);
                            }
                          }}
                          className="flex min-w-0 flex-1 cursor-pointer items-start gap-3"
                        >
                          {product.images?.[0] ? (
                            <img
                              src={getProductThumbnail(product, 0)}
                              alt={product.name}
                              width={48}
                              height={56}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="h-14 w-12 shrink-0 rounded-xl border border-[#E5E7EB] object-cover"
                            />
                          ) : (
                            <div className="flex h-14 w-12 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-background text-[#A1A1AA]">
                              <Package className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <h3 className="break-words text-sm font-bold leading-snug text-charcoal">
                              {language === 'en' ? product.name : product.nameAm}
                            </h3>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span
                                className={`whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                                  totalStock <= 2
                                    ? 'bg-[#FEF2F2] text-[#DC2626]'
                                    : 'bg-[#DCFCE7] text-success'
                                }`}
                              >
                                Stock: {totalStock}
                              </span>
                              <span
                                className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  approval === 'approved'
                                    ? 'bg-accent-soft text-accent-strong'
                                    : approval === 'rejected'
                                      ? 'bg-[#FEF2F2] text-[#DC2626]'
                                      : 'bg-[#FEF3C7] text-[#92400E]'
                                }`}
                              >
                                {approval === 'approved'
                                  ? 'Approved'
                                  : approval === 'rejected'
                                    ? 'Rejected'
                                    : 'Pending'}
                              </span>
                              <span className="font-mono text-xs font-bold text-charcoal tabular-nums">
                                ETB {product.price.toLocaleString('en-US')}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-[#52525B]">
                              {product.department} · {product.category} ·{' '}
                              {product.status === 'draft' ? t.draft : t.published}
                            </p>
                            {approval === 'rejected' && product.approvalNote && (
                              <p className="mt-0.5 text-[11px] font-medium text-[#DC2626]">
                                Note: {product.approvalNote}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Row 2 (mobile) / Right (desktop): Full-width action bar */}
                        <div
                          className="flex flex-wrap items-center gap-1.5 border-t border-[#ECE8E2] pt-2.5 lg:shrink-0 lg:border-t-0 lg:pt-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => setPreviewProduct(product)}
                            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-background px-2.5 text-xs font-semibold text-charcoal hover:border-accent-strong"
                          >
                            <Eye className="h-3.5 w-3.5 text-accent-strong" />
                            <span>Preview</span>
                          </button>

                          {isOwner && approval !== 'approved' && onApproveProduct && (
                            <>
                              <button
                                type="button"
                                disabled={approvingProductId === product.id}
                                onClick={async () => {
                                  setApprovingProductId(product.id);
                                  const res = await onApproveProduct(product.id, 'approved');
                                  setApprovingProductId(null);
                                  onToast(
                                    res.ok ? 'info' : 'error',
                                    res.message || `Approved "${product.name}".`,
                                  );
                                }}
                                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-success px-3 text-xs font-semibold text-white disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Approve</span>
                              </button>
                              {approval === 'pending_approval' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRejectingProductId((cur) =>
                                      cur === product.id ? null : product.id,
                                    )
                                  }
                                  className="inline-flex min-h-[36px] shrink-0 items-center whitespace-nowrap rounded-xl bg-[#FEF2F2] px-3 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2]"
                                >
                                  Reject
                                </button>
                              )}
                            </>
                          )}

                          {product.status === 'draft' && (isOwner || approval === 'approved') && (
                            <button
                              type="button"
                              onClick={() =>
                                onStaffSetProducts((current) =>
                                  current.map((item) =>
                                    item.id === product.id
                                      ? { ...item, status: 'published' }
                                      : item,
                                  ),
                                )
                              }
                              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-charcoal px-3 text-xs font-semibold text-white hover:bg-accent-strong"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Publish</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setEditingProduct({ ...product })}
                            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-background px-2.5 text-xs font-semibold text-charcoal hover:border-accent-strong"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              onStaffSetProducts((current) =>
                                current.filter((item) => item.id !== product.id),
                              );
                              onToast('info', `Deleted "${product.name}" from catalog.`);
                            }}
                            aria-label={`Delete ${product.name}`}
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] hover:bg-[#FEE2E2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedProducts((prev) => ({
                                ...prev,
                                [product.id]: !prev[product.id],
                              }))
                            }
                            className="min-h-[36px] shrink-0 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-[#52525B] hover:border-charcoal"
                          >
                            {isExpanded ? 'Hide Stock' : 'Sizes & Stock'}
                          </button>
                        </div>
                      </div>

                      {isOwner && rejectingProductId === product.id && onApproveProduct && (
                        <div className="flex flex-wrap items-center gap-2 border-t border-[#E5E7EB] bg-[#FEF2F2] px-4 py-3 text-xs">
                          <input
                            value={rejectNotes[product.id] ?? ''}
                            onChange={(e) =>
                              setRejectNotes((prev) => ({ ...prev, [product.id]: e.target.value }))
                            }
                            placeholder="Reason for rejection…"
                            className="min-h-[38px] min-w-[200px] flex-1 rounded-xl border border-[#FECACA] bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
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
                                onToast('info', `Marked "${product.name}" as rejected.`);
                              } else if (res.message) {
                                onToast('error', res.message);
                              }
                            }}
                            className="min-h-[38px] rounded-xl bg-[#DC2626] px-3 text-xs font-semibold text-white"
                          >
                            Confirm Reject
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
                          <div className="space-y-3 border-t border-[#E5E7EB] bg-background p-4">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-charcoal">
                                Sizes ({sizeNames.length}) · Tap size to adjust colors
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setShowAddSizeForProduct((cur) =>
                                    cur === product.id ? null : product.id,
                                  )
                                }
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-charcoal hover:border-accent-strong"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                <span>Add Size</span>
                              </button>
                            </div>

                            {showAddSizeForProduct === product.id && (
                              <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#E5E7EB] bg-white p-3 sm:grid-cols-3">
                                <input
                                  type="text"
                                  placeholder="Size (e.g. XL)"
                                  value={newSizeName}
                                  onChange={(e) => setNewSizeName(e.target.value)}
                                  className="min-h-[36px] rounded-lg border border-[#E5E7EB] bg-background px-2.5 text-xs"
                                />
                                <input
                                  type="text"
                                  placeholder="Initial color"
                                  value={newSizeColor}
                                  onChange={(e) => setNewSizeColor(e.target.value)}
                                  className="min-h-[36px] rounded-lg border border-[#E5E7EB] bg-background px-2.5 text-xs"
                                />
                                <div className="flex gap-1.5">
                                  <input
                                    type="number"
                                    min="0"
                                    value={newSizeStock}
                                    onChange={(e) => setNewSizeStock(e.target.value)}
                                    className="w-16 rounded-lg border border-[#E5E7EB] bg-background px-2 text-center font-mono text-xs"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleAddSizeToProduct(product.id)}
                                    className="flex-1 rounded-lg bg-charcoal px-2.5 text-xs font-semibold text-white hover:bg-accent-strong"
                                  >
                                    Save
                                  </button>
                                </div>
                              </div>
                            )}

                            <div className="space-y-2">
                              {sizeNames.map((sizeName) => {
                                const sizeKey = `${product.id}::${sizeName}`;
                                const isSizeExpanded = Boolean(expandedSizes[sizeKey]);
                                const colorVariants = sizeGroups[sizeName];
                                const sizeTotalStock = colorVariants.reduce(
                                  (sum, v) => sum + v.stock,
                                  0,
                                );
                                const addInput = addColorInputs[sizeKey] || {
                                  color: '',
                                  stock: '1',
                                };

                                return (
                                  <div
                                    key={sizeKey}
                                    className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white"
                                  >
                                    <div
                                      onClick={() =>
                                        setExpandedSizes((prev) => ({
                                          ...prev,
                                          [sizeKey]: !prev[sizeKey],
                                        }))
                                      }
                                      className="flex cursor-pointer items-center justify-between gap-2 p-3 hover:bg-background"
                                    >
                                      <div className="flex items-center gap-2">
                                        {isSizeExpanded ? (
                                          <ChevronDown className="h-4 w-4 text-charcoal" />
                                        ) : (
                                          <ChevronRight className="h-4 w-4 text-[#71717A]" />
                                        )}
                                        <span className="rounded-lg bg-charcoal px-2 py-0.5 text-xs font-bold text-white">
                                          {sizeName}
                                        </span>
                                        <span className="text-xs text-[#71717A]">
                                          {colorVariants.length} colors
                                        </span>
                                      </div>
                                      <span
                                        className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                                          sizeTotalStock > 0
                                            ? 'bg-[#DCFCE7] text-success'
                                            : 'bg-[#FEF2F2] text-[#DC2626]'
                                        }`}
                                      >
                                        Total: {sizeTotalStock}
                                      </span>
                                    </div>

                                    {isSizeExpanded && (
                                      <div className="space-y-2.5 border-t border-[#E5E7EB] bg-background/60 p-3">
                                        <div className="divide-y divide-[#E5E7EB]">
                                          {colorVariants.map((variant) => (
                                            <div
                                              key={variant.id}
                                              className="flex items-center justify-between gap-2 py-2 text-xs first:pt-0 last:pb-0"
                                            >
                                              <div className="flex items-center gap-2">
                                                <span
                                                  className="h-4 w-4 shrink-0 rounded-full border border-black/20"
                                                  style={{
                                                    backgroundColor: colorSwatchHex(variant.color),
                                                  }}
                                                />
                                                <span className="font-semibold text-charcoal">
                                                  {variant.color}
                                                </span>
                                                <span className="rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-charcoal">
                                                  {variant.stock}
                                                </span>
                                              </div>
                                              <div className="flex items-center gap-1.5">
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    const res = onAdjustStock(
                                                      product.id,
                                                      variant.id,
                                                      1,
                                                      'restock',
                                                    );
                                                    if (!res.ok && res.message) {
                                                      onToast('error', res.message);
                                                    }
                                                  }}
                                                  className="min-h-[30px] rounded-lg bg-[#DCFCE7] px-2.5 text-xs font-bold text-success"
                                                >
                                                  +1
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    const res = onAdjustStock(
                                                      product.id,
                                                      variant.id,
                                                      -1,
                                                      'sale',
                                                    );
                                                    if (!res.ok && res.message) {
                                                      onToast('error', res.message);
                                                    }
                                                  }}
                                                  className="min-h-[30px] rounded-lg bg-[#FEF2F2] px-2.5 text-xs font-bold text-[#DC2626]"
                                                >
                                                  −1
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    handleRemoveVariant(
                                                      product.id,
                                                      variant.id,
                                                      variant.size,
                                                      variant.color,
                                                    )
                                                  }
                                                  className="p-1 text-[#DC2626]"
                                                >
                                                  <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                              </div>
                                            </div>
                                          ))}
                                        </div>

                                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                          <input
                                            type="text"
                                            placeholder={`Add color to ${sizeName}…`}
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
                                            className="min-h-[34px] min-w-[120px] flex-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs"
                                          />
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
                                            className="min-h-[34px] w-14 rounded-lg border border-[#E5E7EB] bg-white px-2 text-center font-mono text-xs"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => handleAddColorToSize(product.id, sizeName)}
                                            className="min-h-[34px] rounded-lg bg-charcoal px-3 text-xs font-semibold text-white hover:bg-accent-strong"
                                          >
                                            + Color
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}
                    </article>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ================= SUB-TAB 2: WALK-IN POS ================= */}
        {subTab === 'pos' && (
          <div className="space-y-4">
            {(effectiveOffline || offlineQueueCount > 0) && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#F5A25A]/60 bg-[#FEF3C7] p-4 text-xs font-bold text-[#92400E] shadow-[0_1px_2px_rgba(36,36,44,0.04)]">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-3 w-3 shrink-0 rounded-full bg-[#D9741F] animate-pulse" />
                  <span>
                    Offline: {offlineQueueCount} {offlineQueueCount === 1 ? 'sale' : 'sales'} waiting
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {offlineQueueCount > 0 && !effectiveOffline && onSyncOfflineQueue && (
                    <button
                      type="button"
                      onClick={() => onSyncOfflineQueue()}
                      className="min-h-[28px] rounded-lg bg-charcoal px-2.5 text-[11px] font-semibold text-white hover:bg-accent-strong"
                    >
                      Sync Now
                    </button>
                  )}
                  <span className="text-[11px] font-medium text-[#B45309]">
                    {effectiveOffline
                      ? 'Queued in IndexedDB. Syncs automatically when back online.'
                      : 'Syncing automatically to store database...'}
                  </span>
                </div>
              </div>
            )}
            <div className="grid gap-5 lg:grid-cols-12">
            <form
              onSubmit={handleSubmitWalkInSale}
              className="h-fit space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(36,36,44,0.04)] lg:col-span-5"
            >
              <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3.5">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="h-4 w-4 text-accent-strong" />
                  <h2 className="text-sm font-bold text-charcoal">Record Walk-In Shop Sale</h2>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !simulatedOffline;
                      setSimulatedOffline(next);
                      if (!next && onSyncOfflineQueue) {
                        onSyncOfflineQueue();
                      }
                    }}
                    className={`inline-flex min-h-[28px] items-center gap-1 rounded-lg border px-2 text-[10px] font-bold transition-colors ${
                      simulatedOffline
                        ? 'border-[#B45309] bg-[#FEF3C7] text-[#92400E]'
                        : 'border-[#E5E7EB] bg-background text-[#71717A] hover:border-charcoal hover:text-charcoal'
                    }`}
                    title="Test offline behavior by simulating network drop"
                  >
                    <WifiOff className="h-3 w-3" />
                    <span>{simulatedOffline ? 'Simulating Offline' : 'Test Offline'}</span>
                  </button>
                  {scopedBranch && (
                    <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[10px] font-bold text-accent-strong">
                      {scopedBranch}
                    </span>
                  )}
                </div>
              </div>
              <p className="text-xs text-[#71717A]">
                Deducts shop inventory immediately, logs movement, and alerts Owner if stock hits ≤2.
              </p>

              {saleCandidateProducts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-background p-5 text-center text-xs text-[#71717A]">
                  No in-stock products available for walk-in sale.
                </div>
              ) : (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#52525B]">
                      Product
                    </label>
                    <select
                      value={activeSaleProduct?.id ?? ''}
                      onChange={(e) => {
                        setSaleProductId(e.target.value);
                        setSaleVariantId('');
                      }}
                      className="min-h-[42px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                    >
                      {saleCandidateProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.department}] {p.name} — ETB {p.price.toLocaleString('en-US')}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#52525B]">
                      Size & Color Variant
                    </label>
                    <select
                      value={activeSaleVariant?.id ?? ''}
                      onChange={(e) => setSaleVariantId(e.target.value)}
                      className="min-h-[42px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                    >
                      {inStockVariants.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.color} · Size {v.size} ({v.stock} left)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#52525B]">
                        Quantity Sold
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={activeSaleVariant?.stock ?? 99}
                        value={saleQty}
                        onChange={(e) => setSaleQty(e.target.value)}
                        className="min-h-[42px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 font-mono text-xs font-bold text-charcoal tabular-nums focus:border-accent-strong focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#52525B]">
                        Payment Method
                      </label>
                      <div className="flex min-w-0 items-center gap-2">
                        <PaymentLogoBadge
                          method={salePaymentMethod}
                          customLogoUrl={
                            activeSaleBranch?.paymentLogos?.[
                              salePaymentMethod as keyof NonNullable<BranchInfo['paymentLogos']>
                            ]
                          }
                          size="sm"
                        />
                        <select
                          value={salePaymentMethod}
                          onChange={(e) => setSalePaymentMethod(e.target.value)}
                          className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-[#E5E7EB] bg-background px-2.5 text-xs font-semibold text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                        >
                          {posPaymentMethods.map((entry) => (
                            <option key={`pos-opt-${entry.id}`} value={entry.id}>
                              {entry.id === 'cod' ? 'Cash at Counter' : entry.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      {posPaymentMethods.length === 1 && (
                        <p className="mt-1 text-[10px] text-[#71717A]">
                          Only Cash is available. Activate methods in Store &gt; Banks &amp; Payments.
                        </p>
                      )}
                    </div>
                  </div>

                  <input
                    value={saleNote}
                    onChange={(e) => setSaleNote(e.target.value)}
                    placeholder="Customer name or receipt note (optional)"
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />

                  <div className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-background px-4 py-3 text-xs">
                    <span className="font-semibold text-[#71717A]">Counter Total</span>
                    <span className="font-mono text-base font-bold text-charcoal tabular-nums">
                      ETB {previewTotal.toLocaleString('en-US')}
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={saleSubmitting || !activeSaleVariant}
                    className="min-h-[44px] w-full rounded-xl bg-charcoal px-4 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-50"
                  >
                    {saleSubmitting
                      ? 'Recording Sale…'
                      : 'Complete Walk-In Sale & Deduct Stock'}
                  </button>
                </>
              )}
            </form>

            <div className="space-y-4 lg:col-span-7">
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <div className="min-w-0 rounded-2xl border border-[#E5E7EB] bg-white p-2.5 sm:p-4">
                  <p className="truncate text-[10px] font-semibold text-[#71717A] sm:text-[11px]">
                    Walk-In Revenue
                  </p>
                  <p className="mt-1 truncate font-mono text-xs font-bold text-charcoal tabular-nums sm:text-lg">
                    ETB {totalWalkInRevenue.toLocaleString('en-US')}
                  </p>
                </div>
                <div className="min-w-0 rounded-2xl border border-[#E5E7EB] bg-white p-2.5 sm:p-4">
                  <p className="truncate text-[10px] font-semibold text-[#71717A] sm:text-[11px]">
                    Units Sold
                  </p>
                  <p className="mt-1 font-mono text-xs font-bold text-success tabular-nums sm:text-lg">
                    {totalWalkInUnits}
                  </p>
                </div>
                <div className="min-w-0 rounded-2xl border border-[#E5E7EB] bg-white p-2.5 sm:p-4">
                  <p className="truncate text-[10px] font-semibold text-[#71717A] sm:text-[11px]">
                    Receipts
                  </p>
                  <p className="mt-1 font-mono text-xs font-bold text-accent-strong tabular-nums sm:text-lg">
                    {activeFilteredSales.length}
                  </p>
                </div>
              </div>

              {isOwner && (
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-charcoal">Department Breakdown</h3>
                    <div className="flex gap-1">
                      {(['All', 'Women', 'Men', 'Kids'] as const).map((dep) => (
                        <button
                          key={`sale-filter-${dep}`}
                          type="button"
                          onClick={() => setSaleDeptReportFilter(dep)}
                          className={`whitespace-nowrap rounded-lg border px-2.5 py-1 text-[10px] font-bold ${
                            saleDeptReportFilter === dep
                              ? 'border-charcoal bg-charcoal text-white'
                              : 'border-[#E5E7EB] bg-background text-[#52525B] hover:border-accent-strong'
                          }`}
                        >
                          {dep}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {deptBreakdown.map((d) => (
                      <div key={d.dept} className="rounded-xl border border-[#E5E7EB] bg-background p-3">
                        <p className="text-xs font-bold text-charcoal">{d.dept}</p>
                        <p className="mt-1 font-mono text-xs font-bold text-success tabular-nums">
                          ETB {d.revenue.toLocaleString('en-US')}
                        </p>
                        <p className="text-[10px] text-[#71717A] tabular-nums">
                          {d.units} units · {d.count} sales
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
                <h3 className="mb-3 text-xs font-bold text-charcoal">Recent Walk-In Sales</h3>
                {filteredSalesReport.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-background p-8 text-center text-xs text-[#71717A]">
                    No walk-in shop sales recorded yet.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E5E7EB]">
                    {filteredSalesReport.map((sale) => {
                      const prod = products.find((p) => p.id === sale.productId);
                      const saleLogoUrl =
                        sale.department === 'Women' ||
                        sale.department === 'Men' ||
                        sale.department === 'Kids'
                          ? branches?.[sale.department]?.paymentLogos?.[
                              sale.paymentMethod as keyof NonNullable<BranchInfo['paymentLogos']>
                            ]
                          : undefined;
                      const isVoidConfirmOpen = voidTargetSaleId === sale.id;
                      return (
                        <div key={sale.id} className="space-y-2 py-3 text-xs">
                          <div className="flex flex-wrap items-start justify-between gap-2.5">
                            <div
                              onClick={() => prod && setPreviewProduct(prod)}
                              className={`flex min-w-0 flex-1 items-start gap-3 ${
                                prod ? 'cursor-pointer rounded-xl px-1 hover:bg-background' : ''
                              }`}
                            >
                              {prod?.images?.[0] ? (
                                <img
                                  src={getProductThumbnail(prod, 0)}
                                  alt={sale.productName}
                                  width={40}
                                  height={40}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className="h-10 w-10 shrink-0 rounded-lg border border-[#E5E7EB] object-cover"
                                />
                              ) : (
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] bg-background text-[10px] font-bold text-[#71717A]">
                                  POS
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`font-bold ${
                                      sale.voided ? 'text-[#71717A] line-through' : 'text-charcoal'
                                    }`}
                                  >
                                    {sale.productName}
                                  </span>
                                  <span className="whitespace-nowrap rounded-full bg-accent-soft px-2 py-0.5 text-[9px] font-bold text-accent-strong">
                                    {sale.department}
                                  </span>
                                  {sale.voided && (
                                    <span className="whitespace-nowrap rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[9px] font-bold uppercase text-[#DC2626]">
                                      VOIDED
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#52525B]">
                                  <PaymentLogoBadge
                                    method={sale.paymentMethod}
                                    customLogoUrl={saleLogoUrl}
                                    size="xs"
                                  />
                                  <span>
                                    {sale.color} · Size {sale.size} · ×{sale.quantity} ·{' '}
                                    {sale.paymentMethod === 'cod'
                                      ? 'Cash'
                                      : formatPaymentMethodLabel(sale.paymentMethod as PaymentMethod, language)}
                                    {sale.staffName ? ` · by ${sale.staffName}` : ''}
                                  </span>
                                </div>
                                {sale.customerNote && (
                                  <p className="mt-0.5 text-[11px] text-[#71717A]">
                                    Note: {sale.customerNote}
                                  </p>
                                )}
                                {sale.voided && (
                                  <p className="mt-0.5 text-[10px] font-medium text-[#DC2626]">
                                    Voided{sale.voidedBy ? ` by ${sale.voidedBy}` : ''}
                                    {sale.voidReason ? ` · ${sale.voidReason}` : ''}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="shrink-0 text-right tabular-nums">
                              <p
                                className={`font-mono font-bold ${
                                  sale.voided ? 'text-[#71717A] line-through' : 'text-charcoal'
                                }`}
                              >
                                ETB {sale.totalAmount.toLocaleString('en-US')}
                              </p>
                              <p className="text-[10px] text-[#71717A]">
                                {new Date(sale.createdAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pl-0 sm:pl-13">
                            <button
                              type="button"
                              onClick={() => setReceiptSale(sale)}
                              className="inline-flex min-h-[32px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#E5E7EB] bg-background px-2.5 text-[11px] font-semibold text-charcoal transition-colors hover:border-accent-strong hover:text-accent-strong"
                            >
                              <Printer className="h-3 w-3" />
                              <span>Receipt</span>
                            </button>
                            {isOwner && !sale.voided && onVoidShopSale && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (isVoidConfirmOpen) {
                                    setVoidTargetSaleId(null);
                                    setVoidReasonInput('');
                                  } else {
                                    setVoidTargetSaleId(sale.id);
                                    setVoidReasonInput('');
                                  }
                                }}
                                className="inline-flex min-h-[32px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-[11px] font-semibold text-[#DC2626] transition-colors hover:bg-[#FEE2E2]"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Void sale</span>
                              </button>
                            )}
                          </div>

                          {isOwner && isVoidConfirmOpen && !sale.voided && onVoidShopSale && (
                            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-2.5">
                              <p className="text-[11px] font-semibold text-[#991B1B]">
                                Void sale #{sale.id}? This restores +{sale.quantity} unit
                                {sale.quantity === 1 ? '' : 's'} to stock and logs the reversal.
                              </p>
                              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                                <input
                                  type="text"
                                  value={voidReasonInput}
                                  onChange={(e) => setVoidReasonInput(e.target.value)}
                                  placeholder="Reason (optional, e.g. Customer returned)"
                                  className="min-h-[36px] min-w-0 flex-1 rounded-lg border border-[#FECACA] bg-white px-2.5 text-xs text-charcoal focus:border-[#DC2626] focus:outline-none"
                                />
                                <div className="flex shrink-0 items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={voidSubmitting}
                                    onClick={() => void handleConfirmVoidSale(sale)}
                                    className="min-h-[36px] whitespace-nowrap rounded-lg bg-[#DC2626] px-3 text-[11px] font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50"
                                  >
                                    {voidSubmitting ? 'Voiding…' : 'Confirm Void'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={voidSubmitting}
                                    onClick={() => {
                                      setVoidTargetSaleId(null);
                                      setVoidReasonInput('');
                                    }}
                                    className="min-h-[36px] whitespace-nowrap rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[11px] font-semibold text-charcoal"
                                  >
                                    Cancel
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
            </div>
          </div>
        </div>
      )}

        {/* ================= SUB-TAB 3: CATEGORIES ================= */}
        {subTab === 'categories' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_1px_2px_rgba(36,36,44,0.04)]">
              <div>
                <h2 className="text-sm font-bold text-charcoal">Branch Category Explorer</h2>
                <p className="text-xs text-[#71717A]">
                  Select a store branch to manage its visible collection categories.
                </p>
              </div>
              <div className="flex gap-1 rounded-xl border border-[#E5E7EB] bg-background p-1">
                {(scopedBranch ? [scopedBranch] : (['Women', 'Men', 'Kids'] as const)).map(
                  (dep) => (
                    <button
                      key={`cat-branch-${dep}`}
                      type="button"
                      onClick={() => {
                        setCatViewDept(dep as BranchDepartment);
                        setCatDepartment(dep as BranchDepartment);
                      }}
                      className={`min-h-[34px] rounded-lg px-3.5 text-xs font-bold transition-colors ${
                        catViewDept === dep
                          ? 'bg-charcoal text-white'
                          : 'text-[#71717A] hover:text-charcoal'
                      }`}
                    >
                      {departmentLabel(dep)}
                    </button>
                  ),
                )}
              </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-12">
              <form
                onSubmit={handleAddCategory}
                className="h-fit space-y-3 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(36,36,44,0.04)] lg:col-span-5"
              >
                <div className="flex items-center gap-2 border-b border-[#E5E7EB] pb-3">
                  <FolderPlus className="h-4 w-4 text-accent-strong" />
                  <h3 className="text-sm font-bold text-charcoal">
                    Add Category to {departmentLabel(catDepartment)}
                  </h3>
                </div>
                <input
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Category name (e.g. Evening Kemis)"
                  className="min-h-[42px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                />
                <input
                  value={catNameAm}
                  onChange={(e) => setCatNameAm(e.target.value)}
                  placeholder="Amharic name (optional)"
                  className="min-h-[42px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                />
                <input
                  value={catSubcategories}
                  onChange={(e) => setCatSubcategories(e.target.value)}
                  placeholder="Subcategories (comma separated)"
                  className="min-h-[42px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                />
                <div className="flex items-center gap-3">
                  <label className="text-xs font-semibold text-[#52525B]">Accent color</label>
                  <input
                    type="color"
                    value={catAccent}
                    onChange={(e) => setCatAccent(e.target.value)}
                    className="h-9 w-12 cursor-pointer rounded-lg border border-[#E5E7EB] bg-white p-0.5"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[44px] w-full rounded-xl bg-charcoal px-4 text-xs font-semibold text-white hover:bg-accent-strong"
                >
                  Add Category
                </button>
              </form>

              <div className="space-y-3 lg:col-span-7">
                <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[#71717A]">
                  {departmentLabel(catViewDept)} · {strictDepartmentCategories.length} Categories
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {strictDepartmentCategories.map((cat) => (
                    <div
                      key={cat.id}
                      className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_1px_2px_rgba(36,36,44,0.04)]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-3 w-3 shrink-0 rounded-full border border-black/15"
                              style={{ backgroundColor: cat.accentColor }}
                            />
                            <h4 className="text-sm font-bold text-charcoal">
                              {language === 'en' ? cat.name : cat.nameAm}
                            </h4>
                          </div>
                          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent-strong">
                            {cat.department}
                          </span>
                        </div>
                        {cat.subcategories.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1">
                            {cat.subcategories.map((sub) => (
                              <span
                                key={sub}
                                className="rounded-lg border border-[#E5E7EB] bg-background px-2 py-0.5 text-[11px] font-medium text-[#52525B]"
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
                              onStaffSetCategories((prev) =>
                                prev.filter((item) => item.id !== cat.id),
                              );
                            }
                          }}
                          className="mt-3 inline-flex items-center gap-1 self-start text-xs font-semibold text-[#DC2626] hover:underline"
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
          </div>
        )}
      </div>

      {/* Edit Existing Product Modal */}
      {editingProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/60 p-3 backdrop-blur-[1px] sm:p-4"
          onClick={() => setEditingProduct(null)}
        >
          <form
            onSubmit={handleSaveEditedProduct}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h3 className="text-base font-bold text-charcoal">Edit Product Details</h3>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#52525B] hover:border-accent-strong hover:text-charcoal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="rounded-xl border border-[#E5E7EB] bg-background p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#52525B]">Product Photos</span>
                  <button
                    type="button"
                    onClick={() => editPhotoInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-semibold text-charcoal hover:border-accent-strong"
                  >
                    <ImagePlus className="h-3.5 w-3.5 text-accent-strong" />
                    <span>+ Add Photo</span>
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
                      <div
                        key={`edit-img-${idx}`}
                        className="relative h-16 w-16 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white"
                      >
                        <img
                          src={editingProduct.thumbnails?.[idx] || src}
                          alt="Product"
                          width={64}
                          height={64}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const nextImages = (editingProduct.images ?? []).filter(
                              (_, i) => i !== idx,
                            );
                            const nextThumbs = (editingProduct.thumbnails ?? []).filter(
                              (_, i) => i !== idx,
                            );
                            setEditingProduct({
                              ...editingProduct,
                              images: nextImages,
                              thumbnail: nextThumbs[0] || nextImages[0],
                              thumbnails: nextThumbs.length > 0 ? nextThumbs : undefined,
                            });
                          }}
                          className="absolute top-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-charcoal/80 text-[10px] text-white"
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
                  <label className="mb-1 block text-xs font-semibold text-[#52525B]">
                    {t.productName}
                  </label>
                  <input
                    value={editingProduct.name}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, name: e.target.value })
                    }
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#52525B]">
                    {t.productNameAm}
                  </label>
                  <input
                    value={editingProduct.nameAm}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, nameAm: e.target.value })
                    }
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#52525B]">Brand</label>
                  <input
                    value={editingProduct.brand ?? ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, brand: e.target.value })
                    }
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#52525B]">
                    {t.priceETB}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editingProduct.price}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, price: Number(e.target.value) })
                    }
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 font-mono text-xs text-charcoal tabular-nums focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#52525B]">
                    Compare-at Price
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
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 font-mono text-xs text-charcoal tabular-nums focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#52525B]">
                    {t.department}
                  </label>
                  <select
                    disabled={isBranchScoped}
                    value={scopedBranch ?? editingProduct.department}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        department: e.target.value as Exclude<Department, 'All'>,
                      })
                    }
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-2.5 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  >
                    <option value="Women">Women</option>
                    <option value="Men">Men</option>
                    <option value="Kids">Kids</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#52525B]">
                    {t.categoryLabel}
                  </label>
                  <select
                    value={editingProduct.category}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, category: e.target.value })
                    }
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-2.5 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.name}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#52525B]">Badge</label>
                  <select
                    value={editingProduct.badge ?? ''}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        badge: (e.target.value || undefined) as Product['badge'],
                      })
                    }
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-2.5 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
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
                  <label className="mb-1 block text-xs font-semibold text-[#52525B]">
                    Fabric / Material
                  </label>
                  <input
                    value={editingProduct.fabric ?? ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, fabric: e.target.value })
                    }
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#52525B]">
                    Care Instructions
                  </label>
                  <input
                    value={editingProduct.careInstructions ?? ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, careInstructions: e.target.value })
                    }
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#52525B]">
                  Fit Guidance (English)
                </label>
                <input
                  value={editingProduct.sizeGuidance}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, sizeGuidance: e.target.value })
                  }
                  className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="min-h-[44px] flex-1 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-charcoal hover:border-accent-strong"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-xl bg-charcoal text-xs font-semibold text-white hover:bg-accent-strong"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
      {/* Printable / Shareable Walk-In POS Receipt Modal */}
      {receiptSale && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pos-receipt-title"
          onClick={() => setReceiptSale(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="belika-print-sheet w-full max-w-sm rounded-2xl border border-[#E5E7EB] bg-white p-5 text-charcoal shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-dashed border-[#D4D4D8] pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-strong">
                  Belika Shop · {receiptSale.department}
                </p>
                <h2 id="pos-receipt-title" className="mt-0.5 text-base font-bold text-charcoal">
                  Walk-In Receipt
                </h2>
                <p className="mt-0.5 font-mono text-[11px] text-[#71717A]">
                  #{receiptSale.id} · {new Date(receiptSale.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptSale(null)}
                aria-label="Close receipt"
                className="belika-no-print inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] text-[#52525B] hover:text-charcoal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {receiptSale.voided && (
              <div className="mt-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-bold text-[#DC2626]">
                VOIDED SALE
                {receiptSale.voidedBy ? ` · by ${receiptSale.voidedBy}` : ''}
                {receiptSale.voidReason ? ` — ${receiptSale.voidReason}` : ''}
              </div>
            )}

            <div className="mt-3 space-y-2 border-b border-dashed border-[#D4D4D8] pb-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-charcoal">{receiptSale.productName}</p>
                  <p className="text-[11px] text-[#52525B]">
                    {receiptSale.color} · Size {receiptSale.size}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-[#52525B] tabular-nums">
                  {receiptSale.quantity} × ETB {receiptSale.unitPrice.toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 text-[11px] text-[#52525B]">
                <span>Payment Method</span>
                <span className="font-semibold text-charcoal">
                  {receiptSale.paymentMethod === 'cod'
                    ? 'Cash at Counter'
                    : formatPaymentMethodLabel(
                        receiptSale.paymentMethod as PaymentMethod,
                        language,
                      )}
                </span>
              </div>
              {receiptSale.staffName && (
                <div className="flex items-center justify-between text-[11px] text-[#52525B]">
                  <span>Cashier</span>
                  <span className="font-semibold text-charcoal">{receiptSale.staffName}</span>
                </div>
              )}
              {receiptSale.customerNote && (
                <div className="flex items-start justify-between gap-3 text-[11px] text-[#52525B]">
                  <span className="shrink-0">Note</span>
                  <span className="text-right font-medium text-charcoal">
                    {receiptSale.customerNote}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-[#52525B]">
                Total
              </span>
              <span
                className={`font-mono text-lg font-bold tabular-nums ${
                  receiptSale.voided ? 'text-[#71717A] line-through' : 'text-charcoal'
                }`}
              >
                ETB {receiptSale.totalAmount.toLocaleString('en-US')}
              </span>
            </div>

            <p className="mt-3 text-center text-[11px] text-[#71717A]">
              Thank you for shopping at Belika Shop.
            </p>

            <div className="belika-no-print mt-4 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => triggerSheetPrint()}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-charcoal px-3 text-xs font-semibold text-white transition-colors hover:bg-accent-strong"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopySaleReceipt(receiptSale)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal transition-colors hover:border-accent-strong"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </button>
              <button
                type="button"
                onClick={() => void handleShareSaleReceipt(receiptSale)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal transition-colors hover:border-accent-strong"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Product Preview Modal */}
      <AdminProductPreviewModal
        product={previewProduct}
        language={language}
        isOwner={isOwner}
        onClose={() => setPreviewProduct(null)}
        onEdit={(prod) => setEditingProduct({ ...prod })}
        onApproveProduct={onApproveProduct}
        onToast={onToast}
      />
    </div>
  );
}
