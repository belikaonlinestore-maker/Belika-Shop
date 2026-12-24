import React from "react";
import {
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Crop,
  ExternalLink,
  Layers,
  RefreshCw,
  RotateCw,
  Share2,
  Sparkles,
  Tag,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import {
  colorSwatchHex,
  COPY,
  type AiGarmentAnalysis,
  type AuthUser,
  type BranchDepartment,
  type Language,
  type Product,
  type StoreCategory,
} from "../../../data/belikaCatalog";
import { BADGE_OPTIONS, FREE_SIZE_LABEL } from "./inventoryConstants";
import { LiveStorefrontPreview } from "./LiveStorefrontPreview";

export interface ProductUploadStudioProps {
  uploadFormRef: React.RefObject<HTMLDivElement | null>;
  photoInputRef: React.RefObject<HTMLInputElement | null>;
  language: Language;
  isEn: boolean;
  isOwner: boolean;
  currentUser: AuthUser;
  activeScope: BranchDepartment | null;
  products: Product[];
  uploadDepartmentCategories: StoreCategory[];
  activeUploadCategoryObj: StoreCategory | undefined;
  editingStudioProductId: string | null;
  resetUploadForm: () => void;
  newImages: string[];
  newThumbnails: string[];
  newImageLabels: string[];
  bannerImageIndex: number | null;
  setBannerImageIndex: React.Dispatch<React.SetStateAction<number | null>>;
  cardImageIndex: number | null;
  setCardImageIndex: React.Dispatch<React.SetStateAction<number | null>>;
  activePreviewPhotoIdx: number;
  setActivePreviewPhotoIdx: React.Dispatch<React.SetStateAction<number>>;
  aiLoading: boolean;
  aiNote: string;
  setAiNote: React.Dispatch<React.SetStateAction<string>>;
  aiResult: AiGarmentAnalysis | null;
  aiSuggestedCategory: string;
  setAiSuggestedCategory: React.Dispatch<React.SetStateAction<string>>;
  aiSuggestedSizes: string[];
  pendingAiSplitGroups: Array<{
    name: string;
    nameAm: string;
    photoCount: number;
    colors: string[];
  }> | null;
  splittingAiDrafts: boolean;
  autoSplitSummary: {
    totalProducts: number;
    currentName: string;
    currentNameAm: string;
    currentPhotoCount: number;
    drafts: Array<{ name: string; nameAm: string; photoCount: number; colors: string[] }>;
  } | null;
  newDepartment: BranchDepartment | "";
  setNewDepartment: React.Dispatch<React.SetStateAction<BranchDepartment | "">>;
  studioTargetDepartments: BranchDepartment[];
  setStudioTargetDepartments: React.Dispatch<React.SetStateAction<BranchDepartment[]>>;
  newName: string;
  setNewName: React.Dispatch<React.SetStateAction<string>>;
  newNameAm: string;
  setNewNameAm: React.Dispatch<React.SetStateAction<string>>;
  newBrand: string;
  setNewBrand: React.Dispatch<React.SetStateAction<string>>;
  newCategory: string;
  setNewCategory: React.Dispatch<React.SetStateAction<string>>;
  newSubcategory: string;
  setNewSubcategory: React.Dispatch<React.SetStateAction<string>>;
  newPrice: string;
  setNewPrice: React.Dispatch<React.SetStateAction<string>>;
  newCompareAtPrice: string;
  setNewCompareAtPrice: React.Dispatch<React.SetStateAction<string>>;
  newQuantity: string;
  setNewQuantity: React.Dispatch<React.SetStateAction<string>>;
  newBadge: Product["badge"];
  setNewBadge: React.Dispatch<React.SetStateAction<Product["badge"]>>;
  newColorsText: string;
  setNewColorsText: React.Dispatch<React.SetStateAction<string>>;
  parsedUploadColors: string[];
  selectedSizes: string[];
  setSelectedSizes: React.Dispatch<React.SetStateAction<string[]>>;
  quickSizeOptions: string[];
  effectiveUploadSizes: string[];
  customSizeInput: string;
  setCustomSizeInput: React.Dispatch<React.SetStateAction<string>>;
  variantQuantities: Record<string, string>;
  setVariantQuantities: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  usesMatrixInventory: boolean;
  totalUploadQuantity: number;
  showSizeMatrixFold: boolean;
  setShowSizeMatrixFold: React.Dispatch<React.SetStateAction<boolean>>;
  focusedMatrixSize: string;
  setFocusedMatrixSize: React.Dispatch<React.SetStateAction<string>>;
  showDetailsFold: boolean;
  setShowDetailsFold: React.Dispatch<React.SetStateAction<boolean>>;
  newFabric: string;
  setNewFabric: React.Dispatch<React.SetStateAction<string>>;
  newPattern: string;
  setNewPattern: React.Dispatch<React.SetStateAction<string>>;
  newDescription: string;
  setNewDescription: React.Dispatch<React.SetStateAction<string>>;
  newDescriptionAm: string;
  setNewDescriptionAm: React.Dispatch<React.SetStateAction<string>>;
  newCareInstructions: string;
  setNewCareInstructions: React.Dispatch<React.SetStateAction<string>>;
  newStyleTags: string;
  setNewStyleTags: React.Dispatch<React.SetStateAction<string>>;
  newSizeGuidance: string;
  newCustomizable: boolean;
  setNewCustomizable: React.Dispatch<React.SetStateAction<boolean>>;
  savingProduct: boolean;
  handleUploadPhotos: (files: FileList | null) => Promise<void>;
  handleRemoveUploadPhoto: (idx: number) => void;
  handleTransformUploadPhoto: (idx: number, mode: "rotate" | "crop34" | "studio") => Promise<void>;
  handleRemoveDuplicatePhotos: () => Promise<void>;
  handleAnalyzeWithAi: () => Promise<void>;
  handleKeepAiAsOne: () => void;
  handleSplitAiIntoDrafts: () => Promise<void>;
  handleToggleUploadSize: (sz: string) => void;
  handleAddCustomUploadSize: () => void;
  handleSaveProduct: (publishMode: "draft" | "published", pushToTelegram?: boolean) => Promise<void>;
  onOpenDraftsInStocks: () => void;
  onRestockExistingProduct: (product: Product) => void;
  onCreateCategory?: (cat: StoreCategory) => void;
  onStaffSetCategories: React.Dispatch<React.SetStateAction<StoreCategory[]>>;
}

export function ProductUploadStudio(props: ProductUploadStudioProps) {
  const {
    uploadFormRef,
    photoInputRef,
    language,
    isEn,
    isOwner,
    currentUser,
    activeScope,
    products,
    uploadDepartmentCategories,
    activeUploadCategoryObj,
    editingStudioProductId,
    resetUploadForm,
    newImages,
    newThumbnails,
    newImageLabels,
    bannerImageIndex,
    setBannerImageIndex,
    cardImageIndex,
    setCardImageIndex,
    activePreviewPhotoIdx,
    setActivePreviewPhotoIdx,
    aiLoading,
    aiNote,
    setAiNote,
    aiResult,
    aiSuggestedCategory,
    setAiSuggestedCategory,
    aiSuggestedSizes,
    pendingAiSplitGroups,
    splittingAiDrafts,
    autoSplitSummary,
    newDepartment,
    setNewDepartment,
    studioTargetDepartments,
    setStudioTargetDepartments,
    newName,
    setNewName,
    newNameAm,
    setNewNameAm,
    newBrand,
    setNewBrand,
    newCategory,
    setNewCategory,
    newSubcategory,
    setNewSubcategory,
    newPrice,
    setNewPrice,
    newCompareAtPrice,
    setNewCompareAtPrice,
    newQuantity,
    setNewQuantity,
    newBadge,
    setNewBadge,
    newColorsText,
    setNewColorsText,
    parsedUploadColors,
    selectedSizes,
    setSelectedSizes,
    quickSizeOptions,
    effectiveUploadSizes,
    customSizeInput,
    setCustomSizeInput,
    variantQuantities,
    setVariantQuantities,
    usesMatrixInventory,
    totalUploadQuantity,
    showSizeMatrixFold,
    setShowSizeMatrixFold,
    focusedMatrixSize,
    setFocusedMatrixSize,
    showDetailsFold,
    setShowDetailsFold,
    newFabric,
    setNewFabric,
    newPattern,
    setNewPattern,
    newDescription,
    setNewDescription,
    newDescriptionAm,
    setNewDescriptionAm,
    newCareInstructions,
    setNewCareInstructions,
    newStyleTags,
    setNewStyleTags,
    newSizeGuidance,
    newCustomizable,
    setNewCustomizable,
    savingProduct,
    handleUploadPhotos,
    handleRemoveUploadPhoto,
    handleTransformUploadPhoto,
    handleRemoveDuplicatePhotos,
    handleAnalyzeWithAi,
    handleKeepAiAsOne,
    handleSplitAiIntoDrafts,
    handleToggleUploadSize,
    handleAddCustomUploadSize,
    handleSaveProduct,
    onOpenDraftsInStocks,
    onRestockExistingProduct,
    onCreateCategory,
    onStaffSetCategories,
  } = props;

  const t = COPY[language];

  return (
    <div ref={uploadFormRef} className="grid w-full min-w-0 items-start gap-5 lg:grid-cols-12">
      {/* Left Column: Editorial Upload Studio Form */}
      <div className="min-w-0 space-y-4 lg:col-span-7">
        {/* Step 1: Compact Photo Upload Banner + AI Detection */}
        <section className="min-w-0 space-y-3.5 overflow-hidden rounded-2xl border border-border bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-charcoal">
                {isEn ? "Step 1 · Photos & AI" : "ደረጃ 1 · ፎቶ እና AI"}
              </h2>
              {editingStudioProductId && (
                <span className="inline-flex items-center gap-2 text-[11px] font-semibold text-accent-strong">
                  <span>· {isEn ? "Editing Draft" : "ረቂቅ በማረም ላይ"}</span>
                  <button
                    type="button"
                    onClick={() => resetUploadForm()}
                    className="text-[#DC2626] underline hover:opacity-80"
                  >
                    {isEn ? "Cancel" : "ተው"}
                  </button>
                </span>
              )}
            </div>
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
              e.target.value = "";
            }}
          />

          {newImages.length === 0 ? (
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="flex min-h-[84px] w-full items-center gap-3.5 rounded-xl border border-dashed border-[#D6D3CD] bg-background px-4 py-3 text-left transition-colors hover:border-accent-strong"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-charcoal text-accent">
                <Camera className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-charcoal">
                  {isEn ? "Tap to add product photos" : "የምርት ፎቶዎችን ለመጨመር ይንኩ"}
                </p>
                <p className="mt-0.5 text-[11px] text-[#71717A]">
                  {isEn
                    ? "Up to 8 photos · AI fills name, category & colors"
                    : "እስከ 8 ፎቶ · AI ስም፣ ምድብ እና ቀለም ይሞላል"}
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
                  {isEn ? "+ Photo" : "+ ፎቶ"}
                </span>
              </button>

              {newImages.map((src, idx) => (
                <div
                  key={`upload-thumb-${idx}`}
                  onClick={() => setActivePreviewPhotoIdx(idx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setActivePreviewPhotoIdx(idx);
                    }
                  }}
                  className={`relative h-20 w-20 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 transition-all ${
                    activePreviewPhotoIdx === idx
                      ? "border-accent-strong ring-2 ring-accent-strong/20"
                      : "border-border"
                  }`}
                >
                  <img
                    src={newThumbnails[idx] || src}
                    alt={`Upload ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                  {bannerImageIndex === idx ? (
                    <span className="absolute right-1 bottom-1 left-1 rounded bg-accent-strong px-1 py-0.5 text-center text-[8px] font-bold uppercase tracking-wide text-white">
                      {isEn ? "Banner" : "ባነር"}
                    </span>
                  ) : (
                    <>
                      {cardImageIndex === idx && (
                        <span className="absolute top-1 left-1 max-w-[calc(100%-28px)] truncate rounded bg-charcoal px-1 py-0.5 text-[8px] font-bold uppercase tracking-wide text-white">
                          {isEn ? "Card" : "ካርድ"}
                        </span>
                      )}
                      {newImageLabels[idx] && (
                        <span className="absolute right-1 bottom-1 left-1 truncate rounded bg-charcoal/85 px-1 py-0.5 text-center text-[9px] font-semibold text-white">
                          {newImageLabels[idx]}
                        </span>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    aria-label={`Remove photo ${idx + 1}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveUploadPhoto(idx);
                    }}
                    className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-charcoal/85 text-white hover:bg-[#DC2626]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {newImages.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => void handleTransformUploadPhoto(activePreviewPhotoIdx, "rotate")}
                className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-2.5 text-[11px] font-semibold text-charcoal hover:border-charcoal"
              >
                <RotateCw className="h-3.5 w-3.5 text-accent-strong" />
                <span>{isEn ? "Rotate 90°" : "አዙር 90°"}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleTransformUploadPhoto(activePreviewPhotoIdx, "crop34")}
                className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-2.5 text-[11px] font-semibold text-charcoal hover:border-charcoal"
              >
                <Crop className="h-3.5 w-3.5 text-accent-strong" />
                <span>{isEn ? "Crop 3:4" : "ክረፕ 3:4"}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleTransformUploadPhoto(activePreviewPhotoIdx, "studio")}
                className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-2.5 text-[11px] font-semibold text-charcoal hover:border-charcoal"
              >
                <Wand2 className="h-3.5 w-3.5 text-accent-strong" />
                <span>{isEn ? "Studio Polish" : "ስቱዲዮ ፖሊሽ"}</span>
              </button>
              {newImages.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setBannerImageIndex((cur) =>
                        cur === activePreviewPhotoIdx ? null : activePreviewPhotoIdx,
                      )
                    }
                    className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-semibold transition-colors ${
                      bannerImageIndex === activePreviewPhotoIdx
                        ? "border-accent-strong bg-accent-soft text-accent-strong"
                        : "border-border bg-background text-charcoal hover:border-charcoal"
                    }`}
                  >
                    <span>
                      {bannerImageIndex === activePreviewPhotoIdx
                        ? isEn
                          ? "Banner ✓"
                          : "ባነር ✓"
                        : isEn
                          ? "Set as Banner"
                          : "ለባነር"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCardImageIndex((cur) =>
                        cur === activePreviewPhotoIdx ? null : activePreviewPhotoIdx,
                      )
                    }
                    className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-semibold transition-colors ${
                      cardImageIndex === activePreviewPhotoIdx
                        ? "border-charcoal bg-charcoal text-white"
                        : "border-border bg-background text-charcoal hover:border-charcoal"
                    }`}
                  >
                    <span>
                      {cardImageIndex === activePreviewPhotoIdx
                        ? isEn
                          ? "Card ✓"
                          : "ካርድ ✓"
                        : isEn
                          ? "Set as Card"
                          : "ለካርድ"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemoveDuplicatePhotos()}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-2.5 text-[11px] font-semibold text-[#52525B] hover:border-charcoal hover:text-charcoal"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{isEn ? "Clean Duplicates" : "ተደጋጋሚ አጥፋ"}</span>
                  </button>
                </>
              )}
            </div>
          )}

          {(() => {
            const queryName = newName.trim().toLowerCase();
            if (queryName.length < 4) return null;
            const tokens = queryName.split(/\s+/).filter((tk) => tk.length >= 3);
            if (tokens.length === 0) return null;
            const dupMatch = products.find((p) => {
              if (p.id === editingStudioProductId) return false;
              if (p.status !== "published") return false;
              if (newDepartment && p.department !== newDepartment) return false;
              const pName = String(p.name || "").toLowerCase();
              return tokens.every((tk) => pName.includes(tk));
            });
            if (!dupMatch) return null;
            const totalStock = (dupMatch.variants || []).reduce(
              (s, v) => s + Math.max(0, Number(v.stock || 0)),
              0,
            );
            return (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] px-3 py-2 text-[11px]">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-[#92400E]">
                    {isEn
                      ? `Already in Catalog: "${dupMatch.name}" (${totalStock} in stock)`
                      : `በካታሎግ ውስጥ አለ: "${dupMatch.name}" (${totalStock} በክምችት)`}
                  </p>
                  <p className="text-[#78350F]">
                    {isEn
                      ? "Avoid duplicate cards — open the published item to restock or add new colors."
                      : "ተደጋጋሚ ካርድ ለማስወገድ የታተመውን ምርት ይክፈቱ።"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRestockExistingProduct(dupMatch)}
                  className="min-h-[34px] shrink-0 rounded-lg bg-[#92400E] px-3 font-bold text-white hover:bg-[#78350F]"
                >
                  {isEn ? "Restock Existing" : "ያለውን አድስ"}
                </button>
              </div>
            );
          })()}

          {/* Gemini AI Detection + Hint */}
          <div className="space-y-2.5 border-t border-border pt-3">
            <input
              value={aiNote}
              onChange={(e) => setAiNote(e.target.value)}
              placeholder={
                isEn
                  ? "Optional AI hint (e.g. Women Kemis)…"
                  : "የAI ፍንጭ (አማራጭ፣ ለምሳሌ ቀሚስ)…"
              }
              className="min-h-[42px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
            />

            <button
              type="button"
              disabled={aiLoading || splittingAiDrafts || newImages.length === 0}
              onClick={() => void handleAnalyzeWithAi()}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-charcoal px-4 text-xs font-bold text-white transition-colors hover:bg-accent-strong disabled:opacity-50"
            >
              {aiLoading ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4 text-accent" />
              )}
              <span>
                {aiLoading
                  ? isEn
                    ? "Identifying..."
                    : "በመለየት ላይ..."
                  : isEn
                    ? "Identify with AI"
                    : "በAI ለይ"}
              </span>
            </button>

            {pendingAiSplitGroups && pendingAiSplitGroups.length > 1 && (
              <div className="space-y-2.5 rounded-xl border border-accent-strong/40 bg-accent-soft/35 p-3 text-[11px]">
                <p className="font-bold text-charcoal">
                  {isEn
                    ? `AI detected ${pendingAiSplitGroups.length} different products`
                    : `AI ${pendingAiSplitGroups.length} የተለያዩ ምርቶችን ለይቷል`}
                </p>
                <div className="space-y-1">
                  {pendingAiSplitGroups.map((g, gIdx) => (
                    <div
                      key={`pending-group-${gIdx}`}
                      className="flex items-center justify-between gap-2 text-[11px] text-charcoal"
                    >
                      <span className="truncate font-medium">
                        {gIdx + 1}. {isEn ? g.name : g.nameAm || g.name} · {g.photoCount}{" "}
                        {isEn ? (g.photoCount === 1 ? "photo" : "photos") : "ፎቶ"}
                      </span>
                      {g.colors.length > 0 && (
                        <span className="shrink-0 text-[#52525B]">
                          {g.colors.slice(0, 2).join(", ")}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={splittingAiDrafts}
                    onClick={handleKeepAiAsOne}
                    className="inline-flex min-h-[42px] items-center justify-center whitespace-nowrap rounded-xl border border-border bg-white px-3 text-xs font-bold text-charcoal transition-colors hover:border-charcoal disabled:opacity-50"
                  >
                    {isEn ? "Keep as 1 Product" : "በ1 ምርት አቆይ"}
                  </button>
                  <button
                    type="button"
                    disabled={splittingAiDrafts}
                    onClick={() => void handleSplitAiIntoDrafts()}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-charcoal px-3 text-xs font-bold text-white transition-colors hover:bg-accent-strong disabled:opacity-50"
                  >
                    {splittingAiDrafts ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Layers className="h-3.5 w-3.5 text-accent" />
                    )}
                    <span>
                      {splittingAiDrafts
                        ? isEn
                          ? "Splitting..."
                          : "በመከፋፈል ላይ..."
                        : isEn
                          ? `Split into ${pendingAiSplitGroups.length} Drafts`
                          : `ወደ ${pendingAiSplitGroups.length} ረቂቆች ክፋፍል`}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {aiResult && (
              <div className="space-y-2 rounded-xl border border-border bg-background px-3 py-2 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-charcoal">
                    {aiResult.aiSource?.label || "Gemini 4 Hydrogen"}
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

                {!activeScope && (() => {
                  const rawDeptText = String(aiResult.department || "").toLowerCase();
                  const tagText = (aiResult.styleTags || []).join(" ").toLowerCase();
                  const looksUnisex =
                    rawDeptText.includes("unisex") ||
                    tagText.includes("unisex") ||
                    /sneaker|trainer|hoodie|t-shirt|tee|backpack/.test(
                      String(aiResult.name || "").toLowerCase(),
                    );
                  if (!looksUnisex) return null;
                  const isBoth =
                    studioTargetDepartments.includes("Women") &&
                    studioTargetDepartments.includes("Men");
                  return (
                    <div className="flex flex-col gap-1.5 rounded-lg border border-accent-strong/30 bg-accent-soft/40 px-2.5 py-2 sm:flex-row sm:items-center sm:justify-between">
                      <span className="font-semibold text-charcoal">
                        {isEn
                          ? "Unisex item detected — show in both Women & Men?"
                          : "ለሴቶችም ለወንዶችም የሚሆን — በሁለቱም ይታይ?"}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (!newDepartment) setNewDepartment("Women");
                            setStudioTargetDepartments(["Women", "Men"]);
                          }}
                          className={
                            isBoth
                              ? "rounded-md bg-charcoal px-2.5 py-1 font-bold text-white"
                              : "rounded-md border border-border bg-white px-2.5 py-1 font-semibold text-charcoal"
                          }
                        >
                          {isEn ? "Women + Men" : "ሴቶች + ወንዶች"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const keepDept = newDepartment || "Women";
                            setNewDepartment(keepDept);
                            setStudioTargetDepartments([keepDept]);
                          }}
                          className={
                            !isBoth
                              ? "rounded-md bg-charcoal px-2.5 py-1 font-bold text-white"
                              : "rounded-md border border-border bg-white px-2.5 py-1 font-semibold text-charcoal"
                          }
                        >
                          {isEn ? `${newDepartment || "Women"} Only` : "አንድ ክፍል ብቻ"}
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {Array.isArray(aiResult.createdCategories) && aiResult.createdCategories.length > 0 && (
                  <div className="space-y-1 border-t border-border pt-2">
                    <p className="font-semibold text-[#1F7A4D]">
                      {isEn
                        ? `Smart category saved (${aiResult.createdCategories.length})`
                        : `አዲስ ምድብ ተቀምጧል (${aiResult.createdCategories.length})`}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {aiResult.createdCategories.map((cat, cIdx) => (
                        <span
                          key={`ai-saved-cat-${cIdx}`}
                          className="inline-flex max-w-full items-center gap-1 rounded-md border border-[#1F7A4D]/25 bg-[#1F7A4D]/8 px-2 py-0.5 text-[11px] font-medium text-[#1F7A4D]"
                        >
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          <span className="truncate">
                            {isEn ? cat.name : cat.nameAm || cat.name}
                            {cat.subcategory ? ` › ${cat.subcategory}` : ""}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {((aiResult.webComparisonSummary || aiResult.webComparisonSummaryAm) ||
                  (Array.isArray(aiResult.onlineMatches) && aiResult.onlineMatches.length > 0)) && (
                  <div className="min-w-0 space-y-1.5 border-t border-border pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-semibold text-charcoal">
                        {isEn ? "SHEIN / Shopify Comparison" : "SHEIN / Shopify ንጽጽር"}
                      </span>
                      {aiResult.webDetectedBrand && (
                        <span className="max-w-full truncate rounded-md border border-border bg-white px-1.5 py-0.5 text-[10px] font-semibold text-charcoal">
                          {isEn ? `Brand: ${aiResult.webDetectedBrand}` : `ብራንድ: ${aiResult.webDetectedBrand}`}
                        </span>
                      )}
                    </div>
                    {(isEn
                      ? aiResult.webComparisonSummary || aiResult.webComparisonSummaryAm
                      : aiResult.webComparisonSummaryAm || aiResult.webComparisonSummary) && (
                      <p className="break-words text-[11px] leading-relaxed text-[#52525B]">
                        {isEn
                          ? aiResult.webComparisonSummary || aiResult.webComparisonSummaryAm
                          : aiResult.webComparisonSummaryAm || aiResult.webComparisonSummary}
                      </p>
                    )}
                    {Array.isArray(aiResult.onlineMatches) && aiResult.onlineMatches.length > 0 && (
                      <div className="space-y-1">
                        {aiResult.onlineMatches
                          .filter((m) => /^https?:\/\//i.test(String(m?.uri || "")))
                          .slice(0, 6)
                          .map((match, mIdx) => (
                            <a
                              key={`ai-match-${mIdx}`}
                              href={match.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex min-w-0 items-start justify-between gap-2 rounded-lg border border-border bg-white px-2.5 py-1.5 text-left transition-colors hover:border-accent-strong"
                            >
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex min-w-0 items-center gap-1.5">
                                  <span
                                    className={
                                      match.source === "SHEIN"
                                        ? "shrink-0 rounded bg-[#24242C] px-1.5 py-0.5 text-[10px] font-bold text-white"
                                        : match.source === "Shopify"
                                          ? "shrink-0 rounded bg-[#1F7A4D] px-1.5 py-0.5 text-[10px] font-bold text-white"
                                          : "shrink-0 rounded bg-[#ECE8E2] px-1.5 py-0.5 text-[10px] font-bold text-[#24242C]"
                                    }
                                  >
                                    {match.source || "Web"}
                                  </span>
                                  <span className="min-w-0 truncate text-[11px] font-semibold text-charcoal">
                                    {match.title}
                                  </span>
                                </div>
                                {(match.brand || match.priceText || match.snippet) && (
                                  <p className="break-words text-[10px] text-[#71717A]">
                                    {[match.brand, match.priceText, match.snippet]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </p>
                                )}
                              </div>
                              <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D9741F]" />
                            </a>
                          ))}
                      </div>
                    )}
                  </div>
                )}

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
                            {d.colors.slice(0, 3).join(", ")}
                          </span>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={onOpenDraftsInStocks}
                      className="inline-flex min-h-[34px] items-center rounded-lg border border-border bg-white px-2.5 text-[11px] font-bold text-charcoal hover:border-accent-strong"
                    >
                      {isEn ? "Open Drafts in Stocks" : "ረቂቆችን በክምችት ክፈት"}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Step 2: Core Product Info, Manual Price & Real Quantity */}
        <section className="min-w-0 space-y-4 overflow-hidden rounded-2xl border border-border bg-white p-4 sm:p-5">
          <div className="border-b border-border pb-2.5">
            <h2 className="text-sm font-bold text-charcoal">
              {isEn ? "Step 2 · Details, Price & Quantity" : "ደረጃ 2 · ዝርዝር፣ ዋጋ እና ብዛት"}
            </h2>
            <p className="text-[11px] text-[#71717A]">
              {isEn
                ? "Enter real ETB price & quantity. Select the actual sizes or choose Free size."
                : "ትክክለኛ ዋጋ (ብር) እና ብዛት ያስገቡ። ትክክለኛ መጠኖችን ይምረጡ ወይም Free size በግልጽ ይምረጡ።"}
            </p>
          </div>

          <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-charcoal">
                  {t.productName} *
                </label>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={isEn ? "e.g. Modern Habesha Kemis" : "ለምሳሌ Modern Habesha Kemis"}
                  className="min-h-[42px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                />
              </div>

              {/* Progressive disclosure Amharic Copy Accordion */}
              {(() => {
                const [showAmharicFold, setShowAmharicFold] = React.useState(Boolean(newNameAm.trim() || newDescriptionAm.trim()));
                const hasAmharicContent = Boolean(newNameAm.trim() || newDescriptionAm.trim());
                return (
                  <div className="overflow-hidden rounded-xl border border-border bg-background/60">
                    <button
                      type="button"
                      onClick={() => setShowAmharicFold((v) => !v)}
                      className="flex min-h-[42px] w-full items-center justify-between px-3.5 py-2 text-left text-xs font-semibold text-charcoal"
                    >
                      <span className="flex items-center gap-2">
                        <span>{isEn ? "Amharic Copy (አማ) · Optional" : "የአማርኛ ጽሁፍ (አማ)"}</span>
                        {hasAmharicContent && (
                          <span className="rounded-full bg-accent px-1.5 py-0.5 font-mono text-[9px] font-bold text-charcoal">
                            {isEn ? "Filled" : "ተሞልቷል"}
                          </span>
                        )}
                      </span>
                      {showAmharicFold ? (
                        <ChevronDown className="h-4 w-4 text-[#71717A]" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-[#71717A]" />
                      )}
                    </button>
                    {showAmharicFold && (
                      <div className="space-y-3 border-t border-border p-3.5">
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                            {t.productNameAm}
                          </label>
                          <input
                            value={newNameAm}
                            onChange={(e) => setNewNameAm(e.target.value)}
                            placeholder="ለምሳሌ ዘመናዊ ሀበሻ ቀሚስ"
                            className="min-h-[40px] w-full rounded-xl border border-border bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                            {isEn ? "Amharic Description (አማርኛ መግለጫ)" : "የአማርኛ መግለጫ"}
                          </label>
                          <textarea
                            rows={2}
                            value={newDescriptionAm}
                            onChange={(e) => setNewDescriptionAm(e.target.value)}
                            placeholder="AI የአማርኛ መግለጫውን በራስ-ሰር ይሞላል…"
                            className="w-full rounded-xl border border-border bg-white p-2.5 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-charcoal">
                  {t.department}
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-1.5">
                  {(["Women", "Men", "Unisex", "Kids"] as const).map((mode) => {
                    const active = activeScope
                      ? activeScope === mode
                      : mode === "Unisex"
                        ? studioTargetDepartments.includes("Women") &&
                          studioTargetDepartments.includes("Men")
                        : studioTargetDepartments.length === 1 &&
                          studioTargetDepartments[0] === mode;
                    const isLockedOut = Boolean(activeScope && activeScope !== mode);
                    const label =
                      mode === "Unisex"
                        ? isEn
                          ? "Unisex"
                          : "ሁለቱም"
                        : mode === "Women"
                          ? t.women
                          : mode === "Men"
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
                          if (mode === "Unisex") {
                            setNewDepartment("Women");
                            setStudioTargetDepartments(["Women", "Men"]);
                          } else {
                            setNewDepartment(mode);
                            setStudioTargetDepartments([mode]);
                            setNewCategory("");
                            setNewSubcategory("");
                          }
                        }}
                        className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-45 ${
                          active
                            ? "border-charcoal bg-charcoal text-white"
                            : "border-border bg-background text-charcoal hover:border-accent-strong"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={`grid gap-3 ${activeUploadCategoryObj ? "sm:grid-cols-2" : "grid-cols-1"}`}>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-charcoal">
                    {t.categoryLabel}
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      setNewCategory(nextCat);
                      if (nextCat) setAiSuggestedCategory("");
                      const nextObj = uploadDepartmentCategories.find(
                        (c) => c.name === nextCat,
                      );
                      if (
                        newSubcategory &&
                        nextObj &&
                        !nextObj.subcategories.some(
                          (s) => s.toLowerCase() === newSubcategory.trim().toLowerCase(),
                        )
                      ) {
                        setNewSubcategory("");
                      }
                    }}
                    className="min-h-[42px] w-full rounded-xl border border-border bg-background px-2.5 text-xs font-semibold text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  >
                    <option value="" disabled>
                      {isEn ? "Select category" : "ምድብ ይምረጡ"}
                    </option>
                    {uploadDepartmentCategories.map((cat) => (
                      <option key={cat.id} value={cat.name}>
                        {isEn ? cat.name : cat.nameAm}
                      </option>
                    ))}
                  </select>
                </div>

                {activeUploadCategoryObj && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-charcoal">
                      {t.subcategoryLabel}
                    </label>
                    <select
                      value={newSubcategory}
                      onChange={(e) => setNewSubcategory(e.target.value)}
                      className="min-h-[42px] w-full rounded-xl border border-border bg-background px-2.5 text-xs font-semibold text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                    >
                      <option value="">
                        {isEn ? "— Select subcategory (optional) —" : "— ንዑስ ምድብ (አማራጭ) —"}
                      </option>
                      {activeUploadCategoryObj.subcategories.map((sub) => (
                        <option key={`upload-sub-${sub}`} value={sub}>
                          {sub}
                        </option>
                      ))}
                      {newSubcategory.trim() &&
                        !activeUploadCategoryObj.subcategories.some(
                          (s) => s.toLowerCase() === newSubcategory.trim().toLowerCase(),
                        ) && <option value={newSubcategory.trim()}>{newSubcategory.trim()}</option>}
                    </select>
                  </div>
                )}
              </div>

              {aiSuggestedCategory && !newCategory && (activeScope || newDepartment) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent-strong/30 bg-accent-soft/40 px-2.5 py-1.5 text-[11px]">
                  <span className="font-medium text-charcoal">
                    {isEn
                      ? `AI suggested category "${aiSuggestedCategory}"`
                      : `AI "${aiSuggestedCategory}" ምድብ ጠቁሟል`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const targetDept = (activeScope ||
                        newDepartment ||
                        "Women") as BranchDepartment;
                      const createdCat: StoreCategory = {
                        id: `cat-${Date.now()}`,
                        name: aiSuggestedCategory,
                        nameAm: aiSuggestedCategory,
                        department: targetDept,
                        subcategories: newSubcategory.trim() ? [newSubcategory.trim()] : [],
                        accentColor: "#0B0B0A",
                        isCustom: true,
                      };
                      if (onCreateCategory) onCreateCategory(createdCat);
                      else onStaffSetCategories((prev) => [...prev, createdCat]);
                      setNewCategory(aiSuggestedCategory);
                      setAiSuggestedCategory("");
                    }}
                    className="inline-flex min-h-[28px] items-center rounded-lg bg-charcoal px-2.5 text-[11px] font-bold text-white hover:bg-accent-strong"
                  >
                    {isEn ? "+ Add & Select" : "+ አክል እና ምረጥ"}
                  </button>
                </div>
              )}
            </div>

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
                  className="min-h-[42px] w-full rounded-xl border border-border bg-background px-3 font-mono text-sm font-bold text-charcoal tabular-nums focus:border-accent-strong focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center justify-between gap-1 text-xs font-semibold text-charcoal">
                  <span className="truncate">{isEn ? "Quantity *" : "ብዛት *"}</span>
                  <span className="shrink-0 text-[10px] font-medium text-[#71717A]">
                    {selectedSizes.length === 0
                      ? FREE_SIZE_LABEL
                      : `${selectedSizes.length} ${isEn ? "sizes" : "መጠን"}`}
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
                      {isEn ? "Total" : "ድምር"}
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
                    placeholder={isEn ? "Enter real qty" : "ብዛት ያስገቡ"}
                    className="min-h-[42px] w-full rounded-xl border border-border bg-background px-3 font-mono text-sm font-bold text-charcoal tabular-nums focus:border-accent-strong focus:bg-white focus:outline-none"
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
                    ? "AI fills colors from photo (e.g. Red, Black)"
                    : "AI ቀለሞችን ይሞላል (ለምሳሌ ቀይ፣ ጥቁር)"
                }
                className="min-h-[40px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
              />
            </div>

            {/* Multi-Color Free Size Quick Quantities */}
            {selectedSizes.length === 0 && parsedUploadColors.length > 1 && (
              <div className="space-y-2 rounded-xl border border-border bg-background/70 p-3">
                <p className="text-[11px] font-semibold text-charcoal">
                  {isEn ? "Quantity by Color (Free size)" : "ብዛት በቀለም (Free size)"}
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
                          value={variantQuantities[key] ?? ""}
                          onChange={(e) =>
                            setVariantQuantities((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }))
                          }
                          placeholder="0"
                          className="h-8 w-14 shrink-0 rounded-md border border-border bg-background px-1.5 text-center font-mono text-xs font-bold text-charcoal tabular-nums focus:border-accent-strong focus:bg-white focus:outline-none"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quick Size Tab */}
            <div className="space-y-2 pt-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-charcoal">
                  {isEn ? "Sizes (Quick Select)" : "መጠኖች (ፈጣን ምርጫ)"}
                </span>
                {aiSuggestedSizes.length > 0 &&
                  !(
                    aiSuggestedSizes.length === 1 &&
                    aiSuggestedSizes[0].toLowerCase() === "free size"
                  ) && (
                    <button
                      type="button"
                      onClick={() => {
                        const clean = aiSuggestedSizes.filter(
                          (s) =>
                            s.toLowerCase() !== "free size" &&
                            s.toLowerCase() !== "standard",
                        );
                        setSelectedSizes(clean);
                        if (clean.length > 0) {
                          setFocusedMatrixSize(clean[0]);
                          setShowSizeMatrixFold(true);
                        }
                      }}
                      className="text-[11px] font-semibold text-accent-strong hover:underline"
                    >
                      {isEn ? "Use AI sizes" : "የAI መጠኖችን ተጠቀም"}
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
                      onClick={() => {
                        handleToggleUploadSize(sz);
                        setFocusedMatrixSize(sz);
                        if (sz !== FREE_SIZE_LABEL) setShowSizeMatrixFold(true);
                      }}
                      className={`min-h-[36px] whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                        active
                          ? "border-charcoal bg-charcoal text-white"
                          : "border-border bg-background text-charcoal hover:border-accent-strong"
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Folded Size & Color Matrix */}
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
                <div className="flex items-center gap-2">
                  <input
                    value={customSizeInput}
                    onChange={(e) => setCustomSizeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddCustomUploadSize();
                      }
                    }}
                    placeholder={isEn ? "Add custom size (e.g. 40, 3XL)…" : "ሌላ መጠን (ለምሳሌ 40)…"}
                    className="min-h-[38px] min-w-0 flex-1 rounded-lg border border-border bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomUploadSize}
                    className="min-h-[38px] shrink-0 whitespace-nowrap rounded-lg bg-charcoal px-3 text-xs font-semibold text-white hover:bg-accent-strong"
                  >
                    + {isEn ? "Size" : "መጠን"}
                  </button>
                </div>

                {(() => {
                  const activeMatSize = effectiveUploadSizes.includes(focusedMatrixSize)
                    ? focusedMatrixSize
                    : effectiveUploadSizes[0] || FREE_SIZE_LABEL;
                  return (
                    <div className="space-y-2">
                      {effectiveUploadSizes.length > 1 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {effectiveUploadSizes.map((sz) => {
                            const szTotal = parsedUploadColors.reduce(
                              (acc, col) =>
                                acc + Math.max(0, Number(variantQuantities[`${sz}:::${col}`] || 0)),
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
                                    ? "inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-charcoal px-2.5 text-xs font-bold text-white"
                                    : "inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-border bg-white px-2.5 text-xs font-semibold text-charcoal hover:border-accent-strong"
                                }
                              >
                                <span>{sz}</span>
                                {szTotal > 0 && (
                                  <span
                                    className={
                                      isCurrent
                                        ? "rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] text-charcoal tabular-nums"
                                        : "rounded bg-background px-1.5 py-0.5 font-mono text-[10px] text-[#52525B] tabular-nums"
                                    }
                                  >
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
                          const value = !usesMatrixInventory
                            ? newQuantity
                            : variantQuantities[rowKey] ?? "";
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
                                className="h-9 w-20 shrink-0 rounded-lg border border-border bg-background px-2 text-center font-mono text-xs font-bold text-charcoal tabular-nums focus:border-accent-strong focus:bg-white focus:outline-none"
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

          {/* Folded Optional Details */}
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
                    ? "Optional Details (Compare Price, Brand, Description)"
                    : "ተጨማሪ ዝርዝር (የቀድሞ ዋጋ፣ ብራንድ፣ መግለጫ)"}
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
                    {isEn ? "Compare Price (ETB, optional)" : "የቀድሞ ዋጋ (ብር፣ አማራጭ)"}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={newCompareAtPrice}
                    onChange={(e) => setNewCompareAtPrice(e.target.value)}
                    placeholder={isEn ? "Original price if discounted" : "ቅናሽ ካለው የቀድሞ ዋጋ"}
                    className="min-h-[40px] w-full rounded-xl border border-border bg-white px-3 font-mono text-xs text-charcoal tabular-nums focus:border-accent-strong focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                    {isEn ? "Brand" : "ብራንድ"}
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
                    {isEn ? "Custom Subcategory (override)" : "ሌላ ንዑስ ምድብ (አማራጭ)"}
                  </label>
                  <input
                    value={newSubcategory}
                    onChange={(e) => setNewSubcategory(e.target.value)}
                    placeholder={isEn ? "e.g. Evening, Casual" : "ለምሳሌ ዘመናዊ"}
                    className="min-h-[40px] w-full rounded-xl border border-border bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                    {isEn ? "Badge" : "መለያ ባጅ"}
                  </label>
                  <select
                    value={newBadge ?? "New"}
                    onChange={(e) => setNewBadge(e.target.value as Product["badge"])}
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
                    {isEn ? "Fabric / Material" : "የጨርቅ አይነት"}
                  </label>
                  <input
                    value={newFabric}
                    onChange={(e) => setNewFabric(e.target.value)}
                    placeholder={isEn ? "e.g. 100% Cotton Linen" : "ለምሳሌ 100% ጥጥ"}
                    className="min-h-[40px] w-full rounded-xl border border-border bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                    {isEn ? "Pattern / Style Tags" : "መለያ ቃላት"}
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
                    {isEn ? "Product Description (English)" : "የምርት መግለጫ (እንግሊዝኛ)"}
                  </label>
                  <textarea
                    rows={2}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder={
                      isEn
                        ? "AI fills description automatically; refine if needed…"
                        : "AI መግለጫውን በራስ-ሰር ይሞላል…"
                    }
                    className="w-full rounded-xl border border-border bg-white p-2.5 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                    {isEn ? "Amharic Description (አማርኛ መግለጫ)" : "የአማርኛ መግለጫ"}
                  </label>
                  <textarea
                    rows={2}
                    value={newDescriptionAm}
                    onChange={(e) => setNewDescriptionAm(e.target.value)}
                    placeholder={
                      isEn
                        ? "AI fills Amharic description automatically; refine if needed…"
                        : "AI የአማርኛ መግለጫውን በራስ-ሰር ይሞላል…"
                    }
                    className="w-full rounded-xl border border-border bg-white p-2.5 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                    {isEn ? "Care Instructions" : "የአጠባበቅ መመሪያ"}
                  </label>
                  <textarea
                    rows={2}
                    value={newCareInstructions}
                    onChange={(e) => setNewCareInstructions(e.target.value)}
                    placeholder={
                      isEn
                        ? "Optional (e.g. Hand wash cold, iron low)…"
                        : "አማራጭ (ለምሳሌ፦ በቀዝቃዛ ውሃ ይጠቡ)…"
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
                  <span>{isEn ? "Allow custom tailoring note" : "ልዩ ስፌት ማስታወሻ ይፍቀዱ"}</span>
                </label>
              </div>
            )}
          </div>

          {/* Publish Actions */}
          <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:items-center sm:gap-2.5">
            <button
              type="button"
              disabled={savingProduct}
              onClick={() => void handleSaveProduct("draft")}
              className="inline-flex min-h-[44px] min-w-0 items-center justify-center rounded-xl border border-border bg-background px-2.5 text-[11.5px] font-bold text-charcoal hover:border-charcoal disabled:opacity-50 sm:flex-1 sm:whitespace-nowrap sm:px-3 sm:text-xs"
            >
              <span className="truncate">{t.addDraft}</span>
            </button>
            <button
              type="button"
              disabled={savingProduct}
              onClick={() => void handleSaveProduct("published")}
              className="inline-flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-xl bg-charcoal px-2.5 text-[11.5px] font-bold text-white transition-colors hover:bg-accent-strong disabled:opacity-50 sm:flex-[2] sm:gap-2 sm:whitespace-nowrap sm:px-4 sm:text-xs"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />
              <span className="truncate">{isOwner ? t.publishNow : t.verifyPublish}</span>
            </button>
            {(isOwner || currentUser.permissions?.approve_products) && (
              <button
                type="button"
                disabled={savingProduct}
                onClick={() => void handleSaveProduct("published", true)}
                className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0088cc] px-3.5 text-xs font-bold text-white transition-colors hover:bg-[#0077b5] disabled:opacity-50 sm:col-span-1 sm:flex-1"
              >
                <Share2 className="h-3.5 w-3.5 shrink-0" />
                <span>{isEn ? "Publish + Telegram" : "አትም + ቴሌግራም"}</span>
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Right Column: Sticky Live Storefront Preview */}
      <div className="min-w-0 lg:sticky lg:top-4 lg:col-span-5">
        <LiveStorefrontPreview
          language={language}
          newName={newName}
          newNameAm={newNameAm}
          newDepartment={newDepartment}
          studioTargetDepartments={studioTargetDepartments}
          newCategory={newCategory}
          newSubcategory={newSubcategory}
          newBrand={newBrand}
          newPrice={newPrice}
          newCompareAtPrice={newCompareAtPrice}
          newBadge={newBadge}
          newImages={newImages}
          newThumbnails={newThumbnails}
          newImageLabels={newImageLabels}
          activePreviewPhotoIdx={activePreviewPhotoIdx}
          setActivePreviewPhotoIdx={setActivePreviewPhotoIdx}
          parsedUploadColors={parsedUploadColors}
          effectiveUploadSizes={effectiveUploadSizes}
          totalUploadQuantity={totalUploadQuantity}
          newFabric={newFabric}
          newPattern={newPattern}
          newDescription={newDescription}
          newDescriptionAm={newDescriptionAm}
          newCareInstructions={newCareInstructions}
          newSizeGuidance={newSizeGuidance}
          newCustomizable={newCustomizable}
        />
      </div>
    </div>
  );
}
