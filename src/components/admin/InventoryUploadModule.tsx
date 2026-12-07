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
  safeReadJsonResponse,
} from '../../utils/imageHelper';
import { triggerSheetPrint } from '../../utils/adminPrintAndSound';
import { PaymentLogoBadge } from '../PaymentLogoBadge';
import { AdminProductPreviewModal } from './AdminProductPreviewModal';

export type InventorySubTab = 'upload' | 'stocks' | 'pos';
export type StocksViewMode = 'department' | 'category';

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

const BADGE_OPTIONS: Array<NonNullable<Product['badge']>> = [
  'New',
  'Trending',
  'Flash Drop',
  'Handmade',
  'Staple',
];

const FREE_SIZE_LABEL = 'Free size';
const APPAREL_SIZE_CHIPS = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const SHOE_SIZE_CHIPS = ['38', '39', '40', '41', '42', '43'];
const KIDS_SIZE_CHIPS = ['4Y', '6Y', '8Y', '10Y', '12Y'];
const KIDS_SHOE_SIZE_CHIPS = ['28', '30', '32', '34', '35'];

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
  const defaultDept: BranchDepartment = activeScope ?? 'Women';
  const [newDepartment, setNewDepartment] = useState<BranchDepartment>(defaultDept);
  const [newName, setNewName] = useState('');
  const [newNameAm, setNewNameAm] = useState('');
  const [newBrand, setNewBrand] = useState('');
  const [newCategory, setNewCategory] = useState(() => {
    const first = categories.find((c) => c.department === defaultDept);
    return first?.name || 'Dresses & Kemis';
  });
  const [newSubcategory, setNewSubcategory] = useState('');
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
  const [aiBatchLoading, setAiBatchLoading] = useState(false);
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
  const [showDetailsFold, setShowDetailsFold] = useState(false);

  const parsedUploadColors = useMemo(() => {
    const list = newColorsText
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    return list.length > 0 ? Array.from(new Set(list)) : ['Standard'];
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

  const effectiveUploadSizes = useMemo(
    () => (selectedSizes.length > 0 ? selectedSizes : [FREE_SIZE_LABEL]),
    [selectedSizes],
  );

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
      uploadDepartmentCategories.find((c) => matchesCategoryFilter(c.name, newCategory)) ??
      uploadDepartmentCategories[0],
    [uploadDepartmentCategories, newCategory],
  );

  useEffect(() => {
    if (
      uploadDepartmentCategories.length > 0 &&
      !uploadDepartmentCategories.some((c) => c.name === newCategory)
    ) {
      setNewCategory(uploadDepartmentCategories[0].name);
    }
  }, [uploadDepartmentCategories, newCategory]);

  const uploadCompressedPairsToServer = async (
    pairs: CompressedPhotoPair[],
  ): Promise<Array<{ full: string; thumbnail: string }>> => {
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
      }>(res);
      if (parsed.ok && parsed.data?.items && parsed.data.items.length === pairs.length) {
        return parsed.data.items.map((item, idx) => ({
          full: item.fullUrl || pairs[idx].full,
          thumbnail: item.thumbnailUrl || item.fullUrl || pairs[idx].thumbnail,
        }));
      }
    } catch {
      // Fallback to compressed data URLs if network/server storage is temporarily unreachable
    }
    return pairs.map((p) => ({ full: p.full, thumbnail: p.thumbnail }));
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
      const stored = await uploadCompressedPairsToServer(pairs);
      setNewImages((prev) => [...prev, ...stored.map((p) => p.full)]);
      setNewThumbnails((prev) => [...prev, ...stored.map((p) => p.thumbnail)]);
      setNewImageLabels((prev) => [...prev, ...stored.map(() => '')]);
      if (newImages.length === 0) setActivePreviewPhotoIdx(0);
    } catch (err) {
      onToast(
        'error',
        err instanceof Error ? err.message : isEn ? 'Could not read photo.' : 'ፎቶ ማንበብ አልተቻለም።',
      );
    }
  };

  const handleRemoveUploadPhoto = (idx: number) => {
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
    return deptCats[0]?.name || cleaned || newCategory;
  };

  const applyAiAnalysisToForm = (
    analysis: AiGarmentAnalysis,
    targetImages: string[] = newImages,
  ) => {
    setAiResult(analysis);
    if (analysis.name) setNewName(analysis.name);
    if (analysis.nameAm) setNewNameAm(analysis.nameAm);
    if (analysis.brand) setNewBrand(analysis.brand);

    // Respect branch lock if merchant is scoped to Men / Women / Kids
    const targetDept: BranchDepartment =
      activeScope ??
      (analysis.department === 'Men' ||
      analysis.department === 'Women' ||
      analysis.department === 'Kids'
        ? analysis.department
        : newDepartment);
    setNewDepartment(targetDept);
    setNewCategory(resolveCategoryForDept(targetDept, analysis.category));

    if (analysis.subcategory) setNewSubcategory(analysis.subcategory);
    if (analysis.fabric) setNewFabric(analysis.fabric);
    if (analysis.pattern) setNewPattern(analysis.pattern);
    if (analysis.description) setNewDescription(analysis.description);
    if (analysis.sizeGuidance) setNewSizeGuidance(analysis.sizeGuidance);
    if (analysis.sizeGuidanceAm) setNewSizeGuidanceAm(analysis.sizeGuidanceAm);
    if (typeof analysis.customizable === 'boolean') setNewCustomizable(analysis.customizable);
    if (Array.isArray(analysis.styleTags) && analysis.styleTags.length > 0) {
      setNewStyleTags(analysis.styleTags.join(', '));
    }
    if (Array.isArray(analysis.colors) && analysis.colors.length > 0) {
      setNewColorsText(analysis.colors.map((c) => c.name).join(', '));
    }
    if (Array.isArray(analysis.recommendedSizes) && analysis.recommendedSizes.length > 0) {
      const cleanedSizes = analysis.recommendedSizes
        .map((s) => s.trim())
        .filter((s) => s && s.toLowerCase() !== 'standard');
      setAiSuggestedSizes(cleanedSizes);
    }
    if (Array.isArray(analysis.perImageColors) && analysis.perImageColors.length > 0) {
      setNewImageLabels(
        targetImages.map(
          (_, idx) => analysis.perImageColors?.[idx] || analysis.colors?.[0]?.name || '',
        ),
      );
    }
    // IMPORTANT: Price & Quantity remain strictly manual (no default 10)!
  };

  const buildDraftProductFromGroup = async (
    group: AiProductGroup,
    sourceImages: string[],
    sourceThumbs: string[],
    batchSuffix: number,
  ): Promise<Product> => {
    const groupImgs = group.photoIndices.map((idx) => sourceImages[idx]).filter(Boolean);
    const groupThumbs = await Promise.all(
      group.photoIndices.map(async (idx, pos) => {
        if (sourceThumbs[idx]) return sourceThumbs[idx];
        const img = groupImgs[pos];
        return img ? await dataUrlToThumbnail(img) : '';
      }),
    );
    const dept: BranchDepartment =
      activeScope ??
      (group.department === 'Men' || group.department === 'Women' || group.department === 'Kids'
        ? group.department
        : newDepartment);
    const matchedCategory = resolveCategoryForDept(dept, group.category);
    const effectiveSizes = [FREE_SIZE_LABEL];
    const groupLabels = groupImgs.map(
      (_, pos) => group.perImageColors?.[pos] || group.colors?.[0]?.name || 'Standard',
    );
    const swatchNames =
      Array.isArray(group.colors) && group.colors.length > 0
        ? Array.from(new Set(group.colors.map((c) => c.name).filter(Boolean)))
        : Array.from(new Set(groupLabels.filter(Boolean)));
    const finalColorNames = swatchNames.length > 0 ? swatchNames : ['Standard'];
    const prodId = `prod-${Date.now()}-${batchSuffix}`;

    return {
      id: prodId,
      department: dept,
      category: matchedCategory,
      subcategory: group.subcategory || undefined,
      name: group.name || `Draft Item ${batchSuffix + 1}`,
      nameAm: group.nameAm || group.name || `አዲስ እቃ ${batchSuffix + 1}`,
      brand: group.brand || 'Belika Select',
      price: 0,
      badge: 'New',
      sizes: effectiveSizes.join(', '),
      sizeGuidance: group.sizeGuidance || 'Standard boutique fit.',
      sizeGuidanceAm: group.sizeGuidanceAm || 'መደበኛ የሱቁ ልክ።',
      fabric: group.fabric || undefined,
      pattern: group.pattern || undefined,
      styleTags: group.styleTags || [],
      colorSwatches: group.colors,
      customizable: Boolean(group.customizable),
      tint: group.colors?.[0]?.hex || '#F5A25A',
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
  ): Promise<AiGarmentAnalysis> => {
    if (isOffline) {
      throw new Error(
        isEn
          ? 'Internet connection required for Gemini AI product detection.'
          : 'ለGemini AI የምርት ትንተና የኢንተርኔት ግንኙነት ያስፈልጋል።',
      );
    }

    const downscaled = await Promise.all(
      imgsToAnalyze.slice(0, 8).map((img) => downscaleDataUrlForAi(img, 512, 0.7)),
    );
    const deptCategories = categories
      .filter((c) => !activeScope || c.department === activeScope)
      .map((c) => c.name);

    const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;

    const res = await fetchAiJsonWithRetry<AiGarmentAnalysis & { error?: string }>(
      '/api/ai/analyze-garment',
      {
        images: downscaled,
        note: noteText,
        existingCategories: deptCategories,
      },
      1,
      headers,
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

  const handleAnalyzeWithAi = async () => {
    if (newImages.length === 0) {
      onToast(
        'error',
        isEn ? 'Upload at least 1 product photo first.' : 'እባክዎ መጀመሪያ ቢያንስ 1 የምርት ፎቶ ይጫኑ።',
      );
      return;
    }
    setAiLoading(true);
    setAutoSplitSummary(null);
    try {
      const snapshotImages = [...newImages];
      const snapshotThumbs = [...newThumbnails];
      const result = await analyzeSinglePhotoSet(snapshotImages, aiNote);
      const validGroups = Array.isArray(result.productGroups)
        ? result.productGroups.filter((g) => Array.isArray(g.photoIndices) && g.photoIndices.length > 0)
        : [];

      if (validGroups.length > 1) {
        const [firstGroup, ...otherGroups] = validGroups;
        const firstImgs = firstGroup.photoIndices.map((idx) => snapshotImages[idx]).filter(Boolean);
        const firstThumbs = firstGroup.photoIndices.map(
          (idx, pos) => snapshotThumbs[idx] || firstImgs[pos],
        );

        const createdDrafts: Product[] = [];
        for (let gIdx = 0; gIdx < otherGroups.length; gIdx += 1) {
          const draft = await buildDraftProductFromGroup(
            otherGroups[gIdx],
            snapshotImages,
            snapshotThumbs,
            gIdx + 1,
          );
          if ((draft.images?.length ?? 0) > 0) {
            createdDrafts.push(draft);
          }
        }

        if (createdDrafts.length > 0) {
          onStaffSetProducts((prev) => [...createdDrafts, ...prev]);
        }

        setNewImages(firstImgs);
        setNewThumbnails(firstThumbs);
        setActivePreviewPhotoIdx(0);
        applyAiAnalysisToForm(
          {
            ...firstGroup,
            suggestedPriceEtb: result.suggestedPriceEtb,
            aiSource: result.aiSource,
          },
          firstImgs,
        );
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
          'info',
          isEn
            ? `Grouped ${snapshotImages.length} photos into ${validGroups.length} products: "${firstGroup.name}" loaded here, and ${createdDrafts.length} other item(s) saved as Drafts in Stocks.`
            : `${snapshotImages.length} ፎቶዎች ወደ ${validGroups.length} ምርቶች ተከፋፍለዋል፦ "${firstGroup.nameAm || firstGroup.name}" እዚህ ቀርቧል፤ ${createdDrafts.length} ሌሎች በክምችት ረቂቅ ተቀምጠዋል።`,
        );
      } else {
        applyAiAnalysisToForm(result, snapshotImages);
        onToast(
          'info',
          isEn
            ? `AI identified "${result.name}" (${snapshotImages.length} photo colors). Enter your ETB price manually to publish.`
            : `AI "${result.nameAm || result.name}" (${snapshotImages.length} ፎቶ ከለሮች) ለይቷል። ለማተም ዋጋውን በብር ያስገቡ።`,
        );
      }
    } catch (err) {
      onToast(
        'error',
        err instanceof Error
          ? err.message
          : isEn
            ? 'AI recognition failed. Fill product name & price manually.'
            : 'የAI ትንተና አልተሳካም።',
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleBatchAiCreateDrafts = async () => {
    if (newImages.length < 2) return;
    setAiBatchLoading(true);
    setAutoSplitSummary(null);
    try {
      const snapshotImages = [...newImages];
      const snapshotThumbs = [...newThumbnails];
      const res = await analyzeSinglePhotoSet(snapshotImages, aiNote);
      const validGroups = Array.isArray(res.productGroups)
        ? res.productGroups.filter((g) => Array.isArray(g.photoIndices) && g.photoIndices.length > 0)
        : [];

      const createdDrafts: Product[] = [];
      if (validGroups.length > 1) {
        for (let gIdx = 0; gIdx < validGroups.length; gIdx += 1) {
          const draft = await buildDraftProductFromGroup(
            validGroups[gIdx],
            snapshotImages,
            snapshotThumbs,
            gIdx,
          );
          if ((draft.images?.length ?? 0) > 0) {
            createdDrafts.push(draft);
          }
        }
      } else {
        for (let i = 0; i < snapshotImages.length; i += 1) {
          const imgColor = res.perImageColors?.[i] || res.colors?.[i]?.name || res.colors?.[0]?.name || 'Standard';
          const matchedSwatch = res.colors?.find(
            (c) => c.name.toLowerCase() === imgColor.toLowerCase(),
          );
          const singleGroup: AiProductGroup = {
            photoIndices: [i],
            name: res.name,
            nameAm: res.nameAm,
            brand: res.brand,
            department: res.department,
            category: res.category,
            subcategory: res.subcategory,
            colors: matchedSwatch ? [matchedSwatch] : [{ name: imgColor, nameAm: imgColor, hex: res.colors?.[0]?.hex || '#8C857B' }],
            perImageColors: [imgColor],
            pattern: res.pattern,
            fabric: res.fabric,
            recommendedSizes: res.recommendedSizes,
            sizeGuidance: res.sizeGuidance,
            sizeGuidanceAm: res.sizeGuidanceAm,
            styleTags: res.styleTags,
            customizable: res.customizable,
            description: res.description,
          };
          const draft = await buildDraftProductFromGroup(
            singleGroup,
            snapshotImages,
            snapshotThumbs,
            i,
          );
          createdDrafts.push(draft);
        }
      }

      if (createdDrafts.length > 0) {
        onStaffSetProducts((prev) => [...createdDrafts, ...prev]);
      }
      resetUploadForm();
      setSubTab('stocks');
      onToast(
        'info',
        isEn
          ? `Created ${createdDrafts.length} grouped draft product(s) from ${snapshotImages.length} photos. Set real ETB price & stock in Stocks before publishing.`
          : `ከ${snapshotImages.length} ፎቶዎች ${createdDrafts.length} ረቂቅ ምርት(ቶች) ተፈጥረዋል። ከማተምዎ በፊት በክምችት ውስጥ ዋጋ እና ብዛት ያስገቡ።`,
      );
    } catch (err) {
      onToast(
        'error',
        err instanceof Error
          ? err.message
          : isEn
            ? 'Batch draft creation stopped early.'
            : 'ባች ረቂቅ መፍጠር አልተሳካም።',
      );
    } finally {
      setAiBatchLoading(false);
    }
  };

  const resetUploadForm = () => {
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
    setAutoSplitSummary(null);
  };

  const handleToggleUploadSize = (sz: string) => {
    if (sz === FREE_SIZE_LABEL) {
      setSelectedSizes([]);
      return;
    }
    setSelectedSizes((prev) => {
      const exists = prev.includes(sz);
      const next = exists ? prev.filter((item) => item !== sz) : [...prev, sz];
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
      setSelectedSizes([]);
      setCustomSizeInput('');
      return;
    }
    setSelectedSizes((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setShowSizeMatrixFold(true);
    setCustomSizeInput('');
  };

  const handleSaveProduct = (publishMode: 'draft' | 'published') => {
    const cleanName = newName.trim();
    const parsedPrice = Number(newPrice);
    if (!cleanName) {
      onToast('error', isEn ? 'Enter a product name first.' : 'እባክዎ መጀመሪያ የምርት ስም ያስገቡ።');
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

    const generatedVariants: ProductVariant[] = [];
    const prodId = `prod-${Date.now()}`;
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
      department: activeScope ?? newDepartment,
      category: newCategory || 'Dresses & Kemis',
      subcategory: newSubcategory.trim() || undefined,
      name: cleanName,
      nameAm: newNameAm.trim() || cleanName,
      brand: newBrand.trim() || 'Belika Select',
      price: safePrice,
      compareAtPrice,
      badge: newBadge,
      sizes: finalSizes.join(', '),
      sizeGuidance:
        newSizeGuidance.trim() ||
        (isEn ? 'Standard boutique fit. Confirm sizing with staff.' : 'መደበኛ የሱቁ ልክ።'),
      sizeGuidanceAm: newSizeGuidanceAm.trim() || 'መደበኛ የሱቁ ልክ።',
      fabric: newFabric.trim() || undefined,
      pattern: newPattern.trim() || undefined,
      careInstructions: newDescription.trim() || undefined,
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

    onStaffSetProducts((prev) => [newProduct, ...prev]);
    resetUploadForm();
    onToast(
      'info',
      publishMode === 'draft'
        ? isEn
          ? `Saved "${cleanName}" as draft.`
          : `"${cleanName}" እንደ ረቂቅ ተቀምጧል።`
        : isOwner
          ? isEn
            ? `Published "${cleanName}" to Belika Shop!`
            : `"${cleanName}" ወደ መደብሩ ታትሟል!`
          : isEn
            ? `Submitted "${cleanName}" for owner approval.`
            : `"${cleanName}" ለባለቤት ማረጋገጫ ተልኳል።`,
    );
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
  const [approvingProductId, setApprovingProductId] = useState<string | null>(null);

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
          (p.approvalStatus ?? 'approved') === 'pending_approval' &&
          (!activeScope || p.department === activeScope),
      ),
    [products, activeScope],
  );

  const deptCounts = useMemo(() => {
    const base = { All: 0, Women: 0, Men: 0, Kids: 0 };
    for (const p of products) {
      if (activeScope && p.department !== activeScope) continue;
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

      const approval = p.approvalStatus ?? 'approved';
      if (approvalFilter === 'pending_approval' && approval !== 'pending_approval') return false;
      if (approvalFilter === 'rejected' && approval !== 'rejected') return false;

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
      return isKids ? KIDS_SHOE_SIZE_CHIPS : SHOE_SIZE_CHIPS;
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
    return list.length > 0 ? Array.from(new Set(list)) : ['Standard'];
  }, [editColorsText]);

  const effectiveEditSizes = useMemo(() => {
    return editSelectedSizes.length > 0 ? editSelectedSizes : [FREE_SIZE_LABEL];
  }, [editSelectedSizes]);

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
              .filter(
                (s) =>
                  s.toLowerCase() !== 'free size' &&
                  s.toLowerCase() !== 'unspecified' &&
                  s.trim().length > 0,
              ),
          ),
        ]
      : [];
    if (sizesFromVariants.length > 0) {
      setEditSelectedSizes(sizesFromVariants);
      setShowEditMatrixFold(true);
    } else if (product.sizes && product.sizes !== 'Free size') {
      const parsed = product.sizes
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s && s.toLowerCase() !== 'free size');
      setEditSelectedSizes(parsed);
      setShowEditMatrixFold(parsed.length > 0);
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
      setEditSelectedSizes([]);
      return;
    }
    setEditSelectedSizes((prev) => {
      const active = prev.includes(sz);
      const next = active ? prev.filter((s) => s !== sz) : [...prev, sz];
      return next;
    });
  };

  const handleAddCustomEditSize = () => {
    const trimmed = editCustomSizeInput.trim().toUpperCase();
    if (!trimmed) return;
    if (trimmed.toLowerCase() === 'free size') {
      setEditSelectedSizes([]);
      setEditCustomSizeInput('');
      return;
    }
    if (!editSelectedSizes.includes(trimmed)) {
      setEditSelectedSizes((prev) => [...prev, trimmed]);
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
    setNewDescription(product.sizeGuidance || '');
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
              .filter(
                (s) =>
                  s.toLowerCase() !== 'free size' &&
                  s.toLowerCase() !== 'unspecified' &&
                  s.trim().length > 0,
              ),
          ),
        ]
      : [];
    if (sizesFromVariants.length > 0) {
      setSelectedSizes(sizesFromVariants);
      setShowSizeMatrixFold(true);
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

  const handleSaveEditedProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    if (!editingProduct.name.trim()) {
      onToast('error', isEn ? 'Product name is required.' : 'የምርት ስም ያስፈልጋል።');
      return;
    }
    if (!Number.isFinite(editingProduct.price) || editingProduct.price <= 0) {
      onToast('error', isEn ? 'Enter a valid Price (ETB).' : 'ትክክለኛ ዋጋ ያስገቡ።');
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

    const updatedProduct: Product = {
      ...editingProduct,
      compareAtPrice: validCompareAt,
      badge: (editBadge as Product['badge']) || undefined,
      subcategory: editSubcategory.trim() || undefined,
      pattern: editPattern.trim() || undefined,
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

    onStaffSetProducts((prev) =>
      prev.map((item) => (item.id === updatedProduct.id ? updatedProduct : item)),
    );
    setEditingProduct(null);
    onToast(
      'info',
      isEn
        ? `Updated "${updatedProduct.name}".`
        : `"${updatedProduct.nameAm || updatedProduct.name}" ተዘምኗል።`,
    );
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

  const formatReceiptText = (sale: ShopSale) => {
    return [
      'BELIKA SHOP · ADDIS ABABA',
      '--------------------------------',
      `Receipt: ${sale.id}`,
      `Date: ${new Date(sale.createdAt).toLocaleString()}`,
      `Department: ${sale.department}`,
      `Item: ${sale.productName}`,
      `Variant: ${sale.color} (${sale.size})`,
      `Qty: ${sale.quantity} × ETB ${sale.unitPrice.toLocaleString('en-US')}`,
      `TOTAL: ETB ${sale.totalAmount.toLocaleString('en-US')}`,
      `Payment: ${formatPaymentMethodLabel(sale.paymentMethod, language)}`,
      `Cashier: ${sale.staffName}`,
      sale.customerNote ? `Note: ${sale.customerNote}` : '',
      '--------------------------------',
      'Thank you for shopping at Belika!',
    ]
      .filter(Boolean)
      .join('\n');
  };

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
    <div className="space-y-4 overflow-x-hidden">
      {/* Top 3-Section Switcher (Clean & zero-truncation on 360px) */}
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

        {/* 3 Main Tabs */}
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-white p-1">
          <button
            type="button"
            onClick={() => setSubTab('upload')}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition-colors ${
              subTab === 'upload'
                ? 'bg-charcoal text-white'
                : 'text-[#52525B] hover:bg-background hover:text-charcoal'
            }`}
          >
            <Upload className={`h-3.5 w-3.5 shrink-0 ${subTab === 'upload' ? 'text-accent' : ''}`} />
            <span className="sm:hidden">{isEn ? '1. Upload' : '1. ጫን'}</span>
            <span className="hidden sm:inline">{isEn ? '1. Product Upload' : '1. እቃ መጫን'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('stocks')}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition-colors ${
              subTab === 'stocks'
                ? 'bg-charcoal text-white'
                : 'text-[#52525B] hover:bg-background hover:text-charcoal'
            }`}
          >
            <Package className={`h-3.5 w-3.5 shrink-0 ${subTab === 'stocks' ? 'text-accent' : ''}`} />
            <span className="sm:hidden">{isEn ? '2. Stocks' : '2. ክምችት'}</span>
            <span className="hidden sm:inline">
              {isEn ? `2. Stocks (${deptCounts.All})` : `2. ክምችት (${deptCounts.All})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('pos')}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition-colors ${
              subTab === 'pos'
                ? 'bg-charcoal text-white'
                : 'text-[#52525B] hover:bg-background hover:text-charcoal'
            }`}
          >
            <Store className={`h-3.5 w-3.5 shrink-0 ${subTab === 'pos' ? 'text-accent' : ''}`} />
            <span className="sm:hidden">{isEn ? '3. POS' : '3. POS'}</span>
            <span className="hidden sm:inline">{isEn ? '3. Walk-In POS' : '3. POS ሽያጭ'}</span>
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
                {isEn ? 'Step 1 · Photos & AI' : 'ደረጃ 1 · ፎቶ እና AI'}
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
                    {isEn ? 'Tap to add product photos' : 'የምርት ፎቶዎችን ለመጨመር ይንኩ'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#71717A]">
                    {isEn
                      ? 'Up to 8 photos · AI fills name, category & colors'
                      : 'እስከ 8 ፎቶ · AI ስም፣ ምድብ እና ቀለም ይሞላል'}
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
                    {isEn ? '+ Photo' : '+ ፎቶ'}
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

            {/* Clean Gemini 4 Flash Detection + Hint */}
            <div className="space-y-2.5 border-t border-border pt-3">
              <input
                value={aiNote}
                onChange={(e) => setAiNote(e.target.value)}
                placeholder={
                  isEn
                    ? 'Optional AI hint (e.g. Women Kemis)…'
                    : 'የAI ፍንጭ (አማራጭ፣ ለምሳሌ ቀሚስ)…'
                }
                className="min-h-[42px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={aiLoading || aiBatchLoading || newImages.length === 0}
                  onClick={() => void handleAnalyzeWithAi()}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-charcoal px-4 text-xs font-bold text-white transition-colors hover:bg-accent-strong disabled:opacity-50"
                >
                  {aiLoading ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4 text-accent" />
                  )}
                  <span>
                    {aiLoading
                      ? isEn
                        ? 'Analyzing Garment…'
                        : 'AI በመተንተን ላይ…'
                      : t.analyzeWithAi}
                  </span>
                </button>

                {newImages.length > 1 && (
                  <button
                    type="button"
                    disabled={aiLoading || aiBatchLoading}
                    onClick={() => void handleBatchAiCreateDrafts()}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-background px-3.5 text-xs font-bold text-charcoal hover:border-accent-strong disabled:opacity-50"
                  >
                    <Layers className="h-3.5 w-3.5 text-accent-strong" />
                    <span>
                      {aiBatchLoading
                        ? isEn
                          ? 'Splitting…'
                          : 'በመከፋፈል ላይ…'
                        : isEn
                          ? `Split ${newImages.length} Drafts`
                          : `${newImages.length} ረቂቅ`}
                    </span>
                  </button>
                )}
              </div>

              {aiResult && (
                <div className="space-y-2 rounded-xl border border-border bg-background px-3 py-2 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-charcoal">
                      {aiResult.aiSource?.label || 'Gemini 4 Flash'}
                    </span>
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
                          ? `Split into ${autoSplitSummary.totalProducts} products (${autoSplitSummary.currentPhotoCount} photo(s) kept here · ${autoSplitSummary.drafts.length} saved to Drafts):`
                          : `ወደ ${autoSplitSummary.totalProducts} ምርቶች ተከፋፍሏል (${autoSplitSummary.currentPhotoCount} ፎቶ እዚህ ቀርቧል · ${autoSplitSummary.drafts.length} በረቂቅ ተቀምጠዋል)፦`}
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
                        {isEn ? 'Open Drafts in Stocks' : 'ረቂቆችን በክምችት ክፈት'}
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
                {isEn ? 'Step 2 · Details, Price & Quantity' : 'ደረጃ 2 · ዝርዝር፣ ዋጋ እና ብዛት'}
              </h2>
              <p className="text-[11px] text-[#71717A]">
                {isEn
                  ? 'Enter real ETB price & quantity. Unselected sizes default to Free size.'
                  : 'ትክክለኛ ዋጋ (ብር) እና ብዛት ያስገቡ። መጠን ካልተመረጠ ነጻ መጠን (Free size) ይሆናል።'}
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
                    placeholder={isEn ? 'e.g. Modern Habesha Kemis' : 'ለምሳሌ Modern Habesha Kemis'}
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
                    placeholder="ለምሳሌ ዘመናዊ ሀበሻ ቀሚስ"
                    className="min-h-[42px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-charcoal">
                    {t.department}
                  </label>
                  <select
                    value={activeScope ?? newDepartment}
                    disabled={Boolean(activeScope)}
                    onChange={(e) => {
                      setNewDepartment(e.target.value as BranchDepartment);
                      setNewSubcategory('');
                    }}
                    className="min-h-[42px] w-full rounded-xl border border-border bg-background px-2.5 text-xs font-semibold text-charcoal disabled:opacity-60 focus:border-accent-strong focus:bg-white focus:outline-none"
                  >
                    <option value="Women">{t.women}</option>
                    <option value="Men">{t.men}</option>
                    <option value="Kids">{t.kids}</option>
                  </select>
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
                    {uploadDepartmentCategories.map((cat) => (
                      <option key={cat.id} value={cat.name}>
                        {isEn ? cat.name : cat.nameAm}
                      </option>
                    ))}
                  </select>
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
                      {isEn ? '— Select subcategory (optional) —' : '— ንዑስ ምድብ ይምረጡ (አማራጭ) —'}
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
                    <span className="truncate">{isEn ? 'Quantity *' : 'ብዛት *'}</span>
                    <span className="shrink-0 text-[10px] font-medium text-[#71717A]">
                      {selectedSizes.length === 0
                        ? FREE_SIZE_LABEL
                        : `${selectedSizes.length} ${isEn ? 'sizes' : 'መጠን'}`}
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
                        {isEn ? 'Total' : 'ድምር'}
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
                      placeholder={isEn ? 'Enter real qty' : 'ብዛት ያስገቡ'}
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
                      : 'AI ቀለሞችን ይሞላል (ለምሳሌ ቀይ፣ ጥቁር)'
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
                      : 'ብዛት በቀለም (Free size)'}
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
                    {isEn ? 'Sizes (Quick Select)' : 'መጠኖች (ፈጣን ምርጫ)'}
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
                          if (clean.length > 0) setShowSizeMatrixFold(true);
                        }}
                        className="text-[11px] font-semibold text-accent-strong hover:underline"
                      >
                        {isEn ? 'Use AI sizes' : 'የAI መጠኖችን ተጠቀም'}
                      </button>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {quickSizeOptions.map((sz) => {
                    const isFreeChip = sz === FREE_SIZE_LABEL;
                    const active = isFreeChip
                      ? selectedSizes.length === 0
                      : selectedSizes.includes(sz);
                    return (
                      <button
                        key={`quick-sz-${sz}`}
                        type="button"
                        onClick={() => handleToggleUploadSize(sz)}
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
                      ? `Quantity by Size & Color (${effectiveUploadSizes.length} × ${parsedUploadColors.length})`
                      : `ብዛት በመጠን እና በቀለም (${effectiveUploadSizes.length} × ${parsedUploadColors.length})`}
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
                      placeholder={isEn ? 'Add custom size (e.g. 40, 3XL)…' : 'ሌላ መጠን (ለምሳሌ 40)…'}
                      className="min-h-[38px] min-w-0 flex-1 rounded-lg border border-border bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomUploadSize}
                      className="min-h-[38px] shrink-0 whitespace-nowrap rounded-lg bg-charcoal px-3 text-xs font-semibold text-white hover:bg-accent-strong"
                    >
                      + {isEn ? 'Size' : 'መጠን'}
                    </button>
                  </div>

                  {/* Size x Color Quantity Rows */}
                  <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-white">
                    {effectiveUploadSizes.flatMap((sz) =>
                      parsedUploadColors.map((col) => {
                        const rowKey = `${sz}:::${col}`;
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
                                {sz}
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
                      }),
                    )}
                  </div>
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
                      : 'ተጨማሪ ዝርዝር (የቀድሞ ዋጋ፣ ብራንድ፣ መግለጫ)'}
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
                      {isEn ? 'Compare Price (ETB, optional)' : 'የቀድሞ ዋጋ (ብር፣ አማራጭ)'}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      value={newCompareAtPrice}
                      onChange={(e) => setNewCompareAtPrice(e.target.value)}
                      placeholder={isEn ? 'Original price if discounted' : 'ቅናሽ ካለው የቀድሞ ዋጋ'}
                      className="min-h-[40px] w-full rounded-xl border border-border bg-white px-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      {isEn ? 'Brand' : 'ብራንድ'}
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
                      {isEn ? 'Custom Subcategory (override)' : 'ሌላ ንዑስ ምድብ (አማራጭ)'}
                    </label>
                    <input
                      value={newSubcategory}
                      onChange={(e) => setNewSubcategory(e.target.value)}
                      placeholder={isEn ? 'e.g. Evening, Casual' : 'ለምሳሌ ዘመናዊ'}
                      className="min-h-[40px] w-full rounded-xl border border-border bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      {isEn ? 'Badge' : 'መለያ ባጅ'}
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
                      {isEn ? 'Fabric / Material' : 'የጨርቅ አይነት'}
                    </label>
                    <input
                      value={newFabric}
                      onChange={(e) => setNewFabric(e.target.value)}
                      placeholder={isEn ? 'e.g. 100% Cotton Linen' : 'ለምሳሌ 100% ጥጥ'}
                      className="min-h-[40px] w-full rounded-xl border border-border bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      {isEn ? 'Pattern / Style Tags' : 'መለያ ቃላት'}
                    </label>
                    <input
                      value={newStyleTags}
                      onChange={(e) => setNewStyleTags(e.target.value)}
                      placeholder="kemis, traditional, boutique"
                      className="min-h-[40px] w-full rounded-xl border border-border bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      {isEn ? 'Description & Care Notes' : 'የምርት መግለጫ'}
                    </label>
                    <textarea
                      rows={2}
                      value={newDescription}
                      onChange={(e) => setNewDescription(e.target.value)}
                      placeholder={
                        isEn
                          ? 'AI fills description automatically; refine if needed…'
                          : 'AI መግለጫውን በራስ-ሰር ይሞላል…'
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
                      {isEn ? 'Allow custom tailoring note' : 'ልዩ ስፌት ማስታወሻ ይፍቀዱ'}
                    </span>
                  </label>
                </div>
              )}
            </div>

            {/* Publish Actions */}
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => handleSaveProduct('draft')}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center whitespace-nowrap rounded-xl border border-border bg-background px-3 text-xs font-bold text-charcoal hover:border-charcoal"
              >
                <span>{t.addDraft}</span>
              </button>
              <button
                type="button"
                onClick={() => handleSaveProduct('published')}
                className="inline-flex min-h-[44px] flex-[2] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-charcoal px-4 text-xs font-bold text-white transition-colors hover:bg-accent-strong"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />
                <span>{isOwner ? t.publishNow : t.verifyPublish}</span>
              </button>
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
                  {isEn ? 'Uploaded Stocks' : 'የተጫኑ ምርቶች'}
                </h2>
                <p className="text-[11px] text-[#71717A] tabular-nums">
                  {isEn
                    ? `${filteredStockProducts.length} items shown`
                    : `${filteredStockProducts.length} እቃዎች ታይተዋል`}
                </p>
              </div>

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
                  {isEn ? 'Department' : 'በክፍል'}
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
                  {isEn ? 'Category' : 'በምድብ'}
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
                                : 'ባዶዎችን ደብቅ'
                              : isEn
                                ? `Show Empty (${emptyCategoriesCount})`
                                : `ባዶዎችን አሳይ (${emptyCategoriesCount})`}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setShowAddCategoryForm((v) => !v)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-accent-strong px-3 text-xs font-bold text-white hover:bg-charcoal"
                      >
                        <FolderPlus className="h-3.5 w-3.5" />
                        <span>{isEn ? 'Add Category' : 'ምድብ ጨምር'}</span>
                      </button>
                    </div>
                  </div>

                  {showAddCategoryForm && (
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
                            : `በ${departmentLabel(catDepartment)} ውስጥ አዲስ ምድብ`
                        }
                        className="min-h-[38px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                      />
                      <input
                        value={catNameAm}
                        onChange={(e) => setCatNameAm(e.target.value)}
                        placeholder={isEn ? 'Amharic name (optional)' : 'የአማርኛ ስም (አማራጭ)'}
                        className="min-h-[38px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                      />
                      <input
                        value={catSubcategories}
                        onChange={(e) => setCatSubcategories(e.target.value)}
                        placeholder={isEn ? 'Subcategories (comma separated)' : 'ንዑስ ምድቦች (በኮማ)'}
                        className="min-h-[38px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-xs font-semibold text-[#52525B]">
                          <span>{isEn ? 'Color' : 'ቀለም'}</span>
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
                          {isEn ? 'Save Category' : 'አስቀምጥ'}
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
                          {isEn ? `All ${catViewDept}` : `ሁሉም ${departmentLabel(catViewDept)}`}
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
                                {catCount} {isEn ? 'items' : 'እቃ'}
                              </p>
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              title={isEn ? `Add item to ${cat.name}` : `ወደ ${cat.nameAm} እቃ ጨምር`}
                              onClick={() => {
                                setNewDepartment(catViewDept);
                                setNewCategory(cat.name);
                                setSubTab('upload');
                              }}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-charcoal hover:border-accent-strong hover:text-accent-strong"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>

                            {cat.isCustom && (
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
                          : `በ${departmentLabel(catViewDept)} ምድቦች ውስጥ ገና ምርት የለም።`}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {emptyCategoriesCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowEmptyCategories(true)}
                            className="min-h-[32px] rounded-lg border border-border px-2.5 text-[11px] font-semibold text-charcoal hover:border-charcoal"
                          >
                            {isEn ? 'Show Empty' : 'ባዶዎችን አሳይ'}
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
                          {isEn ? '+ Upload First Item' : '+ የመጀመሪያ ምርት ጫን'}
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
                      ? 'Search products, brands, or categories…'
                      : 'በስም፣ በብራንድ ወይም በምድብ ይፈልጉ…'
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
                    : `በመጠበቅ (${pendingApprovalProducts.length})`}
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
                  {isEn ? 'Low Stock ≤2' : 'ዝቅተኛ ክምችት ≤2'}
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
                                  : 'የሙከራ እቃዎች ከመደብሩ ተደብቀዋል።'
                                : isEn
                                  ? 'Demo products shown on storefront again.'
                                  : 'የሙከራ እቃዎች በመደብሩ ላይ እንደገና ይታያሉ።',
                            );
                          } else {
                            onToast(
                              'error',
                              res.error || (isEn ? 'Failed to toggle demo visibility.' : 'ማስተካከል አልተቻለም።'),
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
                            : 'ናሙና ተደብቋል'
                          : isEn
                            ? 'Hide Demo'
                            : 'ናሙና ደብቅ'}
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
                        : `የተጫኑትን ${products.filter((p) => !isMockupProduct(p.id)).length} እቃዎች አጽዳ። የሙከራ ናሙናዎች ይጠበቃሉ።`
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>
                      {isEn
                        ? `Clear Uploaded (${products.filter((p) => !isMockupProduct(p.id)).length})`
                        : `የተጫኑትን አጽዳ (${products.filter((p) => !isMockupProduct(p.id)).length})`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Clean Product List (Streamlined 2-3 actions per card) */}
          {filteredStockProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-white px-5 py-10 text-center text-xs text-[#71717A]">
              <p>{isEn ? 'No catalog items match your active filters.' : 'በተመረጠው ማጣሪያ ምንም እቃ አልተገኘም።'}</p>
              <button
                type="button"
                onClick={() => setSubTab('upload')}
                className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-charcoal px-4 text-xs font-bold text-white hover:bg-accent-strong"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isEn ? 'Upload New Product' : 'አዲስ እቃ ጫን'}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredStockProducts.map((product) => {
                const isExpanded = Boolean(expandedProducts[product.id]);
                const isMenuOpen = expandedCardMenuId === product.id;
                const totalStock = (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0);
                const approval = product.approvalStatus ?? 'approved';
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
                            {isEn ? 'Demo' : 'ናሙና'}
                          </span>
                        ) : (
                          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-[#1F7A4D]/90 px-1 text-[8px] font-bold text-white whitespace-nowrap shadow-xs">
                            {product.status === 'draft' ? (isEn ? 'Draft' : 'ረቂቅ') : (isEn ? 'Uploaded' : 'የተጫነ')}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-bold text-charcoal">
                          {isEn ? product.name : product.nameAm || product.name}
                        </h3>
                        <p className="mt-0.5 truncate text-[11px] text-[#52525B]">
                          {departmentLabel(product.department)} · {product.category}
                          {product.status === 'draft' ? ` · ${t.draft}` : ''}
                        </p>
                        {approval !== 'approved' && (
                          <p
                            className={`mt-0.5 truncate text-[11px] font-semibold ${
                              approval === 'rejected' ? 'text-[#DC2626]' : 'text-[#92400E]'
                            }`}
                          >
                            {approval === 'rejected'
                              ? product.approvalNote || (isEn ? 'Rejected' : 'ውድቅ')
                              : isEn
                                ? 'Pending approval'
                                : 'ማረጋገጫ በመጠበቅ'}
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
                          {totalStock} {isEn ? 'in stock' : 'ቀሪ'}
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
                                : 'ዝጋ'
                              : isEn
                                ? 'Stock (+/-)'
                                : 'ክምችት'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleStartEditingProduct(product)}
                          className="inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap rounded-lg border border-border bg-white px-2.5 text-xs font-semibold text-charcoal hover:border-accent-strong"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>{isEn ? 'Edit' : 'አርም'}</span>
                        </button>

                        {!isMockupProduct(product.id) && (
                          <button
                            type="button"
                            title={isEn ? 'Delete product' : 'ምርቱን ሰርዝ'}
                            onClick={() => setDeletingProductId(product.id)}
                            className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2 text-[#DC2626] hover:bg-[#FEE2E2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}

                        {isOwner && approval !== 'approved' && onApproveProduct && (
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
                            className="inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap rounded-lg bg-success px-2.5 text-xs font-semibold text-white disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{isEn ? 'Approve' : 'አጽድቅ'}</span>
                          </button>
                        )}

                        {product.status === 'draft' && (isOwner || approval === 'approved') && (
                          <button
                            type="button"
                            onClick={() => {
                              if (product.price <= 0) {
                                handleStartEditingProduct(product);
                                onToast(
                                  'error',
                                  isEn
                                    ? 'Set a Price (ETB) before publishing.'
                                    : 'ከማተምዎ በፊት ዋጋ (ብር) ያስገቡ።',
                                );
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
                            <span>{isEn ? 'Publish' : 'አትም'}</span>
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        aria-expanded={isMenuOpen}
                        aria-label={isEn ? `More actions for ${product.name}` : 'ተጨማሪ'}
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
                          {isEn ? `Delete "${product.name}"?` : `"${product.nameAm || product.name}" ይሰረዝ?`}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleDeleteProductInternal(product.id)}
                            className="min-h-[32px] rounded-lg bg-[#DC2626] px-2.5 text-xs font-bold text-white hover:bg-[#B91C1C]"
                          >
                            {isEn ? 'Yes, Delete' : 'አዎ፣ ሰርዝ'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingProductId(null)}
                            className="min-h-[32px] rounded-lg border border-[#E5E7EB] bg-white px-2 text-xs font-semibold text-[#52525B]"
                          >
                            {isEn ? 'Cancel' : 'ተው'}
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
                          <span>{isEn ? 'Preview' : 'እይ'}</span>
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
                          <span>{isEn ? 'Load to Studio' : 'ወደ ማዘጋጃ ቅጽ'}</span>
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
                            {isEn ? 'Reject' : 'ውድቅ'}
                          </button>
                        )}

                        {!isMockupProduct(product.id) && (
                          <button
                            type="button"
                            onClick={() => {
                              setExpandedCardMenuId(null);
                              void handleDeleteProductInternal(product.id);
                            }}
                            className="ml-auto inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 font-semibold text-[#DC2626]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{isEn ? 'Delete' : 'ሰርዝ'}</span>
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
                          placeholder={isEn ? 'Reason for rejection…' : 'ምክንያት…'}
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
                          {isEn ? 'Confirm Reject' : 'አረጋግጥ'}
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
                            {isEn ? 'Color & Variant Stock' : 'የቀለም እና የክምችት ዝርዝር'}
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
                                        {colorVariants.length} {isEn ? 'colors' : 'ቀለም'}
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
                                                −1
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
                                          placeholder={isEn ? 'Add color…' : 'ቀለም ጨምር…'}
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
                                          + {isEn ? 'Color' : 'ቀለም'}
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
          )}
        </div>
      )}

      {/* ============================================================
          SECTION 3: WALK-IN POS
         ============================================================ */}
      {subTab === 'pos' && (
        <div className="space-y-4">
          {/* Offline Queue Status Banner */}
          {(isOffline || simulateOffline || offlineQueueCount > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FEF3C7] bg-[#FFFBEB] px-4 py-3 text-xs">
              <div className="flex items-center gap-2.5">
                <WifiOff className="h-4 w-4 shrink-0 text-[#B45309]" />
                <div>
                  <p className="font-bold text-[#92400E]">
                    {isOffline || simulateOffline
                      ? isEn
                        ? 'Offline POS Mode Active'
                        : 'ኦፍላይን POS ሁነታ'
                      : isEn
                        ? `${offlineQueueCount} queued walk-in sale(s) ready to sync`
                        : `${offlineQueueCount} ሽያጮች ለመላክ ተዘጋጅተዋል`}
                  </p>
                  <p className="text-[11px] text-[#B45309]">
                    {isEn
                      ? 'Sales recorded while offline stay saved on this device until reconnected.'
                      : 'በኦፍላይን የተመዘገቡ ሽያጮች በስልኩ ላይ ይቀመጣሉ።'}
                  </p>
                </div>
              </div>
              {offlineQueueCount > 0 && onSyncOfflineQueue && (
                <button
                  type="button"
                  onClick={onSyncOfflineQueue}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#B45309] px-3.5 text-xs font-bold text-white hover:bg-charcoal"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{isEn ? 'Sync Now' : 'አሁን ላክ'}</span>
                </button>
              )}
            </div>
          )}

          {/* POS 3-Metric Hairline Strip */}
          <div className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-xl border border-border bg-white">
            <div className="min-w-0 p-3 sm:p-3.5">
              <p className="truncate text-[11px] font-medium text-[#71717A]">
                {isEn ? 'POS Revenue' : 'የPOS ገቢ'}
              </p>
              <p className="mt-1 truncate font-mono text-sm font-bold text-charcoal tabular-nums sm:text-base">
                ETB {posMetrics.revenue.toLocaleString('en-US')}
              </p>
            </div>
            <div className="min-w-0 p-3 sm:p-3.5">
              <p className="truncate text-[11px] font-medium text-[#71717A]">
                {isEn ? 'Units Sold' : 'የተሸጡ'}
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-charcoal tabular-nums sm:text-base">
                {posMetrics.units}
              </p>
            </div>
            <div className="min-w-0 p-3 sm:p-3.5">
              <p className="truncate text-[11px] font-medium text-[#71717A]">
                {isEn ? 'Receipts' : 'ደረሰኞች'}
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-charcoal tabular-nums sm:text-base">
                {posMetrics.count}
              </p>
            </div>
          </div>

          {/* Tap-to-Add Walk-In POS Workspace */}
          <form
            onSubmit={(e) => void handleRecordSaleSubmit(e)}
            className="space-y-4 rounded-2xl border border-border bg-white p-3.5 sm:p-5"
          >
            <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-charcoal">
                  {isEn ? 'Tap Product to Ring Up' : 'ለመሸጥ ምርቱን ይንኩ'}
                </h2>
                <p className="truncate text-[11px] text-[#71717A]">
                  {isEn
                    ? 'Tap again to add +1 qty · Deducts stock instantly'
                    : 'ብዛት ለመጨመር ድጋሚ ይንኩ · ክምችት ወዲያው ይቀንሳል'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSimulateOffline((v) => !v)}
                className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-semibold ${
                  simulateOffline
                    ? 'border-[#B45309] bg-[#FFFBEB] text-[#92400E]'
                    : 'border-border bg-background text-[#52525B]'
                }`}
              >
                {simulateOffline
                  ? isEn
                    ? 'Offline: ON'
                    : 'ኦፍላይን: በርቷል'
                  : isEn
                    ? 'Tag Offline'
                    : 'ኦፍላይን'}
              </button>
            </div>

            {scopedProducts.length === 0 ? (
              <p className="text-xs text-[#71717A]">
                {isEn ? 'No products available in this department yet.' : 'ገና ምንም ምርት የለም።'}
              </p>
            ) : (
              <>
                {/* Quick Search Input */}
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
                  <input
                    value={posSearchQuery}
                    onChange={(e) => setPosSearchQuery(e.target.value)}
                    placeholder={isEn ? 'Quick find item…' : 'ምርት በፍጥነት ይፈልጉ…'}
                    className="min-h-[40px] w-full rounded-xl border border-border bg-background py-1.5 pr-3 pl-9 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>

                {/* Tap-to-Add Quick Product Tiles */}
                <div className="grid max-h-[260px] grid-cols-2 gap-2 overflow-y-auto pr-0.5 sm:grid-cols-3 lg:grid-cols-4">
                  {filteredPosProducts.map((p) => {
                    const isSelected = selectedPosProduct?.id === p.id;
                    const pStock = (p.variants ?? []).reduce((s, v) => s + v.stock, 0);
                    const thumb = getProductThumbnail(p, 0);
                    return (
                      <button
                        key={`pos-tile-${p.id}`}
                        type="button"
                        onClick={() => {
                          if (isSelected) {
                            const maxStock = Math.max(1, selectedPosVariant?.stock ?? 1);
                            const curQty = Math.max(1, Math.round(Number(posQuantity) || 1));
                            if (curQty < maxStock) {
                              setPosQuantity(String(curQty + 1));
                            }
                          } else {
                            setPosProductId(p.id);
                            const firstInStock =
                              (p.variants ?? []).find((v) => v.stock > 0) ?? p.variants?.[0];
                            if (firstInStock) setPosVariantId(firstInStock.id);
                            setPosQuantity('1');
                          }
                        }}
                        className={`flex min-w-0 items-center gap-2.5 rounded-xl border p-2 text-left transition-colors ${
                          isSelected
                            ? 'border-charcoal bg-background ring-1 ring-charcoal'
                            : 'border-border bg-white hover:border-accent-strong'
                        }`}
                      >
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={p.name}
                            width={40}
                            height={44}
                            loading="lazy"
                            className="h-11 w-10 shrink-0 rounded-lg border border-border object-cover"
                          />
                        ) : (
                          <div className="flex h-11 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-[#A1A1AA]">
                            <Package className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-charcoal">
                            {isEn ? p.name : p.nameAm || p.name}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] font-semibold text-charcoal tabular-nums">
                            ETB {p.price.toLocaleString('en-US')}
                          </p>
                          <p
                            className={`text-[10px] font-medium tabular-nums ${
                              pStock <= 0 ? 'text-[#DC2626]' : 'text-[#71717A]'
                            }`}
                          >
                            {pStock <= 0
                              ? isEn
                                ? 'Sold out'
                                : 'አልቋል'
                              : `${pStock} ${isEn ? 'left' : 'ቀሪ'}`}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* 1-Tap Variant Swatch Chips */}
                {selectedPosProduct && (
                  <div className="space-y-1.5 border-t border-border pt-3">
                    <label className="block text-xs font-semibold text-charcoal">
                      {isEn ? 'Select Color / Variant' : 'ቀለም / ዓይነት ይምረጡ'}
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {(selectedPosProduct.variants ?? []).map((v) => {
                        const active = posVariantId === v.id;
                        return (
                          <button
                            key={`pos-var-${v.id}`}
                            type="button"
                            onClick={() => {
                              setPosVariantId(v.id);
                              setPosQuantity('1');
                            }}
                            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                              active
                                ? 'border-charcoal bg-charcoal text-white'
                                : 'border-border bg-background text-charcoal hover:border-accent-strong'
                            }`}
                          >
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/20"
                              style={{ backgroundColor: colorSwatchHex(v.color) }}
                            />
                            <span>
                              {v.color} · {v.size}
                            </span>
                            <span
                              className={`font-mono text-[10px] tabular-nums ${
                                active ? 'text-accent' : 'text-[#71717A]'
                              }`}
                            >
                              ({v.stock})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Quantity Stepper + Optional Cashier Note */}
                <div className="grid gap-3 sm:grid-cols-[auto_1fr] sm:items-end">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-charcoal">
                      {isEn ? 'Quantity' : 'ብዛት'}
                    </label>
                    <div className="inline-flex items-center rounded-xl border border-border bg-background p-0.5">
                      <button
                        type="button"
                        aria-label={isEn ? 'Decrease quantity' : 'ብዛት ቀንስ'}
                        onClick={() => {
                          const cur = Math.max(1, Math.round(Number(posQuantity) || 1));
                          setPosQuantity(String(Math.max(1, cur - 1)));
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-charcoal hover:bg-white"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <input
                        type="number"
                        min="1"
                        max={Math.max(1, selectedPosVariant?.stock ?? 99)}
                        value={posQuantity}
                        onChange={(e) => setPosQuantity(e.target.value)}
                        className="h-9 w-12 bg-transparent text-center font-mono text-sm font-bold text-charcoal focus:outline-none tabular-nums"
                      />
                      <button
                        type="button"
                        aria-label={isEn ? 'Increase quantity' : 'ብዛት ጨምር'}
                        onClick={() => {
                          const max = Math.max(1, selectedPosVariant?.stock ?? 99);
                          const cur = Math.max(1, Math.round(Number(posQuantity) || 1));
                          setPosQuantity(String(Math.min(max, cur + 1)));
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-charcoal hover:bg-white"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-charcoal">
                      {isEn ? 'Customer / Cashier Note' : 'ማስታወሻ (አማራጭ)'}
                    </label>
                    <input
                      value={posNote}
                      onChange={(e) => setPosNote(e.target.value)}
                      placeholder={isEn ? 'Walk-in buyer name or receipt note…' : 'የገዢ ስም ወይም ማስታወሻ…'}
                      className="min-h-[42px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {/* Payment Method Picker */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-charcoal">
                    {t.paymentMethodLabel}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {activePosPaymentMethods.map((method) => {
                      const active = posPaymentMethod === method.id;
                      return (
                        <button
                          key={`pos-pay-${method.id}`}
                          type="button"
                          onClick={() => setPosPaymentMethod(method.id)}
                          className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-charcoal bg-charcoal text-white'
                              : 'border-border bg-background text-charcoal hover:border-accent-strong'
                          }`}
                        >
                          <PaymentLogoBadge
                            method={method.id}
                            customLogoUrl={activeSaleBranch?.paymentLogos?.[method.id]}
                            size="xs"
                          />
                          <span>{method.shortName}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Charcoal Bottom Checkout Bar (Safe above mobile bottom nav) */}
                <div className="flex items-center justify-between gap-3 rounded-xl bg-charcoal p-3.5 text-white">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] text-white/70">
                      {selectedPosProduct
                        ? `${Math.max(1, Math.round(Number(posQuantity) || 1))} × ${
                            isEn ? selectedPosProduct.name : selectedPosProduct.nameAm || selectedPosProduct.name
                          }`
                        : t.total}
                    </p>
                    <p className="mt-0.5 font-mono text-lg font-bold leading-none text-white tabular-nums">
                      ETB{' '}
                      {(
                        (selectedPosProduct?.price ?? 0) *
                        Math.max(1, Math.round(Number(posQuantity) || 1))
                      ).toLocaleString('en-US')}
                    </p>
                  </div>
                  <button
                    type="submit"
                    disabled={posBusy || !selectedPosVariant || selectedPosVariant.stock <= 0}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-accent px-4 text-xs font-bold text-charcoal transition-colors hover:bg-white disabled:opacity-50"
                  >
                    <Store className="h-4 w-4 shrink-0" />
                    <span>
                      {posBusy
                        ? isEn
                          ? 'Saving…'
                          : 'በመመዝገብ ላይ…'
                        : isEn
                          ? 'Complete Sale'
                          : 'ሽያጩን መዝግብ'}
                    </span>
                  </button>
                </div>
              </>
            )}
          </form>

          {/* Owner Department Revenue Summary */}
          {isOwner && !activeScope && (
            <div className="grid grid-cols-3 gap-2">
              {(['Women', 'Men', 'Kids'] as BranchDepartment[]).map((dep) => (
                <div
                  key={`pos-dept-${dep}`}
                  className="min-w-0 rounded-xl border border-border bg-white p-3"
                >
                  <p className="truncate text-[11px] font-medium text-[#71717A]">{departmentLabel(dep)}</p>
                  <p className="mt-0.5 truncate font-mono text-xs font-bold text-charcoal tabular-nums">
                    ETB {posMetrics.byDept[dep].toLocaleString('en-US')}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Recent Walk-In Sales */}
          <div className="space-y-2.5 rounded-2xl border border-border bg-white p-4">
            <h3 className="text-sm font-bold text-charcoal">
              {isEn
                ? `Recent Walk-In Receipts (${visibleShopSales.length})`
                : `የቅርብ ጊዜ የሱቅ ደረሰኞች (${visibleShopSales.length})`}
            </h3>

            {visibleShopSales.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#71717A]">
                {isEn ? 'No walk-in sales recorded yet.' : 'ገና የሱቅ ሽያጭ አልተመዘገበም።'}
              </p>
            ) : (
              <div className="divide-y divide-border">
                {visibleShopSales.slice(0, 20).map((sale) => (
                  <div key={sale.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`truncate text-xs font-bold ${
                              sale.voided ? 'text-[#71717A] line-through' : 'text-charcoal'
                            }`}
                          >
                            {sale.productName}
                          </span>
                          <span className="text-[11px] text-[#52525B]">
                            ×{sale.quantity} · {sale.color}
                          </span>
                          {sale.voided && (
                            <span className="text-[10px] font-bold uppercase text-[#DC2626]">
                              · {isEn ? 'VOIDED' : 'ተሰርዟል'}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-[#71717A]">
                          {departmentLabel(sale.department)} ·{' '}
                          {formatPaymentMethodLabel(sale.paymentMethod, language)} ·{' '}
                          {new Date(sale.createdAt).toLocaleDateString()}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-charcoal tabular-nums">
                          ETB {sale.totalAmount.toLocaleString('en-US')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setReceiptSale(sale)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-charcoal hover:border-accent-strong"
                        >
                          <Printer className="h-3.5 w-3.5 text-accent-strong" />
                          <span>{isEn ? 'Receipt' : 'ደረሰኝ'}</span>
                        </button>
                        {isOwner && !sale.voided && onVoidShopSale && (
                          <button
                            type="button"
                            onClick={() =>
                              setVoidingSaleId((cur) => (cur === sale.id ? null : sale.id))
                            }
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#DC2626]"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>{isEn ? 'Void' : 'ሰርዝ'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isOwner && voidingSaleId === sale.id && !sale.voided && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-xs">
                        <input
                          value={voidReasonInput}
                          onChange={(e) => setVoidReasonInput(e.target.value)}
                          placeholder={isEn ? 'Reason for voiding sale…' : 'የመሰረዝ ምክንያት…'}
                          className="min-h-[36px] min-w-[160px] flex-1 rounded-lg border border-[#FECACA] bg-white px-2.5 text-xs text-charcoal"
                        />
                        <button
                          type="button"
                          disabled={voidBusy}
                          onClick={() => void handleConfirmVoidSale(sale.id)}
                          className="min-h-[36px] rounded-lg bg-[#DC2626] px-3 text-xs font-bold text-white disabled:opacity-50"
                        >
                          {voidBusy
                            ? isEn
                              ? 'Voiding…'
                              : 'በመሰረዝ ላይ…'
                            : isEn
                              ? 'Confirm Void'
                              : 'አረጋግጥ'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================
          BOTTOM FOOTER: CSV Reports & Stock Movement Log (Always at the bottom)
         ============================================================ */}
      <div className="space-y-3 pt-2">
        {/* Collapsible Stock Movement Log */}
        <div className="rounded-2xl border border-[#ECE8E2] bg-white shadow-[0_1px_2px_rgba(36,36,44,0.04)]">
          <button
            type="button"
            onClick={() => setShowMovementLog((v) => !v)}
            className="flex min-h-[44px] w-full items-center justify-between px-4 py-2.5 text-left text-xs font-bold text-charcoal"
          >
            <span>
              {t.inventoryHistory} ({scopedMovements.length})
            </span>
            {showMovementLog ? (
              <ChevronDown className="h-4 w-4 text-[#71717A]" />
            ) : (
              <ChevronRight className="h-4 w-4 text-[#71717A]" />
            )}
          </button>

          {showMovementLog && (
            <div className="border-t border-[#ECE8E2] p-4">
              {scopedMovements.length === 0 ? (
                <p className="text-xs text-[#71717A]">{t.noMovements}</p>
              ) : (
                <div className="max-h-56 divide-y divide-[#ECE8E2] overflow-y-auto text-xs">
                  {scopedMovements.map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-charcoal">
                          {m.reason || `${m.kind} · ${m.productId}`}
                        </p>
                        <p className="text-[11px] text-[#71717A]">
                          {m.staffLabel || 'System'} · {new Date(m.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 font-mono text-xs font-bold tabular-nums ${
                          m.quantity >= 0 ? 'text-success' : 'text-[#DC2626]'
                        }`}
                      >
                        {m.quantity >= 0 ? `+${m.quantity}` : m.quantity}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* CSV Export Bar at Bottom */}
        <div className="rounded-2xl border border-[#ECE8E2] bg-white p-4 shadow-[0_1px_2px_rgba(36,36,44,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-xs font-bold text-charcoal sm:text-sm">
                {isEn ? 'CSV Reports & Spreadsheet Exports' : 'የCSV ሪፖርቶች እና ኤክስፖርት'}
              </h3>
              <p className="text-[11px] text-[#71717A]">
                {isEn
                  ? 'Download stock ledger or walk-in POS sales CSV for Excel & audit.'
                  : 'የክምችት ወይም የሽያጭ CSV ፋይል ለExcel ያውርዱ።'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={exportingCsvType === 'inventory'}
                onClick={() => void onDownloadCsvReport('inventory')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-background px-3.5 text-xs font-semibold text-charcoal hover:border-accent-strong disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 text-accent-strong" />
                <span>
                  {exportingCsvType === 'inventory'
                    ? isEn
                      ? 'Exporting…'
                      : 'በማውረድ ላይ…'
                    : isEn
                      ? 'Download Stock CSV'
                      : 'የክምችት CSV'}
                </span>
              </button>
              <button
                type="button"
                disabled={exportingCsvType === 'sales'}
                onClick={() => void onDownloadCsvReport('sales')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-charcoal px-3.5 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {exportingCsvType === 'sales'
                    ? isEn
                      ? 'Exporting…'
                      : 'በማውረድ ላይ…'
                    : isEn
                      ? 'Download Sales CSV'
                      : 'የሽያጭ CSV'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================
          MODALS: Edit Product, Product Preview, POS Receipt
         ============================================================ */}
      {editingProduct && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal/65 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingProduct(null)}
        >
          <form
            onSubmit={handleSaveEditedProduct}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-[#E5E7EB] bg-white shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#E5E7EB] px-4 py-3">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold text-charcoal">
                  {isEn
                    ? `Edit · ${editingProduct.name}`
                    : `አርም · ${editingProduct.nameAm || editingProduct.name}`}
                </h3>
                <p className="text-[11px] text-[#71717A]">
                  {editingProduct.status === 'draft'
                    ? isEn
                      ? 'Draft item — complete details, sizes & stock before publishing'
                      : 'ረቂቅ እቃ — ከማተምዎ በፊት ዝርዝር፣ መጠን እና ብዛት ያስገቡ'
                    : isEn
                      ? 'Update catalog details, sizes, colors & stock'
                      : 'የምርት ዝርዝር፣ መጠን፣ ቀለም እና ክምችት ያዘምኑ'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                aria-label="Close edit modal"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] text-charcoal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
              {/* Photos Section */}
              <div>
                <label className="mb-1.5 block font-semibold text-charcoal">
                  {isEn ? 'Photos (up to 8)' : 'ፎቶዎች (እስከ 8)'}
                </label>
                <input
                  ref={editPhotoInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void handleEditPhotos(e.target.files);
                    e.target.value = '';
                  }}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => editPhotoInputRef.current?.click()}
                    className="flex h-16 w-16 items-center justify-center rounded-xl border-2 border-dashed border-[#D6D3CD] bg-background text-accent-strong hover:border-accent-strong"
                  >
                    <Plus className="h-5 w-5" />
                  </button>
                  {(editingProduct.images ?? []).map((src, idx) => (
                    <div
                      key={`edit-img-${idx}`}
                      className="relative h-16 w-14 overflow-hidden rounded-xl border border-[#E5E7EB]"
                    >
                      <img src={src} alt="" className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setEditingProduct((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  images: (prev.images ?? []).filter((_, i) => i !== idx),
                                  thumbnails: (prev.thumbnails ?? []).filter((_, i) => i !== idx),
                                }
                              : null,
                          )
                        }
                        className="absolute top-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-charcoal/85 text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Names, Department, Category, Price & Status */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-charcoal">{t.productName} *</label>
                  <input
                    value={editingProduct.name}
                    onChange={(e) =>
                      setEditingProduct((prev) => (prev ? { ...prev, name: e.target.value } : null))
                    }
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-charcoal">{t.productNameAm}</label>
                  <input
                    value={editingProduct.nameAm}
                    onChange={(e) =>
                      setEditingProduct((prev) => (prev ? { ...prev, nameAm: e.target.value } : null))
                    }
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-charcoal">{t.department}</label>
                  <select
                    value={editingProduct.department}
                    disabled={Boolean(activeScope)}
                    onChange={(e) => {
                      const nextDept = e.target.value as BranchDepartment;
                      const deptCats = categories.filter((c) => c.department === nextDept);
                      setEditingProduct((prev) =>
                        prev
                          ? {
                              ...prev,
                              department: nextDept,
                              category:
                                deptCats.some((c) => c.name === prev.category)
                                  ? prev.category
                                  : deptCats[0]?.name || prev.category,
                            }
                          : null,
                      );
                    }}
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal disabled:opacity-60"
                  >
                    <option value="Women">{t.women}</option>
                    <option value="Men">{t.men}</option>
                    <option value="Kids">{t.kids}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-charcoal">{t.categoryLabel}</label>
                  <select
                    value={editingProduct.category}
                    onChange={(e) =>
                      setEditingProduct((prev) =>
                        prev ? { ...prev, category: e.target.value } : null,
                      )
                    }
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal"
                  >
                    {categories
                      .filter((c) => c.department === editingProduct.department)
                      .map((c) => (
                        <option key={c.id} value={c.name}>
                          {isEn ? c.name : c.nameAm}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-charcoal">{t.priceETB} *</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    value={editingProduct.price || ''}
                    placeholder="e.g. 2500"
                    onChange={(e) =>
                      setEditingProduct((prev) =>
                        prev ? { ...prev, price: Number(e.target.value) || 0 } : null,
                      )
                    }
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 font-mono text-xs font-bold text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-charcoal">
                    {isEn ? 'Compare Price (ETB)' : 'የቀድሞ ዋጋ (ብር)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={editCompareAtPrice}
                    onChange={(e) => setEditCompareAtPrice(e.target.value)}
                    placeholder={isEn ? 'Original price if discounted' : 'ቅናሽ ካለው'}
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-charcoal">
                    {isEn ? 'Status' : 'ሁኔታ'}
                  </label>
                  <select
                    value={editingProduct.status ?? 'published'}
                    onChange={(e) =>
                      setEditingProduct((prev) =>
                        prev ? { ...prev, status: e.target.value as 'draft' | 'published' } : null,
                      )
                    }
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal"
                  >
                    <option value="published">{t.published}</option>
                    <option value="draft">{t.draft}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-charcoal">
                    {isEn ? 'Badge' : 'መለያ ባጅ'}
                  </label>
                  <select
                    value={editBadge}
                    onChange={(e) => setEditBadge(e.target.value)}
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal"
                  >
                    <option value="">{isEn ? 'None' : 'ምንም'}</option>
                    {BADGE_OPTIONS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Colors Section */}
              <div className="space-y-1.5 rounded-xl border border-[#ECE8E2] bg-[#FAF8F5] p-3">
                <label className="block font-semibold text-charcoal">{t.colorsInput}</label>
                <input
                  value={editColorsText}
                  onChange={(e) => setEditColorsText(e.target.value)}
                  placeholder={isEn ? 'e.g. Black, Ivory Cream, Red' : 'ለምሳሌ ጥቁር፣ ነጭ፣ ቀይ'}
                  className="min-h-[38px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                />
                {parsedEditColors.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {parsedEditColors.map((col) => (
                      <span
                        key={`edit-swatch-${col}`}
                        className="inline-flex items-center gap-1 rounded-full border border-[#ECE8E2] bg-white px-2 py-0.5 text-[11px] font-medium text-charcoal"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-black/20"
                          style={{ backgroundColor: colorSwatchHex(col) }}
                        />
                        <span>{col}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Sizes Quick Select + Quantity by Size & Color Matrix */}
              <div className="space-y-2.5 rounded-xl border border-[#ECE8E2] bg-[#FAF8F5] p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-charcoal">
                      {isEn ? 'Sizes & Stock Matrix' : 'መጠኖች እና የክምችት ሰንጠረዥ'}
                    </span>
                    <p className="text-[10px] text-[#71717A]">
                      {isEn
                        ? 'Unselected sizes default to Free size. Tap chips or add custom sizes.'
                        : 'መጠን ካልተመረጠ ነጻ መጠን ይሆናል። መጠን ይምረጡ ወይም ይጨምሩ።'}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-bold text-charcoal tabular-nums">
                    {isEn ? `Total: ${totalEditQuantity}` : `ድምር: ${totalEditQuantity}`}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {editQuickSizeOptions.map((sz) => {
                    const isFreeChip = sz === FREE_SIZE_LABEL;
                    const active = isFreeChip
                      ? editSelectedSizes.length === 0
                      : editSelectedSizes.includes(sz);
                    return (
                      <button
                        key={`edit-sz-${sz}`}
                        type="button"
                        onClick={() => handleToggleEditSize(sz)}
                        className={`min-h-[34px] whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-charcoal bg-charcoal text-white'
                            : 'border-[#E5E7EB] bg-white text-charcoal hover:border-accent-strong'
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                  {editSelectedSizes
                    .filter((sz) => !editQuickSizeOptions.includes(sz))
                    .map((sz) => (
                      <button
                        key={`edit-custom-sz-${sz}`}
                        type="button"
                        onClick={() => handleToggleEditSize(sz)}
                        className="min-h-[34px] whitespace-nowrap rounded-lg border border-charcoal bg-charcoal px-2.5 text-xs font-semibold text-white"
                      >
                        {sz} ×
                      </button>
                    ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    value={editCustomSizeInput}
                    onChange={(e) => setEditCustomSizeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomEditSize();
                      }
                    }}
                    placeholder={isEn ? 'Add custom size (e.g. 40, 3XL)…' : 'ሌላ መጠን (ለምሳሌ 40)…'}
                    className="min-h-[36px] min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomEditSize}
                    className="min-h-[36px] shrink-0 whitespace-nowrap rounded-lg bg-charcoal px-3 text-xs font-semibold text-white hover:bg-accent-strong"
                  >
                    + {isEn ? 'Size' : 'መጠን'}
                  </button>
                </div>

                <div className="overflow-hidden rounded-xl border border-[#ECE8E2] bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECE8E2] bg-[#FAF8F5] px-3 py-2">
                    <button
                      type="button"
                      onClick={() => setShowEditMatrixFold((v) => !v)}
                      className="flex items-center gap-1.5 font-semibold text-charcoal"
                    >
                      <Layers className="h-3.5 w-3.5 text-accent-strong" />
                      <span>
                        {isEn
                          ? `Quantity (${effectiveEditSizes.length} × ${parsedEditColors.length})`
                          : `ብዛት (${effectiveEditSizes.length} × ${parsedEditColors.length})`}
                      </span>
                      {showEditMatrixFold ? (
                        <ChevronDown className="h-3.5 w-3.5 text-[#71717A]" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-[#71717A]" />
                      )}
                    </button>
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-[#71717A]">{isEn ? 'Fill all:' : 'ሁሉን ሙላ:'}</span>
                      {[0, 3, 5].map((qVal) => (
                        <button
                          key={`fill-${qVal}`}
                          type="button"
                          onClick={() => handleEditFillAllQuantities(qVal)}
                          className="min-h-[26px] rounded border border-[#E5E7EB] bg-white px-2 font-mono text-[10px] font-bold text-charcoal hover:border-accent-strong"
                        >
                          {qVal}
                        </button>
                      ))}
                    </div>
                  </div>

                  {(showEditMatrixFold || effectiveEditSizes.length * parsedEditColors.length <= 4) && (
                    <div className="divide-y divide-[#ECE8E2]">
                      {effectiveEditSizes.flatMap((sz) =>
                        parsedEditColors.map((col) => {
                          const rowKey = `${sz}:::${col}`;
                          const value = editVariantQuantities[rowKey] ?? '';
                          return (
                            <div
                              key={`edit-mat-${rowKey}`}
                              className="flex items-center justify-between gap-2 px-3 py-2"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <span className="shrink-0 rounded-md bg-[#FAF8F5] px-2 py-0.5 font-mono text-[11px] font-bold text-charcoal">
                                  {sz}
                                </span>
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/20"
                                  style={{ backgroundColor: colorSwatchHex(col) }}
                                />
                                <span className="truncate text-xs font-medium text-charcoal">{col}</span>
                              </div>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                inputMode="numeric"
                                value={value}
                                onChange={(e) =>
                                  setEditVariantQuantities((prev) => ({
                                    ...prev,
                                    [rowKey]: e.target.value,
                                  }))
                                }
                                placeholder="0"
                                className="h-8 w-20 shrink-0 rounded-lg border border-[#E5E7EB] bg-[#FAF8F5] px-2 text-center font-mono text-xs font-bold text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none tabular-nums"
                              />
                            </div>
                          );
                        }),
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Additional Details matching Upload Studio */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-charcoal">{t.subcategoryLabel}</label>
                  {(() => {
                    const editCatObj = categories.find(
                      (c) =>
                        c.department === editingProduct.department &&
                        matchesCategoryFilter(c.name, editingProduct.category),
                    );
                    const subOpts = editCatObj?.subcategories ?? [];
                    return subOpts.length > 0 ? (
                      <select
                        value={editSubcategory}
                        onChange={(e) => setEditSubcategory(e.target.value)}
                        className="min-h-[38px] w-full rounded-xl border border-[#E5E7EB] bg-background px-2.5 text-xs font-semibold text-charcoal"
                      >
                        <option value="">
                          {isEn ? '— Select subcategory —' : '— ንዑስ ምድብ ይምረጡ —'}
                        </option>
                        {subOpts.map((sub) => (
                          <option key={`edit-sub-${sub}`} value={sub}>
                            {sub}
                          </option>
                        ))}
                        {editSubcategory.trim() &&
                          !subOpts.some(
                            (s) => s.toLowerCase() === editSubcategory.trim().toLowerCase(),
                          ) && <option value={editSubcategory.trim()}>{editSubcategory.trim()}</option>}
                      </select>
                    ) : (
                      <input
                        value={editSubcategory}
                        onChange={(e) => setEditSubcategory(e.target.value)}
                        placeholder={isEn ? 'e.g. Evening, Casual' : 'ለምሳሌ ዘመናዊ'}
                        className="min-h-[38px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal"
                      />
                    );
                  })()}
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-charcoal">
                    {isEn ? 'Brand' : 'ብራንድ'}
                  </label>
                  <input
                    value={editingProduct.brand ?? ''}
                    onChange={(e) =>
                      setEditingProduct((prev) => (prev ? { ...prev, brand: e.target.value } : null))
                    }
                    className="min-h-[38px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-charcoal">
                    {isEn ? 'Fabric' : 'ጨርቅ'}
                  </label>
                  <input
                    value={editingProduct.fabric ?? ''}
                    onChange={(e) =>
                      setEditingProduct((prev) => (prev ? { ...prev, fabric: e.target.value } : null))
                    }
                    className="min-h-[38px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-charcoal">
                    {isEn ? 'Pattern' : 'ንድፍ'}
                  </label>
                  <input
                    value={editPattern}
                    onChange={(e) => setEditPattern(e.target.value)}
                    placeholder={isEn ? 'e.g. Woven Border, Solid' : 'ለምሳሌ ጥበብ'}
                    className="min-h-[38px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-charcoal">
                    {isEn ? 'Style Tags (comma separated)' : 'መለያ ቃላት (በኮማ)'}
                  </label>
                  <input
                    value={editStyleTagsText}
                    onChange={(e) => setEditStyleTagsText(e.target.value)}
                    placeholder="kemis, traditional, cotton"
                    className="min-h-[38px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-charcoal">
                    {isEn ? 'Size / Fit Guidance (EN)' : 'የልክ መመሪያ (እንግሊዝኛ)'}
                  </label>
                  <textarea
                    rows={2}
                    value={editSizeGuidance}
                    onChange={(e) => setEditSizeGuidance(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E7EB] bg-background p-2.5 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-charcoal">
                    {isEn ? 'Size / Fit Guidance (AM)' : 'የልክ መመሪያ (አማርኛ)'}
                  </label>
                  <textarea
                    rows={2}
                    value={editSizeGuidanceAm}
                    onChange={(e) => setEditSizeGuidanceAm(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E7EB] bg-background p-2.5 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-charcoal">
                    {isEn ? 'Description & Care Notes' : 'የምርት መግለጫ'}
                  </label>
                  <textarea
                    rows={2}
                    value={editingProduct.careInstructions ?? ''}
                    onChange={(e) =>
                      setEditingProduct((prev) =>
                        prev ? { ...prev, careInstructions: e.target.value } : null,
                      )
                    }
                    className="w-full rounded-xl border border-[#E5E7EB] bg-background p-2.5 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
                <label className="flex items-center gap-2 font-semibold text-charcoal sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={editCustomizable}
                    onChange={(e) => setEditCustomizable(e.target.checked)}
                    className="h-4 w-4 rounded border-[#E5E7EB] accent-charcoal"
                  />
                  <span>{isEn ? 'Allow custom tailoring note' : 'ልዩ ስፌት ማስታወሻ ይፍቀዱ'}</span>
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] px-4 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleLoadIntoStudio(editingProduct)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#ECE8E2] bg-[#FAF8F5] px-3 text-xs font-semibold text-charcoal hover:border-accent-strong"
                >
                  <Upload className="h-3.5 w-3.5 text-accent-strong" />
                  <span>{isEn ? 'Load into Studio' : 'ወደ ማዘጋጃ ቅጽ'}</span>
                </button>

                {!isMockupProduct(editingProduct.id) && (
                  <>
                    {!confirmDeleteInEdit ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteInEdit(true)}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{isEn ? 'Delete' : 'ሰርዝ'}</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            const idToDel = editingProduct.id;
                            setEditingProduct(null);
                            await handleDeleteProductInternal(idToDel);
                          }}
                          className="min-h-[40px] rounded-xl bg-[#DC2626] px-3 text-xs font-bold text-white hover:bg-[#B91C1C]"
                        >
                          {isEn ? 'Confirm Delete' : 'አዎ ሰርዝ'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteInEdit(false)}
                          className="min-h-[40px] rounded-xl border border-[#E5E7EB] px-2.5 text-xs font-semibold text-[#52525B]"
                        >
                          {isEn ? 'Cancel' : 'ተው'}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="min-h-[40px] rounded-xl border border-[#E5E7EB] px-3.5 text-xs font-semibold text-[#52525B]"
                >
                  {isEn ? 'Cancel' : 'ሰርዝ'}
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] rounded-xl bg-charcoal px-4 text-xs font-bold text-white hover:bg-accent-strong"
                >
                  {isEn ? 'Save Changes' : 'ለውጦችን አስቀምጥ'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Clear All Uploaded Products Modal (Preserves Mockups) */}
      {confirmClearUploadedModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/65 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmClearUploadedModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#DC2626]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-charcoal">
                  {isEn ? 'Clear All Uploaded Items?' : 'የተጫኑ ምርቶች በሙሉ ይሰረዙ?'}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
                  {isEn
                    ? `This will permanently remove ${products.filter((p) => !isMockupProduct(p.id)).length} custom uploaded / draft item(s) so you can start fresh. The built-in demo mock-up items will stay untouched.`
                    : `ይህ ${products.filter((p) => !isMockupProduct(p.id)).length} የተጫኑ/ረቂቅ እቃዎችን ያጸዳል። ዋናዎቹ የሙከራ ናሙና ምርቶች አይነኩም።`}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={clearingUploaded}
                onClick={() => setConfirmClearUploadedModal(false)}
                className="min-h-[40px] rounded-xl border border-[#E5E7EB] px-4 text-xs font-semibold text-[#52525B]"
              >
                {isEn ? 'Cancel' : 'ተው'}
              </button>
              <button
                type="button"
                disabled={clearingUploaded}
                onClick={() => void handleClearUploadedInternal()}
                className="min-h-[40px] rounded-xl bg-[#DC2626] px-4 text-xs font-bold text-white hover:bg-[#B91C1C] disabled:opacity-50"
              >
                {clearingUploaded
                  ? isEn
                    ? 'Clearing…'
                    : 'በማጽዳት ላይ…'
                  : isEn
                    ? 'Clear Uploaded Items'
                    : 'የተጫኑትን አጽዳ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Product Preview Modal */}
      <AdminProductPreviewModal
        product={previewProduct}
        language={language}
        isOwner={isOwner}
        onClose={() => setPreviewProduct(null)}
        onEdit={(prod) => handleStartEditingProduct(prod)}
        onDeleteProduct={handleDeleteProductInternal}
        onLoadIntoStudio={handleLoadIntoStudio}
        onApproveProduct={onApproveProduct}
        onToast={onToast}
      />


      {/* Walk-In POS Receipt Modal */}
      {receiptSale && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/65 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setReceiptSale(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#ECE8E2] pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-charcoal">
                  {isEn ? 'Belika Walk-In Receipt' : 'የቤሊካ ሱቅ ደረሰኝ'}
                </h3>
                <p className="font-mono text-[11px] text-[#71717A]">{receiptSale.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptSale(null)}
                aria-label="Close receipt"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] text-charcoal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5 rounded-xl border border-[#ECE8E2] bg-background p-3.5 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[#71717A]">{isEn ? 'Item' : 'ምርት'}</span>
                <span className="font-bold text-charcoal text-right">{receiptSale.productName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#71717A]">{isEn ? 'Variant' : 'ዓይነት'}</span>
                <span className="font-semibold text-charcoal">
                  {receiptSale.color} · {receiptSale.size}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#71717A]">{isEn ? 'Qty × Price' : 'ብዛት × ዋጋ'}</span>
                <span className="font-mono font-semibold text-charcoal tabular-nums">
                  {receiptSale.quantity} × ETB {receiptSale.unitPrice.toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex justify-between gap-2 border-t border-[#ECE8E2] pt-2">
                <span className="font-bold text-charcoal">{t.total}</span>
                <span className="font-mono text-sm font-bold text-charcoal tabular-nums">
                  ETB {receiptSale.totalAmount.toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex justify-between gap-2 pt-1 text-[11px] text-[#52525B]">
                <span>{isEn ? 'Payment' : 'ክፍያ'}</span>
                <span>{formatPaymentMethodLabel(receiptSale.paymentMethod, language)}</span>
              </div>
              <div className="flex justify-between gap-2 text-[11px] text-[#52525B]">
                <span>{isEn ? 'Cashier' : 'ሻጭ'}</span>
                <span>{receiptSale.staffName}</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => triggerSheetPrint()}
                className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl bg-charcoal px-2 text-xs font-bold text-white hover:bg-accent-strong"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{isEn ? 'Print' : 'አትም'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyReceipt(receiptSale)}
                className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-[#E5E7EB] bg-background px-2 text-xs font-bold text-charcoal"
              >
                {receiptCopied ? (
                  <Check className="h-3.5 w-3.5 text-success" />
                ) : (
                  <Clipboard className="h-3.5 w-3.5" />
                )}
                <span>{receiptCopied ? (isEn ? 'Copied' : 'ተቀድቷል') : isEn ? 'Copy' : 'ቅዳ'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleShareReceipt(receiptSale)}
                className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-[#E5E7EB] bg-background px-2 text-xs font-bold text-charcoal"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>{isEn ? 'Share' : 'አጋራ'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}