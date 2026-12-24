import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Package, Store, Upload } from 'lucide-react';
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
import { isCompositeImageLabel } from '../../../shared/belikaDomain';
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
  type StocksLayoutMode,
  type StocksSortBy,
} from "./inventory/inventoryConstants";
import { ProductUploadStudio } from "./inventory/ProductUploadStudio";
import { StocksManagerTab, type BulkEditPatch } from "./inventory/StocksManagerTab";
import { WalkInPosTab } from "./inventory/WalkInPosTab";
import { CsvImportModal } from "./inventory/CsvImportModal";
import { InventoryMovementFooter } from "./inventory/InventoryMovementFooter";
import { EditProductModal } from "./inventory/EditProductModal";
import { InventoryActionModals } from "./inventory/InventoryActionModals";
import { transformUploadedPhoto } from "./inventory/inventoryImageUtils";

export type { InventorySubTab, StocksViewMode, StocksLayoutMode, StocksSortBy };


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
    if (dep === 'Women') return isEn ? 'Women' : 'ሴቶች';
    if (dep === 'Men') return isEn ? 'Men' : 'ወንዶች';
    if (dep === 'Kids') return isEn ? 'Kids' : 'ልጆች';
    return isEn ? 'All' : 'ሁሉም';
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
  const [bannerImageIndex, setBannerImageIndex] = useState<number | null>(null);
  const [cardImageIndex, setCardImageIndex] = useState<number | null>(null);
  const [activePreviewPhotoIdx, setActivePreviewPhotoIdx] = useState(0);

  const [aiNote, setAiNote] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [splittingAiDrafts, setSplittingAiDrafts] = useState(false);
  const [aiSuggestedCategory, setAiSuggestedCategory] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);
  const [savingEditProduct, setSavingEditProduct] = useState(false);
  const [pullingTelegram, setPullingTelegram] = useState(false);
  const [aiResult, setAiResult] = useState<AiGarmentAnalysis | null>(null);
  const [pendingAiSplit, setPendingAiSplit] = useState<{
    result: AiGarmentAnalysis;
    groups: AiProductGroup[];
    snapshotImages: string[];
    snapshotThumbs: string[];
  } | null>(null);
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
      setStudioTargetDepartments([activeScope]);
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
            : 'ፎቶዎቹን ወደ ሰርቨር ማስቀመጥ አልተቻለም፤ እባክዎ እንደገና ይሞክሩ።',
      );
    } catch {
      onToast('error', isEn ? 'Media upload server unreachable. Check your connection and retry.' : 'የፎቶ ሰርቨር አልተገኘም፤ ግንኙነትዎን አረጋግጠው ይሞክሩ።');
    }
    return null;
  };

  const handleUploadPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = Math.max(0, 8 - newImages.length);
    if (remaining === 0) {
      onToast('error', isEn ? 'Maximum 8 photos per item.' : 'ቢበዛ 8 ፎቶ ብቻ ማስገባት ይቻላል።');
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
      setPendingAiSplit(null);
      if (newImages.length === 0) setActivePreviewPhotoIdx(0);
    } catch (err) {
      onToast(
        'error',
        err instanceof Error ? err.message : isEn ? 'Could not read photo.' : 'ፎቶ ማንበብ አልተቻለም።',
      );
    }
  };

  const handleRemoveUploadPhoto = (idx: number) => {
    setPendingAiSplit(null);
    setNewImages((prev) => prev.filter((_, i) => i !== idx));
    setNewThumbnails((prev) => prev.filter((_, i) => i !== idx));
    setNewImageLabels((prev) => prev.filter((_, i) => i !== idx));
    setBannerImageIndex((cur) => {
      if (cur === null) return null;
      if (cur === idx) return null;
      return cur > idx ? cur - 1 : cur;
    });
    setCardImageIndex((cur) => {
      if (cur === null) return null;
      if (cur === idx) return null;
      return cur > idx ? cur - 1 : cur;
    });
    setActivePreviewPhotoIdx((cur) => Math.max(0, Math.min(cur, newImages.length - 2)));
  };

  const handleTransformUploadPhoto = async (
    idx: number,
    mode: 'rotate' | 'crop34' | 'studio',
  ) => {
    const targetSrc = newImages[idx];
    if (!targetSrc) return;
    const out = await transformUploadedPhoto(targetSrc, mode);
    if (!out) {
      onToast(
        'error',
        isEn ? 'Could not process this image right now.' : 'ይህን ፎቶ ማስተካከል አልተቻለም።',
      );
      return;
    }
    setNewImages((prev) => prev.map((img, i) => (i === idx ? out.full : img)));
    setNewThumbnails((prev) => prev.map((th, i) => (i === idx ? out.thumbnail : th)));
    onToast(
      'info',
      isEn
        ? mode === 'rotate'
          ? 'Rotated photo 90°.'
          : mode === 'crop34'
            ? 'Cropped photo to 3:4 studio ratio.'
            : 'Applied Studio Polish.'
        : 'ፎቶው ተስተካክሏል።',
    );
  };

  const resolveCategoryForDept = (
    dept: BranchDepartment,
    rawCategory?: string,
    sourceCats: StoreCategory[] = categories,
  ): string => {
    const deptCats = sourceCats.filter((c) => c.department === dept);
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
    const effectiveCategories =
      Array.isArray(analysis.categories) && analysis.categories.length > 0
        ? analysis.categories
        : categories;
    if (Array.isArray(analysis.categories) && analysis.categories.length > 0) {
      onStaffSetCategories(analysis.categories);
    }

    setAiResult(analysis);
    if (analysis.name) setNewName(analysis.name);
    if (analysis.nameAm) setNewNameAm(analysis.nameAm);
    if (analysis.brand) setNewBrand(analysis.brand);

    // Branch assignment is authoritative. Otherwise use a verified AI value or an operator choice.
    const aiDepartment = normalizeBranchDepartment(analysis.department);
    const targetDept: BranchDepartment | '' = activeScope ?? (newDepartment || aiDepartment);
    setNewDepartment(targetDept);
    if (targetDept) {
      setStudioTargetDepartments([targetDept]);
    }
    const selectedCategory =
      targetDept && newCategory.trim()
        ? resolveCategoryForDept(targetDept, newCategory, effectiveCategories)
        : '';
    const aiCategory =
      targetDept && analysis.category?.trim()
        ? resolveCategoryForDept(targetDept, analysis.category, effectiveCategories)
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
      Array.isArray(analysis.colors)
        ? analysis.colors
            .map((c) => c.name)
            .filter((name) => Boolean(name) && !isCompositeImageLabel(name))
            .join(', ')
        : '',
    );
    const cleanedSizes = Array.isArray(analysis.recommendedSizes)
      ? analysis.recommendedSizes.map((size) => size.trim()).filter((size) => size && size.toLowerCase() !== 'standard')
      : [];
    setAiSuggestedSizes(cleanedSizes);
    const detectedBannerIdx =
      typeof analysis.allInOnePhotoIndex === 'number' &&
      analysis.allInOnePhotoIndex >= 0 &&
      analysis.allInOnePhotoIndex < targetImages.length
        ? analysis.allInOnePhotoIndex
        : null;
    const detectedCardIdx =
      typeof analysis.bestCardPhotoIndex === 'number' &&
      analysis.bestCardPhotoIndex >= 0 &&
      analysis.bestCardPhotoIndex < targetImages.length
        ? analysis.bestCardPhotoIndex
        : detectedBannerIdx !== null && targetImages.length > 1
          ? detectedBannerIdx === 0
            ? 1
            : 0
          : null;
    setBannerImageIndex(detectedBannerIdx);
    setCardImageIndex(detectedCardIdx);
    setNewImageLabels(
      targetImages.map((_, idx) => {
        if (idx === detectedBannerIdx) return '';
        const raw = analysis.perImageColors?.[idx]?.trim() || '';
        return isCompositeImageLabel(raw) ? '' : raw;
      }),
    );
    // IMPORTANT: Price & Quantity remain strictly manual (no default 10)!
  };

  const buildDraftProductFromGroup = async (
    group: AiProductGroup,
    sourceImages: string[],
    sourceThumbs: string[],
    batchSuffix: number,
    sourceCats: StoreCategory[] = categories,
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
    const matchedCategory = group.category?.trim()
      ? resolveCategoryForDept(dept, group.category, sourceCats)
      : '';
    // AI-created drafts must not invent available sizes or colour variants.
    // Staff confirms these facts in the draft before publication.
    const effectiveSizes: string[] = (Array.isArray(selectedSizes) ? selectedSizes.join(",") : String(selectedSizes || "")).split(/[,/]+/).map((s) => s.trim()).filter(Boolean).slice(0, 12);
    const groupBannerIdx =
      typeof group.allInOnePhotoIndex === 'number' &&
      group.allInOnePhotoIndex >= 0 &&
      group.allInOnePhotoIndex < groupImgs.length
        ? group.allInOnePhotoIndex
        : undefined;
    const groupCardIdx =
      typeof group.bestCardPhotoIndex === 'number' &&
      group.bestCardPhotoIndex >= 0 &&
      group.bestCardPhotoIndex < groupImgs.length
        ? group.bestCardPhotoIndex
        : groupBannerIdx !== undefined && groupImgs.length > 1
          ? groupBannerIdx === 0
            ? 1
            : 0
          : undefined;
    const groupLabels = groupImgs.map((_, pos) => {
      if (pos === groupBannerIdx) return '';
      const raw = group.perImageColors?.[pos]?.trim() || '';
      return isCompositeImageLabel(raw) ? '' : raw;
    });
    const swatchColors: ColorSwatch[] = [];
    const seenSwatchNames = new Set<string>();
    for (const c of Array.isArray(group.colors) ? group.colors : []) {
      const cName = c?.name?.trim();
      if (!cName || isCompositeImageLabel(cName) || seenSwatchNames.has(cName.toLowerCase())) continue;
      seenSwatchNames.add(cName.toLowerCase());
      swatchColors.push({
        name: cName,
        nameAm: c.nameAm,
        hex: c.hex || colorSwatchHex(cName),
      });
    }
    for (const labelColor of groupLabels) {
      if (!labelColor || isCompositeImageLabel(labelColor) || seenSwatchNames.has(labelColor.toLowerCase())) continue;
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
      name: group.name || `AI draft ${batchSuffix + 1} — needs review`,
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
      thumbnail: groupThumbs[groupCardIdx ?? 0] || groupThumbs[0] || groupImgs[groupCardIdx ?? 0] || groupImgs[0] || '',
      thumbnails: groupThumbs.filter(Boolean),
      imageLabels: groupLabels,
      ...(groupBannerIdx !== undefined ? { bannerImageIndex: groupBannerIdx } : {}),
      ...(groupCardIdx !== undefined ? { cardImageIndex: groupCardIdx } : {}),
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
          : 'ለGemini AI የምርት ትንተና የኢንተርኔት ግንኙነት ያስፈልጋል።',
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
      75000,
    );

    if (res.ok && res.data && res.data.name) {
      return res.data;
    }

    const reason =
      res.data?.error ||
      res.errorText ||
      (isEn
        ? `Gemini AI detection failed (${res.status}).`
        : `የGemini AI ትንተና አልተሳካም (${res.status})።`);
    throw new Error(reason);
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
      onToast("info", isEn ? "No duplicate photos found." : "ተደጋጋሚ ፎቶዎች አልተገኙም።");
      return;
    }
    setPendingAiSplit(null);
    setNewImages(keepIndices.map((i) => newImages[i]));
    setNewThumbnails(keepIndices.map((i) => newThumbnails[i] || newImages[i]));
    setNewImageLabels(keepIndices.map((i) => newImageLabels[i] || ""));
    setBannerImageIndex((cur) => (cur === null ? null : keepIndices.indexOf(cur) >= 0 ? keepIndices.indexOf(cur) : null));
    setCardImageIndex((cur) => (cur === null ? null : keepIndices.indexOf(cur) >= 0 ? keepIndices.indexOf(cur) : null));
    setActivePreviewPhotoIdx(0);
    onToast("info", isEn ? `Removed ${removedCount} duplicate photo(s).` : `${removedCount} ተደጋጋሚ ፎቶ(ዎች) ተወግደዋል።`);
  };

  const handleAnalyzeWithAi = async () => {
    if (newImages.length === 0) {
      onToast("error", isEn ? "Upload at least 1 product photo first." : "እባክዎ መጀመሪያ ቢያንስ 1 የምርት ፎቶ ይጫኑ።");
      return;
    }
    setAiLoading(true);
    setAutoSplitSummary(null);
    setPendingAiSplit(null);
    try {
      const snapshotImages = [...newImages];
      const snapshotThumbs = [...newThumbnails];
      const result = await analyzeSinglePhotoSet(
        snapshotImages,
        aiNote,
        snapshotImages.length < 2 ? { singleProductMode: true } : {},
      );
      const validGroups = Array.isArray(result.productGroups)
        ? result.productGroups.filter((g) => Array.isArray(g.photoIndices) && g.photoIndices.length > 0)
        : [];

      applyAiAnalysisToForm(result, snapshotImages);
      if (validGroups.length > 1) {
        setPendingAiSplit({
          result,
          groups: validGroups,
          snapshotImages,
          snapshotThumbs,
        });
        onToast(
          "info",
          isEn
            ? `AI detected ${validGroups.length} different products. Choose to keep as 1 product or split into drafts.`
            : `AI ${validGroups.length} የተለያዩ ምርቶችን ለይቷል። በ1 ምርት ያቆዩ ወይም ወደ ረቂቆች ይከፋፍሉ።`,
        );
      } else {
        const createdCount = Array.isArray(result.createdCategories) ? result.createdCategories.length : 0;
        const matchCount = Array.isArray(result.onlineMatches) ? result.onlineMatches.length : 0;
        const extrasEn: string[] = [];
        if (createdCount > 0) extrasEn.push(`${createdCount} new category saved`);
        if (matchCount > 0) extrasEn.push(`${matchCount} online match${matchCount > 1 ? 'es' : ''}`);
        const extrasAm: string[] = [];
        if (createdCount > 0) extrasAm.push(`${createdCount} አዲስ ምድብ ተቀምጧል`);
        if (matchCount > 0) extrasAm.push(`${matchCount} የመስመር ላይ ተመሳሳይ ተገኝቷል`);
        onToast(
          "info",
          isEn
            ? `AI identified "${result.name}" (${result.colors?.length || snapshotImages.length} color(s))${extrasEn.length ? ` · ${extrasEn.join(' · ')}` : ''}.`
            : `AI "${result.nameAm || result.name}" ለይቷል${extrasAm.length ? ` · ${extrasAm.join(' · ')}` : ''}።`,
        );
      }
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : isEn ? "AI recognition failed. Fill product name & price manually." : "የAI ትንተና አልተሳካም።");
    } finally {
      setAiLoading(false);
    }
  };

  const handleKeepAiAsOne = () => {
    setPendingAiSplit(null);
    onToast(
      "info",
      isEn
        ? "Kept all photos together as 1 product."
        : "ሁሉም ፎቶዎች በ1 ምርት ተቆይተዋል።",
    );
  };

  const handleSplitAiIntoDrafts = async () => {
    if (!pendingAiSplit || splittingAiDrafts) return;
    setSplittingAiDrafts(true);
    try {
      const { result, groups, snapshotImages, snapshotThumbs } = pendingAiSplit;
      const [firstGroup, ...otherGroups] = groups;
      const rawFirstImgs = firstGroup.photoIndices.map((idx) => snapshotImages[idx]).filter(Boolean);
      const firstImgs = firstGroup.box2d ? await Promise.all(rawFirstImgs.map((img) => cropDataUrlByBox2d(img, firstGroup.box2d))) : rawFirstImgs;
      const firstThumbs = firstGroup.box2d ? await Promise.all(firstImgs.map((img) => dataUrlToThumbnail(img))) : firstGroup.photoIndices.map((idx, pos) => snapshotThumbs[idx] || firstImgs[pos]);

      const createdDrafts: Product[] = [];
      const splitCats =
        Array.isArray(result.categories) && result.categories.length > 0
          ? result.categories
          : categories;
      for (let gIdx = 0; gIdx < otherGroups.length; gIdx += 1) {
        const draft = await buildDraftProductFromGroup(otherGroups[gIdx], snapshotImages, snapshotThumbs, gIdx + 1, splitCats);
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
                : 'የተከፋፈሉ ረቂቅ ፎቶዎችን ወደ ሰርቨር መጫን አልተቻለም።',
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
      setPendingAiSplit(null);
      setAutoSplitSummary({
        totalProducts: groups.length,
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
          ? `Split into ${groups.length} products: "${firstGroup.name}" loaded here, and ${createdDrafts.length} saved as Drafts.`
          : `ወደ ${groups.length} ምርቶች ተከፋፍሏል: "${firstGroup.nameAm || firstGroup.name}" እዚህ ቀርቧል፤ ${createdDrafts.length} በረቂቅ ተቀምጠዋል።`,
      );
    } catch (err) {
      onToast(
        "error",
        err instanceof Error
          ? err.message
          : isEn
            ? "Could not split products into drafts."
            : "ምርቶችን ወደ ረቂቅ መከፋፈል አልተቻለም።",
      );
    } finally {
      setSplittingAiDrafts(false);
    }
  };

  const resetUploadForm = () => {
    setPendingAiSplit(null);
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
    setBannerImageIndex(null);
    setCardImageIndex(null);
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
      onToast('error', isEn ? 'Enter a product name first.' : 'እባክዎ መጀመሪያ የምርት ስም ያስገቡ።');
      return;
    }
    const selectedDepartment = activeScope ?? newDepartment;
    if (!selectedDepartment) {
      onToast('error', isEn ? 'Select Men, Women, or Kids before saving.' : 'የምርት ክፍል ይምረጡ።');
      return;
    }
    if (!categories.some((category) => category.department === selectedDepartment && category.name === newCategory)) {
      onToast('error', isEn ? 'Select a valid category for this department.' : 'ለዚህ ክፍል ትክክለኛ ምድብ ይምረጡ።');
      return;
    }

    if (publishMode === 'published' && (!Number.isFinite(parsedPrice) || parsedPrice <= 0)) {
      onToast(
        'error',
        isEn ? 'Enter a valid manual Price (ETB) before publishing.' : 'ከማተምዎ በፊት ትክክለኛ ዋጋ (ብር) ያስገቡ።',
      );
      return;
    }

    const finalColors = parsedUploadColors;
    const finalSizes = effectiveUploadSizes;
    if (finalColors.length === 0) {
      onToast('error', isEn ? 'Add and confirm at least one product colour before saving.' : 'ከማስቀመጥዎ በፊት ቢያንስ አንድ ቀለም ያረጋግጡ።');
      return;
    }
    if (finalSizes.length === 0) {
      onToast('error', isEn ? 'Select the actual available sizes, or explicitly choose Free Size.' : 'ትክክለኛዎቹን መጠኖች ይምረጡ ወይም Free Size በግልጽ ይምረጡ።');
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
          : 'ከማተምዎ በፊት ትክክለኛውን ብዛት (ቢያንስ 1) ያስገቡ።',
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
      thumbnail:
        newThumbnails[cardImageIndex ?? 0] ||
        newImages[cardImageIndex ?? 0] ||
        newThumbnails[0] ||
        newImages[0],
      thumbnails: newThumbnails.length > 0 ? [...newThumbnails] : undefined,
      imageLabels: newImageLabels.some(Boolean) ? [...newImageLabels] : undefined,
      ...(bannerImageIndex !== null && bannerImageIndex >= 0 && bannerImageIndex < newImages.length
        ? { bannerImageIndex }
        : {}),
      ...(cardImageIndex !== null && cardImageIndex >= 0 && cardImageIndex < newImages.length
        ? { cardImageIndex }
        : {}),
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
          onToast('error', saveRes.error || (isEn ? 'Could not save product to server.' : 'ምርቱን ወደ ሰርቨር ማስቀመጥ አልተቻለም።'));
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
            onToast('info', isEn ? `Published "${cleanName}" to Belika Shop & Telegram!` : `"${cleanName}" ወደ መደብርና ቴሌግራም ተልኳል!`);
          } else {
            onToast('error', tgData?.error || (isEn ? 'Published to Shop, but Telegram post failed.' : 'ወደ መደብር ወጥቷል ግን ቴሌግራም አልተሳካም።'));
          }
        } catch {
          onToast('error', isEn ? 'Published to Shop, but Telegram post failed.' : 'ወደ መደብር ወጥቷል ግን ቴሌግራም አልተሳካም።');
        }
      } else {
        onToast(
          'info',
          publishMode === 'draft'
            ? isEn
              ? `Saved "${cleanName}" as draft.`
              : `"${cleanName}" እንደ ረቂቅ ተቀምጧል።"`
            : isOwner
              ? isEn
                ? `Published "${cleanName}" to Belika Shop!`
                : `"${cleanName}" ወደ መደብሩ ታትሟል!"`
              : isEn
                ? `Submitted "${cleanName}" for owner approval.`
                : `"${cleanName}" ለባለቤት ማረጋገጫ ተልኳል።"`,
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
  const [stocksLayoutMode, setStocksLayoutMode] = useState<StocksLayoutMode>('grid');
  const [stocksSortBy, setStocksSortBy] = useState<StocksSortBy>('newest');
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [isBulkSaving, setIsBulkSaving] = useState(false);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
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
  const handleBulkDeleteProducts = async (productIds: string[]) => {
    if (!productIds.length || !onDeleteProduct) return;
    for (const pid of productIds) {
      await onDeleteProduct(pid);
    }
    setSelectedProductIds([]);
    onToast('info', isEn ? `Deleted ${productIds.length} items.` : `${productIds.length} እቃዎች ተሰርዘዋል።`);
  };

  const handleBulkEditProducts = async (productIds: string[], patch: BulkEditPatch): Promise<boolean> => {
    if (!productIds.length || !onSaveProductsBatch) return false;
    setIsBulkSaving(true);
    try {
      const idSet = new Set(productIds);
      const toUpdate = products.filter((p) => idSet.has(p.id));
      const updatedProducts = toUpdate.map((prod) => {
        let price = prod.price;
        if (patch.priceMode === 'fixed') {
          const parsed = Number(patch.priceValue);
          if (Number.isFinite(parsed) && parsed > 0) price = Math.round(parsed);
        } else if (patch.priceMode === 'percent') {
          const pct = Number(patch.priceValue);
          if (Number.isFinite(pct) && pct !== 0) {
            price = Math.max(1, Math.round(prod.price * (1 + pct / 100)));
          }
        }
        return {
          ...prod,
          price,
          ...(patch.badge ? { badge: patch.badge } : {}),
          ...(patch.category ? { category: patch.category } : {}),
        };
      });
      const res = await onSaveProductsBatch(updatedProducts);
      if (res.ok) {
        onToast('info', isEn ? `Updated ${updatedProducts.length} items.` : `${updatedProducts.length} እቃዎች ተዘምነዋል።`);
        setSelectedProductIds([]);
        return true;
      }
      onToast('error', res.error || (isEn ? 'Failed to bulk update items.' : 'ጅምላ ማዘመን አልተሳካም።'));
      return false;
    } finally {
      setIsBulkSaving(false);
    }
  };

  const handleCommitCsvBatch = async (batch: Product[]): Promise<boolean> => {
    if (!onSaveProductsBatch) return false;
    const res = await onSaveProductsBatch(batch);
    if (res.ok) {
      onToast('info', isEn ? `Imported ${batch.length} items successfully.` : `${batch.length} እቃዎች በተሳካ ሁኔታ ተጭነዋል።`);
      return true;
    }
    onToast('error', res.error || (isEn ? 'CSV import failed.' : 'የCSV ጭነት አልተሳካም።'));
    return false;
  };

  const handleApproveAndPushProduct = async (p: Product, push: boolean): Promise<{ approved: boolean; pushed: boolean; pushError?: string }> => {
    if (p.price <= 0) {
      handleStartEditingProduct(p);
      onToast('error', isEn ? 'Set a Price (ETB) first.' : 'መጀመሪያ ዋጋ ያስገቡ።');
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
        const d = (await r.json().catch(() => ({}))) as { error?: string; telegramPublishedAt?: string };
        if (!r.ok) {
          return { approved: true, pushed: false, pushError: String(d.error || 'Telegram push failed.') };
        }
        if (d.telegramPublishedAt) {
          onStaffSetProducts((curr) =>
            curr.map((x) => (x.id === p.id ? { ...x, telegramPublishedAt: d.telegramPublishedAt } : x)),
          );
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

  const rejectedCount = useMemo(
    () =>
      products.filter(
        (p) =>
          p.approvalStatus === 'rejected' &&
          (!activeScope || p.department === activeScope),
      ).length,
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
      onToast('error', isEn ? 'Enter a category name.' : 'የምድብ ስም ያስገቡ።');
      return;
    }
    const duplicate = categories.some(
      (c) =>
        c.department === catDepartment &&
        c.name.trim().toLowerCase() === clean.toLowerCase(),
    );
    if (duplicate) {
      onToast('error', isEn ? 'Category already exists in this department.' : 'ይህ ምድብ ቀድሞውኑ አለ።');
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
        : `"${created.nameAm}" ወደ ${departmentLabel(catDepartment)} ተጨምሯል።`,
    );
  };

  const handleAddColorToSize = (productId: string, sizeName: string) => {
    const sizeKey = `${productId}_${sizeName}`;
    const input = addColorInputs[sizeKey] || { color: '', stock: '1' };
    const cleanColor = input.color.trim();
    const qty = Math.max(0, Math.round(Number(input.stock) || 0));
    if (!cleanColor) {
      onToast('error', isEn ? 'Enter a color name.' : 'የቀለም ስም ያስገቡ።');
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
    onToast('info', isEn ? `Added ${cleanColor} (${sizeName}).` : `${cleanColor} ተጨምሯል።`);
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
    onToast('info', isEn ? `Removed ${color} (${size}).` : `${color} (${size}) ተወግዷል።`);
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
      catLower.includes('ጫማ');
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
    setBannerImageIndex(
      typeof product.bannerImageIndex === 'number' ? product.bannerImageIndex : null,
    );
    setCardImageIndex(
      typeof product.cardImageIndex === 'number' ? product.cardImageIndex : null,
    );

    const colorsList =
      product.colorSwatches && product.colorSwatches.length > 0
        ? product.colorSwatches.map((c) => c.name).filter((n) => !isCompositeImageLabel(n))
        : product.imageLabels && product.imageLabels.length > 0
          ? product.imageLabels.filter((n) => Boolean(n) && !isCompositeImageLabel(n))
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
        : `"${product.nameAm || product.name}" ወደ ማዘጋጃ ቅጽ ተወስዷል።`,
    );
  };

  const handleDeleteProductInternal = async (productId: string) => {
    if (isMockupProduct(productId)) {
      onToast(
        'error',
        isEn
          ? 'Demo mock-up products cannot be deleted.'
          : 'የሙከራ ናሙና ምርቶችን መሰረዝ አይቻልም።',
      );
      return;
    }
    if (onDeleteProduct) {
      await onDeleteProduct(productId);
    } else {
      onStaffSetProducts((prev) => prev.filter((p) => p.id !== productId));
      onToast(
        'info',
        isEn ? 'Product removed from stock.' : 'ምርቱ ከክምችት ተሰርዟል።',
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
            : 'የተጫኑ ምርቶች በሙሉ ተሰርዘዋል። የሙከራ ናሙናዎች ተጠብቀዋል።',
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
      onToast('error', isEn ? 'Product name is required.' : 'የምርት ስም ያስፈልጋል።');
      return;
    }
    if (!Number.isFinite(editingProduct.price) || editingProduct.price <= 0) {
      onToast('error', isEn ? 'Enter a valid Price (ETB).' : 'ትክክለኛ ዋጋ ያስገቡ።');
      return;
    }
    if (parsedEditColors.length === 0) {
      onToast('error', isEn ? 'Select at least one confirmed colour.' : 'ቢያንስ አንድ የተረጋገጠ ቀለም ይምረጡ።');
      return;
    }
    if (editSelectedSizes.length === 0) {
      onToast('error', isEn ? 'Select one or more sizes, or explicitly choose Free Size.' : 'መጠን ይምረጡ ወይም ነጻ መጠንን በግልጽ ይምረጡ።');
      return;
    }

    if (!categories.some((category) => category.department === editingProduct.department && category.name === editingProduct.category)) {
      onToast('error', isEn ? 'Select a valid category for this department.' : 'ለዚህ ክፍል ትክክለኛ ምድብ ይምረጡ።');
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
      sizeGuidanceAm: editSizeGuidanceAm.trim() || editingProduct.sizeGuidanceAm || 'መደበኛ የሱቁ ልክ።',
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
          onToast('error', saveRes.error || (isEn ? 'Could not save changes to server.' : 'ለውጦቹን ወደ ሰርቨር ማስቀመጥ አልተቻለም።'));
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
          : `"${updatedProduct.nameAm || updatedProduct.name}" ተዘምኗል።`,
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
      onToast('error', isEn ? 'Could not add photo.' : 'ፎቶ መጨመር አልተቻለም።');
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
        const firstInStock = vars.find((v) => v.stock > 0) ?? vars[0];
        setPosVariantId(firstInStock.id);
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
      onToast('error', isEn ? 'Select a product and variant.' : 'ምርት ይምረጡ።');
      return;
    }
    const qty = Math.max(1, Math.round(Number(posQuantity) || 0));
    if (qty <= 0) return;

    if (selectedPosVariant.stock < qty) {
      onToast(
        'error',
        isEn
          ? `Only ${selectedPosVariant.stock} units remaining in stock.`
          : `በክምችት ውስጥ ${selectedPosVariant.stock} ብቻ ቀርቷል።`,
      );
      return;
    }

    if (!onRecordShopSale) {
      onAdjustStock(selectedPosProduct.id, selectedPosVariant.id, -qty, 'sale');
      onToast('info', isEn ? 'Walk-in sale recorded.' : 'የሱቅ ሽያጭ ተመዝግቧል።');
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
              ? `Recorded POS sale (${qty} × ${selectedPosProduct.name}).`
              : `ሽያጭ ተመዝግቧል።`),
        );
      } else {
        onToast('error', res.message || (isEn ? 'Could not record sale.' : 'ሽያጩ አልተመዘገበም።'));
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
        onToast('info', res.message || (isEn ? 'Sale voided & stock restored.' : 'ሽያጭ ተሰርዟል።'));
      } else {
        onToast('error', res.message || (isEn ? 'Could not void sale.' : 'ሽያጩን መሰረዝ አልተቻለም።'));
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
      onToast('error', isEn ? 'Could not copy receipt text.' : 'ደረሰኙን መቅዳት አልተቻለም።');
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
    <div className="mx-auto w-full min-w-0 max-w-6xl space-y-4 overflow-x-hidden px-3 py-4 pb-6 sm:px-6 sm:py-5">
      {/* Top Section Switcher */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-bold tracking-tight text-charcoal sm:text-xl">
              {isEn ? 'Catalog Studio' : 'የእቃዎች መቆጣጠሪያ'}
            </h1>
            <p className="truncate text-[11px] text-[#71717A]">
              {activeScope
                ? `${departmentLabel(activeScope)} · ${deptCounts.All} ${isEn ? 'items' : 'እቃዎች'}`
                : isEn
                  ? `${deptCounts.All} items across all branches`
                  : `በሁሉም ቅርንጫፎች ${deptCounts.All} እቃዎች`}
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
            <span className="sm:hidden">{isEn ? 'Upload' : 'ጫን'}</span>
            <span className="hidden sm:inline">{isEn ? 'Product Upload' : 'እቃ መጫን'}</span>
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
            <span>{isEn ? 'Drafts' : 'ረቂቅ'}</span>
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
            <span className="sm:hidden">{isEn ? 'Stocks' : 'ክምችት'}</span>
            <span className="hidden sm:inline">
              {isEn ? `Stocks (${deptCounts.All})` : `ክምችት (${deptCounts.All})`}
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
            <span className="hidden sm:inline">{isEn ? 'Walk-In POS' : 'POS ሽያጭ'}</span>
          </button>
        </div>
      </div>

      {/* ============================================================
          SECTION 1: PRODUCT UPLOAD STUDIO
         ============================================================ */}
      {subTab === 'upload' && (
        <ProductUploadStudio
          uploadFormRef={uploadFormRef}
          photoInputRef={photoInputRef}
          language={language}
          isEn={isEn}
          isOwner={isOwner}
          currentUser={currentUser}
          activeScope={activeScope}
          products={products}
          uploadDepartmentCategories={uploadDepartmentCategories}
          activeUploadCategoryObj={activeUploadCategoryObj}
          editingStudioProductId={editingStudioProductId}
          resetUploadForm={resetUploadForm}
          newImages={newImages}
          newThumbnails={newThumbnails}
          newImageLabels={newImageLabels}
          bannerImageIndex={bannerImageIndex}
          setBannerImageIndex={setBannerImageIndex}
          cardImageIndex={cardImageIndex}
          setCardImageIndex={setCardImageIndex}
          activePreviewPhotoIdx={activePreviewPhotoIdx}
          setActivePreviewPhotoIdx={setActivePreviewPhotoIdx}
          aiLoading={aiLoading}
          aiNote={aiNote}
          setAiNote={setAiNote}
          aiResult={aiResult}
          aiSuggestedCategory={aiSuggestedCategory}
          setAiSuggestedCategory={setAiSuggestedCategory}
          aiSuggestedSizes={aiSuggestedSizes}
          pendingAiSplitGroups={
            pendingAiSplit
              ? pendingAiSplit.groups.map((g, idx) => ({
                  name: g.name || `Item ${idx + 1}`,
                  nameAm: g.nameAm || g.name || `እቃ ${idx + 1}`,
                  photoCount: g.photoIndices.length,
                  colors: (g.colors || []).map((c) => c.name).filter(Boolean),
                }))
              : null
          }
          splittingAiDrafts={splittingAiDrafts}
          autoSplitSummary={autoSplitSummary}
          newDepartment={newDepartment}
          setNewDepartment={setNewDepartment}
          studioTargetDepartments={studioTargetDepartments}
          setStudioTargetDepartments={setStudioTargetDepartments}
          newName={newName}
          setNewName={setNewName}
          newNameAm={newNameAm}
          setNewNameAm={setNewNameAm}
          newBrand={newBrand}
          setNewBrand={setNewBrand}
          newCategory={newCategory}
          setNewCategory={setNewCategory}
          newSubcategory={newSubcategory}
          setNewSubcategory={setNewSubcategory}
          newPrice={newPrice}
          setNewPrice={setNewPrice}
          newCompareAtPrice={newCompareAtPrice}
          setNewCompareAtPrice={setNewCompareAtPrice}
          newQuantity={newQuantity}
          setNewQuantity={setNewQuantity}
          newBadge={newBadge}
          setNewBadge={setNewBadge}
          newColorsText={newColorsText}
          setNewColorsText={setNewColorsText}
          parsedUploadColors={parsedUploadColors}
          selectedSizes={selectedSizes}
          setSelectedSizes={setSelectedSizes}
          quickSizeOptions={quickSizeOptions}
          effectiveUploadSizes={effectiveUploadSizes}
          customSizeInput={customSizeInput}
          setCustomSizeInput={setCustomSizeInput}
          variantQuantities={variantQuantities}
          setVariantQuantities={setVariantQuantities}
          usesMatrixInventory={usesMatrixInventory}
          totalUploadQuantity={totalUploadQuantity}
          showSizeMatrixFold={showSizeMatrixFold}
          setShowSizeMatrixFold={setShowSizeMatrixFold}
          focusedMatrixSize={focusedMatrixSize}
          setFocusedMatrixSize={setFocusedMatrixSize}
          showDetailsFold={showDetailsFold}
          setShowDetailsFold={setShowDetailsFold}
          newFabric={newFabric}
          setNewFabric={setNewFabric}
          newPattern={newPattern}
          setNewPattern={setNewPattern}
          newDescription={newDescription}
          setNewDescription={setNewDescription}
          newDescriptionAm={newDescriptionAm}
          setNewDescriptionAm={setNewDescriptionAm}
          newCareInstructions={newCareInstructions}
          setNewCareInstructions={setNewCareInstructions}
          newStyleTags={newStyleTags}
          setNewStyleTags={setNewStyleTags}
          newSizeGuidance={newSizeGuidance}
          newCustomizable={newCustomizable}
          setNewCustomizable={setNewCustomizable}
          savingProduct={savingProduct}
          handleUploadPhotos={handleUploadPhotos}
          handleRemoveUploadPhoto={handleRemoveUploadPhoto}
          handleTransformUploadPhoto={handleTransformUploadPhoto}
          handleRemoveDuplicatePhotos={handleRemoveDuplicatePhotos}
          handleAnalyzeWithAi={handleAnalyzeWithAi}
          handleKeepAiAsOne={handleKeepAiAsOne}
          handleSplitAiIntoDrafts={handleSplitAiIntoDrafts}
          handleToggleUploadSize={handleToggleUploadSize}
          handleAddCustomUploadSize={handleAddCustomUploadSize}
          handleSaveProduct={handleSaveProduct}
          onOpenDraftsInStocks={() => {
            setSubTab('stocks');
            setApprovalFilter('pending_approval');
          }}
          onRestockExistingProduct={(p) => {
            setSubTab('stocks');
            setSearchQuery(p.name);
          }}
          onCreateCategory={onCreateCategory}
          onStaffSetCategories={onStaffSetCategories}
        />
      )}

      {/* ============================================================
          SECTION 2: STOCKS & CATEGORIES MANAGER
         ============================================================ */}
      {subTab === 'stocks' && (
        <StocksManagerTab
          language={language}
          isEn={isEn}
          isOwner={isOwner}
          canManageCategories={canManageCategories}
          activeScope={activeScope}
          authToken={authToken}
          products={products}
          categories={categories}
          branches={branches}
          filteredStockProducts={filteredStockProducts}
          pendingApprovalProducts={pendingApprovalProducts}
          rejectedCount={rejectedCount}
          deptCounts={deptCounts}
          effectiveStockDept={effectiveStockDept}
          stocksViewMode={stocksViewMode}
          setStocksViewMode={setStocksViewMode}
          stocksLayoutMode={stocksLayoutMode}
          setStocksLayoutMode={setStocksLayoutMode}
          stocksSortBy={stocksSortBy}
          setStocksSortBy={setStocksSortBy}
          setDeptFilter={setDeptFilter}
          catViewDept={catViewDept}
          setCatViewDept={setCatViewDept}
          catDepartment={catDepartment}
          setCatDepartment={setCatDepartment}
          catName={catName}
          setCatName={setCatName}
          catNameAm={catNameAm}
          setCatNameAm={setCatNameAm}
          catSubcategories={catSubcategories}
          setCatSubcategories={setCatSubcategories}
          catAccent={catAccent}
          setCatAccent={setCatAccent}
          showAddCategoryForm={showAddCategoryForm}
          setShowAddCategoryForm={setShowAddCategoryForm}
          showEmptyCategories={showEmptyCategories}
          setShowEmptyCategories={setShowEmptyCategories}
          strictDepartmentCategories={strictDepartmentCategories}
          selectedCategoryFilter={selectedCategoryFilter}
          setSelectedCategoryFilter={setSelectedCategoryFilter}
          approvalFilter={approvalFilter}
          setApprovalFilter={setApprovalFilter}
          lowStockOnly={lowStockOnly}
          setLowStockOnly={setLowStockOnly}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          expandedProducts={expandedProducts}
          setExpandedProducts={setExpandedProducts}
          expandedSizes={expandedSizes}
          setExpandedSizes={setExpandedSizes}
          addColorInputs={addColorInputs}
          setAddColorInputs={setAddColorInputs}
          expandedCardMenuId={expandedCardMenuId}
          setExpandedCardMenuId={setExpandedCardMenuId}
          deletingProductId={deletingProductId}
          setDeletingProductId={setDeletingProductId}
          rejectingProductId={rejectingProductId}
          setRejectingProductId={setRejectingProductId}
          rejectNotes={rejectNotes}
          setRejectNotes={setRejectNotes}
          approvingProductId={approvingProductId}
          setApprovingProductId={setApprovingProductId}
          selectedProductIds={selectedProductIds}
          setSelectedProductIds={setSelectedProductIds}
          isBulkApproving={isBulkApproving}
          isBulkSaving={isBulkSaving}
          pullingTelegram={pullingTelegram}
          setPullingTelegram={setPullingTelegram}
          togglingHideDemo={togglingHideDemo}
          setTogglingHideDemo={setTogglingHideDemo}
          setConfirmClearUploadedModal={setConfirmClearUploadedModal}
          onOpenCsvModal={() => setShowCsvModal(true)}
          setPreviewProduct={setPreviewProduct}
          departmentLabel={departmentLabel}
          handleAddCategory={handleAddCategory}
          handleStartEditingProduct={handleStartEditingProduct}
          handleDeleteProductInternal={handleDeleteProductInternal}
          handleBulkDeleteProducts={handleBulkDeleteProducts}
          handleBulkEditProducts={handleBulkEditProducts}
          handleBulkApproveDrafts={handleBulkApproveDrafts}
          handleApproveAndPushProduct={handleApproveAndPushProduct}
          handleLoadIntoStudio={handleLoadIntoStudio}
          handleAddColorToSize={handleAddColorToSize}
          handleRemoveVariant={handleRemoveVariant}
          onRefreshCatalog={onRefreshCatalog}
          onToggleHideDemoProducts={onToggleHideDemoProducts}
          onApproveProduct={onApproveProduct}
          onAdjustStock={onAdjustStock}
          onCreateCategory={onCreateCategory}
          onDeleteCategory={onDeleteCategory}
          onStaffSetCategories={onStaffSetCategories}
          onStaffSetProducts={onStaffSetProducts}
          onNavigateUpload={(prefillDept, prefillCategory) => {
            if (prefillDept) setNewDepartment(prefillDept);
            if (prefillCategory) setNewCategory(prefillCategory);
            setSubTab('upload');
          }}
          onToast={onToast}
        />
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

      <CsvImportModal
        open={showCsvModal}
        onClose={() => setShowCsvModal(false)}
        language={language}
        isEn={isEn}
        isOwner={isOwner}
        activeScope={activeScope}
        submittedBy={currentUser.name || currentUser.email || 'Admin'}
        products={products}
        categories={categories}
        exportingCsvType={exportingCsvType ?? null}
        onDownloadCsvReport={onDownloadCsvReport ?? (async () => {})}
        onCommitBatch={handleCommitCsvBatch}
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
