import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clipboard,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  FolderPlus,
  Layers,
  Minus,
  MoreHorizontal,
  Package,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  Store,
  Tag,
  Trash2,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import {
  AiGarmentAnalysis,
  AiProductGroup,
  AuthUser,
  BranchDepartment,
  BranchInfo,
  ColorSwatch,
  colorSwatchHex,
  COPY,
  Department,
  formatPaymentMethodLabel,
  getProductThumbnail,
  isMockupProduct,
  isPaymentMethodActive,
  Language,
  matchesCategoryFilter,
  normalizeBranchDepartment,
  PAYMENT_CATALOG,
  PaymentMethod,
  Product,
  ProductVariant,
  ShopSale,
  StockMovement,
  StoreCategory,
} from '../../data/belikaCatalog';
import {
  CompressedPhotoPair,
  dataUrlToThumbnail,
  downscaleDataUrlForAi,
  fetchAiJsonWithRetry,
  fileToCompressedPhotoPair,
  loadCorsSafeImage,
  safeReadJsonResponse,
} from '../../utils/imageHelper';
import { triggerSheetPrint } from '../../utils/adminPrintAndSound';
import { PaymentLogoBadge } from '../PaymentLogoBadge';
import { AdminProductPreviewModal } from './AdminProductPreviewModal';

import {
  APPAREL_SIZE_CHIPS,
  BADGE_OPTIONS,
  FREE_SIZE_LABEL,
  KIDS_SHOE_SIZE_CHIPS,
  KIDS_SIZE_CHIPS,
  SHOE_SIZE_CHIPS,
  formatShopSaleReceiptText,
  type InventorySubTab,
  type StocksViewMode,
} from "./inventory/inventoryConstants";
import { WalkInPosTab } from "./inventory/WalkInPosTab";
import { InventoryMovementFooter } from "./inventory/InventoryMovementFooter";
import { EditProductModal } from "./inventory/EditProductModal";
import { InventoryActionModals } from "./inventory/InventoryActionModals";

export type { InventorySubTab, StocksViewMode };


async function cropDataUrlByBox2d(
  dataUrl: string,
  box2d?: [number, number, number, number],
): Promise<string> {
  if (!box2d || box2d.length !== 4 || typeof document === 'undefined') return dataUrl;
  const [ymin, xmin, ymax, xmax] = box2d;
  if (ymax <= ymin + 20 || xmax <= xmin + 20) return dataUrl;
  const loaded = await loadCorsSafeImage(dataUrl);
  if (!loaded) return dataUrl;
  try {
    const { img } = loaded;
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return dataUrl;
    const padY = Math.round((ymax - ymin) * 0.06);
    const padX = Math.round((xmax - xmin) * 0.06);
    const top = Math.max(0, Math.floor(((ymin - padY) / 1000) * h));
    const left = Math.max(0, Math.floor(((xmin - padX) / 1000) * w));
    const bottom = Math.min(h, Math.ceil(((ymax + padY) / 1000) * h));
    const right = Math.min(w, Math.ceil(((xmax + padX) / 1000) * w));
    const cropW = Math.max(32, right - left);
    const cropH = Math.max(32, bottom - top);
    const canvas = document.createElement('canvas');
    canvas.width = cropW;
    canvas.height = cropH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.drawImage(img, left, top, cropW, cropH, 0, 0, cropW, cropH);
    return canvas.toDataURL('image/webp', 0.88);
  } catch {
    return dataUrl;
  } finally {
    loaded.release();
  }
}

async function computePhotoFingerprint(dataUrl: string): Promise<string> {
  if (typeof document === 'undefined') return dataUrl.slice(-64);
  const loaded = await loadCorsSafeImage(dataUrl);
  if (!loaded) return dataUrl.slice(-64);
  try {
    const { img } = loaded;
    const w = img.naturalWidth || img.width || 64;
    const h = img.naturalHeight || img.height || 64;
    const sx = Math.floor(w * 0.1);
    const sy = Math.floor(h * 0.1);
    const sw = Math.max(16, Math.floor(w * 0.8));
    const sh = Math.max(16, Math.floor(h * 0.8));
    const canvas = document.createElement('canvas');
    canvas.width = 9;
    canvas.height = 8;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl.slice(-64);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, 9, 8);
    const px = ctx.getImageData(0, 0, 9, 8).data;
    let bits = '';
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const i1 = (y * 9 + x) * 4;
        const i2 = (y * 9 + x + 1) * 4;
        bits +=
          px[i1] * 0.3 + px[i1 + 1] * 0.59 + px[i1 + 2] * 0.11 >
          px[i2] * 0.3 + px[i2 + 1] * 0.59 + px[i2 + 2] * 0.11
            ? '1'
            : '0';
      }
    }
    return bits;
  } catch {
    return dataUrl.slice(-64);
  } finally {
    loaded.release();
  }
}

function hammingDistance(a: string, b: string): number {
  if (a.length !== b.length) return 999;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) diff += 1;
  return diff;
}

import { polishProductToStudio } from '../../utils/studioImageEnhancer';

async function applyLocalStudioEnhance(dataUrl: string): Promise<string> {
  return polishProductToStudio(dataUrl, { withPedestal: true });
}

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
  onDownloadCsvReport: (type: 'sales' | 'inventory') => Promise<void>;
  onStaffSetProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  onRefreshCatalog?: () => Promise<Product[] | null>;
  onSaveProduct?: (product: Product) => Promise<{ ok: boolean; product?: Product; error?: string }>;
  onSaveProductsBatch?: (products: Product[]) => Promise<{ ok: boolean; products?: Product[]; error?: string }>;
  onStaffSetCategories: React.Dispatch<React.SetStateAction<StoreCategory[]>>;
  onCreateCategory?: (cat: StoreCategory) => void;
  onDeleteCategory?: (catId: string) => void;
  onDeleteProduct?: (productId: string) => Promise<{ ok: boolean; message?: string } | void>;
  onClearUploadedProducts?: () => Promise<{ ok: boolean; count?: number; message?: string } | void>;
  onToggleHideDemoProducts?: (hideDemo: boolean) => Promise<{ ok: boolean; error?: string }>;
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
  }) => Promise<{ ok: boolean; message?: string; lowStockAlert?: boolean; sale?: ShopSale }>;
  onVoidShopSale?: (
    saleId: string,
    reason?: string,
  ) => Promise<{ ok: boolean; message?: string; sale?: ShopSale }>;
  offlineQueueCount?: number;
  isOffline?: boolean;
  onSyncOfflineQueue?: () => void;
  onToast: (type: 'info' | 'error', text: string) => void;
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
  initialSubTab = 'upload',
  initialApprovalFilter = 'all',
  initialLowStockOnly = false,
  focusUploadSignal = 0,
  inspectProductId = null,
  onClearInspectProduct,
  exportingCsvType,
  onDownloadCsvReport,
  onStaffSetProducts,
  onRefreshCatalog,
  onSaveProduct,
  onSaveProductsBatch,
  onStaffSetCategories,
  onCreateCategory,
  onDeleteCategory,
  onDeleteProduct,
  onClearUploadedProducts,
  onToggleHideDemoProducts,
  onApproveProduct,
  onAdjustStock,
  onRecordShopSale,
  onVoidShopSale,
  offlineQueueCount = 0,
  isOffline = false,
  onSyncOfflineQueue,
  onToast,
}: InventoryUploadModuleProps) {
  const t = COPY[language];
  const isEn = language === 'en';
  const isOwner = currentUser.role === 'owner';
  const canManageCategories = isOwner || Boolean(currentUser.permissions?.approve_products);

  const isBranchScoped =
    !isOwner &&
    (currentUser.assignedBranch === 'Men' ||
      currentUser.assignedBranch === 'Women' ||
      currentUser.assignedBranch === 'Kids');

  const scopedBranch: BranchDepartment | null = isBranchScoped
    ? (currentUser.assignedBranch as BranchDepartment)
    : null;

  const activeScope: BranchDepartment | null =
    scopedBranch ??
    (activeBranchFilter === 'Men' || activeBranchFilter === 'Women' || activeBranchFilter === 'Kids'
      ? activeBranchFilter
      : null);

  const departmentLabel = (dep: Department) => {
    if (dep === 'Women') return isEn ? 'Women' : 'áˆ´á‰¶á‰½';
    if (dep === 'Men') return isEn ? 'Men' : 'á‹ˆáŠ•á‹¶á‰½';
    if (dep === 'Kids') return isEn ? 'Kids' : 'áˆáŒ†á‰½';
    return isEn ? 'All' : 'áˆáˆ‰áˆ';
  };

  // Top-level 3 Catalog sections: 1. Product Upload, 2. Stocks, 3. Walk-in POS
  const [subTab, setSubTab] = useState<InventorySubTab>(initialSubTab);
  const [togglingHideDemo, setTogglingHideDemo] = useState(false);
  const uploadFormRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const editPhotoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (focusUploadSignal > 0) {
      setSubTab('upload');
      window.setTimeout(() => {
        uploadFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  }, [focusUploadSignal]);

  // ---------------------------
  // 1. PRODUCT UPLOAD STATE
  // ---------------------------
  const [newDepartment, setNewDepartment] = useState<BranchDepartment | ''>(activeScope ?? '');
  const [newName, setNewName] = useState('');
  const [newNameAm, setNewNameAm] = useState('');
  const [newBrand, setNewBrand] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newSubcategory, setNewSubcategory] = useState('');
  const [editingStudioProductId, setEditingStudioProductId] = useState<string | null>(null);
  const [studioTargetDepartments, setStudioTargetDepartments] = useState<BranchDepartment[]>(['Women']);
  const [newPrice, setNewPrice] = useState('');
  const [newQuantity, setNewQuantity] = useState('');
  const [newCompareAtPrice, setNewCompareAtPrice] = useState('');
  const [newBadge, setNewBadge] = useState<Product['badge']>('New');
  const [newColorsText, setNewColorsText] = useState('');
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [aiSuggestedSizes, setAiSuggestedSizes] = useState<string[]>([]);
  const [customSizeInput, setCustomSizeInput] = useState('');
  const [variantQuantities, setVariantQuantities] = useState<Record<string, string>>({});
  const [newFabric, setNewFabric] = useState('');
  const [newPattern, setNewPattern] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newDescriptionAm, setNewDescriptionAm] = useState('');
  const [newCareInstructions, setNewCareInstructions] = useState('');
  const [newStyleTags, setNewStyleTags] = useState('');
  const [newSizeGuidance, setNewSizeGuidance] = useState('');
  const [newSizeGuidanceAm, setNewSizeGuidanceAm] = useState('');
  const [newCustomizable, setNewCustomizable] = useState(false);

  const [newImages, setNewImages] = useState<string[]>([]);
  const [newThumbnails, setNewThumbnails] = useState<string[]>([]);
  const [newImageLabels, setNewImageLabels] = useState<string[]>([]);
  const [activePreviewPhotoIdx, setActivePreviewPhotoIdx] = useState(0);

  const [aiNote, setAiNote] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [polishingPhotoIdx, setPolishingPhotoIdx] = useState<number | null>(null);
  const [originalPhotoBackups, setOriginalPhotoBackups] = useState<Record<number, string>>({});
  const [aiSuggestedCategory, setAiSuggestedCategory] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);
  const [savingEditProduct, setSavingEditProduct] = useState(false);
  const [pullingTelegram, setPullingTelegram] = useState(false);
  const [aiResult, setAiResult] = useState<AiGarmentAnalysis | null>(null);
  const [autoSplitSummary, setAutoSplitSummary] = useState<{
    totalProducts: number;
    currentName: string;
    currentNameAm: string;
    currentPhotoCount: number;
    drafts: Array<{ name: string; nameAm: string; photoCount: number; colors: string[] }>;
  } | null>(null);

  // Folded / collapsible sections to keep Upload super clean
  const [showSizeMatrixFold, setShowSizeMatrixFold] = useState(false);
  const [focusedMatrixSize, setFocusedMatrixSize] = useState<string>('');
  const [showDetailsFold, setShowDetailsFold] = useState(false);

  const parsedUploadColors = useMemo(() => {
    const list = newColorsText
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    return Array.from(new Set(list));
  }, [newColorsText]);

  const quickSizeOptions = useMemo(() => {
    const catLower = newCategory.toLowerCase();
    const isFootwear =
      catLower.includes('shoe') ||
      catLower.includes('sneaker') ||
      catLower.includes('heel') ||
      catLower.includes('sandal') ||
      catLower.includes('boot') ||
      catLower.includes('footwear');
    const fallbackSizes = isFootwear
      ? newDepartment === 'Kids'
        ? KIDS_SHOE_SIZE_CHIPS
        : SHOE_SIZE_CHIPS
      : newDepartment === 'Kids'
        ? KIDS_SIZE_CHIPS
        : APPAREL_SIZE_CHIPS;
    const base = aiSuggestedSizes.length > 0 ? aiSuggestedSizes : fallbackSizes;
    const merged = [FREE_SIZE_LABEL, ...base, ...selectedSizes].filter(
      (s) => s && s.toLowerCase() !== 'standard',
    );
    return Array.from(new Set(merged));
  }, [aiSuggestedSizes, newCategory, newDepartment, selectedSizes]);

  const effectiveUploadSizes = useMemo(() => selectedSizes, [selectedSizes]);

  const usesMatrixInventory =
    selectedSizes.length > 0 || parsedUploadColors.length > 1;

  const totalUploadQuantity = useMemo(() => {
    if (!usesMatrixInventory) {
      return Math.max(0, Math.round(Number(newQuantity) || 0));
    }
    let total = 0;
    for (const sz of effectiveUploadSizes) {
      for (const col of parsedUploadColors) {
        total += Math.max(
          0,
          Math.round(Number(variantQuantities[`${sz}:::${col}`]) || 0),
        );
      }
    }
    return total;
  }, [usesMatrixInventory, newQuantity, effectiveUploadSizes, parsedUploadColors, variantQuantities]);

  useEffect(() => {
    if (activeScope) {
      setNewDepartment(activeScope);
    }
  }, [activeScope]);

  const uploadDepartmentCategories = useMemo(
    () => categories.filter((c) => c.department === newDepartment),
    [categories, newDepartment],
  );

  const activeUploadCategoryObj = useMemo(
    () =>
      uploadDepartmentCategories.find((c) => matchesCategoryFilter(c.name, newCategory)),
    [uploadDepartmentCategories, newCategory],
  );

  useEffect(() => {
    if (
      uploadDepartmentCategories.length > 0 &&
      newCategory &&
      !uploadDepartmentCategories.some((c) => c.name === newCategory)
    ) {
      setNewCategory('');
    }
  }, [uploadDepartmentCategories, newCategory]);

  const uploadCompressedPairsToServer = async (
    pairs: Array<Pick<CompressedPhotoPair, 'full' | 'thumbnail'>>,
  ): Promise<Array<{ full: string; thumbnail: string }> | null> => {
    if (isOffline || pairs.length === 0) {
      return pairs.map((p) => ({ full: p.full, thumbnail: p.thumbnail }));
    }
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/admin/media/upload', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          images: pairs.map((p) => ({ full: p.full, thumbnail: p.thumbnail })),
        }),
      });
      const parsed = await safeReadJsonResponse<{
        ok?: boolean;
        items?: Array<{ fullUrl: string; thumbnailUrl: string }>;
        error?: string;
      }>(res);
      if (parsed.ok && parsed.data?.items && parsed.data.items.length === pairs.length) {
        return parsed.data.items.map((item, idx) => ({
          full: item.fullUrl || pairs[idx].full,
          thumbnail: item.thumbnailUrl || item.fullUrl || pairs[idx].thumbnail,
        }));
      }
      const serverErr = parsed.data?.error || parsed.errorText;
      onToast(
        'error',
        serverErr
          ? serverErr
          : isEn
            ? 'Could not save uploaded photos to server. Please retry.'
            : 'áŽá‰¶á‹Žá‰¹áŠ• á‹ˆá‹° áˆ°áˆ­á‰¨áˆ­ áˆ›áˆµá‰€áˆ˜áŒ¥ áŠ áˆá‰°á‰»áˆˆáˆá¤ áŠ¥á‰£áŠ­á‹Ž áŠ¥áŠ•á‹°áŒˆáŠ“ á‹­áˆžáŠ­áˆ©á¢',
      );
    } catch {
      onToast('error', isEn ? 'Media upload server unreachable. Check your connection and retry.' : 'á‹¨áŽá‰¶ áˆ°áˆ­á‰¨áˆ­ áŠ áˆá‰°áŒˆáŠ˜áˆá¤ áŒáŠ•áŠ™áŠá‰µá‹ŽáŠ• áŠ áˆ¨áŒ‹áŒáŒ á‹ á‹­áˆžáŠ­áˆ©á¢');
    }
    return null;
  };

  const handleUploadPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = Math.max(0, 8 - newImages.length);
    if (remaining === 0) {
      onToast('error', isEn ? 'Maximum 8 photos per item.' : 'á‰¢á‰ á‹› 8 áŽá‰¶ á‰¥á‰» áˆ›áˆµáŒˆá‰£á‰µ á‹­á‰»áˆ‹áˆá¢');
      return;
    }
    const chosen = Array.from(files).slice(0, remaining);
    try {
      const pairs = await Promise.all(
        chosen.map((file) =>
          fileToCompressedPhotoPair(file, {
            maxWidth: 1100,
            quality: 0.84,
            thumbWidth: 380,
            thumbQuality: 0.78,
          }),
        ),
      );
      setNewImages((prev) => [...prev, ...pairs.map((p) => p.full)]);
      setNewThumbnails((prev) => [...prev, ...pairs.map((p) => p.thumbnail)]);
      setNewImageLabels((prev) => [...prev, ...pairs.map(() => '')]);
      if (newImages.length === 0) setActivePreviewPhotoIdx(0);
    } catch (err) {
      onToast(
        'error',
        err instanceof Error ? err.message : isEn ? 'Could not read photo.' : 'áŽá‰¶ áˆ›áŠ•á‰ á‰¥ áŠ áˆá‰°á‰»áˆˆáˆá¢',
      );
    }
  };

  const handleRemoveUploadPhoto = (idx: number) => {
    setOriginalPhotoBackups({});
    setNewImages((prev) => prev.filter((_, i) => i !== idx));
    setNewThumbnails((prev) => prev.filter((_, i) => i !== idx));
    setNewImageLabels((prev) => prev.filter((_, i) => i !== idx));
    setActivePreviewPhotoIdx((cur) => Math.max(0, Math.min(cur, newImages.length - 2)));
  };

  const resolveCategoryForDept = (dept: BranchDepartment, rawCategory?: string): string => {
    const deptCats = categories.filter((c) => c.department === dept);
    const cleaned = (rawCategory || '').trim();
    if (cleaned) {
      const exactCat = deptCats.find((c) => matchesCategoryFilter(c.name, cleaned));
      if (exactCat) return exactCat.name;
      const fuzzyCat = deptCats.find(
        (c) =>
          c.name.toLowerCase().includes(cleaned.toLowerCase()) ||
          cleaned.toLowerCase().includes(c.name.toLowerCase()),
      );
      if (fuzzyCat) return fuzzyCat.name;
    }
    return '';
  };

  const applyAiAnalysisToForm = (
    analysis: AiGarmentAnalysis,
    targetImages: string[] = newImages,
  ) => {
    setAiResult(analysis);
    if (analysis.name) setNewName(analysis.name);
    if (analysis.nameAm) setNewNameAm(analysis.nameAm);
    if (analysis.brand) setNewBrand(analysis.brand);

    // Branch assignment is authoritative. Otherwise use a verified AI value or an operator choice.
    const aiDepartment = normalizeBranchDepartment(analysis.department);
    const targetDept: BranchDepartment | '' = activeScope ?? (newDepartment || aiDepartment);
    setNewDepartment(targetDept);
    const selectedCategory =
      targetDept && newCategory.trim()
        ? resolveCategoryForDept(targetDept, newCategory)
        : '';
    const aiCategory =
      targetDept && analysis.category?.trim()
        ? resolveCategoryForDept(targetDept, analysis.category)
        : '';
    const resolvedCategory = selectedCategory || aiCategory;
    setNewCategory(resolvedCategory);
    if (!resolvedCategory && analysis.category?.trim()) {
      setAiSuggestedCategory(analysis.category.trim());
    } else {
      setAiSuggestedCategory('');
    }

    if (analysis.subcategory) setNewSubcategory(analysis.subcategory);
    if (analysis.fabric) setNewFabric(analysis.fabric);
    if (analysis.pattern) setNewPattern(analysis.pattern);
    if (analysis.description) setNewDescription(analysis.description);
    if (analysis.descriptionAm) setNewDescriptionAm(analysis.descriptionAm);
    if (analysis.sizeGuidance) setNewSizeGuidance(analysis.sizeGuidance);
    if (analysis.sizeGuidanceAm) setNewSizeGuidanceAm(analysis.sizeGuidanceAm);
    if (typeof analysis.customizable === 'boolean') setNewCustomizable(analysis.customizable);
    if (Array.isArray(analysis.styleTags) && analysis.styleTags.length > 0) {
      setNewStyleTags(analysis.styleTags.join(', '));
    }
    setNewColorsText(
      Array.isArray(analysis.colors) ? analysis.colors.map((c) => c.name).filter(Boolean).join(', ') : '',
    );
    const cleanedSizes = Array.isArray(analysis.recommendedSizes)
      ? analysis.recommendedSizes.map((size) => size.trim()).filter((size) => size && size.toLowerCase() !== 'standard')
      : [];
    setAiSuggestedSizes(cleanedSizes);
    setNewImageLabels(
      targetImages.map((_, idx) => analysis.perImageColors?.[idx]?.trim() || ''),
    );
    // IMPORTANT: Price & Quantity remain strictly manual (no default 10)!
  };

  const buildDraftProductFromGroup = async (
    group: AiProductGroup,
    sourceImages: string[],
    sourceThumbs: string[],
    batchSuffix: number,
  ): Promise<Product> => {
    const rawGroupImgs = group.photoIndices.map((idx) => sourceImages[idx]).filter(Boolean);
    const groupImgs = group.box2d ? await Promise.all(rawGroupImgs.map((img) => cropDataUrlByBox2d(img, group.box2d))) : rawGroupImgs;
    const groupThumbs = await Promise.all(
      group.photoIndices.map(async (idx, pos) => {
        if (sourceThumbs[idx]) return sourceThumbs[idx];
        const img = groupImgs[pos];
        return img ? await dataUrlToThumbnail(img) : '';
      }),
    );
    const aiDepartment = normalizeBranchDepartment(group.department);
    const deptCandidate: BranchDepartment | '' = activeScope ?? (newDepartment || aiDepartment);
    if (!deptCandidate) {
      throw new Error('AI could not confidently identify the department. Select Men, Women, or Kids and retry.');
    }
    const dept: BranchDepartment = deptCandidate;
    const matchedCategory = group.category?.trim() ? resolveCategoryForDept(dept, group.category) : '';
    // AI-created drafts must not invent available sizes or colour variants.
    // Staff confirms these facts in the draft before publication.
    const effectiveSizes: string[] = (Array.isArray(selectedSizes) ? selectedSizes.join(",") : String(selectedSizes || "")).split(/[,/]+/).map((s) => s.trim()).filter(Boolean).slice(0, 12);
    const groupLabels = groupImgs.map(
      (_, pos) => group.perImageColors?.[pos]?.trim() || '',
    );
    const swatchColors: ColorSwatch[] = [];
    const seenSwatchNames = new Set<string>();
    for (const c of Array.isArray(group.colors) ? group.colors : []) {
      const cName = c?.name?.trim();
      if (!cName || seenSwatchNames.has(cName.toLowerCase())) continue;
      seenSwatchNames.add(cName.toLowerCase());
      swatchColors.push({
        name: cName,
        nameAm: c.nameAm,
        hex: c.hex || colorSwatchHex(cName),
      });
    }
    for (const labelColor of groupLabels) {
      if (!labelColor || seenSwatchNames.has(labelColor.toLowerCase())) continue;
      seenSwatchNames.add(labelColor.toLowerCase());
      swatchColors.push({
        name: labelColor,
        hex: colorSwatchHex(labelColor),
      });
    }
    const finalColorNames = swatchColors.map((c) => c.name);
    const prodId = `prod-${Date.now()}-${batchSuffix}`;

    return {
      id: prodId,
      department: dept,
      category: matchedCategory,
      subcategory: group.subcategory || undefined,
      name: group.name || `AI draft ${batchSuffix + 1} â€” needs review`,
      nameAm: group.nameAm || '',
      brand: group.brand || '',
      price: Math.max(0, Math.round(Number(newPrice || 0))),
      badge: 'New',
      sizes: effectiveSizes.join(', '),
      sizeGuidance: group.sizeGuidance || '',
      sizeGuidanceAm: group.sizeGuidanceAm || '',
      fabric: group.fabric || undefined,
      pattern: group.pattern || undefined,
      description: group.description || undefined,
      descriptionAm: group.descriptionAm || undefined,
      careInstructions: undefined,
      styleTags: group.styleTags || [],
      colorSwatches: swatchColors,
      customizable: Boolean(group.customizable),
      tint: swatchColors[0]?.hex || '#F5A25A',
      images: groupImgs,
      thumbnail: groupThumbs[0] || groupImgs[0] || '',
      thumbnails: groupThumbs.filter(Boolean),
      imageLabels: groupLabels,
      variants: effectiveSizes.flatMap((sz, szIdx) =>
        finalColorNames.map((color, cIdx) => ({
          id: `${prodId}-v-${szIdx}-${cIdx}`,
          size: sz,
          color,
          stock: 0,
        })),
      ),
      status: 'draft',
      approvalStatus: isOwner ? 'approved' : 'pending_approval',
      submittedBy: currentUser.name,
      createdAt: new Date().toISOString(),
    };
  };

  const analyzeSinglePhotoSet = async (
    imgsToAnalyze: string[],
    noteText: string,
    options?: { splitOutfitItems?: boolean; singleProductMode?: boolean },
  ): Promise<AiGarmentAnalysis> => {
    if (isOffline) {
      throw new Error(
        isEn
          ? 'Internet connection required for Gemini AI product detection.'
          : 'áˆˆGemini AI á‹¨áˆáˆ­á‰µ á‰µáŠ•á‰°áŠ“ á‹¨áŠ¢áŠ•á‰°áˆ­áŠ”á‰µ áŒáŠ•áŠ™áŠá‰µ á‹«áˆµáˆáˆáŒ‹áˆá¢',
      );
    }

    const downscaled = await Promise.all(
      imgsToAnalyze.slice(0, 8).map((img) => downscaleDataUrlForAi(img, 768, 0.76)),
    );
    const deptCategories = categories
      .filter((c) => !activeScope || c.department === activeScope)
      .map((c) => c.name);

    const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;

    const existingCategoriesByDept = {
      Women: categories.filter((c) => c.department === 'Women').map((c) => c.name),
      Men: categories.filter((c) => c.department === 'Men').map((c) => c.name),
      Kids: categories.filter((c) => c.department === 'Kids').map((c) => c.name),
    };
    const res = await fetchAiJsonWithRetry<AiGarmentAnalysis & { error?: string }>(
      '/api/ai/analyze-garment',
      {
        images: downscaled,
        note: noteText,
        existingCategories: deptCategories,
        existingCategoriesByDept,
        ...(options?.splitOutfitItems ? { splitOutfitItems: true } : {}),
        ...(options?.singleProductMode ? { singleProductMode: true } : {}),
      },
      1,
      headers,
      65000,
    );

    if (res.ok && res.data && res.data.name) {
      return res.data;
    }

    const reason =
      res.data?.error ||
      res.errorText ||
      (isEn
        ? `Gemini AI detection failed (${res.status}).`
        : `á‹¨Gemini AI á‰µáŠ•á‰°áŠ“ áŠ áˆá‰°áˆ³áŠ«áˆ (${res.status})á¢`);
    throw new Error(reason);
  };

  const handleStudioPolishPhoto = async (photoIndex: number) => {
    const targetSrc = newImages[photoIndex];
    if (!targetSrc || polishingPhotoIdx !== null) return;
    if (originalPhotoBackups[photoIndex]) {
      const orig = originalPhotoBackups[photoIndex];
      setNewImages((prev) => prev.map((img, i) => (i === photoIndex ? orig : img)));
      const origThumb = await dataUrlToThumbnail(orig);
      setNewThumbnails((prev) => prev.map((th, i) => (i === photoIndex ? origThumb : th)));
      setOriginalPhotoBackups((prev) => { const next = { ...prev }; delete next[photoIndex]; return next; });
      onToast("info", isEn ? "Reverted to original shop photo." : "\u12c8\u12f0 \u1218\u1300\u1218\u122a\u12eb\u12cd \u134e\u1276 \u1270\u1218\u120d\u1237\u120d\u1362");
      return;
    }
    setPolishingPhotoIdx(photoIndex);
    try {
      if (isOffline) {
        const polishedUrl = await applyLocalStudioEnhance(targetSrc);
        const polishedThumb = await dataUrlToThumbnail(polishedUrl);
        setOriginalPhotoBackups((prev) => ({ ...prev, [photoIndex]: targetSrc }));
        setNewImages((prev) => prev.map((img, i) => (i === photoIndex ? polishedUrl : img)));
        setNewThumbnails((prev) => prev.map((th, i) => (i === photoIndex ? polishedThumb : th)));
        onToast(
          "info",
          isEn
            ? "Offline studio framing applied â€” tap again to toggle Original."
            : "á‹«áˆˆ áŠ¢áŠ•á‰°áˆ­áŠ”á‰µ á‹¨áˆµá‰±á‹²á‹® áˆ›áˆµá‰°áŠ«áŠ¨á‹« á‰°áŒ¨áˆáˆ¯áˆ â€” á‹ˆá‹° áˆ˜áŒ€áˆ˜áˆªá‹«á‹ áˆˆáˆ˜áˆ˜áˆˆáˆµ áŠ¥áŠ•á‹°áŒˆáŠ“ á‹­áŒ«áŠ‘á¢",
        );
        return;
      }

      const prepared = await downscaleDataUrlForAi(targetSrc, 1024, 0.88);
      const headers: Record<string, string> = { "X-Requested-With": "XMLHttpRequest" };
      if (authToken) headers.Authorization = "Bearer " + authToken;
      const res = await fetchAiJsonWithRetry<{
        ok?: boolean;
        dataUrl?: string;
        error?: string;
        quotaExceeded?: boolean;
      }>(
        "/api/ai/studio-polish",
        { imageBase64: prepared, garmentHint: newName.trim() || aiNote.trim() },
        0,
        headers,
        50000,
      );

      if (res.ok && res.data?.dataUrl) {
        const polishedUrl = res.data.dataUrl;
        const polishedThumb = await dataUrlToThumbnail(polishedUrl);
        setOriginalPhotoBackups((prev) => ({ ...prev, [photoIndex]: targetSrc }));
        setNewImages((prev) => prev.map((img, i) => (i === photoIndex ? polishedUrl : img)));
        setNewThumbnails((prev) => prev.map((th, i) => (i === photoIndex ? polishedThumb : th)));
        onToast(
          "info",
          isEn
            ? "AI Studio Polish applied! Tap again to toggle Original vs. Studio."
            : "AI áˆµá‰±á‹²á‹® áŠ­áˆŠáŠ• á‰°áŒ¨áˆáˆ¯áˆ!",
        );
        return;
      }

      // If quota exceeded or cloud polish failed, gracefully fall back to local instant studio enhancement
      const polishedUrl = await applyLocalStudioEnhance(targetSrc);
      const polishedThumb = await dataUrlToThumbnail(polishedUrl);
      setOriginalPhotoBackups((prev) => ({ ...prev, [photoIndex]: targetSrc }));
      setNewImages((prev) => prev.map((img, i) => (i === photoIndex ? polishedUrl : img)));
      setNewThumbnails((prev) => prev.map((th, i) => (i === photoIndex ? polishedThumb : th)));
      onToast(
        "info",
        res.status === 429 || res.data?.quotaExceeded
          ? isEn
            ? "Studio lighting applied (Free Tier cloud limit reached â€” instant local studio enhancer active. Tap again to toggle Original)."
            : "á‹¨áˆµá‰±á‹²á‹® á‰¥áˆ­áˆƒáŠ• á‰°áŒ¨áˆáˆ¯áˆ (áŠáƒ áŒˆá‹°á‰¥ áˆµáˆˆá‹°áˆ¨áˆ° áˆŽáŠ«áˆ áˆµá‰±á‹²á‹® áˆ›áˆµá‰°áŠ«áŠ¨á‹« á‰°áŒ á‰€áˆ)â€” á‹ˆá‹° áˆ˜áŒ€áˆ˜áˆªá‹«á‹ áˆˆáˆ˜áˆ˜áˆˆáˆµ áŠ¥áŠ•á‹°áŒˆáŠ“ á‹­áŒ«áŠ‘á¢"
          : isEn
            ? "Studio lighting applied (local studio enhancer â€” tap again to toggle Original)."
            : "á‹¨áˆµá‰±á‹²á‹® á‰¥áˆ­áˆƒáŠ• á‰°áŒ¨áˆáˆ¯áˆ (áˆŽáŠ«áˆ áˆµá‰±á‹²á‹® áˆ›áˆµá‰°áŠ«áŠ¨á‹«)â€” á‹ˆá‹° áˆ˜áŒ€áˆ˜áˆªá‹«á‹ áˆˆáˆ˜áˆ˜áˆˆáˆµ áŠ¥áŠ•á‹°áŒˆáŠ“ á‹­áŒ«áŠ‘á¢",
      );
    } catch (err) {
      onToast(
        "error",
        err instanceof Error
          ? err.message
          : isEn
            ? "Studio Polish request failed."
            : "á‹¨áˆµá‰±á‹²á‹® áŠ­áˆŠáŠ• áŒ¥á‹«á‰„ áŠ áˆá‰°áˆ³áŠ«áˆá¢",
      );
    } finally {
      setPolishingPhotoIdx(null);
    }
  };

  const handleRemoveDuplicatePhotos = async () => {
    if (newImages.length < 2) return;
    const fps = await Promise.all(newImages.map((img) => computePhotoFingerprint(img)));
    const keepIndices: number[] = [];
    for (let i = 0; i < fps.length; i += 1) {
      const isDup = keepIndices.some((k) => hammingDistance(fps[i], fps[k]) <= 11);
      if (!isDup) keepIndices.push(i);
    }
    const removedCount = newImages.length - keepIndices.length;
    if (removedCount === 0) {
      onToast("info", isEn ? "No duplicate photos found." : "á‰°á‹°áŒ‹áŒ‹áˆš áŽá‰¶á‹Žá‰½ áŠ áˆá‰°áŒˆáŠ™áˆá¢");
      return;
    }
    setNewImages(keepIndices.map((i) => newImages[i]));
    setNewThumbnails(keepIndices.map((i) => newThumbnails[i] || newImages[i]));
    setNewImageLabels(keepIndices.map((i) => newImageLabels[i] || ""));
    setActivePreviewPhotoIdx(0);
    onToast("info", isEn ? `Removed ${removedCount} duplicate photo(s).` : `${removedCount} á‰°á‹°áŒ‹áŒ‹áˆš áŽá‰¶(á‹Žá‰½) á‰°á‹ˆáŒá‹°á‹‹áˆá¢`);
  };

  const handleAnalyzeWithAi = async (mode: 'single' | 'group' | 'outfit' = 'single') => {
    if (newImages.length === 0) {
      onToast("error", isEn ? "Upload at least 1 product photo first." : "áŠ¥á‰£áŠ­á‹Ž áˆ˜áŒ€áˆ˜áˆªá‹« á‰¢á‹«áŠ•áˆµ 1 á‹¨áˆáˆ­á‰µ áŽá‰¶ á‹­áŒ«áŠ‘á¢");
      return;
    }
    setAiLoading(true);
    setAutoSplitSummary(null);
    try {
      const snapshotImages = [...newImages];
      const snapshotThumbs = [...newThumbnails];
      const analyzeOpts =
        mode === 'single'
          ? { singleProductMode: true }
          : mode === 'outfit'
            ? { splitOutfitItems: true }
            : {};
      const result = await analyzeSinglePhotoSet(
        snapshotImages,
        aiNote,
        analyzeOpts,
      );
      const validGroups = Array.isArray(result.productGroups)
        ? result.productGroups.filter((g) => Array.isArray(g.photoIndices) && g.photoIndices.length > 0)
        : [];

      if (mode !== 'single' && validGroups.length > 1) {
        const [firstGroup, ...otherGroups] = validGroups;
        const rawFirstImgs = firstGroup.photoIndices.map((idx) => snapshotImages[idx]).filter(Boolean);
        const firstImgs = firstGroup.box2d ? await Promise.all(rawFirstImgs.map((img) => cropDataUrlByBox2d(img, firstGroup.box2d))) : rawFirstImgs;
        const firstThumbs = firstGroup.box2d ? await Promise.all(firstImgs.map((img) => dataUrlToThumbnail(img))) : firstGroup.photoIndices.map((idx, pos) => snapshotThumbs[idx] || firstImgs[pos]);

        const createdDrafts: Product[] = [];
        for (let gIdx = 0; gIdx < otherGroups.length; gIdx += 1) {
          const draft = await buildDraftProductFromGroup(otherGroups[gIdx], snapshotImages, snapshotThumbs, gIdx + 1);
          if ((draft.images?.length ?? 0) > 0) createdDrafts.push(draft);
        }
        if (createdDrafts.length > 0 && !isOffline) {
          const pendingPairs: Array<{
            draftIdx: number;
            imgIdx: number;
            full: string;
            thumbnail: string;
          }> = [];
          createdDrafts.forEach((draft, draftIdx) => {
            const imgs = draft.images || [];
            const thumbs = draft.thumbnails || [];
            imgs.forEach((src, imgIdx) => {
              if (src.startsWith('data:image/')) {
                pendingPairs.push({
                  draftIdx,
                  imgIdx,
                  full: src,
                  thumbnail: thumbs[imgIdx] || src,
                });
              }
            });
          });
          for (let offset = 0; offset < pendingPairs.length; offset += 8) {
            const chunk = pendingPairs.slice(offset, offset + 8);
            const uploaded = await uploadCompressedPairsToServer(
              chunk.map((item) => ({ full: item.full, thumbnail: item.thumbnail })),
            );
            if (!uploaded) {
              throw new Error(
                isEn
                  ? 'Could not upload split draft photos to server. Please retry.'
                  : 'á‹¨á‰°áŠ¨á‹áˆáˆ‰ áˆ¨á‰‚á‰… áŽá‰¶á‹Žá‰½áŠ• á‹ˆá‹° áˆ°áˆ­á‰¨áˆ­ áˆ˜áŒ«áŠ• áŠ áˆá‰°á‰»áˆˆáˆá¢',
              );
            }
            chunk.forEach((item, pos) => {
              const target = createdDrafts[item.draftIdx];
              if (!target.images) target.images = [];
              if (!target.thumbnails) target.thumbnails = [...target.images];
              target.images[item.imgIdx] = uploaded[pos].full;
              target.thumbnails[item.imgIdx] = uploaded[pos].thumbnail;
            });
          }
          createdDrafts.forEach((draft) => {
            if (draft.thumbnails && draft.thumbnails.length > 0) {
              draft.thumbnail = draft.thumbnails[0] || draft.images?.[0] || '';
            }
          });
        }
        if (createdDrafts.length > 0) {
          if (onSaveProductsBatch) {
            const batchSaveRes = await onSaveProductsBatch(createdDrafts);
            if (!batchSaveRes.ok) throw new Error(batchSaveRes.error || "Could not save split drafts to server.");
          } else {
            onStaffSetProducts((prev) => [...createdDrafts, ...prev]);
          }
        }
        setNewImages(firstImgs);
        setNewThumbnails(firstThumbs);
        setActivePreviewPhotoIdx(0);
        applyAiAnalysisToForm({ ...firstGroup, suggestedPriceEtb: result.suggestedPriceEtb, aiSource: result.aiSource }, firstImgs);
        setAutoSplitSummary({
          totalProducts: validGroups.length,
          currentName: firstGroup.name,
          currentNameAm: firstGroup.nameAm || firstGroup.name,
          currentPhotoCount: firstImgs.length,
          drafts: createdDrafts.map((d) => ({
            name: d.name,
            nameAm: d.nameAm || d.name,
            photoCount: d.images?.length ?? 0,
            colors: (d.imageLabels || []).filter(Boolean),
          })),
        });
        onToast(
          "info",
          isEn
            ? `Extracted ${validGroups.length} items/colorways: "${firstGroup.name}" loaded here, and ${createdDrafts.length} saved as Drafts.`
            : `${validGroups.length} áˆáˆ­á‰¶á‰½ á‰°áˆˆá‹­á‰°á‹‹áˆ: "${firstGroup.nameAm || firstGroup.name}" áŠ¥á‹šáˆ… á‰€áˆ­á‰§áˆá¤ ${createdDrafts.length} á‰ áˆ¨á‰‚á‰… á‰°á‰€áˆáŒ á‹‹áˆá¢`,
        );
      } else {
        applyAiAnalysisToForm(result, snapshotImages);
        onToast(
          "info",
          isEn
            ? `AI identified "${result.name}" as 1 product (${result.colors?.length || snapshotImages.length} color(s)).`
            : `AI "${result.nameAm || result.name}" á‰ 1 áˆáˆ­á‰µ áˆˆá‹­á‰·áˆá¢`,
        );
      }
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : isEn ? "AI recognition failed. Fill product name & price manually." : "á‹¨AI á‰µáŠ•á‰°áŠ“ áŠ áˆá‰°áˆ³áŠ«áˆá¢");
    } finally {
      setAiLoading(false);
    }
  };

  const resetUploadForm = () => {
    setOriginalPhotoBackups({});
    setEditingStudioProductId(null);
    setStudioTargetDepartments([activeScope ?? 'Women']);
    setNewName('');
    setNewNameAm('');
    setNewBrand('');
    setNewSubcategory('');
    setNewPrice('');
    setNewQuantity('');
    setNewCompareAtPrice('');
    setNewBadge('New');
    setNewColorsText('');
    setSelectedSizes([]);
    setAiSuggestedSizes([]);
    setCustomSizeInput('');
    setVariantQuantities({});
    setShowSizeMatrixFold(false);
    setNewFabric('');
    setNewPattern('');
    setNewDescription('');
    setNewDescriptionAm('');
    setNewCareInstructions('');
    setNewStyleTags('');
    setNewSizeGuidance('');
    setNewSizeGuidanceAm('');
    setNewCustomizable(false);
    setNewImages([]);
    setNewThumbnails([]);
    setNewImageLabels([]);
    setActivePreviewPhotoIdx(0);
    setAiNote('');
    setAiResult(null);
    setAiSuggestedCategory('');
    setAutoSplitSummary(null);
  };

  const handleToggleUploadSize = (sz: string) => {
    if (sz === FREE_SIZE_LABEL) {
      setSelectedSizes((prev) => (prev.includes(FREE_SIZE_LABEL) ? [] : [FREE_SIZE_LABEL]));
      return;
    }
    setSelectedSizes((prev) => {
      const withoutFreeSize = prev.filter((item) => item !== FREE_SIZE_LABEL);
      const exists = withoutFreeSize.includes(sz);
      const next = exists ? withoutFreeSize.filter((item) => item !== sz) : [...withoutFreeSize, sz];
      if (!exists && next.length > 0) {
        setShowSizeMatrixFold(true);
      }
      return next;
    });
  };

  const handleAddCustomUploadSize = () => {
    const clean = customSizeInput.trim();
    if (!clean) return;
    if (clean.toLowerCase() === 'free size') {
      setSelectedSizes([FREE_SIZE_LABEL]);
      setCustomSizeInput('');
      return;
    }
    setSelectedSizes((prev) => {
      const withoutFreeSize = prev.filter((size) => size !== FREE_SIZE_LABEL);
      return withoutFreeSize.includes(clean) ? withoutFreeSize : [...withoutFreeSize, clean];
    });
    setShowSizeMatrixFold(true);
    setCustomSizeInput('');
  };

  const handleSaveProduct = async (publishMode: 'draft' | 'published', pushToTelegram = false) => {
    if (savingProduct) return;
    const cleanName = newName.trim();
    const parsedPrice = Number(newPrice);
    if (!cleanName) {
      onToast('error', isEn ? 'Enter a product name first.' : 'áŠ¥á‰£áŠ­á‹Ž áˆ˜áŒ€áˆ˜áˆªá‹« á‹¨áˆáˆ­á‰µ áˆµáˆ á‹«áˆµáŒˆá‰¡á¢');
      return;
    }
    const selectedDepartment = activeScope ?? newDepartment;
    if (!selectedDepartment) {
      onToast('error', isEn ? 'Select Men, Women, or Kids before saving.' : 'á‹¨áˆáˆ­á‰µ áŠ­ááˆ á‹­áˆáˆ¨áŒ¡á¢');
      return;
    }
    if (!categories.some((category) => category.department === selectedDepartment && category.name === newCategory)) {
      onToast('error', isEn ? 'Select a valid category for this department.' : 'áˆˆá‹šáˆ… áŠ­ááˆ á‰µáŠ­áŠ­áˆˆáŠ› áˆá‹µá‰¥ á‹­áˆáˆ¨áŒ¡á¢');
      return;
    }

    if (publishMode === 'published' && (!Number.isFinite(parsedPrice) || parsedPrice <= 0)) {
      onToast(
        'error',
        isEn ? 'Enter a valid manual Price (ETB) before publishing.' : 'áŠ¨áˆ›á‰°áˆá‹Ž á‰ áŠá‰µ á‰µáŠ­áŠ­áˆˆáŠ› á‹‹áŒ‹ (á‰¥áˆ­) á‹«áˆµáŒˆá‰¡á¢',
      );
      return;
    }

    const finalColors = parsedUploadColors;
    const finalSizes = effectiveUploadSizes;
    if (finalColors.length === 0) {
      onToast('error', isEn ? 'Add and confirm at least one product colour before saving.' : 'áŠ¨áˆ›áˆµá‰€áˆ˜áŒ¥á‹Ž á‰ áŠá‰µ á‰¢á‹«áŠ•áˆµ áŠ áŠ•á‹µ á‰€áˆˆáˆ á‹«áˆ¨áŒ‹áŒáŒ¡á¢');
      return;
    }
    if (finalSizes.length === 0) {
      onToast('error', isEn ? 'Select the actual available sizes, or explicitly choose Free Size.' : 'á‰µáŠ­áŠ­áˆˆáŠ›á‹Žá‰¹áŠ• áˆ˜áŒ áŠ–á‰½ á‹­áˆáˆ¨áŒ¡ á‹ˆá‹­áˆ Free Size á‰ áŒáˆáŒ½ á‹­áˆáˆ¨áŒ¡á¢');
      return;
    }

    const generatedVariants: ProductVariant[] = [];
    const prodId = editingStudioProductId || `prod-${Date.now()}`;
    let varIdx = 0;

    if (!usesMatrixInventory) {
      const qty = Math.max(0, Math.round(Number(newQuantity) || 0));
      generatedVariants.push({
        id: `${prodId}-v-0`,
        size: FREE_SIZE_LABEL,
        color: finalColors[0],
        stock: qty,
      });
    } else {
      for (const sz of finalSizes) {
        for (const col of finalColors) {
          const qty = Math.max(
            0,
            Math.round(Number(variantQuantities[`${sz}:::${col}`]) || 0),
          );
          generatedVariants.push({
            id: `${prodId}-v-${varIdx}`,
            size: sz,
            color: col,
            stock: qty,
          });
          varIdx += 1;
        }
      }
    }

    const totalStock = generatedVariants.reduce((sum, v) => sum + v.stock, 0);
    if (publishMode === 'published' && totalStock <= 0) {
      onToast(
        'error',
        isEn
          ? 'Enter your real Quantity (at least 1 item) before publishing.'
          : 'áŠ¨áˆ›á‰°áˆá‹Ž á‰ áŠá‰µ á‰µáŠ­áŠ­áˆˆáŠ›á‹áŠ• á‰¥á‹›á‰µ (á‰¢á‹«áŠ•áˆµ 1) á‹«áˆµáŒˆá‰¡á¢',
      );
      return;
    }

    const safePrice = Number.isFinite(parsedPrice) && parsedPrice > 0 ? Math.round(parsedPrice) : 0;
    const parsedCompare = Number(newCompareAtPrice);
    const compareAtPrice =
      Number.isFinite(parsedCompare) && parsedCompare > safePrice ? Math.round(parsedCompare) : undefined;

    const colorSwatches: ColorSwatch[] = finalColors.map((colorName) => {
      const matchedAi = aiResult?.colors?.find(
        (c) => c.name.toLowerCase() === colorName.toLowerCase(),
      );
      return {
        name: colorName,
        nameAm: matchedAi?.nameAm,
        hex: matchedAi?.hex || colorSwatchHex(colorName),
      };
    });

    const parsedTags = newStyleTags
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const newProduct: Product = {
      id: prodId,
      department: ((activeScope || newDepartment || 'Women') as BranchDepartment),
      targetDepartments: studioTargetDepartments.length > 0 ? studioTargetDepartments : [selectedDepartment],
      classification: studioTargetDepartments.includes('Women') && studioTargetDepartments.includes('Men') ? 'Unisex' : selectedDepartment,
      classificationStatus: 'staff_confirmed',
      category: newCategory,
      subcategory: newSubcategory.trim() || undefined,
      name: cleanName,
      nameAm: newNameAm.trim(),
      brand: newBrand.trim(),
      price: safePrice,
      compareAtPrice,
      badge: newBadge,
      sizes: finalSizes.join(', '),
      sizeGuidance: newSizeGuidance.trim(),
      sizeGuidanceAm: newSizeGuidanceAm.trim(),
      fabric: newFabric.trim() || undefined,
      pattern: newPattern.trim() || undefined,
      description: newDescription.trim() || undefined,
      descriptionAm: newDescriptionAm.trim() || undefined,
      careInstructions: newCareInstructions.trim() || undefined,
      styleTags: parsedTags.length > 0 ? parsedTags : undefined,
      colorSwatches,
      customizable: newCustomizable,
      tint: colorSwatches[0]?.hex || '#F5A25A',
      images: newImages.length > 0 ? [...newImages] : undefined,
      thumbnail: newThumbnails[0] || newImages[0],
      thumbnails: newThumbnails.length > 0 ? [...newThumbnails] : undefined,
      imageLabels: newImageLabels.some(Boolean) ? [...newImageLabels] : undefined,
      variants: generatedVariants,
      status: publishMode,
      approvalStatus: isOwner ? 'approved' : publishMode === 'published' ? 'pending_approval' : 'pending_approval',
      approvedBy: isOwner ? currentUser.name : undefined,
      approvedAt: isOwner ? new Date().toISOString() : undefined,
      submittedBy: currentUser.name,
      createdAt: new Date().toISOString(),
    };

    const wasEditingStudioId = editingStudioProductId;
    setSavingProduct(true);
    try {
      let finalImages = [...newImages];
      let finalThumbs = [...newThumbnails];
      if (!isOffline && finalImages.some((src) => src.startsWith('data:image/'))) {
        const localIndices = finalImages
          .map((src, idx) => (src.startsWith('data:image/') ? idx : -1))
          .filter((idx) => idx >= 0);
        const pairsToUpload = localIndices.map((idx) => ({
          full: finalImages[idx],
          thumbnail: finalThumbs[idx] || finalImages[idx],
        }));
        const uploaded = await uploadCompressedPairsToServer(pairsToUpload);
        if (!uploaded) return;
        localIndices.forEach((origIdx, pos) => {
          finalImages[origIdx] = uploaded[pos].full;
          finalThumbs[origIdx] = uploaded[pos].thumbnail;
        });
        newProduct.images = finalImages;
        newProduct.thumbnail = finalThumbs[0] || finalImages[0];
        newProduct.thumbnails = finalThumbs;
      }
      let savedProductId = newProduct.id;
      if (onSaveProduct) {
        const saveRes = await onSaveProduct(newProduct);
        if (!saveRes.ok) {
          onToast('error', saveRes.error || (isEn ? 'Could not save product to server.' : 'áˆáˆ­á‰±áŠ• á‹ˆá‹° áˆ°áˆ­á‰¨áˆ­ áˆ›áˆµá‰€áˆ˜áŒ¥ áŠ áˆá‰°á‰»áˆˆáˆá¢'));
          return;
        }
        if (saveRes.product?.id) savedProductId = saveRes.product.id;
      } else {
        onStaffSetProducts((prev) => editingStudioProductId ? prev.map((it) => (it.id === newProduct.id ? newProduct : it)) : [newProduct, ...prev]);
      }
      resetUploadForm();
      if (pushToTelegram && publishMode === 'published') {
        try {
          const tgH: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
          if (authToken) tgH.Authorization = 'Bearer ' + authToken;
          const tgRes = await fetch('/api/admin/products/' + encodeURIComponent(savedProductId) + '/publish-telegram', {
            method: 'POST',
            credentials: 'include',
            headers: tgH,
          });
          const tgData = (await tgRes.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
          if (tgRes.ok && tgData?.ok) {
            onToast('info', isEn ? `Published "${cleanName}" to Belika Shop & Telegram!` : `"${cleanName}" á‹ˆá‹° áˆ˜á‹°á‰¥áˆ­áŠ“ á‰´áˆŒáŒáˆ«áˆ á‰°áˆáŠ³áˆ!`);
          } else {
            onToast('error', tgData?.error || (isEn ? 'Published to Shop, but Telegram post failed.' : 'á‹ˆá‹° áˆ˜á‹°á‰¥áˆ­ á‹ˆáŒ¥á‰·áˆ áŒáŠ• á‰´áˆŒáŒáˆ«áˆ áŠ áˆá‰°áˆ³áŠ«áˆá¢'));
          }
        } catch {
          onToast('error', isEn ? 'Published to Shop, but Telegram post failed.' : 'á‹ˆá‹° áˆ˜á‹°á‰¥áˆ­ á‹ˆáŒ¥á‰·áˆ áŒáŠ• á‰´áˆŒáŒáˆ«áˆ áŠ áˆá‰°áˆ³áŠ«áˆá¢');
        }
      } else {
        onToast(
          'info',
          publishMode === 'draft'
            ? isEn
              ? `Saved "${cleanName}" as draft.`
              : `"${cleanName}" áŠ¥áŠ•á‹° áˆ¨á‰‚á‰… á‰°á‰€áˆáŒ§áˆá¢"`
            : isOwner
              ? isEn
                ? `Published "${cleanName}" to Belika Shop!`
                : `"${cleanName}" á‹ˆá‹° áˆ˜á‹°á‰¥áˆ© á‰³á‰µáˆŸáˆ!"`
              : isEn
                ? `Submitted "${cleanName}" for owner approval.`
                : `"${cleanName}" áˆˆá‰£áˆˆá‰¤á‰µ áˆ›áˆ¨áŒ‹áŒˆáŒ« á‰°áˆáŠ³áˆá¢"`,
        );
      }
    } finally {
      if (wasEditingStudioId) setEditingStudioProductId(null);
      setSavingProduct(false);
    }
  };

  // ---------------------------
  // 2. STOCKS (DEPARTMENT VIEW + CATEGORY VIEW) STATE
  // ---------------------------
  const [stocksViewMode, setStocksViewMode] = useState<StocksViewMode>('department');
  const [deptFilter, setDeptFilter] = useState<Department>(activeScope ?? 'All');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('All');
  const [approvalFilter, setApprovalFilter] = useState<'all' | 'pending_approval' | 'rejected'>(
    initialApprovalFilter,
  );
  const [lowStockOnly, setLowStockOnly] = useState(initialLowStockOnly);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedProducts, setExpandedProducts] = useState<Record<string, boolean>>({});
  const [expandedSizes, setExpandedSizes] = useState<Record<string, boolean>>({});
  const [addColorInputs, setAddColorInputs] = useState<
    Record<string, { color: string; stock: string }>
  >({});
  const [rejectingProductId, setRejectingProductId] = useState<string | null>(null);
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});
  const [selectedDraftIds, setSelectedDraftIds] = useState<string[]>([]);
  const [isBulkApproving, setIsBulkApproving] = useState(false);
  const handleApproveAndPushProduct = async (p: Product, push: boolean): Promise<{ approved: boolean; pushed: boolean; pushError?: string }> => {
    if (p.price <= 0) {
      handleStartEditingProduct(p);
      onToast('error', isEn ? 'Set a Price (ETB) first.' : 'áˆ˜áŒ€áˆ˜áˆªá‹« á‹‹áŒ‹ á‹«áˆµáŒˆá‰¡á¢');
      return { approved: false, pushed: false };
    }
    if ((p.approvalStatus ?? 'pending_approval') !== 'approved') {
      if (!onApproveProduct) { onToast('error', 'Owner approval handler unavailable.'); return { approved: false, pushed: false }; }
      try {
        const r = await onApproveProduct(p.id, 'approved');
        if (!r.ok) { onToast('error', r.message || 'Approve failed.'); return { approved: false, pushed: false }; }
      } catch (err) {
        onToast('error', err instanceof Error ? err.message : 'Approve failed.');
        return { approved: false, pushed: false };
      }
    }
    onStaffSetProducts(c => c.map(x => x.id === p.id ? { ...x, status: 'published', approvalStatus: 'approved' } : x));
    if (push) {
      try {
        const tgH: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
        if (authToken) tgH.Authorization = 'Bearer ' + authToken;
        const r = await fetch('/api/admin/products/' + encodeURIComponent(p.id) + '/publish-telegram', { method: 'POST', credentials: 'include', headers: tgH });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) {
          return { approved: true, pushed: false, pushError: String(d.error || 'Telegram push failed.') };
        }
        return { approved: true, pushed: true };
      } catch (err) {
        return {
          approved: true,
          pushed: false,
          pushError: err instanceof Error ? err.message : 'Telegram push failed.',
        };
      }
    }
    return { approved: true, pushed: false };
  };  const handleBulkApproveDrafts = async (push: boolean) => {
    if (!selectedDraftIds.length || isBulkApproving) return;
    setIsBulkApproving(true);
    let approvedCount = 0;
    let pushedCount = 0;
    let pushFailures = 0;
    try {
      for (const id of selectedDraftIds) {
        const product = filteredStockProducts.find(p => p.id === id);
        if (!product) continue;
        const result = await handleApproveAndPushProduct(product, push);
        if (result.approved) approvedCount++;
        if (push && result.approved) {
          if (result.pushed) pushedCount++;
          else pushFailures++;
        }
      }
      setSelectedDraftIds([]);
      if (push && pushFailures > 0) {
        onToast('error', `Approved ${approvedCount}; pushed ${pushedCount}; ${pushFailures} Telegram push(es) failed.`);
      } else if (push && approvedCount > 0) {
        onToast('info', `Approved & pushed ${pushedCount} item(s) to Telegram!`);
      } else if (!push && approvedCount > 0) {
        onToast('info', `Approved ${approvedCount} draft(s).`);
      }
    } finally {
      setIsBulkApproving(false);
    }
  };  const [approvingProductId, setApprovingProductId] = useState<string | null>(null);

  // Category View & Manager state
  const [catViewDept, setCatViewDept] = useState<BranchDepartment>(activeScope ?? 'Women');
  const [catDepartment, setCatDepartment] = useState<BranchDepartment>(activeScope ?? 'Women');
  const [catName, setCatName] = useState('');
  const [catNameAm, setCatNameAm] = useState('');
  const [catSubcategories, setCatSubcategories] = useState('');
  const [catAccent, setCatAccent] = useState('#D9741F');
  const [showAddCategoryForm, setShowAddCategoryForm] = useState(false);
  const [showEmptyCategories, setShowEmptyCategories] = useState(false);

  // Edit & Preview modals
  const [previewProduct, setPreviewProduct] = useState<Product | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editColorsText, setEditColorsText] = useState('');
  const [editSelectedSizes, setEditSelectedSizes] = useState<string[]>([]);
  const [editVariantQuantities, setEditVariantQuantities] = useState<Record<string, string>>({});
  const [editCompareAtPrice, setEditCompareAtPrice] = useState<string>('');
  const [editBadge, setEditBadge] = useState<string>('');
  const [editSubcategory, setEditSubcategory] = useState<string>('');
  const [editPattern, setEditPattern] = useState<string>('');
  const [editStyleTagsText, setEditStyleTagsText] = useState<string>('');
  const [editSizeGuidance, setEditSizeGuidance] = useState<string>('');
  const [editSizeGuidanceAm, setEditSizeGuidanceAm] = useState<string>('');
  const [editCustomizable, setEditCustomizable] = useState<boolean>(false);
  const [editCustomSizeInput, setEditCustomSizeInput] = useState<string>('');
  const [showEditMatrixFold, setShowEditMatrixFold] = useState<boolean>(false);
  const [confirmDeleteInEdit, setConfirmDeleteInEdit] = useState<boolean>(false);
  const [confirmClearUploadedModal, setConfirmClearUploadedModal] = useState<boolean>(false);
  const [clearingUploaded, setClearingUploaded] = useState<boolean>(false);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
  const [expandedCardMenuId, setExpandedCardMenuId] = useState<string | null>(null);
  const [showMovementLog, setShowMovementLog] = useState(false);

  useEffect(() => {
    setApprovalFilter(initialApprovalFilter);
  }, [initialApprovalFilter]);

  useEffect(() => {
    setLowStockOnly(initialLowStockOnly);
  }, [initialLowStockOnly]);

  useEffect(() => {
    if (activeScope) {
      setDeptFilter(activeScope);
      setCatViewDept(activeScope);
      setCatDepartment(activeScope);
    }
  }, [activeScope]);

  useEffect(() => {
    if (!inspectProductId) return;
    const found = products.find((p) => p.id === inspectProductId);
    if (found) {
      setSubTab('stocks');
      setPreviewProduct(found);
    }
    onClearInspectProduct?.();
  }, [inspectProductId, products, onClearInspectProduct]);

  const effectiveStockDept: Department = activeScope ?? deptFilter;

  const pendingApprovalProducts = useMemo(
    () =>
      products.filter(
        (p) =>
          (p.approvalStatus ?? 'pending_approval') === 'pending_approval' &&
          (!activeScope || p.department === activeScope),
      ),
    [products, activeScope],
  );

  const deptCounts = useMemo(() => {
    const base = { All: 0, Women: 0, Men: 0, Kids: 0 };
    for (const p of products) {
      if (activeScope && p.department !== activeScope) continue;
      const isDraftItem = p.status === 'draft' || (p.approvalStatus ?? 'pending_approval') === 'pending_approval';
      if (isDraftItem || (p.approvalStatus ?? 'pending_approval') === 'rejected') continue;
      base.All += 1;
      if (p.department === 'Women' || p.department === 'Men' || p.department === 'Kids') {
        base[p.department] += 1;
      }
    }
    return base;
  }, [products, activeScope]);

  const filteredStockProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (activeScope && p.department !== activeScope) return false;
      if (stocksViewMode === 'department') {
        if (effectiveStockDept !== 'All' && p.department !== effectiveStockDept) return false;
      } else {
        if (p.department !== catViewDept) return false;
        if (
          selectedCategoryFilter !== 'All' &&
          !matchesCategoryFilter(p.category, selectedCategoryFilter)
        ) {
          return false;
        }
      }

      const approval = p.approvalStatus ?? 'pending_approval';
      const isDraft = p.status === 'draft' || approval === 'pending_approval';
      if (approvalFilter === 'pending_approval') { if (!isDraft) return false; } else if (approvalFilter === 'rejected') { if (approval !== 'rejected') return false; } else { if (isDraft || approval === 'rejected') return false; }

      const totalStock = (p.variants ?? []).reduce((s, v) => s + v.stock, 0);
      if (lowStockOnly && totalStock > 2) return false;

      if (q) {
        const hay = `${p.name} ${p.nameAm || ''} ${p.brand || ''} ${p.category} ${p.subcategory || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    products,
    activeScope,
    stocksViewMode,
    effectiveStockDept,
    catViewDept,
    selectedCategoryFilter,
    approvalFilter,
    lowStockOnly,
    searchQuery,
  ]);

  const strictDepartmentCategories = useMemo(
    () => categories.filter((c) => c.department === catViewDept),
    [categories, catViewDept],
  );

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = catName.trim();
    if (!clean) {
      onToast('error', isEn ? 'Enter a category name.' : 'á‹¨áˆá‹µá‰¥ áˆµáˆ á‹«áˆµáŒˆá‰¡á¢');
      return;
    }
    const duplicate = categories.some(
      (c) =>
        c.department === catDepartment &&
        c.name.trim().toLowerCase() === clean.toLowerCase(),
    );
    if (duplicate) {
      onToast('error', isEn ? 'Category already exists in this department.' : 'á‹­áˆ… áˆá‹µá‰¥ á‰€á‹µáˆžá‹áŠ‘ áŠ áˆˆá¢');
      return;
    }
    const created: StoreCategory = {
      id: `cat-custom-${Date.now()}`,
      name: clean,
      nameAm: catNameAm.trim() || clean,
      department: catDepartment,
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
    setCatName('');
    setCatNameAm('');
    setCatSubcategories('');
    setShowAddCategoryForm(false);
    setSelectedCategoryFilter(created.name);
    onToast(
      'info',
      isEn
        ? `Added "${created.name}" to ${catDepartment}.`
        : `"${created.nameAm}" á‹ˆá‹° ${departmentLabel(catDepartment)} á‰°áŒ¨áˆáˆ¯áˆá¢`,
    );
  };

  const handleAddColorToSize = (productId: string, sizeName: string) => {
    const sizeKey = `${productId}_${sizeName}`;
    const input = addColorInputs[sizeKey] || { color: '', stock: '1' };
    const cleanColor = input.color.trim();
    const qty = Math.max(0, Math.round(Number(input.stock) || 0));
    if (!cleanColor) {
      onToast('error', isEn ? 'Enter a color name.' : 'á‹¨á‰€áˆˆáˆ áˆµáˆ á‹«áˆµáŒˆá‰¡á¢');
      return;
    }
    onStaffSetProducts((prev) =>
      prev.map((item) => {
        if (item.id !== productId) return item;
        const existing = (item.variants ?? []).find(
          (v) =>
            v.size.toLowerCase() === sizeName.toLowerCase() &&
            v.color.toLowerCase() === cleanColor.toLowerCase(),
        );
        if (existing) {
          return {
            ...item,
            variants: (item.variants ?? []).map((v) =>
              v.id === existing.id ? { ...v, stock: v.stock + qty } : v,
            ),
          };
        }
        const nextVar: ProductVariant = {
          id: `${productId}-${Date.now()}`,
          size: sizeName,
          color: cleanColor,
          stock: qty,
        };
        return {
          ...item,
          variants: [...(item.variants ?? []), nextVar],
        };
      }),
    );
    setAddColorInputs((prev) => ({
      ...prev,
      [sizeKey]: { color: '', stock: '1' },
    }));
    onToast('info', isEn ? `Added ${cleanColor} (${sizeName}).` : `${cleanColor} á‰°áŒ¨áˆáˆ¯áˆá¢`);
  };

  const handleRemoveVariant = (
    productId: string,
    variantId: string,
    size: string,
    color: string,
  ) => {
    onStaffSetProducts((prev) =>
      prev.map((item) => {
        if (item.id !== productId) return item;
        const nextVars = (item.variants ?? []).filter((v) => v.id !== variantId);
        return {
          ...item,
          variants: nextVars,
        };
      }),
    );
    onToast('info', isEn ? `Removed ${color} (${size}).` : `${color} (${size}) á‰°á‹ˆáŒá‹·áˆá¢`);
  };

  const editQuickSizeOptions = useMemo(() => {
    if (!editingProduct) return [FREE_SIZE_LABEL, ...APPAREL_SIZE_CHIPS];
    const catLower = (editingProduct.category || '').toLowerCase();
    const isFootwear =
      catLower.includes('shoe') ||
      catLower.includes('sneaker') ||
      catLower.includes('heel') ||
      catLower.includes('flat') ||
      catLower.includes('boot') ||
      catLower.includes('áŒ«áˆ›');
    const isKids = editingProduct.department === 'Kids';
    if (isFootwear) {
      return isKids ? [FREE_SIZE_LABEL, ...KIDS_SHOE_SIZE_CHIPS] : [FREE_SIZE_LABEL, ...SHOE_SIZE_CHIPS];
    }
    if (isKids) {
      return [FREE_SIZE_LABEL, ...KIDS_SIZE_CHIPS];
    }
    return [FREE_SIZE_LABEL, ...APPAREL_SIZE_CHIPS];
  }, [editingProduct]);

  const parsedEditColors = useMemo(() => {
    const list = editColorsText
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    return Array.from(new Set(list));
  }, [editColorsText]);

  const effectiveEditSizes = useMemo(() => editSelectedSizes, [editSelectedSizes]);

  const totalEditQuantity = useMemo(() => {
    return effectiveEditSizes.reduce((sum, sz) => {
      return (
        sum +
        parsedEditColors.reduce((sub, col) => {
          const key = `${sz}:::${col}`;
          const val = Number(editVariantQuantities[key] ?? 0);
          return sub + (Number.isFinite(val) ? val : 0);
        }, 0)
      );
    }, 0);
  }, [effectiveEditSizes, parsedEditColors, editVariantQuantities]);

  const handleStartEditingProduct = (product: Product) => {
    setEditingProduct({ ...product });
    setConfirmDeleteInEdit(false);

    const colorsList =
      product.colorSwatches && product.colorSwatches.length > 0
        ? product.colorSwatches.map((c) => c.name)
        : product.imageLabels && product.imageLabels.length > 0
          ? product.imageLabels
          : product.variants && product.variants.length > 0
            ? [...new Set(product.variants.map((v) => v.color))]
            : [];
    setEditColorsText(colorsList.join(', '));

    const sizesFromVariants = product.variants
      ? [
          ...new Set(
            product.variants
              .map((v) => v.size)
              .filter((s) => s.toLowerCase() !== 'unspecified' && s.trim().length > 0),
          ),
        ].map((s) => (s.toLowerCase() === 'free size' ? FREE_SIZE_LABEL : s))
      : [];
    if (sizesFromVariants.length > 0) {
      setEditSelectedSizes(sizesFromVariants);
      setShowEditMatrixFold(true);
    } else if (product.sizes) {
      const parsed = product.sizes
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s && s.toLowerCase() !== 'unspecified')
        .map((s) => (s.toLowerCase() === 'free size' ? FREE_SIZE_LABEL : s));
      setEditSelectedSizes(parsed);
      setShowEditMatrixFold(parsed.some((size) => size !== FREE_SIZE_LABEL));
    } else {
      setEditSelectedSizes([]);
      setShowEditMatrixFold(false);
    }

    const vq: Record<string, string> = {};
    if (product.variants && product.variants.length > 0) {
      for (const v of product.variants) {
        vq[`${v.size}:::${v.color}`] = String(v.stock);
      }
    }
    setEditVariantQuantities(vq);

    setEditCompareAtPrice(product.compareAtPrice ? String(product.compareAtPrice) : '');
    setEditBadge(product.badge || '');
    setEditSubcategory(product.subcategory || '');
    setEditPattern(product.pattern || '');
    setEditStyleTagsText((product.styleTags ?? []).join(', '));
    setEditSizeGuidance(product.sizeGuidance || '');
    setEditSizeGuidanceAm(product.sizeGuidanceAm || '');
    setEditCustomizable(Boolean(product.customizable));
    setEditCustomSizeInput('');
  };

  const handleToggleEditSize = (sz: string) => {
    if (sz === FREE_SIZE_LABEL) {
      setEditSelectedSizes((prev) => (prev.includes(FREE_SIZE_LABEL) ? [] : [FREE_SIZE_LABEL]));
      return;
    }
    setEditSelectedSizes((prev) => {
      const withoutFreeSize = prev.filter((size) => size !== FREE_SIZE_LABEL);
      return withoutFreeSize.includes(sz)
        ? withoutFreeSize.filter((size) => size !== sz)
        : [...withoutFreeSize, sz];
    });
  };

  const handleAddCustomEditSize = () => {
    const trimmed = editCustomSizeInput.trim().toUpperCase();
    if (!trimmed) return;
    if (trimmed.toLowerCase() === 'free size') {
      setEditSelectedSizes([FREE_SIZE_LABEL]);
      setEditCustomSizeInput('');
      return;
    }
    if (!editSelectedSizes.includes(trimmed)) {
      setEditSelectedSizes((prev) => [...prev.filter((size) => size !== FREE_SIZE_LABEL), trimmed]);
      setShowEditMatrixFold(true);
    }
    setEditCustomSizeInput('');
  };

  const handleEditFillAllQuantities = (qty: number) => {
    const next: Record<string, string> = {};
    for (const sz of effectiveEditSizes) {
      for (const col of parsedEditColors) {
        next[`${sz}:::${col}`] = String(qty);
      }
    }
    setEditVariantQuantities(next);
  };

  const handleLoadIntoStudio = (product: Product) => {
    setEditingStudioProductId(product.id);
    setStudioTargetDepartments(product.targetDepartments && product.targetDepartments.length > 0 ? [...product.targetDepartments] : [product.department]);
    setNewName(product.name || '');
    setNewNameAm(product.nameAm || '');
    setNewDepartment(product.department);
    setNewCategory(product.category);
    setNewSubcategory(product.subcategory || '');
    setNewPrice(product.price > 0 ? String(product.price) : '');
    setNewCompareAtPrice(product.compareAtPrice ? String(product.compareAtPrice) : '');
    setNewBadge(product.badge || 'New');
    setNewFabric(product.fabric || '');
    setNewPattern(product.pattern || '');
    setNewBrand(product.brand || '');
    setNewStyleTags((product.styleTags ?? []).join(', '));
    setNewDescription(product.description || '');
    setNewDescriptionAm(product.descriptionAm || '');
    setAiSuggestedCategory('');
    setNewCareInstructions(
      product.careInstructions && product.careInstructions !== product.description
        ? product.careInstructions
        : '',
    );
    setNewSizeGuidance(product.sizeGuidance || '');
    setNewSizeGuidanceAm(product.sizeGuidanceAm || '');
    setNewCustomizable(Boolean(product.customizable));
    setNewImages(product.images ? [...product.images] : []);
    setNewThumbnails(
      product.thumbnails && product.thumbnails.length > 0
        ? [...product.thumbnails]
        : product.images
          ? [...product.images]
          : [],
    );
    setNewImageLabels(product.imageLabels ? [...product.imageLabels] : []);

    const colorsList =
      product.colorSwatches && product.colorSwatches.length > 0
        ? product.colorSwatches.map((c) => c.name)
        : product.imageLabels && product.imageLabels.length > 0
          ? product.imageLabels
          : product.variants && product.variants.length > 0
            ? [...new Set(product.variants.map((v) => v.color))]
            : [];
    setNewColorsText(colorsList.join(', '));

    const sizesFromVariants = product.variants
      ? [
          ...new Set(
            product.variants
              .map((v) => v.size)
              .filter((s) => s.toLowerCase() !== 'unspecified' && s.trim().length > 0),
          ),
        ].map((s) => (s.toLowerCase() === 'free size' ? FREE_SIZE_LABEL : s))
      : [];
    if (sizesFromVariants.length > 0) {
      setSelectedSizes(sizesFromVariants);
      setShowSizeMatrixFold(true);
    } else if (product.sizes) {
      const parsed = product.sizes
        .split(',')
        .map((size) => size.trim())
        .filter((size) => size && size.toLowerCase() !== 'unspecified')
        .map((size) => (size.toLowerCase() === 'free size' ? FREE_SIZE_LABEL : size));
      setSelectedSizes(parsed);
      setShowSizeMatrixFold(parsed.some((size) => size !== FREE_SIZE_LABEL));
    } else {
      setSelectedSizes([]);
      setShowSizeMatrixFold(false);
    }

    const vq: Record<string, string> = {};
    if (product.variants && product.variants.length > 0) {
      for (const v of product.variants) {
        vq[`${v.size}:::${v.color}`] = String(v.stock);
      }
      if (sizesFromVariants.length === 0 && colorsList.length <= 1) {
        const singleStock = product.variants.reduce((acc, v) => acc + v.stock, 0);
        setNewQuantity(singleStock > 0 ? String(singleStock) : '');
      } else {
        setNewQuantity('');
      }
    } else {
      setNewQuantity('');
    }
    setVariantQuantities(vq);

    setEditingProduct(null);
    setPreviewProduct(null);
    setSubTab('upload');
    onToast(
      'info',
      isEn
        ? `Loaded "${product.name}" into Upload Studio.`
        : `"${product.nameAm || product.name}" á‹ˆá‹° áˆ›á‹˜áŒ‹áŒƒ á‰…áŒ½ á‰°á‹ˆáˆµá‹·áˆá¢`,
    );
  };

  const handleDeleteProductInternal = async (productId: string) => {
    if (isMockupProduct(productId)) {
      onToast(
        'error',
        isEn
          ? 'Demo mock-up products cannot be deleted.'
          : 'á‹¨áˆ™áŠ¨áˆ« áŠ“áˆ™áŠ“ áˆáˆ­á‰¶á‰½áŠ• áˆ˜áˆ°áˆ¨á‹ áŠ á‹­á‰»áˆáˆá¢',
      );
      return;
    }
    if (onDeleteProduct) {
      await onDeleteProduct(productId);
    } else {
      onStaffSetProducts((prev) => prev.filter((p) => p.id !== productId));
      onToast(
        'info',
        isEn ? 'Product removed from stock.' : 'áˆáˆ­á‰± áŠ¨áŠ­áˆá‰½á‰µ á‰°áˆ°áˆ­á‹Ÿáˆá¢',
      );
    }
    setDeletingProductId(null);
  };

  const handleClearUploadedInternal = async () => {
    setClearingUploaded(true);
    try {
      if (onClearUploadedProducts) {
        await onClearUploadedProducts();
      } else {
        onStaffSetProducts((prev) => prev.filter((p) => isMockupProduct(p.id)));
        onToast(
          'info',
          isEn
            ? 'Cleared all uploaded products. Mockups preserved.'
            : 'á‹¨á‰°áŒ«áŠ‘ áˆáˆ­á‰¶á‰½ á‰ áˆ™áˆ‰ á‰°áˆ°áˆ­á‹˜á‹‹áˆá¢ á‹¨áˆ™áŠ¨áˆ« áŠ“áˆ™áŠ“á‹Žá‰½ á‰°áŒ á‰¥á‰€á‹‹áˆá¢',
        );
      }
    } finally {
      setClearingUploaded(false);
      setConfirmClearUploadedModal(false);
    }
  };

  const handleSaveEditedProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct || savingEditProduct) return;
    if (!editingProduct.name.trim()) {
      onToast('error', isEn ? 'Product name is required.' : 'á‹¨áˆáˆ­á‰µ áˆµáˆ á‹«áˆµáˆáˆáŒ‹áˆá¢');
      return;
    }
    if (!Number.isFinite(editingProduct.price) || editingProduct.price <= 0) {
      onToast('error', isEn ? 'Enter a valid Price (ETB).' : 'á‰µáŠ­áŠ­áˆˆáŠ› á‹‹áŒ‹ á‹«áˆµáŒˆá‰¡á¢');
      return;
    }
    if (parsedEditColors.length === 0) {
      onToast('error', isEn ? 'Select at least one confirmed colour.' : 'á‰¢á‹«áŠ•áˆµ áŠ áŠ•á‹µ á‹¨á‰°áˆ¨áŒ‹áŒˆáŒ  á‰€áˆˆáˆ á‹­áˆáˆ¨áŒ¡á¢');
      return;
    }
    if (editSelectedSizes.length === 0) {
      onToast('error', isEn ? 'Select one or more sizes, or explicitly choose Free Size.' : 'áˆ˜áŒ áŠ• á‹­áˆáˆ¨áŒ¡ á‹ˆá‹­áˆ áŠáŒ» áˆ˜áŒ áŠ•áŠ• á‰ áŒáˆáŒ½ á‹­áˆáˆ¨áŒ¡á¢');
      return;
    }

    if (!categories.some((category) => category.department === editingProduct.department && category.name === editingProduct.category)) {
      onToast('error', isEn ? 'Select a valid category for this department.' : 'áˆˆá‹šáˆ… áŠ­ááˆ á‰µáŠ­áŠ­áˆˆáŠ› áˆá‹µá‰¥ á‹­áˆáˆ¨áŒ¡á¢');
      return;
    }

    const parsedColors = parsedEditColors;
    const colorSwatches: ColorSwatch[] = parsedColors.map((name) => {
      const existing = editingProduct.colorSwatches?.find(
        (s) => s.name.toLowerCase() === name.toLowerCase(),
      );
      return {
        name,
        nameAm: existing?.nameAm || name,
        hex: existing?.hex || colorSwatchHex(name),
      };
    });

    const effectiveSizes = effectiveEditSizes;
    const newVariants: ProductVariant[] = effectiveSizes.flatMap((sz, szIdx) =>
      parsedColors.map((col, cIdx) => {
        const key = `${sz}:::${col}`;
        const stockVal = Number(editVariantQuantities[key] ?? 0);
        const existingVar = editingProduct.variants?.find(
          (v) => v.size === sz && v.color.toLowerCase() === col.toLowerCase(),
        );
        return {
          id: existingVar?.id || `${editingProduct.id}-v-${szIdx}-${cIdx}`,
          size: sz,
          color: col,
          stock: Math.max(0, Number.isFinite(stockVal) ? stockVal : 0),
        };
      }),
    );

    const styleTags = editStyleTagsText
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    const compareAt = Number(editCompareAtPrice);
    const validCompareAt =
      Number.isFinite(compareAt) && compareAt > editingProduct.price ? compareAt : undefined;

    const rawCare = editingProduct.careInstructions?.trim();
    const rawDesc = editingProduct.description?.trim();

    const updatedProduct: Product = {
      ...editingProduct,
      compareAtPrice: validCompareAt,
      badge: (editBadge as Product['badge']) || undefined,
      subcategory: editSubcategory.trim() || undefined,
      pattern: editPattern.trim() || undefined,
      description: rawDesc || undefined,
      careInstructions: rawCare || undefined,
      styleTags,
      sizeGuidance: editSizeGuidance.trim() || editingProduct.sizeGuidance || 'Standard boutique fit.',
      sizeGuidanceAm: editSizeGuidanceAm.trim() || editingProduct.sizeGuidanceAm || 'áˆ˜á‹°á‰ áŠ› á‹¨áˆ±á‰ áˆáŠ­á¢',
      customizable: editCustomizable,
      sizes: effectiveSizes.join(', '),
      colorSwatches,
      imageLabels: parsedColors,
      tint: colorSwatches[0]?.hex || editingProduct.tint || '#F5A25A',
      variants: newVariants,
      thumbnail: editingProduct.thumbnails?.[0] || editingProduct.images?.[0] || editingProduct.thumbnail,
    };

    setSavingEditProduct(true);
    try {
      if (onSaveProduct) {
        const saveRes = await onSaveProduct(updatedProduct);
        if (!saveRes.ok) {
          onToast('error', saveRes.error || (isEn ? 'Could not save changes to server.' : 'áˆˆá‹áŒ¦á‰¹áŠ• á‹ˆá‹° áˆ°áˆ­á‰¨áˆ­ áˆ›áˆµá‰€áˆ˜áŒ¥ áŠ áˆá‰°á‰»áˆˆáˆá¢'));
          return;
        }
      } else {
        onStaffSetProducts((prev) =>
          prev.map((item) => (item.id === updatedProduct.id ? updatedProduct : item)),
        );
      }
      setEditingProduct(null);
      onToast(
        'info',
        isEn
          ? `Updated "${updatedProduct.name}".`
          : `"${updatedProduct.nameAm || updatedProduct.name}" á‰°á‹˜áˆáŠ—áˆá¢`,
      );
    } finally {
      setSavingEditProduct(false);
    }
  };

  const handleEditPhotos = async (files: FileList | null) => {
    if (!editingProduct || !files || files.length === 0) return;
    const currentImgs = editingProduct.images ?? [];
    const remaining = Math.max(0, 8 - currentImgs.length);
    if (remaining === 0) return;
    try {
      const pairs = await Promise.all(
        Array.from(files)
          .slice(0, remaining)
          .map((f) => fileToCompressedPhotoPair(f)),
      );
      const stored = await uploadCompressedPairsToServer(pairs);
      if (!stored) return;
      setEditingProduct((prev) =>
        prev
          ? {
              ...prev,
              images: [...(prev.images ?? []), ...stored.map((p) => p.full)],
              thumbnails: [...(prev.thumbnails ?? []), ...stored.map((p) => p.thumbnail)],
            }
          : null,
      );
    } catch {
      onToast('error', isEn ? 'Could not add photo.' : 'áŽá‰¶ áˆ˜áŒ¨áˆ˜áˆ­ áŠ áˆá‰°á‰»áˆˆáˆá¢');
    }
  };

  // ---------------------------
  // 3. WALK-IN POS STATE
  // ---------------------------
  const scopedProducts = useMemo(
    () => products.filter((p) => !activeScope || p.department === activeScope),
    [products, activeScope],
  );

  const [posProductId, setPosProductId] = useState<string>('');
  const [posVariantId, setPosVariantId] = useState<string>('');
  const [posQuantity, setPosQuantity] = useState<string>('1');
  const [posSearchQuery, setPosSearchQuery] = useState<string>('');
  const [posPaymentMethod, setPosPaymentMethod] = useState<PaymentMethod>('cod');
  const [posNote, setPosNote] = useState<string>('');
  const [posBusy, setPosBusy] = useState(false);

  const [receiptSale, setReceiptSale] = useState<ShopSale | null>(null);
  const [receiptCopied, setReceiptCopied] = useState(false);
  const [voidingSaleId, setVoidingSaleId] = useState<string | null>(null);
  const [voidReasonInput, setVoidReasonInput] = useState('');
  const [voidBusy, setVoidBusy] = useState(false);
  const [simulateOffline, setSimulateOffline] = useState(false);

  const filteredPosProducts = useMemo(() => {
    const q = posSearchQuery.trim().toLowerCase();
    if (!q) return scopedProducts;
    return scopedProducts.filter((p) =>
      `${p.name} ${p.nameAm || ''} ${p.category} ${p.brand || ''}`.toLowerCase().includes(q),
    );
  }, [scopedProducts, posSearchQuery]);

  const selectedPosProduct = useMemo(
    () => scopedProducts.find((p) => p.id === posProductId) ?? scopedProducts[0] ?? null,
    [scopedProducts, posProductId],
  );

  useEffect(() => {
    if (selectedPosProduct) {
      if (posProductId !== selectedPosProduct.id) {
        setPosProductId(selectedPosProduct.id);
      }
      const vars = selectedPosProduct.variants ?? [];
      if (vars.length > 0 && !vars.some((v) => v.id === posVariantId)) {
        setPosVariantId(vars[0].id);
      }
    }
  }, [selectedPosProduct, posProductId, posVariantId]);

  const activeSaleBranch: BranchInfo | undefined = useMemo(() => {
    if (!branches) return undefined;
    const deptKey: BranchDepartment =
      selectedPosProduct?.department ?? activeScope ?? 'Women';
    return branches[deptKey] ?? branches.Women;
  }, [branches, selectedPosProduct, activeScope]);

  const activePosPaymentMethods = useMemo(() => {
    const active = PAYMENT_CATALOG.filter((entry) =>
      activeSaleBranch ? isPaymentMethodActive(activeSaleBranch, entry.id) : true,
    );
    return active.length > 0 ? active : [PAYMENT_CATALOG[PAYMENT_CATALOG.length - 1]];
  }, [activeSaleBranch]);

  useEffect(() => {
    if (!activePosPaymentMethods.some((m) => m.id === posPaymentMethod)) {
      setPosPaymentMethod(activePosPaymentMethods[0].id);
    }
  }, [activePosPaymentMethods, posPaymentMethod]);

  const selectedPosVariant = useMemo(
    () => (selectedPosProduct?.variants ?? []).find((v) => v.id === posVariantId) ?? null,
    [selectedPosProduct, posVariantId],
  );

  const visibleShopSales = useMemo(
    () =>
      shopSales.filter(
        (sale) => !activeScope || sale.department === activeScope,
      ),
    [shopSales, activeScope],
  );

  const posMetrics = useMemo(() => {
    const activeSales = visibleShopSales.filter((s) => !s.voided);
    const revenue = activeSales.reduce((sum, s) => sum + s.totalAmount, 0);
    const units = activeSales.reduce((sum, s) => sum + s.quantity, 0);
    const byDept: Record<BranchDepartment, number> = { Women: 0, Men: 0, Kids: 0 };
    for (const s of activeSales) {
      if (s.department === 'Women' || s.department === 'Men' || s.department === 'Kids') {
        byDept[s.department] += s.totalAmount;
      }
    }
    return {
      revenue,
      units,
      count: activeSales.length,
      byDept,
    };
  }, [visibleShopSales]);

  const handleRecordSaleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPosProduct || !selectedPosVariant) {
      onToast('error', isEn ? 'Select a product and variant.' : 'áˆáˆ­á‰µ á‹­áˆáˆ¨áŒ¡á¢');
      return;
    }
    const qty = Math.max(1, Math.round(Number(posQuantity) || 0));
    if (qty <= 0) return;

    if (selectedPosVariant.stock < qty) {
      onToast(
        'error',
        isEn
          ? `Only ${selectedPosVariant.stock} units remaining in stock.`
          : `á‰ áŠ­áˆá‰½á‰µ á‹áˆµáŒ¥ ${selectedPosVariant.stock} á‰¥á‰» á‰€áˆ­á‰·áˆá¢`,
      );
      return;
    }

    if (!onRecordShopSale) {
      onAdjustStock(selectedPosProduct.id, selectedPosVariant.id, -qty, 'sale');
      onToast('info', isEn ? 'Walk-in sale recorded.' : 'á‹¨áˆ±á‰… áˆ½á‹«áŒ­ á‰°áˆ˜á‹áŒá‰§áˆá¢');
      return;
    }

    setPosBusy(true);
    try {
      const res = await onRecordShopSale({
        productId: selectedPosProduct.id,
        variantId: selectedPosVariant.id,
        quantity: qty,
        paymentMethod: posPaymentMethod,
        note: posNote.trim() || (simulateOffline ? '[Offline Test]' : undefined),
      });
      if (res.ok) {
        setPosQuantity('1');
        setPosNote('');
        if (res.sale) setReceiptSale(res.sale);
        onToast(
          'info',
          res.message ||
            (isEn
              ? `Recorded POS sale (${qty} Ã— ${selectedPosProduct.name}).`
              : `áˆ½á‹«áŒ­ á‰°áˆ˜á‹áŒá‰§áˆá¢`),
        );
      } else {
        onToast('error', res.message || (isEn ? 'Could not record sale.' : 'áˆ½á‹«áŒ© áŠ áˆá‰°áˆ˜á‹˜áŒˆá‰ áˆá¢'));
      }
    } finally {
      setPosBusy(false);
    }
  };

  const handleConfirmVoidSale = async (saleId: string) => {
    if (!onVoidShopSale) return;
    setVoidBusy(true);
    try {
      const res = await onVoidShopSale(
        saleId,
        voidReasonInput.trim() || 'Voided by owner',
      );
      if (res.ok) {
        setVoidingSaleId(null);
        setVoidReasonInput('');
        onToast('info', res.message || (isEn ? 'Sale voided & stock restored.' : 'áˆ½á‹«áŒ­ á‰°áˆ°áˆ­á‹Ÿáˆá¢'));
      } else {
        onToast('error', res.message || (isEn ? 'Could not void sale.' : 'áˆ½á‹«áŒ©áŠ• áˆ˜áˆ°áˆ¨á‹ áŠ áˆá‰°á‰»áˆˆáˆá¢'));
      }
    } finally {
      setVoidBusy(false);
    }
  };

  const formatReceiptText = (sale: ShopSale) => formatShopSaleReceiptText(sale, language);

  const handleCopyReceipt = async (sale: ShopSale) => {
    try {
      await navigator.clipboard.writeText(formatReceiptText(sale));
      setReceiptCopied(true);
      window.setTimeout(() => setReceiptCopied(false), 1800);
    } catch {
      onToast('error', isEn ? 'Could not copy receipt text.' : 'á‹°áˆ¨áˆ°áŠ™áŠ• áˆ˜á‰…á‹³á‰µ áŠ áˆá‰°á‰»áˆˆáˆá¢');
    }
  };

  const handleShareReceipt = async (sale: ShopSale) => {
    const text = formatReceiptText(sale);
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: `Belika Receipt ${sale.id}`, text });
        return;
      } catch {
        // user cancelled or unavailable
      }
    }
    await handleCopyReceipt(sale);
  };

  const scopedMovements = useMemo(() => {
    if (!activeScope) return movements.slice(0, 25);
    const deptIds = new Set(
      products.filter((p) => p.department === activeScope).map((p) => p.id),
    );
    return movements.filter((m) => deptIds.has(m.productId)).slice(0, 25);
  }, [movements, products, activeScope]);

  return (
    <div className="space-y-4 overflow-x-hidden pb-6 lg:pb-0">
      {/* Top Section Switcher */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-bold tracking-tight text-charcoal sm:text-xl">
              {isEn ? 'Catalog Studio' : 'á‹¨áŠ¥á‰ƒá‹Žá‰½ áˆ˜á‰†áŒ£áŒ áˆªá‹«'}
            </h1>
            <p className="truncate text-[11px] text-[#71717A]">
              {activeScope
                ? `${departmentLabel(activeScope)} Â· ${deptCounts.All} ${isEn ? 'items' : 'áŠ¥á‰ƒá‹Žá‰½'}`
                : isEn
                  ? `${deptCounts.All} items across all branches`
                  : `á‰ áˆáˆ‰áˆ á‰…áˆ­áŠ•áŒ«áŽá‰½ ${deptCounts.All} áŠ¥á‰ƒá‹Žá‰½`}
            </p>
          </div>
          {activeScope && (
            <span className="shrink-0 whitespace-nowrap rounded-lg border border-border bg-white px-2.5 py-1 text-[11px] font-semibold text-charcoal">
              {departmentLabel(activeScope)}
            </span>
          )}
        </div>

        {/* 4 Main Catalog Tabs */}
        <div className="grid grid-cols-4 gap-1 rounded-xl border border-border bg-white p-1">
          <button
            type="button"
            onClick={() => setSubTab('upload')}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition-colors ${
              subTab === 'upload'
                ? 'bg-charcoal text-white'
                : 'text-[#52525B] hover:bg-background hover:text-charcoal'
            }`}
          >
            <Upload className={`h-3.5 w-3.5 shrink-0 ${subTab === 'upload' ? 'text-accent' : ''}`} />
            <span className="sm:hidden">{isEn ? 'Upload' : 'áŒ«áŠ•'}</span>
            <span className="hidden sm:inline">{isEn ? 'Product Upload' : 'áŠ¥á‰ƒ áˆ˜áŒ«áŠ•'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab('stocks');
              setApprovalFilter('pending_approval');
            }}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition-colors ${
              subTab === 'stocks' && approvalFilter === 'pending_approval'
                ? 'bg-charcoal text-white'
                : 'text-[#52525B] hover:bg-background hover:text-charcoal'
            }`}
          >
            <span>{isEn ? 'Drafts' : 'áˆ¨á‰‚á‰…'}</span>
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums ${
                subTab === 'stocks' && approvalFilter === 'pending_approval'
                  ? 'bg-accent text-charcoal'
                  : 'bg-accent-soft text-accent-strong'
              }`}
            >
              {pendingApprovalProducts.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab('stocks');
              setApprovalFilter('all');
            }}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition-colors ${
              subTab === 'stocks' && approvalFilter !== 'pending_approval'
                ? 'bg-charcoal text-white'
                : 'text-[#52525B] hover:bg-background hover:text-charcoal'
            }`}
          >
            <Package className={`h-3.5 w-3.5 shrink-0 ${subTab === 'stocks' ? 'text-accent' : ''}`} />
            <span className="sm:hidden">{isEn ? 'Stocks' : 'áŠ­áˆá‰½á‰µ'}</span>
            <span className="hidden sm:inline">
              {isEn ? `Stocks (${deptCounts.All})` : `áŠ­áˆá‰½á‰µ (${deptCounts.All})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('pos')}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition-colors ${
              subTab === 'pos'
                ? 'bg-charcoal text-white'
                : 'text-[#52525B] hover:bg-background hover:text-charcoal'
            }`}
          >
            <Store className={`h-3.5 w-3.5 shrink-0 ${subTab === 'pos' ? 'text-accent' : ''}`} />
            <span className="sm:hidden">{isEn ? 'POS' : 'POS'}</span>
            <span className="hidden sm:inline">{isEn ? 'Walk-In POS' : 'POS áˆ½á‹«áŒ­'}</span>
          </button>
        </div>
      </div>

      {/* ============================================================
          SECTION 1: PRODUCT UPLOAD (ONLY Upload & Publish features)
         ============================================================ */}
      {subTab === 'upload' && (
        <div ref={uploadFormRef} className="space-y-4">
          {/* Step 1: Compact Photo Upload Banner + AI Detection */}
          <section className="space-y-3.5 rounded-2xl border border-border bg-white p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-charcoal">
                {isEn ? 'Step 1 Â· Photos & AI' : 'á‹°áˆ¨áŒƒ 1 Â· áŽá‰¶ áŠ¥áŠ“ AI'}
                {editingStudioProductId && (
                  <span className="ml-2 inline-flex items-center gap-1.5 rounded-full border border-accent-strong/40 bg-accent-soft px-2.5 py-0.5 text-[10px] font-bold text-charcoal">
                    <span>{isEn ? 'Editing Draft in Studio' : 'áˆ¨á‰‚á‰… á‰ áˆ›áˆ¨áˆ áˆ‹á‹­'}</span>
                    <button
                      type="button"
                      onClick={() => resetUploadForm()}
                      className="text-[#DC2626] underline hover:opacity-80"
                    >
                      {isEn ? 'Cancel' : 'á‰°á‹'}
                    </button>
                  </span>
                )}
              </h2>
              <span className="font-mono text-xs font-semibold text-[#71717A] tabular-nums">
                {newImages.length}/8
              </span>
            </div>

            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                void handleUploadPhotos(e.target.files);
                e.target.value = '';
              }}
            />

            {newImages.length === 0 ? (
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="flex min-h-[82px] w-full items-center gap-3.5 rounded-xl border border-dashed border-[#D6D3CD] bg-background px-4 py-3 text-left transition-colors hover:border-accent-strong"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-charcoal text-accent">
                  <Camera className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-charcoal">
                    {isEn ? 'Tap to add product photos' : 'á‹¨áˆáˆ­á‰µ áŽá‰¶á‹Žá‰½áŠ• áˆˆáˆ˜áŒ¨áˆ˜áˆ­ á‹­áŠ•áŠ©'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#71717A]">
                    {isEn
                      ? 'Up to 8 photos Â· AI fills name, category & colors'
                      : 'áŠ¥áˆµáŠ¨ 8 áŽá‰¶ Â· AI áˆµáˆá£ áˆá‹µá‰¥ áŠ¥áŠ“ á‰€áˆˆáˆ á‹­áˆžáˆ‹áˆ'}
                  </p>
                </div>
              </button>
            ) : (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="flex h-20 w-20 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#D6D3CD] bg-background text-charcoal transition-colors hover:border-accent-strong"
                >
                  <Camera className="h-4 w-4 text-accent-strong" />
                  <span className="text-[11px] font-semibold">
                    {isEn ? '+ Photo' : '+ áŽá‰¶'}
                  </span>
                </button>

                {newImages.map((src, idx) => (
                  <div
                    key={`upload-thumb-${idx}`}
                    onClick={() => setActivePreviewPhotoIdx(idx)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActivePreviewPhotoIdx(idx);
                      }
                    }}
                    className={`relative h-20 w-18 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 transition-all ${
                      activePreviewPhotoIdx === idx
                        ? 'border-accent-strong ring-2 ring-accent-strong/20'
                        : 'border-border'
                    }`}
                  >
                    <img
                      src={newThumbnails[idx] || src}
                      alt={`Upload ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    {newImageLabels[idx] && (
                      <span className="absolute right-1 bottom-1 left-1 truncate rounded bg-charcoal/85 px-1 py-0.5 text-center text-[9px] font-semibold text-white">
                        {newImageLabels[idx]}
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove photo ${idx + 1}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveUploadPhoto(idx);
                      }}
                      className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-charcoal/85 text-white hover:bg-[#DC2626]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {newImages.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={polishingPhotoIdx !== null || aiLoading}
                  onClick={() => void handleStudioPolishPhoto(activePreviewPhotoIdx)}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-accent-strong/40 bg-accent-soft/40 px-3 text-[11px] font-bold text-charcoal transition-colors hover:border-accent-strong hover:bg-accent-soft disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5 text-accent-strong" />
                  <span>
                    {polishingPhotoIdx === activePreviewPhotoIdx
                      ? isEn ? "Polishing Photo..." : "\u1260\u121b\u1235\u12c8\u1265 \u120b\u12ed..."
                      : originalPhotoBackups[activePreviewPhotoIdx]
                        ? isEn ? "Toggle Original / Studio" : "\u1218\u1300\u1218\u122a\u12eb / \u1235\u1271\u12f2\u12ee \u1240\u12ed\u122d"
                        : isEn ? `Studio Polish Photo #${activePreviewPhotoIdx + 1}` : `\u134e\u1276 #${activePreviewPhotoIdx + 1} \u1260\u1235\u1271\u12f2\u12ee \u12a0\u1235\u12c8\u1265`}
                  </span>
                </button>
                {newImages.length > 1 && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveDuplicatePhotos()}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 text-[11px] font-semibold text-[#52525B] hover:border-charcoal hover:text-charcoal"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{isEn ? "Clean Duplicate Photos" : "\u1270\u12f0\u130b\u130b\u121a \u134e\u1276\u12ce\u127d\u1295 \u12a0\u1325\u134b"}</span>
                  </button>
                )}
              </div>
            )}

            {(() => {
              const queryName = newName.trim().toLowerCase();
              if (queryName.length < 4) return null;
              const tokens = queryName.split(/\s+/).filter((t) => t.length >= 3);
              if (tokens.length === 0) return null;
              const dupMatch = products.find((p) => {
                if (p.status !== "published") return false;
                if (newDepartment && p.department !== newDepartment) return false;
                const pName = String(p.name || "").toLowerCase();
                return tokens.every((tk) => pName.includes(tk));
              });
              if (!dupMatch) return null;
              const totalStock = (dupMatch.variants || []).reduce((s, v) => s + Math.max(0, Number(v.stock || 0)), 0);
              return (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] px-3 py-2 text-[11px]">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-[#92400E]">
                      {isEn ? `Already in Catalog: "${dupMatch.name}" (${totalStock} in stock)` : `\u1260\u12ab\u1273\u120e\u130d \u12cd\u1235\u1325 \u12a0\u1208: "${dupMatch.name}" (${totalStock} \u1260\u12ad\u121d\u127d\u1275)`}
                    </p>
                    <p className="text-[#78350F]">
                      {isEn ? "Avoid duplicate cards ? open the published item to restock or add new colors." : "\u1270\u12f0\u130b\u130b\u121a \u12ab\u122d\u12f5 \u1208\u121b\u1235\u12c8\u1308\u12f5 \u12e8\u1270\u1273\u1270\u1218\u12cd\u1295 \u121d\u122d\u1275 \u12ad\u1348\u1271\u1362"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSubTab("stocks");
                      handleStartEditingProduct(dupMatch);
                    }}
                    className="min-h-[34px] shrink-0 rounded-lg bg-[#92400E] px-3 font-bold text-white hover:bg-[#78350F]"
                  >
                    {isEn ? "Restock Existing" : "\u12eb\u1208\u12cd\u1295 \u12a0\u12f5\u1235"}
                  </button>
                </div>
              );
            })()}

            {/* Clean Gemini 4 Flash Detection + Hint */}
            <div className="space-y-2.5 border-t border-border pt-3">
              <input
                value={aiNote}
                onChange={(e) => setAiNote(e.target.value)}
                placeholder={
                  isEn
                    ? 'Optional AI hint (e.g. Women Kemis)â€¦'
                    : 'á‹¨AI ááŠ•áŒ­ (áŠ áˆ›áˆ«áŒ­á£ áˆˆáˆáˆ³áˆŒ á‰€áˆšáˆµ)â€¦'
                }
                className="min-h-[42px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={aiLoading || newImages.length === 0}
                  onClick={() => void handleAnalyzeWithAi('single')}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-charcoal px-4 text-xs font-bold text-white transition-colors hover:bg-accent-strong disabled:opacity-50"
                >
                  {aiLoading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-accent" />}
                  <span>
                    {aiLoading
                      ? isEn ? "Analyzing..." : "á‰ áˆ˜á‰°áŠ•á‰°áŠ• áˆ‹á‹­..."
                      : isEn ? "Analyze as 1 Product" : "á‰ 1 áˆáˆ­á‰µ áˆˆá‹­"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={aiLoading || newImages.length === 0}
                  onClick={() => void handleAnalyzeWithAi('outfit')}
                  title={isEn ? "Detect & crop individual garments (jacket, top, trousers, shoes) in full outfit photos" : "á‰ áˆ™áˆ‰ áˆá‰¥áˆµ áŽá‰¶ á‹áˆµáŒ¥ á‹«áˆ‰á‰µáŠ• áŠ¥á‰ƒá‹Žá‰½ á‰ á‰°áŠ“áŒ áˆ á‹­áˆˆá‹«áˆ"}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-white px-3.5 text-xs font-bold text-charcoal transition-colors hover:border-charcoal disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5 text-accent-strong" />
                  <span>{isEn ? "Split Outfit Items" : "á‹¨áˆá‰¥áˆµ áŠ¥á‰ƒá‹Žá‰½áŠ• áŠ­á‹ááˆ"}</span>
                </button>
                {newImages.length >= 2 && (
                  <button
                    type="button"
                    disabled={aiLoading || newImages.length === 0}
                    onClick={() => void handleAnalyzeWithAi('group')}
                    title={isEn ? "Group photos by distinct product (keeps angles & colorways of each product together)" : "áŽá‰¶á‹Žá‰½áŠ• á‰ áˆáˆ­á‰µ á‰¡á‹µáŠ• á‹­áŠ¨á‹ááˆ‹áˆ"}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-accent-strong/40 bg-accent-soft/50 px-3.5 text-xs font-bold text-charcoal transition-colors hover:border-accent-strong hover:bg-accent-soft disabled:opacity-50"
                  >
                    <Layers className="h-3.5 w-3.5 text-accent-strong" />
                    <span>{isEn ? "Split by Product Group" : "á‰ áˆáˆ­á‰µ á‰¡á‹µáŠ• áŠ­á‹ááˆ"}</span>
                  </button>
                )}
              </div>

              {aiResult && (
                <div className="space-y-2 rounded-xl border border-border bg-background px-3 py-2 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-charcoal">
                      {aiResult.aiSource?.label || 'Gemini 4 Flash'}
                    </span>
                    {(() => {
                      const rawDeptText = String(aiResult.department || '').toLowerCase();
                      const tagText = (aiResult.styleTags || []).join(' ').toLowerCase();
                      const looksUnisex = rawDeptText.includes('unisex') || tagText.includes('unisex') || /sneaker|trainer|hoodie|t-shirt|tee|backpack/.test(String(aiResult.name || '').toLowerCase());
                      if (!looksUnisex) return null;
                      const isBoth = studioTargetDepartments.includes('Women') && studioTargetDepartments.includes('Men');
                      return (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent-strong/30 bg-accent-soft/40 px-2.5 py-1.5">
                          <span className="font-semibold text-charcoal">
                            {isEn ? 'Unisex item detected â€” show in both Women & Men?' : '\u1208\u1234\u1276\u127d\u121d \u1208\u12c8\u1295\u12f6\u127d\u121d \u12e8\u121a\u1206\u1295 â€” \u1260\u1201\u1208\u1271\u121d \u12ed\u1273\u12ed?'}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => { setNewDepartment('Women'); setStudioTargetDepartments(['Women', 'Men']); }}
                              className={isBoth ? 'rounded-md bg-charcoal px-2 py-0.5 font-bold text-white' : 'rounded-md border border-border bg-white px-2 py-0.5 font-semibold text-charcoal'}
                            >
                              {isEn ? 'Women + Men' : '\u1234\u1276\u127d + \u12c8\u1295\u12f6\u127d'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setStudioTargetDepartments([newDepartment || 'Women'])}
                              className={!isBoth ? 'rounded-md bg-charcoal px-2 py-0.5 font-bold text-white' : 'rounded-md border border-border bg-white px-2 py-0.5 font-semibold text-charcoal'}
                            >
                              {isEn ? ((newDepartment || 'Women') + ' Only') : '\u12a0\u1295\u12f5 \u12ad\u134d\u120d \u1265\u127b'}
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                    {aiResult.colors.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        {aiResult.colors.map((col, i) => (
                          <span
                            key={`ai-col-${i}`}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-charcoal"
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full border border-black/20"
                              style={{ backgroundColor: col.hex }}
                            />
                            <span>{isEn ? col.name : col.nameAm || col.name}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {autoSplitSummary && (
                    <div className="space-y-1.5 border-t border-border pt-2">
                      <p className="font-semibold text-[#1F7A4D]">
                        {isEn
                          ? `Split into ${autoSplitSummary.totalProducts} products (${autoSplitSummary.currentPhotoCount} photo(s) kept here Â· ${autoSplitSummary.drafts.length} saved to Drafts):`
                          : `á‹ˆá‹° ${autoSplitSummary.totalProducts} áˆáˆ­á‰¶á‰½ á‰°áŠ¨á‹ááˆáˆ (${autoSplitSummary.currentPhotoCount} áŽá‰¶ áŠ¥á‹šáˆ… á‰€áˆ­á‰§áˆ Â· ${autoSplitSummary.drafts.length} á‰ áˆ¨á‰‚á‰… á‰°á‰€áˆáŒ á‹‹áˆ)á¦`}
                      </p>
                      <div className="space-y-1">
                        {autoSplitSummary.drafts.map((d, dIdx) => (
                          <div
                            key={`split-draft-${dIdx}`}
                            className="flex items-center justify-between gap-2 text-[11px] text-charcoal"
                          >
                            <span className="truncate font-medium">
                              {isEn ? d.name : d.nameAm} ({d.photoCount})
                            </span>
                            <span className="shrink-0 text-[#71717A]">
                              {d.colors.slice(0, 3).join(', ')}
                            </span>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setSubTab('stocks')}
                        className="inline-flex min-h-[34px] items-center rounded-lg border border-border bg-white px-2.5 text-[11px] font-bold text-charcoal hover:border-accent-strong"
                      >
                        {isEn ? 'Open Drafts in Stocks' : 'áˆ¨á‰‚á‰†á‰½áŠ• á‰ áŠ­áˆá‰½á‰µ áŠ­áˆá‰µ'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Step 2: Core Product Info, Manual Price & Real Quantity */}
          <section className="space-y-4 rounded-2xl border border-border bg-white p-4 sm:p-5">
            <div className="border-b border-border pb-2.5">
              <h2 className="text-sm font-bold text-charcoal">
                {isEn ? 'Step 2 Â· Details, Price & Quantity' : 'á‹°áˆ¨áŒƒ 2 Â· á‹áˆ­á‹áˆ­á£ á‹‹áŒ‹ áŠ¥áŠ“ á‰¥á‹›á‰µ'}
              </h2>
              <p className="text-[11px] text-[#71717A]">
                {isEn
                  ? 'Enter real ETB price & quantity. Select the actual sizes or choose Free size.'
                  : 'á‰µáŠ­áŠ­áˆˆáŠ› á‹‹áŒ‹ (á‰¥áˆ­) áŠ¥áŠ“ á‰¥á‹›á‰µ á‹«áˆµáŒˆá‰¡á¢ á‰µáŠ­áŠ­áˆˆáŠ› áˆ˜áŒ áŠ–á‰½áŠ• á‹­áˆáˆ¨áŒ¡ á‹ˆá‹­áˆ Free size á‰ áŒáˆáŒ½ á‹­áˆáˆ¨áŒ¡á¢'}
              </p>
            </div>

            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-charcoal">
                    {t.productName} *
                  </label>
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={isEn ? 'e.g. Modern Habesha Kemis' : 'áˆˆáˆáˆ³áˆŒ Modern Habesha Kemis'}
                    className="min-h-[42px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-charcoal">
                    {t.productNameAm}
                  </label>
                  <input
                    value={newNameAm}
                    onChange={(e) => setNewNameAm(e.target.value)}
                    placeholder="áˆˆáˆáˆ³áˆŒ á‹˜áˆ˜áŠ“á‹Š áˆ€á‰ áˆ» á‰€áˆšáˆµ"
                    className="min-h-[42px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-charcoal">
                    {t.department}
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['Women', 'Men', 'Unisex', 'Kids'] as const).map((mode) => {
                      const active = activeScope
                        ? activeScope === mode
                        : mode === 'Unisex'
                          ? studioTargetDepartments.includes('Women') &&
                            studioTargetDepartments.includes('Men')
                          : studioTargetDepartments.length === 1 &&
                            studioTargetDepartments[0] === mode;
                      const isLockedOut = Boolean(activeScope && activeScope !== mode);
                      const label =
                        mode === 'Unisex'
                          ? isEn
                            ? 'Unisex'
                            : 'áˆáˆˆá‰±áˆ'
                          : mode === 'Women'
                            ? t.women
                            : mode === 'Men'
                              ? t.men
                              : t.kids;
                      return (
                        <button
                          key={mode}
                          type="button"
                          disabled={isLockedOut}
                          aria-pressed={active}
                          onClick={() => {
                            if (activeScope) return;
                            if (mode === 'Unisex') {
                              setNewDepartment('Women');
                              setStudioTargetDepartments(['Women', 'Men']);
                            } else {
                              setNewDepartment(mode);
                              setStudioTargetDepartments([mode]);
                              setNewCategory('');
                              setNewSubcategory('');
                            }
                          }}
                          className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-45 ${
                            active
                              ? 'border-charcoal bg-charcoal text-white'
                              : 'border-border bg-background text-charcoal hover:border-accent-strong'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-charcoal">
                    {t.categoryLabel}
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      setNewCategory(nextCat);
                      if (nextCat) setAiSuggestedCategory('');
                      const nextObj = uploadDepartmentCategories.find((c) => c.name === nextCat);
                      if (
                        newSubcategory &&
                        nextObj &&
                        !nextObj.subcategories.some(
                          (s) => s.toLowerCase() === newSubcategory.trim().toLowerCase(),
                        )
                      ) {
                        setNewSubcategory('');
                      }
                    }}
                    className="min-h-[42px] w-full rounded-xl border border-border bg-background px-2.5 text-xs font-semibold text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  >
                    <option value="" disabled>{isEn ? 'Select category' : 'áˆá‹µá‰¥ á‹­áˆáˆ¨áŒ¡'}</option>
                    {uploadDepartmentCategories.map((cat) => (
                      <option key={cat.id} value={cat.name}>
                        {isEn ? cat.name : cat.nameAm}
                      </option>
                    ))}
                  </select>
                  {aiSuggestedCategory && !newCategory && (activeScope || newDepartment) && (
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent-strong/30 bg-accent-soft/40 px-2.5 py-1.5 text-[11px]">
                      <span className="font-medium text-charcoal">
                        {isEn
                          ? `AI suggested category "${aiSuggestedCategory}"`
                          : `AI "${aiSuggestedCategory}" áˆá‹µá‰¥ áŒ á‰áˆŸáˆ`}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const targetDept = (activeScope || newDepartment || 'Women') as BranchDepartment;
                          const createdCat: StoreCategory = {
                            id: `cat-${Date.now()}`,
                            name: aiSuggestedCategory,
                            nameAm: aiSuggestedCategory,
                            department: targetDept,
                            subcategories: newSubcategory.trim() ? [newSubcategory.trim()] : [],
                            accentColor: '#0B0B0A',
                            isCustom: true,
                          };
                          if (onCreateCategory) onCreateCategory(createdCat);
                          else onStaffSetCategories((prev) => [...prev, createdCat]);
                          setNewCategory(aiSuggestedCategory);
                          setAiSuggestedCategory('');
                        }}
                        className="inline-flex min-h-[28px] items-center rounded-lg bg-charcoal px-2.5 text-[11px] font-bold text-white hover:bg-accent-strong"
                      >
                        {isEn ? '+ Add & Select' : '+ áŠ áŠ­áˆ áŠ¥áŠ“ áˆáˆ¨áŒ¥'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Subcategory 1-Tap Picker (full list synced with chosen Category) */}
              {activeUploadCategoryObj && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-charcoal">
                    {t.subcategoryLabel}
                  </label>
                  <select
                    value={newSubcategory}
                    onChange={(e) => setNewSubcategory(e.target.value)}
                    className="min-h-[40px] w-full rounded-xl border border-border bg-background px-2.5 text-xs font-semibold text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  >
                    <option value="">
                      {isEn ? 'â€” Select subcategory (optional) â€”' : 'â€” áŠ•á‹‘áˆµ áˆá‹µá‰¥ á‹­áˆáˆ¨áŒ¡ (áŠ áˆ›áˆ«áŒ­) â€”'}
                    </option>
                    {activeUploadCategoryObj.subcategories.map((sub) => (
                      <option key={`upload-sub-${sub}`} value={sub}>
                        {sub}
                      </option>
                    ))}
                    {newSubcategory.trim() &&
                      !activeUploadCategoryObj.subcategories.some(
                        (s) => s.toLowerCase() === newSubcategory.trim().toLowerCase(),
                      ) && (
                        <option value={newSubcategory.trim()}>{newSubcategory.trim()}</option>
                      )}
                  </select>
                </div>
              )}

              {/* Manual Price & Real Quantity */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-charcoal">
                    {t.priceETB} *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    placeholder="3800"
                    className="min-h-[42px] w-full rounded-xl border border-border bg-background px-3 font-mono text-sm font-bold text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 flex items-center justify-between gap-1 text-xs font-semibold text-charcoal">
                    <span className="truncate">{isEn ? 'Quantity *' : 'á‰¥á‹›á‰µ *'}</span>
                    <span className="shrink-0 text-[10px] font-medium text-[#71717A]">
                      {selectedSizes.length === 0
                        ? FREE_SIZE_LABEL
                        : `${selectedSizes.length} ${isEn ? 'sizes' : 'áˆ˜áŒ áŠ•'}`}
                    </span>
                  </label>
                  {usesMatrixInventory ? (
                    <button
                      type="button"
                      onClick={() => setShowSizeMatrixFold((v) => !v)}
                      className="flex min-h-[42px] w-full items-center justify-between rounded-xl border border-border bg-background px-3 text-left font-mono text-sm font-bold text-charcoal transition-colors hover:border-accent-strong tabular-nums"
                    >
                      <span>{totalUploadQuantity}</span>
                      <span className="font-sans text-[10px] font-semibold text-accent-strong">
                        {isEn ? 'Total' : 'á‹µáˆáˆ­'}
                      </span>
                    </button>
                  ) : (
                    <input
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      value={newQuantity}
                      onChange={(e) => setNewQuantity(e.target.value)}
                      placeholder={isEn ? 'Enter real qty' : 'á‰¥á‹›á‰µ á‹«áˆµáŒˆá‰¡'}
                      className="min-h-[42px] w-full rounded-xl border border-border bg-background px-3 font-mono text-sm font-bold text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                    />
                  )}
                </div>
              </div>

              {/* AI-Detected / Editable Color Names */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-charcoal">
                  {t.colorsInput}
                </label>
                <input
                  value={newColorsText}
                  onChange={(e) => setNewColorsText(e.target.value)}
                  placeholder={
                    isEn
                      ? 'AI fills colors from photo (e.g. Red, Black)'
                      : 'AI á‰€áˆˆáˆžá‰½áŠ• á‹­áˆžáˆ‹áˆ (áˆˆáˆáˆ³áˆŒ á‰€á‹­á£ áŒ¥á‰áˆ­)'
                  }
                  className="min-h-[40px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                />
              </div>

              {/* Multi-Color Free Size Quick Quantities (when 2+ colors & no specific size chosen) */}
              {selectedSizes.length === 0 && parsedUploadColors.length > 1 && (
                <div className="space-y-2 rounded-xl border border-border bg-background/70 p-3">
                  <p className="text-[11px] font-semibold text-charcoal">
                    {isEn
                      ? 'Quantity by Color (Free size)'
                      : 'á‰¥á‹›á‰µ á‰ á‰€áˆˆáˆ (Free size)'}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {parsedUploadColors.map((col) => {
                      const key = `${FREE_SIZE_LABEL}:::${col}`;
                      return (
                        <label
                          key={`free-col-${col}`}
                          className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-border bg-white px-2.5 py-1.5"
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/20"
                              style={{ backgroundColor: colorSwatchHex(col) }}
                            />
                            <span className="truncate text-xs font-semibold text-charcoal">
                              {col}
                            </span>
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            inputMode="numeric"
                            value={variantQuantities[key] ?? ''}
                            onChange={(e) =>
                              setVariantQuantities((prev) => ({
                                ...prev,
                                [key]: e.target.value,
                              }))
                            }
                            placeholder="0"
                            className="h-8 w-14 shrink-0 rounded-md border border-border bg-background px-1.5 text-center font-mono text-xs font-bold text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quick Size Tab (includes Free size + AI-identified sizes) */}
              <div className="space-y-2 pt-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-charcoal">
                    {isEn ? 'Sizes (Quick Select)' : 'áˆ˜áŒ áŠ–á‰½ (áˆáŒ£áŠ• áˆáˆ­áŒ«)'}
                  </span>
                  {aiSuggestedSizes.length > 0 &&
                    !(aiSuggestedSizes.length === 1 && aiSuggestedSizes[0].toLowerCase() === 'free size') && (
                      <button
                        type="button"
                        onClick={() => {
                          const clean = aiSuggestedSizes.filter(
                            (s) => s.toLowerCase() !== 'free size' && s.toLowerCase() !== 'standard',
                          );
                          setSelectedSizes(clean);
                          if (clean.length > 0) { setFocusedMatrixSize(clean[0]); setShowSizeMatrixFold(true); }
                        }}
                        className="text-[11px] font-semibold text-accent-strong hover:underline"
                      >
                        {isEn ? 'Use AI sizes' : 'á‹¨AI áˆ˜áŒ áŠ–á‰½áŠ• á‰°áŒ á‰€áˆ'}
                      </button>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {quickSizeOptions.map((sz) => {
                    const isFreeChip = sz === FREE_SIZE_LABEL;
                    const active = isFreeChip
                      ? selectedSizes.includes(FREE_SIZE_LABEL)
                      : selectedSizes.includes(sz);
                    return (
                      <button
                        key={`quick-sz-${sz}`}
                        type="button"
                        onClick={() => { handleToggleUploadSize(sz); setFocusedMatrixSize(sz); if (sz !== FREE_SIZE_LABEL) setShowSizeMatrixFold(true); }}
                        className={`min-h-[36px] whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-charcoal bg-charcoal text-white'
                            : 'border-border bg-background text-charcoal hover:border-accent-strong'
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Folded Additional Feature: Quantity by Size & Color (One Place) */}
            <div className="overflow-hidden rounded-xl border border-border bg-background/60">
              <button
                type="button"
                onClick={() => setShowSizeMatrixFold((v) => !v)}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-semibold text-charcoal"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Layers className="h-3.5 w-3.5 shrink-0 text-accent-strong" />
                  <span className="truncate">
                    {isEn
                      ? `Quantity by Size & Color (${effectiveUploadSizes.length} Ã— ${parsedUploadColors.length})`
                      : `á‰¥á‹›á‰µ á‰ áˆ˜áŒ áŠ• áŠ¥áŠ“ á‰ á‰€áˆˆáˆ (${effectiveUploadSizes.length} Ã— ${parsedUploadColors.length})`}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  <span className="font-mono text-[11px] font-bold text-charcoal tabular-nums">
                    {totalUploadQuantity}
                  </span>
                  {showSizeMatrixFold ? (
                    <ChevronDown className="h-4 w-4 text-[#71717A]" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-[#71717A]" />
                  )}
                </span>
              </button>

              {showSizeMatrixFold && (
                <div className="space-y-3 border-t border-border p-3.5">
                  {/* Add Custom Size Input */}
                  <div className="flex items-center gap-2">
                    <input
                      value={customSizeInput}
                      onChange={(e) => setCustomSizeInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomUploadSize();
                        }
                      }}
                      placeholder={isEn ? 'Add custom size (e.g. 40, 3XL)â€¦' : 'áˆŒáˆ‹ áˆ˜áŒ áŠ• (áˆˆáˆáˆ³áˆŒ 40)â€¦'}
                      className="min-h-[38px] min-w-0 flex-1 rounded-lg border border-border bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomUploadSize}
                      className="min-h-[38px] shrink-0 whitespace-nowrap rounded-lg bg-charcoal px-3 text-xs font-semibold text-white hover:bg-accent-strong"
                    >
                      + {isEn ? 'Size' : 'áˆ˜áŒ áŠ•'}
                    </button>
                  </div>

                  {/* Single-Size Focused Switcher + Color Rows for Active Size Only */}
                  {(() => {
                    const activeMatSize = effectiveUploadSizes.includes(focusedMatrixSize)
                      ? focusedMatrixSize
                      : (effectiveUploadSizes[0] || FREE_SIZE_LABEL);
                    return (
                      <div className="space-y-2">
                        {effectiveUploadSizes.length > 1 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {effectiveUploadSizes.map((sz) => {
                              const szTotal = parsedUploadColors.reduce(
                                (acc, col) => acc + Math.max(0, Number(variantQuantities[`${sz}:::${col}`] || 0)),
                                0,
                              );
                              const isCurrent = sz === activeMatSize;
                              return (
                                <button
                                  key={`focus-sz-${sz}`}
                                  type="button"
                                  onClick={() => setFocusedMatrixSize(sz)}
                                  className={
                                    isCurrent
                                      ? 'inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-charcoal px-2.5 text-xs font-bold text-white'
                                      : 'inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-border bg-white px-2.5 text-xs font-semibold text-charcoal hover:border-accent-strong'
                                  }
                                >
                                  <span>{sz}</span>
                                  {szTotal > 0 && (
                                    <span className={isCurrent ? 'rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] text-charcoal' : 'rounded bg-background px-1.5 py-0.5 font-mono text-[10px] text-[#52525B]'}>
                                      {szTotal}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-white">
                          {parsedUploadColors.map((col) => {
                            const rowKey = `${activeMatSize}:::${col}`;
                            const value =
                              !usesMatrixInventory
                                ? newQuantity
                                : variantQuantities[rowKey] ?? '';
                            return (
                              <div
                                key={`mat-${rowKey}`}
                                className="flex items-center justify-between gap-2.5 px-3 py-2"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <span className="shrink-0 rounded-md bg-background px-2 py-0.5 font-mono text-[11px] font-bold text-charcoal">
                                    {activeMatSize}
                                  </span>
                                  <span
                                    className="h-3 w-3 shrink-0 rounded-full border border-black/20"
                                    style={{ backgroundColor: colorSwatchHex(col) }}
                                  />
                                  <span className="truncate text-xs font-semibold text-charcoal">
                                    {col}
                                  </span>
                                </div>
                                <input
                                  type="number"
                                  min="0"
                                  step="1"
                                  inputMode="numeric"
                                  value={value}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (!usesMatrixInventory) {
                                      setNewQuantity(val);
                                    } else {
                                      setVariantQuantities((prev) => ({
                                        ...prev,
                                        [rowKey]: val,
                                      }));
                                    }
                                  }}
                                  placeholder="0"
                                  className="h-9 w-20 shrink-0 rounded-lg border border-border bg-background px-2 text-center font-mono text-xs font-bold text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none tabular-nums"
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            {/* Folded Optional Details (Brand, Compare Price, Fabric, Description, Badge) */}
            <div className="overflow-hidden rounded-xl border border-border bg-background/60">
              <button
                type="button"
                onClick={() => setShowDetailsFold((v) => !v)}
                className="flex min-h-[44px] w-full items-center justify-between px-3.5 py-2 text-left text-xs font-semibold text-charcoal"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Tag className="h-3.5 w-3.5 shrink-0 text-accent-strong" />
                  <span className="truncate">
                    {isEn
                      ? 'Optional Details (Compare Price, Brand, Description)'
                      : 'á‰°áŒ¨áˆ›áˆª á‹áˆ­á‹áˆ­ (á‹¨á‰€á‹µáˆž á‹‹áŒ‹á£ á‰¥áˆ«áŠ•á‹µá£ áˆ˜áŒáˆˆáŒ«)'}
                  </span>
                </span>
                {showDetailsFold ? (
                  <ChevronDown className="h-4 w-4 shrink-0 text-[#71717A]" />
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#71717A]" />
                )}
              </button>

              {showDetailsFold && (
                <div className="grid gap-3 border-t border-border p-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      {isEn ? 'Compare Price (ETB, optional)' : 'á‹¨á‰€á‹µáˆž á‹‹áŒ‹ (á‰¥áˆ­á£ áŠ áˆ›áˆ«áŒ­)'}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      value={newCompareAtPrice}
                      onChange={(e) => setNewCompareAtPrice(e.target.value)}
                      placeholder={isEn ? 'Original price if discounted' : 'á‰…áŠ“áˆ½ áŠ«áˆˆá‹ á‹¨á‰€á‹µáˆž á‹‹áŒ‹'}
                      className="min-h-[40px] w-full rounded-xl border border-border bg-white px-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      {isEn ? 'Brand' : 'á‰¥áˆ«áŠ•á‹µ'}
                    </label>
                    <input
                      value={newBrand}
                      onChange={(e) => setNewBrand(e.target.value)}
                      placeholder="Belika Select"
                      className="min-h-[40px] w-full rounded-xl border border-border bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      {isEn ? 'Custom Subcategory (override)' : 'áˆŒáˆ‹ áŠ•á‹‘áˆµ áˆá‹µá‰¥ (áŠ áˆ›áˆ«áŒ­)'}
                    </label>
                    <input
                      value={newSubcategory}
                      onChange={(e) => setNewSubcategory(e.target.value)}
                      placeholder={isEn ? 'e.g. Evening, Casual' : 'áˆˆáˆáˆ³áˆŒ á‹˜áˆ˜áŠ“á‹Š'}
                      className="min-h-[40px] w-full rounded-xl border border-border bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      {isEn ? 'Badge' : 'áˆ˜áˆˆá‹« á‰£áŒ…'}
                    </label>
                    <select
                      value={newBadge ?? 'New'}
                      onChange={(e) => setNewBadge(e.target.value as Product['badge'])}
                      className="min-h-[40px] w-full rounded-xl border border-border bg-white px-3 text-xs font-semibold text-charcoal focus:border-accent-strong focus:outline-none"
                    >
                      {BADGE_OPTIONS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      {isEn ? 'Fabric / Material' : 'á‹¨áŒ¨áˆ­á‰… áŠ á‹­áŠá‰µ'}
                    </label>
                    <input
                      value={newFabric}
                      onChange={(e) => setNewFabric(e.target.value)}
                      placeholder={isEn ? 'e.g. 100% Cotton Linen' : 'áˆˆáˆáˆ³áˆŒ 100% áŒ¥áŒ¥'}
                      className="min-h-[40px] w-full rounded-xl border border-border bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      {isEn ? 'Pattern / Style Tags' : 'áˆ˜áˆˆá‹« á‰ƒáˆ‹á‰µ'}
                    </label>
                    <input
                      value={newStyleTags}
                      onChange={(e) => setNewStyleTags(e.target.value)}
                      placeholder="kemis, traditional, boutique"
                      className="min-h-[40px] w-full rounded-xl border border-border bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      {isEn ? 'Product Description (English)' : 'á‹¨áˆáˆ­á‰µ áˆ˜áŒáˆˆáŒ« (áŠ¥áŠ•áŒáˆŠá‹áŠ›)'}
                    </label>
                    <textarea
                      rows={2}
                      value={newDescription}
                      onChange={(e) => setNewDescription(e.target.value)}
                      placeholder={
                        isEn
                          ? 'AI fills description automatically; refine if neededâ€¦'
                          : 'AI áˆ˜áŒáˆˆáŒ«á‹áŠ• á‰ áˆ«áˆµ-áˆ°áˆ­ á‹­áˆžáˆ‹áˆâ€¦'
                      }
                      className="w-full rounded-xl border border-border bg-white p-2.5 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      {isEn ? 'Amharic Description (áŠ áˆ›áˆ­áŠ› áˆ˜áŒáˆˆáŒ«)' : 'á‹¨áŠ áˆ›áˆ­áŠ› áˆ˜áŒáˆˆáŒ«'}
                    </label>
                    <textarea
                      rows={2}
                      value={newDescriptionAm}
                      onChange={(e) => setNewDescriptionAm(e.target.value)}
                      placeholder={
                        isEn
                          ? 'AI fills Amharic description automatically; refine if neededâ€¦'
                          : 'AI á‹¨áŠ áˆ›áˆ­áŠ› áˆ˜áŒáˆˆáŒ«á‹áŠ• á‰ áˆ«áˆµ-áˆ°áˆ­ á‹­áˆžáˆ‹áˆâ€¦'
                      }
                      className="w-full rounded-xl border border-border bg-white p-2.5 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      {isEn ? 'Care Instructions' : 'á‹¨áŠ áŒ á‰£á‰ á‰… áˆ˜áˆ˜áˆªá‹«'}
                    </label>
                    <textarea
                      rows={2}
                      value={newCareInstructions}
                      onChange={(e) => setNewCareInstructions(e.target.value)}
                      placeholder={
                        isEn
                          ? 'Optional (e.g. Hand wash cold, iron low)â€¦'
                          : 'áŠ áˆ›áˆ«áŒ­ (áˆˆáˆáˆ³áˆŒá¦ á‰ á‰€á‹á‰ƒá‹› á‹áˆƒ á‹­áŒ á‰¡)â€¦'
                      }
                      className="w-full rounded-xl border border-border bg-white p-2.5 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-charcoal sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={newCustomizable}
                      onChange={(e) => setNewCustomizable(e.target.checked)}
                      className="h-4 w-4 rounded border-border accent-charcoal"
                    />
                    <span>
                      {isEn ? 'Allow custom tailoring note' : 'áˆá‹© áˆµáŒá‰µ áˆ›áˆµá‰³á‹ˆáˆ» á‹­áá‰€á‹±'}
                    </span>
                  </label>
                </div>
              )}
            </div>

            {/* Publish Actions */}
            <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:items-center sm:gap-2.5">
              <button
                type="button"
                disabled={savingProduct}
                onClick={() => handleSaveProduct('draft')}
                className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-xl border border-border bg-background px-3 text-xs font-bold text-charcoal hover:border-charcoal disabled:opacity-50 sm:flex-1"
              >
                <span>{t.addDraft}</span>
              </button>
              <button
                type="button"
                disabled={savingProduct}
                onClick={() => handleSaveProduct('published')}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-charcoal px-4 text-xs font-bold text-white transition-colors hover:bg-accent-strong disabled:opacity-50 sm:flex-[2]"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />
                <span>{isOwner ? t.publishNow : t.verifyPublish}</span>
              </button>
              {(isOwner || currentUser.permissions?.approve_products) && (
                <button
                  type="button"
                  disabled={savingProduct}
                  onClick={() => handleSaveProduct('published', true)}
                  className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0088cc] px-3.5 text-xs font-bold text-white transition-colors hover:bg-[#0077b5] disabled:opacity-50 sm:col-span-1 sm:flex-1"
                >
                  <Share2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{isEn ? 'Publish + Telegram' : 'áŠ á‰µáˆ + á‰´áˆŒáŒáˆ«áˆ'}</span>
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {/* ============================================================
          SECTION 2: STOCKS (Department View + Category View)
         ============================================================ */}
      {subTab === 'stocks' && (
        <div className="space-y-4">
          {/* Clean Stocks Filter Bar */}
          <div className="space-y-3 rounded-2xl border border-border bg-white p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-charcoal">
                  {isEn ? 'Uploaded Stocks' : 'á‹¨á‰°áŒ«áŠ‘ áˆáˆ­á‰¶á‰½'}
                </h2>
                <p className="text-[11px] text-[#71717A] tabular-nums">
                  {isEn
                    ? `${filteredStockProducts.length} items shown`
                    : `${filteredStockProducts.length} áŠ¥á‰ƒá‹Žá‰½ á‰³á‹­á‰°á‹‹áˆ`}
                </p>
              </div>

              <button
                type="button"
                disabled={pullingTelegram}
                onClick={async () => {
                  if (pullingTelegram) return;
                  setPullingTelegram(true);
                  try {
                    const tgH: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
                    if (authToken) tgH.Authorization = 'Bearer ' + authToken;
                    const r = await fetch('/api/admin/telegram/sync-now', { method: 'POST', credentials: 'include', headers: tgH });
                    const d = await r.json().catch(() => ({}));
                    if (r.ok) {
                      await onRefreshCatalog?.();
                    }
                    onToast(
                      r.ok ? 'info' : 'error',
                      r.ok
                        ? `Pulled ${d.processed ?? 0} update(s) from Telegram.`
                        : d.error || 'Webhook active.',
                    );
                  } catch {
                    onToast('error', isEn ? 'Network error syncing Telegram.' : 'áŠ¨á‰´áˆŒáŒáˆ«áˆ áˆ›áˆáŒ£á‰µ áŠ áˆá‰°á‰»áˆˆáˆá¢');
                  } finally {
                    setPullingTelegram(false);
                  }
                }}
                className="min-h-[34px] rounded-lg border border-sky-300 bg-sky-50 px-2.5 text-xs font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
              >
                {pullingTelegram ? (isEn ? 'Pullingâ€¦' : 'á‰ áˆ›áˆáŒ£á‰µ áˆ‹á‹­â€¦') : isEn ? 'Pull Telegram' : 'áŠ¨á‰´áˆŒáŒáˆ«áˆ áŠ áˆáŒ£'}
              </button>
              {/* View Mode Switcher: Department / Category */}
              <div className="flex shrink-0 rounded-lg border border-border bg-background p-0.5">
                <button
                  type="button"
                  onClick={() => setStocksViewMode('department')}
                  className={`min-h-[34px] whitespace-nowrap rounded-md px-2.5 text-xs font-semibold transition-colors ${
                    stocksViewMode === 'department'
                      ? 'bg-charcoal text-white'
                      : 'text-[#52525B] hover:text-charcoal'
                  }`}
                >
                  {isEn ? 'Department' : 'á‰ áŠ­ááˆ'}
                </button>
                <button
                  type="button"
                  onClick={() => setStocksViewMode('category')}
                  className={`min-h-[34px] whitespace-nowrap rounded-md px-2.5 text-xs font-semibold transition-colors ${
                    stocksViewMode === 'category'
                      ? 'bg-charcoal text-white'
                      : 'text-[#52525B] hover:text-charcoal'
                  }`}
                >
                  {isEn ? 'Category' : 'á‰ áˆá‹µá‰¥'}
                </button>
              </div>
            </div>

            {/* Department View Selector (Fits cleanly on 360px in one row) */}
            {stocksViewMode === 'department' && (
              <div className="grid grid-cols-4 gap-1 rounded-xl border border-border bg-background p-1 sm:inline-flex sm:w-auto">
                {(activeScope
                  ? [activeScope]
                  : (['All', 'Women', 'Men', 'Kids'] as const)
                ).map((dep) => {
                  const active = effectiveStockDept === dep;
                  return (
                    <button
                      key={`stock-dept-${dep}`}
                      type="button"
                      onClick={() => setDeptFilter(dep)}
                      className={`inline-flex min-h-[36px] items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition-colors sm:px-3 ${
                        active
                          ? 'bg-charcoal text-white'
                          : 'text-[#52525B] hover:bg-white hover:text-charcoal'
                      }`}
                    >
                      <span>{departmentLabel(dep)}</span>
                      <span
                        className={`hidden font-mono text-[10px] tabular-nums sm:inline ${
                          active ? 'text-accent' : 'text-[#71717A]'
                        }`}
                      >
                        {deptCounts[dep]}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Category View Explorer + Add/Remove Categories (empty categories hidden unless toggled) */}
            {stocksViewMode === 'category' && (() => {
              const deptProducts = products.filter((p) => p.department === catViewDept);
              const catsWithCounts = strictDepartmentCategories.map((cat) => ({
                cat,
                catCount: deptProducts.filter((p) => matchesCategoryFilter(p.category, cat.name)).length,
              }));
              const emptyCategoriesCount = catsWithCounts.filter((entry) => entry.catCount === 0).length;
              const displayedCategoryCards = showEmptyCategories
                ? catsWithCounts
                : catsWithCounts.filter((entry) => entry.catCount > 0);

              return (
                <div className="space-y-3 rounded-xl border border-border bg-background p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1">
                      {(activeScope ? [activeScope] : (['Women', 'Men', 'Kids'] as const)).map(
                        (dep) => (
                          <button
                            key={`cat-dept-${dep}`}
                            type="button"
                            onClick={() => {
                              setCatViewDept(dep as BranchDepartment);
                              setCatDepartment(dep as BranchDepartment);
                              setSelectedCategoryFilter('All');
                            }}
                            className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                              catViewDept === dep
                                ? 'bg-charcoal text-white'
                                : 'bg-white text-[#52525B] hover:text-charcoal'
                            }`}
                          >
                            {departmentLabel(dep)}
                          </button>
                        ),
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {emptyCategoriesCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowEmptyCategories((v) => !v)}
                          className={`inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                            showEmptyCategories
                              ? 'border-charcoal bg-charcoal text-white'
                              : 'border-border bg-white text-[#52525B] hover:border-charcoal hover:text-charcoal'
                          }`}
                        >
                          {showEmptyCategories ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {showEmptyCategories
                              ? isEn
                                ? 'Hide Empty'
                                : 'á‰£á‹¶á‹Žá‰½áŠ• á‹°á‰¥á‰…'
                              : isEn
                                ? `Show Empty (${emptyCategoriesCount})`
                                : `á‰£á‹¶á‹Žá‰½áŠ• áŠ áˆ³á‹­ (${emptyCategoriesCount})`}
                          </span>
                        </button>
                      )}

                      {canManageCategories && (
                        <button
                          type="button"
                          onClick={() => setShowAddCategoryForm((v) => !v)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-accent-strong px-3 text-xs font-bold text-white hover:bg-charcoal"
                        >
                          <FolderPlus className="h-3.5 w-3.5" />
                          <span>{isEn ? 'Add Category' : 'áˆá‹µá‰¥ áŒ¨áˆáˆ­'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {canManageCategories && showAddCategoryForm && (
                    <form
                      onSubmit={handleAddCategory}
                      className="grid gap-2.5 rounded-xl border border-border bg-white p-3 sm:grid-cols-2"
                    >
                      <input
                        value={catName}
                        onChange={(e) => setCatName(e.target.value)}
                        placeholder={
                          isEn
                            ? `New category in ${catDepartment} (e.g. Evening Kemis)`
                            : `á‰ ${departmentLabel(catDepartment)} á‹áˆµáŒ¥ áŠ á‹²áˆµ áˆá‹µá‰¥`
                        }
                        className="min-h-[38px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                      />
                      <input
                        value={catNameAm}
                        onChange={(e) => setCatNameAm(e.target.value)}
                        placeholder={isEn ? 'Amharic name (optional)' : 'á‹¨áŠ áˆ›áˆ­áŠ› áˆµáˆ (áŠ áˆ›áˆ«áŒ­)'}
                        className="min-h-[38px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                      />
                      <input
                        value={catSubcategories}
                        onChange={(e) => setCatSubcategories(e.target.value)}
                        placeholder={isEn ? 'Subcategories (comma separated)' : 'áŠ•á‹‘áˆµ áˆá‹µá‰¦á‰½ (á‰ áŠ®áˆ›)'}
                        className="min-h-[38px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-xs font-semibold text-[#52525B]">
                          <span>{isEn ? 'Color' : 'á‰€áˆˆáˆ'}</span>
                          <input
                            type="color"
                            value={catAccent}
                            onChange={(e) => setCatAccent(e.target.value)}
                            className="h-8 w-10 cursor-pointer rounded border border-border bg-white p-0.5"
                          />
                        </label>
                        <button
                          type="submit"
                          className="min-h-[38px] rounded-xl bg-charcoal px-4 text-xs font-bold text-white hover:bg-accent-strong"
                        >
                          {isEn ? 'Save Category' : 'áŠ áˆµá‰€áˆáŒ¥'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Clickable Category Cards */}
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryFilter('All')}
                      className={`flex items-center justify-between rounded-xl border p-3 text-left transition-colors ${
                        selectedCategoryFilter === 'All'
                          ? 'border-charcoal bg-charcoal text-white'
                          : 'border-border bg-white text-charcoal hover:border-accent-strong'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <FolderOpen className="h-4 w-4 shrink-0" />
                        <span className="text-xs font-bold">
                          {isEn ? `All ${catViewDept}` : `áˆáˆ‰áˆ ${departmentLabel(catViewDept)}`}
                        </span>
                      </div>
                      <span className="font-mono text-xs font-bold tabular-nums">
                        {deptProducts.length}
                      </span>
                    </button>

                    {displayedCategoryCards.map(({ cat, catCount }) => {
                      const active = matchesCategoryFilter(selectedCategoryFilter, cat.name);
                      return (
                        <div
                          key={cat.id}
                          className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors ${
                            active
                              ? 'border-accent-strong bg-accent-soft/60'
                              : 'border-border bg-white hover:border-accent-strong'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedCategoryFilter(cat.name)}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          >
                            <span
                              className="h-3 w-3 shrink-0 rounded-full border border-black/15"
                              style={{ backgroundColor: cat.accentColor }}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-charcoal">
                                {isEn ? cat.name : cat.nameAm}
                              </p>
                              <p className="font-mono text-[10px] text-[#71717A] tabular-nums">
                                {catCount} {isEn ? 'items' : 'áŠ¥á‰ƒ'}
                              </p>
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              title={isEn ? `Add item to ${cat.name}` : `á‹ˆá‹° ${cat.nameAm} áŠ¥á‰ƒ áŒ¨áˆáˆ­`}
                              onClick={() => {
                                setNewDepartment(catViewDept);
                                setNewCategory(cat.name);
                                setSubTab('upload');
                              }}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-charcoal hover:border-accent-strong hover:text-accent-strong"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>

                            {cat.isCustom && canManageCategories && (
                              <button
                                type="button"
                                aria-label={`Remove ${cat.name}`}
                                onClick={() => {
                                  if (onDeleteCategory) {
                                    onDeleteCategory(cat.id);
                                  } else {
                                    onStaffSetCategories((prev) =>
                                      prev.filter((item) => item.id !== cat.id),
                                    );
                                  }
                                  if (selectedCategoryFilter === cat.name) {
                                    setSelectedCategoryFilter('All');
                                  }
                                }}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] hover:bg-[#FEE2E2]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {displayedCategoryCards.length === 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-border bg-white px-3 py-2.5 text-xs text-[#52525B]">
                      <span>
                        {isEn
                          ? `No products in ${catViewDept} categories yet.`
                          : `á‰ ${departmentLabel(catViewDept)} áˆá‹µá‰¦á‰½ á‹áˆµáŒ¥ áŒˆáŠ“ áˆáˆ­á‰µ á‹¨áˆˆáˆá¢`}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {emptyCategoriesCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowEmptyCategories(true)}
                            className="min-h-[32px] rounded-lg border border-border px-2.5 text-[11px] font-semibold text-charcoal hover:border-charcoal"
                          >
                            {isEn ? 'Show Empty' : 'á‰£á‹¶á‹Žá‰½áŠ• áŠ áˆ³á‹­'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setNewDepartment(catViewDept);
                            setSubTab('upload');
                          }}
                          className="min-h-[32px] rounded-lg bg-charcoal px-2.5 text-[11px] font-semibold text-white hover:bg-accent-strong"
                        >
                          {isEn ? '+ Upload First Item' : '+ á‹¨áˆ˜áŒ€áˆ˜áˆªá‹« áˆáˆ­á‰µ áŒ«áŠ•'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Quick Search + Status Filter Row */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isEn
                      ? 'Search products, brands, or categoriesâ€¦'
                      : 'á‰ áˆµáˆá£ á‰ á‰¥áˆ«áŠ•á‹µ á‹ˆá‹­áˆ á‰ áˆá‹µá‰¥ á‹­áˆáˆáŒ‰â€¦'
                  }
                  className="min-h-[40px] w-full rounded-xl border border-border bg-background py-1.5 pr-3 pl-9 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setApprovalFilter((cur) =>
                      cur === 'pending_approval' ? 'all' : 'pending_approval',
                    )
                  }
                  className={`min-h-[40px] whitespace-nowrap rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    approvalFilter === 'pending_approval'
                      ? 'border-charcoal bg-charcoal text-white'
                      : pendingApprovalProducts.length > 0
                        ? 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]'
                        : 'border-border bg-background text-[#52525B]'
                  }`}
                >
                  {isEn
                    ? `Pending (${pendingApprovalProducts.length})`
                    : `á‰ áˆ˜áŒ á‰ á‰… (${pendingApprovalProducts.length})`}
                </button>

                <button
                  type="button"
                  onClick={() => setLowStockOnly((v) => !v)}
                  className={`min-h-[40px] whitespace-nowrap rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    lowStockOnly
                      ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                      : 'border-border bg-background text-[#52525B]'
                  }`}
                >
                  {isEn ? 'Low Stock â‰¤2' : 'á‹á‰…á‰°áŠ› áŠ­áˆá‰½á‰µ â‰¤2'}
                </button>

                {onToggleHideDemoProducts && (() => {
                  const hideDemoActive = Boolean(
                    branches?.Women?.storefrontAnnouncement?.hideDemoProducts,
                  );
                  return (
                    <button
                      type="button"
                      disabled={togglingHideDemo}
                      onClick={async () => {
                        setTogglingHideDemo(true);
                        try {
                          const res = await onToggleHideDemoProducts(!hideDemoActive);
                          if (res.ok) {
                            onToast(
                              'info',
                              !hideDemoActive
                                ? isEn
                                  ? 'Demo products hidden from storefront.'
                                  : 'á‹¨áˆ™áŠ¨áˆ« áŠ¥á‰ƒá‹Žá‰½ áŠ¨áˆ˜á‹°á‰¥áˆ© á‰°á‹°á‰¥á‰€á‹‹áˆá¢'
                                : isEn
                                  ? 'Demo products shown on storefront again.'
                                  : 'á‹¨áˆ™áŠ¨áˆ« áŠ¥á‰ƒá‹Žá‰½ á‰ áˆ˜á‹°á‰¥áˆ© áˆ‹á‹­ áŠ¥áŠ•á‹°áŒˆáŠ“ á‹­á‰³á‹«áˆ‰á¢',
                            );
                          } else {
                            onToast(
                              'error',
                              res.error || (isEn ? 'Failed to toggle demo visibility.' : 'áˆ›áˆµá‰°áŠ«áŠ¨áˆ áŠ áˆá‰°á‰»áˆˆáˆá¢'),
                            );
                          }
                        } finally {
                          setTogglingHideDemo(false);
                        }
                      }}
                      className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold transition-colors disabled:opacity-50 ${
                        hideDemoActive
                          ? 'border-success/30 bg-[#ECFDF5] text-success hover:bg-[#D1FAE5]'
                          : 'border-border bg-background text-charcoal hover:border-accent-strong'
                      }`}
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>
                        {hideDemoActive
                          ? isEn
                            ? 'Demo Hidden'
                            : 'áŠ“áˆ™áŠ“ á‰°á‹°á‰¥á‰‹áˆ'
                          : isEn
                            ? 'Hide Demo'
                            : 'áŠ“áˆ™áŠ“ á‹°á‰¥á‰…'}
                      </span>
                    </button>
                  );
                })()}

                {products.filter((p) => !isMockupProduct(p.id)).length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmClearUploadedModal(true)}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2]"
                    title={
                      isEn
                        ? `Clear ${products.filter((p) => !isMockupProduct(p.id)).length} uploaded products. Demo mockups will be preserved.`
                        : `á‹¨á‰°áŒ«áŠ‘á‰µáŠ• ${products.filter((p) => !isMockupProduct(p.id)).length} áŠ¥á‰ƒá‹Žá‰½ áŠ áŒ½á‹³á¢ á‹¨áˆ™áŠ¨áˆ« áŠ“áˆ™áŠ“á‹Žá‰½ á‹­áŒ á‰ á‰ƒáˆ‰á¢`
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>
                      {isEn
                        ? `Clear Uploaded (${products.filter((p) => !isMockupProduct(p.id)).length})`
                        : `á‹¨á‰°áŒ«áŠ‘á‰µáŠ• áŠ áŒ½á‹³ (${products.filter((p) => !isMockupProduct(p.id)).length})`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Clean Product List (Streamlined 2-3 actions per card) */}
          {filteredStockProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-white px-5 py-10 text-center text-xs text-[#71717A]">
              <p>{isEn ? 'No catalog items match your active filters.' : 'á‰ á‰°áˆ˜áˆ¨áŒ á‹ áˆ›áŒ£áˆªá‹« áˆáŠ•áˆ áŠ¥á‰ƒ áŠ áˆá‰°áŒˆáŠ˜áˆá¢'}</p>
              <button
                type="button"
                onClick={() => setSubTab('upload')}
                className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-charcoal px-4 text-xs font-bold text-white hover:bg-accent-strong"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isEn ? 'Upload New Product' : 'áŠ á‹²áˆµ áŠ¥á‰ƒ áŒ«áŠ•'}</span>
              </button>
            </div>
          ) : (
            <>
            {((subTab as string) === 'drafts' || approvalFilter === 'pending_approval') && isOwner && filteredStockProducts.length > 0 && (
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-charcoal">
                  <input type="checkbox" checked={filteredStockProducts.every(p => selectedDraftIds.includes(p.id))} onChange={e => setSelectedDraftIds(e.target.checked ? filteredStockProducts.map(p => p.id) : [])} className="h-4 w-4 rounded border-border accent-charcoal" />
                  <span>{isEn ? `Select All (${selectedDraftIds.length}/${filteredStockProducts.length})` : `áˆáˆ‰áŠ•áˆ áˆáˆ¨áŒ¥ (${selectedDraftIds.length}/${filteredStockProducts.length})`}</span>
                </label>
                {selectedDraftIds.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <button type="button" disabled={isBulkApproving} onClick={() => void handleBulkApproveDrafts(false)} className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-success px-2.5 font-semibold text-white disabled:opacity-50">{isEn ? `Approve (${selectedDraftIds.length})` : `áŠ áŒ½á‹µá‰… (${selectedDraftIds.length})`}</button>
                    <button type="button" disabled={isBulkApproving} onClick={() => void handleBulkApproveDrafts(true)} className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-sky-600 px-2.5 font-semibold text-white">{isEn ? 'Approve & Push All' : 'áˆáˆ‰áŠ•áˆ áŠ áŒ½á‹µá‰…áŠ“ áˆ‹áŠ­'}</button>
                  </div>
                )}
              </div>
            )}
            <div className="space-y-2.5">
              {filteredStockProducts.map((product) => {
                const isExpanded = Boolean(expandedProducts[product.id]);
                const isMenuOpen = expandedCardMenuId === product.id;
                const totalStock = (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0);
                const approval = product.approvalStatus ?? 'pending_approval';
                return (
                  <article
                    key={product.id}
                    className="min-w-0 overflow-hidden rounded-2xl border border-border bg-white"
                  >
                    {/* Tappable Product Summary Row */}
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
                      className="flex cursor-pointer items-center gap-3 p-3.5 transition-colors hover:bg-background/50 sm:p-4"
                    >
                      {((subTab as string) === 'drafts' || approvalFilter === 'pending_approval') && isOwner && (
                        <input type="checkbox" checked={selectedDraftIds.includes(product.id)} onClick={e => e.stopPropagation()} onChange={e => setSelectedDraftIds(p => e.target.checked ? [...p, product.id] : p.filter(i => i !== product.id))} className="h-4 w-4 shrink-0 rounded border-border accent-charcoal" />
                      )}
                      <div className="relative shrink-0">
                        {product.images?.[0] ? (
                          <img
                            src={getProductThumbnail(product, 0)}
                            alt={product.name}
                            width={48}
                            height={56}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="h-14 w-12 shrink-0 rounded-xl border border-border object-cover"
                          />
                        ) : (
                          <div className="flex h-14 w-12 shrink-0 items-center justify-center rounded-xl border border-border bg-background text-[#A1A1AA]">
                            <Package className="h-4 w-4" />
                          </div>
                        )}
                        {isMockupProduct(product.id) ? (
                          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-charcoal/85 px-1 text-[8px] font-bold text-white whitespace-nowrap shadow-xs">
                            {isEn ? 'Demo' : 'áŠ“áˆ™áŠ“'}
                          </span>
                        ) : (
                          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-[#1F7A4D]/90 px-1 text-[8px] font-bold text-white whitespace-nowrap shadow-xs">
                            {product.status === 'draft' ? (isEn ? 'Draft' : 'áˆ¨á‰‚á‰…') : (isEn ? 'Live' : 'á‰€áŒ¥á‰³')}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-bold text-charcoal">
                          {isEn ? product.name : product.nameAm || product.name}
                        </h3>
                        <p className="mt-0.5 truncate text-[11px] text-[#52525B]">
                          {departmentLabel(product.department)} Â· {product.category}
                          {product.status === 'draft' ? ` Â· ${t.draft}` : ''}
                        </p>
                        {approval !== 'approved' && (
                          <p
                            className={`mt-0.5 truncate text-[11px] font-semibold ${
                              approval === 'rejected' ? 'text-[#DC2626]' : 'text-[#92400E]'
                            }`}
                          >
                            {approval === 'rejected'
                              ? product.approvalNote || (isEn ? 'Rejected' : 'á‹á‹µá‰…')
                              : isEn
                                ? 'Pending approval'
                                : 'áˆ›áˆ¨áŒ‹áŒˆáŒ« á‰ áˆ˜áŒ á‰ á‰…'}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 text-right tabular-nums">
                        <p className="font-mono text-xs font-bold text-charcoal sm:text-sm">
                          ETB {product.price.toLocaleString('en-US')}
                        </p>
                        <p
                          className={`mt-0.5 font-mono text-[11px] font-semibold ${
                            totalStock <= 2 ? 'text-[#DC2626]' : 'text-success'
                          }`}
                        >
                          {totalStock} {isEn ? 'in stock' : 'á‰€áˆª'}
                        </p>
                      </div>
                    </div>

                    {/* Streamlined Card Action Bar */}
                    <div
                      className="flex items-center justify-between gap-2 border-t border-border bg-background/40 px-3.5 py-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedProducts((prev) => ({
                              ...prev,
                              [product.id]: !prev[product.id],
                            }))
                          }
                          className={`inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                            isExpanded
                              ? 'border-charcoal bg-charcoal text-white'
                              : 'border-border bg-white text-charcoal hover:border-charcoal'
                          }`}
                        >
                          <span>
                            {isExpanded
                              ? isEn
                                ? 'Done'
                                : 'á‹áŒ‹'
                              : isEn
                                ? 'Stock (+/-)'
                                : 'áŠ­áˆá‰½á‰µ'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleStartEditingProduct(product)}
                          className="inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap rounded-lg border border-border bg-white px-2.5 text-xs font-semibold text-charcoal hover:border-accent-strong"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>{isEn ? 'Edit' : 'áŠ áˆ­áˆ'}</span>
                        </button>

                        {!isMockupProduct(product.id) && (
                          <button
                            type="button"
                            title={isEn ? 'Delete product' : 'áˆáˆ­á‰±áŠ• áˆ°áˆ­á‹'}
                            onClick={() => setDeletingProductId(product.id)}
                            className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2 text-[#DC2626] hover:bg-[#FEE2E2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}

                        {isOwner && (approval !== 'approved' || product.status === 'draft') && (
                          <>
                            <button type="button" disabled={approvingProductId === product.id} onClick={async () => { setApprovingProductId(product.id); const result = await handleApproveAndPushProduct(product, false); setApprovingProductId(null); if (result.approved) onToast('info', 'Approved "' + product.name + '".'); }} className="inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap rounded-lg bg-success px-2.5 text-xs font-semibold text-white disabled:opacity-50"><CheckCircle2 className="h-3.5 w-3.5" /><span>{isEn ? 'Approve' : 'áŠ áŒ½á‹µá‰…'}</span></button>
                            <button type="button" disabled={approvingProductId === product.id} onClick={async () => { setApprovingProductId(product.id); const result = await handleApproveAndPushProduct(product, true); setApprovingProductId(null); if (result.approved && result.pushed) onToast('info', 'Approved & pushed "' + product.name + '" to Telegram!'); }} className="inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap rounded-lg bg-sky-600 px-2.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"><span>{isEn ? 'Approve & Push' : 'áŠ áŒ½á‹µá‰…áŠ“ áˆ‹áŠ­'}</span></button>
                          </>
                        )}

                        {product.status === 'draft' && (isOwner || approval === 'approved') && (
                          <button
                            type="button"
                            disabled={approvingProductId === product.id}
                            onClick={async () => {
                              if (product.price <= 0) {
                                handleStartEditingProduct(product);
                                onToast(
                                  'error',
                                  isEn
                                    ? 'Set a Price (ETB) before publishing.'
                                    : 'áŠ¨áˆ›á‰°áˆá‹Ž á‰ áŠá‰µ á‹‹áŒ‹ (á‰¥áˆ­) á‹«áˆµáŒˆá‰¡á¢',
                                );
                                return;
                              }
                              if (isOwner && approval !== 'approved') {
                                setApprovingProductId(product.id);
                                try {
                                  const result = await handleApproveAndPushProduct(product, false);
                                  if (result.approved) {
                                    onToast('info', isEn ? `Published "${product.name}".` : `"${product.name}" á‰³á‰µáˆŸáˆá¢`);
                                  }
                                } catch (err) {
                                  onToast('error', err instanceof Error ? err.message : 'Could not approve and publish.');
                                } finally {
                                  setApprovingProductId(null);
                                }
                                return;
                              }
                              onStaffSetProducts((current) =>
                                current.map((item) =>
                                  item.id === product.id
                                    ? { ...item, status: 'published' }
                                    : item,
                                ),
                              );
                            }}
                            className="inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap rounded-lg bg-charcoal px-2.5 text-xs font-semibold text-white hover:bg-accent-strong"
                          >
                            <span>{isEn ? 'Publish' : 'áŠ á‰µáˆ'}</span>
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        aria-expanded={isMenuOpen}
                        aria-label={isEn ? `More actions for ${product.name}` : 'á‰°áŒ¨áˆ›áˆª'}
                        onClick={() =>
                          setExpandedCardMenuId((cur) => (cur === product.id ? null : product.id))
                        }
                        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                          isMenuOpen
                            ? 'border-charcoal bg-charcoal text-white'
                            : 'border-border bg-white text-[#52525B] hover:text-charcoal'
                        }`}
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Inline Delete Confirmation Banner */}
                    {deletingProductId === product.id && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs">
                        <span className="font-semibold text-[#DC2626]">
                          {isEn ? `Delete "${product.name}"?` : `"${product.nameAm || product.name}" á‹­áˆ°áˆ¨á‹?`}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleDeleteProductInternal(product.id)}
                            className="min-h-[32px] rounded-lg bg-[#DC2626] px-2.5 text-xs font-bold text-white hover:bg-[#B91C1C]"
                          >
                            {isEn ? 'Yes, Delete' : 'áŠ á‹Žá£ áˆ°áˆ­á‹'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingProductId(null)}
                            className="min-h-[32px] rounded-lg border border-[#E5E7EB] bg-white px-2 text-xs font-semibold text-[#52525B]"
                          >
                            {isEn ? 'Cancel' : 'á‰°á‹'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline Secondary Actions Drawer */}
                    {isMenuOpen && (
                      <div className="flex flex-wrap items-center gap-2 border-t border-border bg-background px-3.5 py-2.5 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedCardMenuId(null);
                            setPreviewProduct(product);
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-border bg-white px-2.5 font-semibold text-charcoal"
                        >
                          <Eye className="h-3.5 w-3.5 text-accent-strong" />
                          <span>{isEn ? 'Preview' : 'áŠ¥á‹­'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={async () => {
                            setExpandedCardMenuId(null);
                            const tgH: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
                            if (authToken) tgH.Authorization = 'Bearer ' + authToken;
                            const r = await fetch('/api/admin/products/' + encodeURIComponent(product.id) + '/publish-telegram', { method: 'POST', credentials: 'include', headers: tgH });
                            const d = await r.json().catch(() => ({}));
                            onToast(r.ok ? 'info' : 'error', r.ok ? 'Pushed to Telegram!' : (d.error || 'Push failed.'));
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 font-semibold text-sky-800"
                        >
                          <span>Push Telegram</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setExpandedCardMenuId(null);
                            handleLoadIntoStudio(product);
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-border bg-white px-2.5 font-semibold text-charcoal hover:border-accent-strong"
                        >
                          <Upload className="h-3.5 w-3.5 text-accent-strong" />
                          <span>{isEn ? 'Load to Studio' : 'á‹ˆá‹° áˆ›á‹˜áŒ‹áŒƒ á‰…áŒ½'}</span>
                        </button>

                        {isOwner && approval === 'pending_approval' && onApproveProduct && (
                          <button
                            type="button"
                            onClick={() => {
                              setExpandedCardMenuId(null);
                              setRejectingProductId((cur) =>
                                cur === product.id ? null : product.id,
                              );
                            }}
                            className="inline-flex min-h-[34px] items-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 font-semibold text-[#DC2626]"
                          >
                            {isEn ? 'Reject' : 'á‹á‹µá‰…'}
                          </button>
                        )}
                      </div>
                    )}

                    {isOwner && rejectingProductId === product.id && onApproveProduct && (
                      <div className="flex flex-wrap items-center gap-2 border-t border-[#E5E7EB] bg-[#FEF2F2] px-4 py-3 text-xs">
                        <input
                          value={rejectNotes[product.id] ?? ''}
                          onChange={(e) =>
                            setRejectNotes((prev) => ({ ...prev, [product.id]: e.target.value }))
                          }
                          placeholder={isEn ? 'Reason for rejectionâ€¦' : 'áˆáŠ­áŠ•á‹«á‰µâ€¦'}
                          className="min-h-[38px] min-w-[180px] flex-1 rounded-xl border border-[#FECACA] bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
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
                          {isEn ? 'Confirm Reject' : 'áŠ áˆ¨áŒ‹áŒáŒ¥'}
                        </button>
                      </div>
                    )}

                    {isExpanded && (() => {
                      const variantGroups = (product.variants ?? []).reduce(
                        (acc: Record<string, ProductVariant[]>, v) => {
                          const key = v.size || 'Standard';
                          if (!acc[key]) acc[key] = [];
                          acc[key].push(v);
                          return acc;
                        },
                        {},
                      );
                      return (
                        <div className="space-y-3 border-t border-[#E5E7EB] bg-background/40 p-4">
                          <h4 className="text-xs font-bold text-charcoal">
                            {isEn ? 'Color & Variant Stock' : 'á‹¨á‰€áˆˆáˆ áŠ¥áŠ“ á‹¨áŠ­áˆá‰½á‰µ á‹áˆ­á‹áˆ­'}
                          </h4>
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {Object.entries(variantGroups).map(([sizeName, colorVariants]) => {
                              const sizeKey = `${product.id}_${sizeName}`;
                              const sizeTotalStock = colorVariants.reduce(
                                (sum, v) => sum + v.stock,
                                0,
                              );
                              const isSizeExpanded =
                                expandedSizes[sizeKey] ?? Object.keys(variantGroups).length === 1;
                              const addInput = addColorInputs[sizeKey] || { color: '', stock: '1' };
                              return (
                                <div
                                  key={sizeName}
                                  className="rounded-xl border border-[#E5E7EB] bg-white p-3 shadow-[0_1px_2px_rgba(36,36,44,0.04)]"
                                >
                                  <div
                                    onClick={() =>
                                      setExpandedSizes((prev) => ({
                                        ...prev,
                                        [sizeKey]: !isSizeExpanded,
                                      }))
                                    }
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        setExpandedSizes((prev) => ({
                                          ...prev,
                                          [sizeKey]: !isSizeExpanded,
                                        }));
                                      }
                                    }}
                                    className="flex cursor-pointer items-center justify-between"
                                  >
                                    <div className="flex items-center gap-2">
                                      {isSizeExpanded ? (
                                        <ChevronDown className="h-4 w-4 text-[#71717A]" />
                                      ) : (
                                        <ChevronRight className="h-4 w-4 text-[#71717A]" />
                                      )}
                                      <span className="rounded-lg bg-charcoal px-2 py-0.5 text-xs font-bold text-white">
                                        {sizeName}
                                      </span>
                                      <span className="text-xs text-[#71717A]">
                                        {colorVariants.length} {isEn ? 'colors' : 'á‰€áˆˆáˆ'}
                                      </span>
                                    </div>
                                    <span
                                      className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                                        sizeTotalStock > 0
                                          ? 'bg-[#DCFCE7] text-success'
                                          : 'bg-[#FEF2F2] text-[#DC2626]'
                                      }`}
                                    >
                                      {sizeTotalStock}
                                    </span>
                                  </div>

                                  {isSizeExpanded && (
                                    <div className="mt-3 space-y-2.5 border-t border-[#E5E7EB] bg-background/60 p-3">
                                      <div className="divide-y divide-[#E5E7EB]">
                                        {colorVariants.map((variant) => (
                                          <div
                                            key={variant.id}
                                            className="flex items-center justify-between gap-2 py-2 text-xs first:pt-0 last:pb-0"
                                          >
                                            <div className="flex min-w-0 items-center gap-2">
                                              <span
                                                className="h-4 w-4 shrink-0 rounded-full border border-black/20"
                                                style={{
                                                  backgroundColor: colorSwatchHex(variant.color),
                                                }}
                                              />
                                              <span className="truncate font-semibold text-charcoal">
                                                {variant.color}
                                              </span>
                                              <span className="rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-charcoal">
                                                {variant.stock}
                                              </span>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-1.5">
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
                                                âˆ’1
                                              </button>
                                              <button
                                                type="button"
                                                aria-label={`Remove ${variant.color}`}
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
                                          placeholder={isEn ? 'Add colorâ€¦' : 'á‰€áˆˆáˆ áŒ¨áˆáˆ­â€¦'}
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
                                          className="min-h-[34px] min-w-[100px] flex-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs"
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
                                          + {isEn ? 'Color' : 'á‰€áˆˆáˆ'}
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
              })}
            </div>
            </>
          )}
        </div>
      )}

      {/* ============================================================
          SECTION 3: WALK-IN POS
         ============================================================ */}
      {subTab === "pos" && (
        <WalkInPosTab
          language={language}
          isEn={isEn}
          isOwner={isOwner}
          activeScope={activeScope}
          activeSaleBranch={activeSaleBranch}
          isOffline={isOffline}
          simulateOffline={simulateOffline}
          setSimulateOffline={setSimulateOffline}
          offlineQueueCount={offlineQueueCount}
          onSyncOfflineQueue={onSyncOfflineQueue}
          branches={branches}
          products={products}
          scopedProducts={scopedProducts}
          filteredPosProducts={filteredPosProducts}
          selectedPosProduct={selectedPosProduct}
          selectedPosVariant={selectedPosVariant}
          posSearchQuery={posSearchQuery}
          setPosSearchQuery={setPosSearchQuery}
          setPosProductId={setPosProductId}
          posVariantId={posVariantId}
          setPosVariantId={setPosVariantId}
          posQuantity={posQuantity}
          setPosQuantity={setPosQuantity}
          posPaymentMethod={posPaymentMethod}
          setPosPaymentMethod={setPosPaymentMethod}
          posNote={posNote}
          setPosNote={setPosNote}
          posBusy={posBusy}
          activePosPaymentMethods={activePosPaymentMethods}
          posMetrics={posMetrics}
          visibleShopSales={visibleShopSales}
          voidingSaleId={voidingSaleId}
          setVoidingSaleId={setVoidingSaleId}
          voidReasonInput={voidReasonInput}
          setVoidReasonInput={setVoidReasonInput}
          voidBusy={voidBusy}
          onVoidShopSale={onVoidShopSale}
          handleRecordSaleSubmit={handleRecordSaleSubmit}
          handleConfirmVoidSale={handleConfirmVoidSale}
          setReceiptSale={setReceiptSale}
          departmentLabel={departmentLabel}
        />
      )}

      <InventoryMovementFooter
        language={language}
        isEn={isEn}
        showMovementLog={showMovementLog}
        setShowMovementLog={setShowMovementLog}
        scopedMovements={scopedMovements}
        exportingCsvType={exportingCsvType}
        onDownloadCsvReport={onDownloadCsvReport}
      />

      <EditProductModal
        language={language}
        isEn={isEn}
        isOwner={isOwner}
        activeScope={activeScope}
        categories={categories}
        editingProduct={editingProduct}
        setEditingProduct={setEditingProduct}
        editSubcategory={editSubcategory}
        setEditSubcategory={setEditSubcategory}
        editBadge={editBadge}
        setEditBadge={setEditBadge}
        editCompareAtPrice={editCompareAtPrice}
        setEditCompareAtPrice={setEditCompareAtPrice}
        editColorsText={editColorsText}
        setEditColorsText={setEditColorsText}
        editSelectedSizes={editSelectedSizes}
        editCustomSizeInput={editCustomSizeInput}
        setEditCustomSizeInput={setEditCustomSizeInput}
        editVariantQuantities={editVariantQuantities}
        setEditVariantQuantities={setEditVariantQuantities}
        editQuickSizeOptions={editQuickSizeOptions}
        effectiveEditSizes={effectiveEditSizes}
        parsedEditColors={parsedEditColors}
        totalEditQuantity={totalEditQuantity}
        showEditMatrixFold={showEditMatrixFold}
        setShowEditMatrixFold={setShowEditMatrixFold}
        editPattern={editPattern}
        setEditPattern={setEditPattern}
        editStyleTagsText={editStyleTagsText}
        setEditStyleTagsText={setEditStyleTagsText}
        editSizeGuidance={editSizeGuidance}
        setEditSizeGuidance={setEditSizeGuidance}
        editSizeGuidanceAm={editSizeGuidanceAm}
        setEditSizeGuidanceAm={setEditSizeGuidanceAm}
        editCustomizable={editCustomizable}
        setEditCustomizable={setEditCustomizable}
        confirmDeleteInEdit={confirmDeleteInEdit}
        setConfirmDeleteInEdit={setConfirmDeleteInEdit}
        editPhotoInputRef={editPhotoInputRef}
        savingEditProduct={savingEditProduct}
        handleSaveEditedProduct={handleSaveEditedProduct}
        handleEditPhotos={handleEditPhotos}
        handleToggleEditSize={handleToggleEditSize}
        handleAddCustomEditSize={handleAddCustomEditSize}
        handleEditFillAllQuantities={handleEditFillAllQuantities}
        handleDeleteProductInternal={handleDeleteProductInternal}
        handleLoadIntoStudio={handleLoadIntoStudio}
      />

      <InventoryActionModals
        language={language}
        isEn={isEn}
        isOwner={isOwner}
        products={products}
        confirmClearUploadedModal={confirmClearUploadedModal}
        setConfirmClearUploadedModal={setConfirmClearUploadedModal}
        clearingUploaded={clearingUploaded}
        handleClearUploadedInternal={handleClearUploadedInternal}
        previewProduct={previewProduct}
        setPreviewProduct={setPreviewProduct}
        handleStartEditingProduct={handleStartEditingProduct}
        handleDeleteProductInternal={handleDeleteProductInternal}
        handleLoadIntoStudio={handleLoadIntoStudio}
        onApproveProduct={onApproveProduct}
        onToast={onToast}
        receiptSale={receiptSale}
        setReceiptSale={setReceiptSale}
        receiptCopied={receiptCopied}
        handleCopyReceipt={handleCopyReceipt}
        handleShareReceipt={handleShareReceipt}
        authToken={authToken}
      />
    </div>
  );
}
