import React, { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  MoreHorizontal,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Table2,
  Trash2,
  Upload,
} from "lucide-react";
import {
  colorSwatchHex,
  COPY,
  getProductThumbnail,
  isMockupProduct,
  matchesCategoryFilter,
  type BranchDepartment,
  type BranchInfo,
  type Department,
  type Language,
  type Product,
  type ProductVariant,
  type StockMovement,
  type StoreCategory,
} from "../../../data/belikaCatalog";
import {
  BADGE_OPTIONS,
  type StocksLayoutMode,
  type StocksSortBy,
  type StocksViewMode,
} from "./inventoryConstants";

export interface BulkEditPatch {
  priceMode: "keep" | "fixed" | "percent";
  priceValue: string;
  badge: "" | NonNullable<Product["badge"]>;
  category: string;
}

export interface StocksManagerTabProps {
  language: Language;
  isEn: boolean;
  isOwner: boolean;
  canManageCategories: boolean;
  activeScope: BranchDepartment | null;
  authToken: string | null;
  products: Product[];
  categories: StoreCategory[];
  branches?: Record<BranchDepartment, BranchInfo>;
  filteredStockProducts: Product[];
  pendingApprovalProducts: Product[];
  rejectedCount: number;
  deptCounts: Record<Department, number>;
  effectiveStockDept: Department;
  stocksViewMode: StocksViewMode;
  setStocksViewMode: React.Dispatch<React.SetStateAction<StocksViewMode>>;
  stocksLayoutMode: StocksLayoutMode;
  setStocksLayoutMode: React.Dispatch<React.SetStateAction<StocksLayoutMode>>;
  stocksSortBy: StocksSortBy;
  setStocksSortBy: React.Dispatch<React.SetStateAction<StocksSortBy>>;
  setDeptFilter: React.Dispatch<React.SetStateAction<Department>>;
  catViewDept: BranchDepartment;
  setCatViewDept: React.Dispatch<React.SetStateAction<BranchDepartment>>;
  catDepartment: BranchDepartment;
  setCatDepartment: React.Dispatch<React.SetStateAction<BranchDepartment>>;
  catName: string;
  setCatName: React.Dispatch<React.SetStateAction<string>>;
  catNameAm: string;
  setCatNameAm: React.Dispatch<React.SetStateAction<string>>;
  catSubcategories: string;
  setCatSubcategories: React.Dispatch<React.SetStateAction<string>>;
  catAccent: string;
  setCatAccent: React.Dispatch<React.SetStateAction<string>>;
  showAddCategoryForm: boolean;
  setShowAddCategoryForm: React.Dispatch<React.SetStateAction<boolean>>;
  showEmptyCategories: boolean;
  setShowEmptyCategories: React.Dispatch<React.SetStateAction<boolean>>;
  strictDepartmentCategories: StoreCategory[];
  selectedCategoryFilter: string;
  setSelectedCategoryFilter: React.Dispatch<React.SetStateAction<string>>;
  approvalFilter: "all" | "pending_approval" | "rejected";
  setApprovalFilter: React.Dispatch<React.SetStateAction<"all" | "pending_approval" | "rejected">>;
  lowStockOnly: boolean;
  setLowStockOnly: React.Dispatch<React.SetStateAction<boolean>>;
  searchQuery: string;
  setSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  expandedProducts: Record<string, boolean>;
  setExpandedProducts: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  expandedSizes: Record<string, boolean>;
  setExpandedSizes: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  addColorInputs: Record<string, { color: string; stock: string }>;
  setAddColorInputs: React.Dispatch<
    React.SetStateAction<Record<string, { color: string; stock: string }>>
  >;
  expandedCardMenuId: string | null;
  setExpandedCardMenuId: React.Dispatch<React.SetStateAction<string | null>>;
  deletingProductId: string | null;
  setDeletingProductId: React.Dispatch<React.SetStateAction<string | null>>;
  rejectingProductId: string | null;
  setRejectingProductId: React.Dispatch<React.SetStateAction<string | null>>;
  rejectNotes: Record<string, string>;
  setRejectNotes: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  approvingProductId: string | null;
  setApprovingProductId: React.Dispatch<React.SetStateAction<string | null>>;
  selectedProductIds: string[];
  setSelectedProductIds: React.Dispatch<React.SetStateAction<string[]>>;
  isBulkApproving: boolean;
  isBulkSaving: boolean;
  pullingTelegram: boolean;
  setPullingTelegram: React.Dispatch<React.SetStateAction<boolean>>;
  togglingHideDemo: boolean;
  setTogglingHideDemo: React.Dispatch<React.SetStateAction<boolean>>;
  setConfirmClearUploadedModal: React.Dispatch<React.SetStateAction<boolean>>;
  onOpenCsvModal: () => void;
  setPreviewProduct: React.Dispatch<React.SetStateAction<Product | null>>;
  departmentLabel: (dep: Department) => string;
  handleAddCategory: (e: React.FormEvent) => void;
  handleStartEditingProduct: (product: Product) => void;
  handleDeleteProductInternal: (productId: string) => Promise<void>;
  handleBulkDeleteProducts: (productIds: string[]) => Promise<void>;
  handleBulkEditProducts: (productIds: string[], patch: BulkEditPatch) => Promise<boolean>;
  handleBulkApproveDrafts: (push: boolean) => Promise<void>;
  handleApproveAndPushProduct: (
    p: Product,
    push: boolean,
  ) => Promise<{ approved: boolean; pushed: boolean; pushError?: string }>;
  handleLoadIntoStudio: (product: Product) => void;
  handleAddColorToSize: (productId: string, sizeName: string) => void;
  handleRemoveVariant: (
    productId: string,
    variantId: string,
    size: string,
    color: string,
  ) => void;
  onRefreshCatalog?: () => Promise<Product[] | null>;
  onToggleHideDemoProducts?: (hideDemo: boolean) => Promise<{ ok: boolean; error?: string }>;
  onApproveProduct?: (
    productId: string,
    decision: "approved" | "rejected",
    note?: string,
  ) => Promise<{ ok: boolean; message?: string }>;
  onAdjustStock: (
    productId: string,
    variantId: string,
    difference: number,
    kind: StockMovement["kind"],
  ) => { ok: boolean; message?: string };
  onCreateCategory?: (cat: StoreCategory) => void;
  onDeleteCategory?: (catId: string) => void;
  onStaffSetCategories: React.Dispatch<React.SetStateAction<StoreCategory[]>>;
  onStaffSetProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  onNavigateUpload: (prefillDept?: BranchDepartment, prefillCategory?: string) => void;
  onToast: (type: "info" | "error", text: string) => void;
}

export function StocksManagerTab(props: StocksManagerTabProps) {
  const {
    language,
    isEn,
    isOwner,
    canManageCategories,
    activeScope,
    authToken,
    products,
    categories,
    branches,
    filteredStockProducts,
    pendingApprovalProducts,
    rejectedCount,
    deptCounts,
    effectiveStockDept,
    stocksViewMode,
    setStocksViewMode,
    stocksLayoutMode,
    setStocksLayoutMode,
    stocksSortBy,
    setStocksSortBy,
    setDeptFilter,
    catViewDept,
    setCatViewDept,
    catDepartment,
    setCatDepartment,
    catName,
    setCatName,
    catNameAm,
    setCatNameAm,
    catSubcategories,
    setCatSubcategories,
    catAccent,
    setCatAccent,
    showAddCategoryForm,
    setShowAddCategoryForm,
    showEmptyCategories,
    setShowEmptyCategories,
    strictDepartmentCategories,
    selectedCategoryFilter,
    setSelectedCategoryFilter,
    approvalFilter,
    setApprovalFilter,
    lowStockOnly,
    setLowStockOnly,
    searchQuery,
    setSearchQuery,
    expandedProducts,
    setExpandedProducts,
    expandedSizes,
    setExpandedSizes,
    addColorInputs,
    setAddColorInputs,
    expandedCardMenuId,
    setExpandedCardMenuId,
    deletingProductId,
    setDeletingProductId,
    rejectingProductId,
    setRejectingProductId,
    rejectNotes,
    setRejectNotes,
    approvingProductId,
    setApprovingProductId,
    selectedProductIds,
    setSelectedProductIds,
    isBulkApproving,
    isBulkSaving,
    pullingTelegram,
    setPullingTelegram,
    togglingHideDemo,
    setTogglingHideDemo,
    setConfirmClearUploadedModal,
    onOpenCsvModal,
    setPreviewProduct,
    departmentLabel,
    handleAddCategory,
    handleStartEditingProduct,
    handleDeleteProductInternal,
    handleBulkDeleteProducts,
    handleBulkEditProducts,
    handleBulkApproveDrafts,
    handleApproveAndPushProduct,
    handleLoadIntoStudio,
    handleAddColorToSize,
    handleRemoveVariant,
    onRefreshCatalog,
    onToggleHideDemoProducts,
    onApproveProduct,
    onAdjustStock,
    onDeleteCategory,
    onStaffSetCategories,
    onStaffSetProducts,
    onNavigateUpload,
    onToast,
  } = props;

  const t = COPY[language];

  // Local bulk-edit drawer state
  const [showBulkEditPanel, setShowBulkEditPanel] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkPatch, setBulkPatch] = useState<BulkEditPatch>({
    priceMode: "keep",
    priceValue: "",
    badge: "",
    category: "",
  });

  const selectedSet = new Set(selectedProductIds);
  const selectedProducts = filteredStockProducts.filter((p) => selectedSet.has(p.id));
  const selectedDeletableIds = selectedProducts
    .filter((p) => !isMockupProduct(p.id))
    .map((p) => p.id);
  const selectedPendingCount = selectedProducts.filter(
    (p) => (p.approvalStatus ?? "pending_approval") !== "approved" || p.status === "draft",
  ).length;
  const allFilteredSelected =
    filteredStockProducts.length > 0 &&
    filteredStockProducts.every((p) => selectedSet.has(p.id));

  const uploadedNonDemoCount = products.filter((p) => !isMockupProduct(p.id)).length;

  // Shared expandable size/color variant drawer used in both Table and Grid views
  const renderVariantDrawer = (product: Product) => {
    const variantGroups = (product.variants ?? []).reduce(
      (acc: Record<string, ProductVariant[]>, v) => {
        const key = v.size || "Standard";
        if (!acc[key]) acc[key] = [];
        acc[key].push(v);
        return acc;
      },
      {},
    );
    return (
      <div className="space-y-3 border-t border-border bg-background/50 p-4">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-bold text-charcoal">
            {isEn ? "Color & Variant Stock" : "የቀለም እና የክምችት ዝርዝር"}
          </h4>
          <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
            {(product.variants ?? []).length} {isEn ? "variants" : "ዓይነቶች"}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(variantGroups).map(([sizeName, colorVariants]) => {
            const sizeKey = `${product.id}_${sizeName}`;
            const sizeTotalStock = colorVariants.reduce((sum, v) => sum + v.stock, 0);
            const isSizeExpanded =
              expandedSizes[sizeKey] ?? Object.keys(variantGroups).length === 1;
            const addInput = addColorInputs[sizeKey] || { color: "", stock: "1" };
            return (
              <div
                key={sizeName}
                className="rounded-xl border border-border bg-white p-3"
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
                    if (e.key === "Enter" || e.key === " ") {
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
                    <span className="rounded-md bg-charcoal px-2 py-0.5 font-mono text-xs font-bold text-white">
                      {sizeName}
                    </span>
                    <span className="text-xs text-[#71717A]">
                      {colorVariants.length} {isEn ? "colors" : "ቀለም"}
                    </span>
                  </div>
                  <span
                    className={`font-mono text-xs font-bold tabular-nums ${
                      sizeTotalStock > 0 ? "text-success" : "text-[#DC2626]"
                    }`}
                  >
                    {sizeTotalStock}
                  </span>
                </div>

                {isSizeExpanded && (
                  <div className="mt-3 space-y-2.5 border-t border-border bg-background/60 p-3">
                    <div className="divide-y divide-border">
                      {colorVariants.map((variant) => (
                        <div
                          key={variant.id}
                          className="flex items-center justify-between gap-2 py-2 text-xs first:pt-0 last:pb-0"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className="h-4 w-4 shrink-0 rounded-full border border-black/20"
                              style={{ backgroundColor: colorSwatchHex(variant.color) }}
                            />
                            <span className="truncate font-semibold text-charcoal">
                              {variant.color}
                            </span>
                            <span className="font-mono text-xs font-bold text-charcoal tabular-nums">
                              · {variant.stock}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const res = onAdjustStock(product.id, variant.id, 1, "restock");
                                if (!res.ok && res.message) onToast("error", res.message);
                              }}
                              className="min-h-[30px] rounded-lg bg-[#DCFCE7] px-2.5 text-xs font-bold text-success"
                            >
                              +1
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const res = onAdjustStock(product.id, variant.id, -1, "sale");
                                if (!res.ok && res.message) onToast("error", res.message);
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
                        placeholder={isEn ? "Add color…" : "ቀለም ጨምር…"}
                        value={addInput.color}
                        onChange={(e) =>
                          setAddColorInputs((prev) => ({
                            ...prev,
                            [sizeKey]: {
                              color: e.target.value,
                              stock: prev[sizeKey]?.stock || "1",
                            },
                          }))
                        }
                        className="min-h-[34px] min-w-[100px] flex-1 rounded-lg border border-border bg-white px-2.5 text-xs"
                      />
                      <input
                        type="number"
                        min="0"
                        value={addInput.stock}
                        onChange={(e) =>
                          setAddColorInputs((prev) => ({
                            ...prev,
                            [sizeKey]: {
                              color: prev[sizeKey]?.color || "",
                              stock: e.target.value,
                            },
                          }))
                        }
                        className="min-h-[34px] w-14 rounded-lg border border-border bg-white px-2 text-center font-mono text-xs tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddColorToSize(product.id, sizeName)}
                        className="min-h-[34px] rounded-lg bg-charcoal px-3 text-xs font-semibold text-white hover:bg-accent-strong"
                      >
                        + {isEn ? "Color" : "ቀለም"}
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
  };

  // Shared inline action bar / secondary drawers for both Table & Grid items
  const renderSecondaryBanners = (product: Product) => {
    const isMenuOpen = expandedCardMenuId === product.id;
    const approval = product.approvalStatus ?? "pending_approval";
    return (
      <>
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
                {isEn ? "Yes, Delete" : "አዎ፣ ሰርዝ"}
              </button>
              <button
                type="button"
                onClick={() => setDeletingProductId(null)}
                className="min-h-[32px] rounded-lg border border-border bg-white px-2 text-xs font-semibold text-[#52525B]"
              >
                {isEn ? "Cancel" : "ተው"}
              </button>
            </div>
          </div>
        )}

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
              <span>{isEn ? "Preview" : "እይ"}</span>
            </button>

            {isOwner && (approval !== "approved" || product.status === "draft") && (
              <button
                type="button"
                disabled={approvingProductId === product.id}
                onClick={async () => {
                  setExpandedCardMenuId(null);
                  setApprovingProductId(product.id);
                  const result = await handleApproveAndPushProduct(product, true);
                  setApprovingProductId(null);
                  if (result.approved && result.pushed) {
                    onToast("info", `Approved & pushed "${product.name}" to Telegram!`);
                  } else if (result.approved && result.pushError) {
                    onToast("error", `Approved, but Telegram push failed: ${result.pushError}`);
                  }
                }}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
              >
                <span>{isEn ? "Approve & Push" : "አጽድቅና ላክ"}</span>
              </button>
            )}

            {product.status === "published" && approval === "approved" && product.price > 0 && (
              <button
                type="button"
                onClick={async () => {
                  setExpandedCardMenuId(null);
                  const isRepost = Boolean(product.telegramPublishedAt);
                  const tgH: Record<string, string> = {
                    "Content-Type": "application/json",
                    "X-Requested-With": "XMLHttpRequest",
                  };
                  if (authToken) tgH.Authorization = "Bearer " + authToken;
                  const r = await fetch(
                    "/api/admin/products/" + encodeURIComponent(product.id) + "/publish-telegram",
                    {
                      method: "POST",
                      credentials: "include",
                      headers: tgH,
                      body: JSON.stringify(isRepost ? { forceRepost: true } : {}),
                    },
                  );
                  const d = (await r.json().catch(() => ({}))) as {
                    ok?: boolean;
                    error?: string;
                    telegramPublishedAt?: string;
                  };
                  if (r.ok && d.telegramPublishedAt) {
                    onStaffSetProducts((curr) =>
                      curr.map((it) =>
                        it.id === product.id
                          ? { ...it, telegramPublishedAt: d.telegramPublishedAt }
                          : it,
                      ),
                    );
                  }
                  onToast(
                    r.ok ? "info" : "error",
                    r.ok
                      ? isRepost
                        ? "Reposted to Telegram!"
                        : "Pushed to Telegram!"
                      : d.error || "Push failed.",
                  );
                }}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 font-semibold ${
                  product.telegramPublishedAt
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    : "border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100"
                }`}
              >
                <span>
                  {product.telegramPublishedAt
                    ? isEn
                      ? "Repost ✓"
                      : "እንደገና ላክ ✓"
                    : isEn
                      ? "Push Telegram"
                      : "ወደ ቴሌግራም"}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setExpandedCardMenuId(null);
                handleLoadIntoStudio(product);
              }}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-border bg-white px-2.5 font-semibold text-charcoal hover:border-accent-strong"
            >
              <Upload className="h-3.5 w-3.5 text-accent-strong" />
              <span>{isEn ? "Load to Studio" : "ወደ ማዘጋጃ ቅጽ"}</span>
            </button>

            {isOwner && approval === "pending_approval" && onApproveProduct && (
              <button
                type="button"
                onClick={() => {
                  setExpandedCardMenuId(null);
                  setRejectingProductId((cur) => (cur === product.id ? null : product.id));
                }}
                className="inline-flex min-h-[34px] items-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 font-semibold text-[#DC2626]"
              >
                {isEn ? "Reject" : "ውድቅ"}
              </button>
            )}
          </div>
        )}

        {isOwner && rejectingProductId === product.id && onApproveProduct && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border bg-[#FEF2F2] px-4 py-3 text-xs">
            <input
              value={rejectNotes[product.id] ?? ""}
              onChange={(e) =>
                setRejectNotes((prev) => ({ ...prev, [product.id]: e.target.value }))
              }
              placeholder={isEn ? "Reason for rejection…" : "ምክንያት…"}
              className="min-h-[38px] min-w-[180px] flex-1 rounded-xl border border-[#FECACA] bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
            />
            <button
              type="button"
              onClick={async () => {
                const res = await onApproveProduct(
                  product.id,
                  "rejected",
                  rejectNotes[product.id]?.trim() || "Needs revision before publishing",
                );
                if (res.ok) {
                  setRejectingProductId(null);
                  onToast("info", `Marked "${product.name}" as rejected.`);
                } else if (res.message) {
                  onToast("error", res.message);
                }
              }}
              className="min-h-[38px] rounded-xl bg-[#DC2626] px-3 text-xs font-semibold text-white"
            >
              {isEn ? "Confirm Reject" : "አረጋግጥ"}
            </button>
          </div>
        )}
      </>
    );
  };

  const renderPrimaryActions = (product: Product, compact = false) => {
    const isExpanded = Boolean(expandedProducts[product.id]);
    const isMenuOpen = expandedCardMenuId === product.id;
    const approval = product.approvalStatus ?? "pending_approval";
    const btnH = compact ? "min-h-[32px] px-2 text-[11px]" : "min-h-[36px] px-2.5 text-xs";

    return (
      <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={() =>
            setExpandedProducts((prev) => ({
              ...prev,
              [product.id]: !prev[product.id],
            }))
          }
          className={`inline-flex ${btnH} items-center gap-1 whitespace-nowrap rounded-lg border font-semibold transition-colors ${
            isExpanded
              ? "border-charcoal bg-charcoal text-white"
              : "border-border bg-white text-charcoal hover:border-charcoal"
          }`}
        >
          <span>
            {isExpanded ? (isEn ? "Done" : "ዝጋ") : isEn ? "Stock (±)" : "ክምችት"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleStartEditingProduct(product)}
          className={`inline-flex ${btnH} items-center gap-1 whitespace-nowrap rounded-lg border border-border bg-white font-semibold text-charcoal hover:border-accent-strong`}
        >
          <Pencil className="h-3 w-3" />
          <span>{isEn ? "Edit" : "አርም"}</span>
        </button>

        {!isMockupProduct(product.id) && (
          <button
            type="button"
            title={isEn ? "Delete product" : "ምርቱን ሰርዝ"}
            onClick={() => setDeletingProductId(product.id)}
            className={`inline-flex ${btnH} items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] hover:bg-[#FEE2E2]`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}

        {isOwner && (approval !== "approved" || product.status === "draft") && (
          <button
            type="button"
            disabled={approvingProductId === product.id}
            onClick={async () => {
              setApprovingProductId(product.id);
              const result = await handleApproveAndPushProduct(product, false);
              setApprovingProductId(null);
              if (result.approved) onToast("info", `Approved & published "${product.name}".`);
            }}
            className={`inline-flex ${btnH} items-center gap-1 whitespace-nowrap rounded-lg bg-success font-semibold text-white disabled:opacity-50`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{isEn ? "Approve" : "አጽድቅ"}</span>
          </button>
        )}

        {!isOwner && product.status === "draft" && approval === "approved" && (
          <button
            type="button"
            disabled={approvingProductId === product.id}
            onClick={async () => {
              if (product.price <= 0) {
                handleStartEditingProduct(product);
                onToast(
                  "error",
                  isEn ? "Set a Price (ETB) before publishing." : "ከማተምዎ በፊት ዋጋ (ብር) ያስገቡ።",
                );
                return;
              }
              if (isOwner && approval !== "approved") {
                setApprovingProductId(product.id);
                try {
                  const result = await handleApproveAndPushProduct(product, false);
                  if (result.approved) {
                    onToast(
                      "info",
                      isEn ? `Published "${product.name}".` : `"${product.name}" ታትሟል።`,
                    );
                  }
                } catch (err) {
                  onToast(
                    "error",
                    err instanceof Error ? err.message : "Could not approve and publish.",
                  );
                } finally {
                  setApprovingProductId(null);
                }
                return;
              }
              onStaffSetProducts((current) =>
                current.map((item) =>
                  item.id === product.id ? { ...item, status: "published" } : item,
                ),
              );
            }}
            className={`inline-flex ${btnH} items-center gap-1 whitespace-nowrap rounded-lg bg-charcoal font-semibold text-white hover:bg-accent-strong`}
          >
            <span>{isEn ? "Publish" : "አትም"}</span>
          </button>
        )}

        <button
          type="button"
          aria-expanded={isMenuOpen}
          aria-label={isEn ? `More actions for ${product.name}` : "ተጨማሪ"}
          onClick={() =>
            setExpandedCardMenuId((cur) => (cur === product.id ? null : product.id))
          }
          className={`inline-flex ${compact ? "h-8 w-8" : "h-9 w-9"} shrink-0 items-center justify-center rounded-lg border transition-colors ${
            isMenuOpen
              ? "border-charcoal bg-charcoal text-white"
              : "border-border bg-white text-[#52525B] hover:text-charcoal"
          }`}
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </div>
    );
  };

  // Category options available when bulk-editing (if all selected share a dept, show that dept's categories)
  const bulkSelectedDepts = Array.from(new Set(selectedProducts.map((p) => p.department)));
  const bulkCategoryOptions =
    bulkSelectedDepts.length === 1
      ? categories.filter((c) => c.department === bulkSelectedDepts[0])
      : [];

  return (
    <div className="space-y-4">
      {/* Top Filter & View Control Card */}
      <div className="space-y-3 rounded-2xl border border-border bg-white p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-charcoal">
              {approvalFilter === "pending_approval"
                ? isEn
                  ? "Drafts & Pending Review"
                  : "ረቂቆች እና ማረጋገጫ የሚጠብቁ"
                : approvalFilter === "rejected"
                  ? isEn
                    ? "Rejected Items"
                    : "ውድቅ የተደረጉ"
                  : isEn
                    ? "Catalog Stocks"
                    : "የካታሎግ ክምችት"}
            </h2>
            <p className="text-[11px] text-[#71717A] tabular-nums">
              {isEn
                ? `${filteredStockProducts.length} items shown`
                : `${filteredStockProducts.length} እቃዎች ታይተዋል`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenCsvModal}
              className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-charcoal transition-colors hover:border-accent-strong hover:bg-white"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-accent-strong" />
              <span>{isEn ? "CSV Batch" : "CSV አስገባ"}</span>
            </button>

            <button
              type="button"
              disabled={pullingTelegram}
              onClick={async () => {
                if (pullingTelegram) return;
                setPullingTelegram(true);
                try {
                  const tgH: Record<string, string> = { "X-Requested-With": "XMLHttpRequest" };
                  if (authToken) tgH.Authorization = "Bearer " + authToken;
                  const r = await fetch("/api/admin/telegram/sync-now", {
                    method: "POST",
                    credentials: "include",
                    headers: tgH,
                  });
                  const d = (await r.json().catch(() => ({}))) as {
                    ok?: boolean;
                    processed?: number;
                    draftsCreated?: number;
                    photosImported?: number;
                    error?: string;
                  };
                  if (r.ok) await onRefreshCatalog?.();
                  const drafts = Number(d.draftsCreated ?? 0);
                  const photos = Number(d.photosImported ?? 0);
                  onToast(
                    r.ok ? "info" : "error",
                    r.ok
                      ? drafts > 0
                        ? isEn
                          ? `Imported ${drafts} draft(s) (${photos} photo(s)) from Telegram.`
                          : `${drafts} ረቂቅ (${photos} ፎቶ) ከቴሌግራም ገብቷል።`
                        : photos > 0
                          ? isEn
                            ? `Added ${photos} new photo(s) from Telegram.`
                            : `${photos} አዲስ ፎቶ ከቴሌግራም ተጨምሯል።`
                          : isEn
                            ? "Telegram is up to date — no new posts."
                            : "ምንም አዲስ የቴሌግራም ልጥፍ የለም።"
                      : d.error || "Webhook active.",
                  );
                } catch {
                  onToast("error", isEn ? "Network error syncing Telegram." : "ከቴሌግራም ማምጣት አልተቻለም።");
                } finally {
                  setPullingTelegram(false);
                }
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-300 bg-sky-50 px-2.5 text-xs font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${pullingTelegram ? "animate-spin" : ""}`} />
              <span>
                {pullingTelegram
                  ? isEn
                    ? "Pulling…"
                    : "በማምጣት ላይ…"
                  : isEn
                    ? "Pull Telegram"
                    : "ከቴሌግራም አምጣ"}
              </span>
            </button>

            {/* View Mode: Department / Category */}
            <div className="flex shrink-0 rounded-lg border border-border bg-background p-0.5">
              <button
                type="button"
                onClick={() => setStocksViewMode("department")}
                className={`min-h-[32px] whitespace-nowrap rounded-md px-2.5 text-xs font-semibold transition-colors ${
                  stocksViewMode === "department"
                    ? "bg-charcoal text-white"
                    : "text-[#52525B] hover:text-charcoal"
                }`}
              >
                {isEn ? "Department" : "በክፍል"}
              </button>
              <button
                type="button"
                onClick={() => setStocksViewMode("category")}
                className={`min-h-[32px] whitespace-nowrap rounded-md px-2.5 text-xs font-semibold transition-colors ${
                  stocksViewMode === "category"
                    ? "bg-charcoal text-white"
                    : "text-[#52525B] hover:text-charcoal"
                }`}
              >
                {isEn ? "Category" : "በምድብ"}
              </button>
            </div>

            {/* Layout Mode: Table / Grid */}
            <div className="flex shrink-0 rounded-lg border border-border bg-background p-0.5">
              <button
                type="button"
                aria-label="Table view"
                onClick={() => setStocksLayoutMode("table")}
                className={`inline-flex min-h-[32px] items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs font-semibold transition-colors ${
                  stocksLayoutMode === "table"
                    ? "bg-charcoal text-white"
                    : "text-[#52525B] hover:text-charcoal"
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{isEn ? "Table" : "ሰንጠረዥ"}</span>
              </button>
              <button
                type="button"
                aria-label="Grid view"
                onClick={() => setStocksLayoutMode("grid")}
                className={`inline-flex min-h-[32px] items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs font-semibold transition-colors ${
                  stocksLayoutMode === "grid"
                    ? "bg-charcoal text-white"
                    : "text-[#52525B] hover:text-charcoal"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{isEn ? "Cards" : "ካርድ"}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Department Selector */}
        {stocksViewMode === "department" && (
          <div className="grid grid-cols-4 gap-1 rounded-xl border border-border bg-background p-1 sm:inline-flex sm:w-auto">
            {(activeScope ? [activeScope] : (["All", "Women", "Men", "Kids"] as const)).map(
              (dep) => {
                const active = effectiveStockDept === dep;
                return (
                  <button
                    key={`stock-dept-${dep}`}
                    type="button"
                    onClick={() => setDeptFilter(dep)}
                    className={`inline-flex min-h-[36px] items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition-colors sm:px-3 ${
                      active
                        ? "bg-charcoal text-white"
                        : "text-[#52525B] hover:bg-white hover:text-charcoal"
                    }`}
                  >
                    <span>{departmentLabel(dep)}</span>
                    <span
                      className={`hidden font-mono text-[10px] tabular-nums sm:inline ${
                        active ? "text-accent" : "text-[#71717A]"
                      }`}
                    >
                      {deptCounts[dep]}
                    </span>
                  </button>
                );
              },
            )}
          </div>
        )}

        {/* Category Explorer */}
        {stocksViewMode === "category" &&
          (() => {
            const deptProducts = products.filter((p) => p.department === catViewDept);
            const catsWithCounts = strictDepartmentCategories.map((cat) => ({
              cat,
              catCount: deptProducts.filter((p) => matchesCategoryFilter(p.category, cat.name))
                .length,
            }));
            const emptyCategoriesCount = catsWithCounts.filter((e) => e.catCount === 0).length;
            const displayedCategoryCards = showEmptyCategories
              ? catsWithCounts
              : catsWithCounts.filter((e) => e.catCount > 0);

            return (
              <div className="space-y-3 rounded-xl border border-border bg-background p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {(activeScope ? [activeScope] : (["Women", "Men", "Kids"] as const)).map(
                      (dep) => (
                        <button
                          key={`cat-dept-${dep}`}
                          type="button"
                          onClick={() => {
                            setCatViewDept(dep as BranchDepartment);
                            setCatDepartment(dep as BranchDepartment);
                            setSelectedCategoryFilter("All");
                          }}
                          className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                            catViewDept === dep
                              ? "bg-charcoal text-white"
                              : "bg-white text-[#52525B] hover:text-charcoal"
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
                            ? "border-charcoal bg-charcoal text-white"
                            : "border-border bg-white text-[#52525B] hover:border-charcoal hover:text-charcoal"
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
                              ? "Hide Empty"
                              : "ባዶዎችን ደብቅ"
                            : isEn
                              ? `Show Empty (${emptyCategoriesCount})`
                              : `ባዶዎችን አሳይ (${emptyCategoriesCount})`}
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
                        <span>{isEn ? "Add Category" : "ምድብ ጨምር"}</span>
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
                          : `በ${departmentLabel(catDepartment)} ውስጥ አዲስ ምድብ`
                      }
                      className="min-h-[38px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                    <input
                      value={catNameAm}
                      onChange={(e) => setCatNameAm(e.target.value)}
                      placeholder={isEn ? "Amharic name (optional)" : "የአማርኛ ስም (አማራጭ)"}
                      className="min-h-[38px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                    <input
                      value={catSubcategories}
                      onChange={(e) => setCatSubcategories(e.target.value)}
                      placeholder={isEn ? "Subcategories (comma separated)" : "ንዑስ ምድቦች (በኮማ)"}
                      className="min-h-[38px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs font-semibold text-[#52525B]">
                        <span>{isEn ? "Color" : "ቀለም"}</span>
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
                        {isEn ? "Save Category" : "አስቀምጥ"}
                      </button>
                    </div>
                  </form>
                )}

                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryFilter("All")}
                    className={`flex items-center justify-between rounded-xl border p-3 text-left transition-colors ${
                      selectedCategoryFilter === "All"
                        ? "border-charcoal bg-charcoal text-white"
                        : "border-border bg-white text-charcoal hover:border-accent-strong"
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
                            ? "border-accent-strong bg-accent-soft/60"
                            : "border-border bg-white hover:border-accent-strong"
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
                              {catCount} {isEn ? "items" : "እቃ"}
                            </p>
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            title={isEn ? `Add item to ${cat.name}` : `ወደ ${cat.nameAm} እቃ ጨምር`}
                            onClick={() => onNavigateUpload(catViewDept, cat.name)}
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
                                  setSelectedCategoryFilter("All");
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
                          {isEn ? "Show Empty" : "ባዶዎችን አሳይ"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onNavigateUpload(catViewDept)}
                        className="min-h-[32px] rounded-lg bg-charcoal px-2.5 text-[11px] font-semibold text-white hover:bg-accent-strong"
                      >
                        {isEn ? "+ Upload First Item" : "+ የመጀመሪያ ምርት ጫን"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

        {/* Search + Status + Sort + Storefront Controls */}
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isEn
                  ? "Search name, SKU ID, brand, or category…"
                  : "በስም፣ SKU፣ በብራንድ ወይም በምድብ ይፈልጉ…"
              }
              className="min-h-[40px] w-full rounded-xl border border-border bg-background py-1.5 pr-3 pl-9 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 lg:shrink-0">
            {/* Status Filter Switch */}
            <button
              type="button"
              onClick={() => setApprovalFilter("all")}
              className={`min-h-[40px] whitespace-nowrap rounded-xl border px-3 text-xs font-semibold transition-colors ${
                approvalFilter === "all"
                  ? "border-charcoal bg-charcoal text-white"
                  : "border-border bg-background text-[#52525B] hover:text-charcoal"
              }`}
            >
              {isEn ? `Live (${deptCounts.All})` : `ቀጥታ (${deptCounts.All})`}
            </button>

            <button
              type="button"
              onClick={() =>
                setApprovalFilter((cur) =>
                  cur === "pending_approval" ? "all" : "pending_approval",
                )
              }
              className={`min-h-[40px] whitespace-nowrap rounded-xl border px-3 text-xs font-semibold transition-colors ${
                approvalFilter === "pending_approval"
                  ? "border-charcoal bg-charcoal text-white"
                  : pendingApprovalProducts.length > 0
                    ? "border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]"
                    : "border-border bg-background text-[#52525B]"
              }`}
            >
              {isEn
                ? `Pending (${pendingApprovalProducts.length})`
                : `በመጠበቅ (${pendingApprovalProducts.length})`}
            </button>

            <button
              type="button"
              onClick={() =>
                setApprovalFilter((cur) => (cur === "rejected" ? "all" : "rejected"))
              }
              className={`min-h-[40px] whitespace-nowrap rounded-xl border px-3 text-xs font-semibold transition-colors ${
                approvalFilter === "rejected"
                  ? "border-[#DC2626] bg-[#DC2626] text-white"
                  : "border-border bg-background text-[#52525B] hover:text-charcoal"
              }`}
            >
              {isEn ? `Rejected (${rejectedCount})` : `ውድቅ (${rejectedCount})`}
            </button>

            <button
              type="button"
              onClick={() => setLowStockOnly((v) => !v)}
              className={`min-h-[40px] whitespace-nowrap rounded-xl border px-3 text-xs font-semibold transition-colors ${
                lowStockOnly
                  ? "border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]"
                  : "border-border bg-background text-[#52525B]"
              }`}
            >
              {isEn ? "Low Stock ≤2" : "ዝቅተኛ ክምችት ≤2"}
            </button>

            <select
              aria-label={isEn ? "Sort products" : "ቅደም ተከተል"}
              value={stocksSortBy}
              onChange={(e) => setStocksSortBy(e.target.value as StocksSortBy)}
              className="min-h-[40px] rounded-xl border border-border bg-background px-2.5 text-xs font-semibold text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
            >
              <option value="newest">{isEn ? "Sort: Newest" : "ቅደም ተከተል: አዲስ"}</option>
              <option value="name">{isEn ? "Name A–Z" : "ስም A–Z"}</option>
              <option value="price-desc">{isEn ? "Price High → Low" : "ዋጋ ከፍ → ዝቅ"}</option>
              <option value="price-asc">{isEn ? "Price Low → High" : "ዋጋ ዝቅ → ከፍ"}</option>
              <option value="stock-asc">{isEn ? "Stock Low → High" : "ክምችት ዝቅ → ከፍ"}</option>
              <option value="stock-desc">{isEn ? "Stock High → Low" : "ክምችት ከፍ → ዝቅ"}</option>
            </select>

            {onToggleHideDemoProducts &&
              (() => {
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
                            "info",
                            !hideDemoActive
                              ? isEn
                                ? "Demo products hidden from storefront."
                                : "የሙከራ እቃዎች ከመደብሩ ተደብቀዋል።"
                              : isEn
                                ? "Demo products shown on storefront again."
                                : "የሙከራ እቃዎች በመደብሩ ላይ እንደገና ይታያሉ።",
                          );
                        } else {
                          onToast(
                            "error",
                            res.error ||
                              (isEn ? "Failed to toggle demo visibility." : "ማስተካከል አልተቻለም።"),
                          );
                        }
                      } finally {
                        setTogglingHideDemo(false);
                      }
                    }}
                    className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      hideDemoActive
                        ? "border-success/30 bg-[#ECFDF5] text-success hover:bg-[#D1FAE5]"
                        : "border-border bg-background text-charcoal hover:border-accent-strong"
                    }`}
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    <span>
                      {hideDemoActive
                        ? isEn
                          ? "Demo Hidden"
                          : "ናሙና ተደብቋል"
                        : isEn
                          ? "Hide Demo"
                          : "ናሙና ደብቅ"}
                    </span>
                  </button>
                );
              })()}

            {uploadedNonDemoCount > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearUploadedModal(true)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2]"
                title={
                  isEn
                    ? `Clear ${uploadedNonDemoCount} uploaded products. Demo mockups will be preserved.`
                    : `የተጫኑትን ${uploadedNonDemoCount} እቃዎች አጽዳ።`
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>
                  {isEn
                    ? `Clear Uploaded (${uploadedNonDemoCount})`
                    : `የተጫኑትን አጽዳ (${uploadedNonDemoCount})`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Contextual Multi-Select & Bulk Action Bar */}
      {filteredStockProducts.length > 0 && (
        <div className="space-y-2.5 rounded-2xl border border-border bg-white px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-charcoal">
              <input
                type="checkbox"
                checked={allFilteredSelected}
                onChange={(e) =>
                  setSelectedProductIds(
                    e.target.checked ? filteredStockProducts.map((p) => p.id) : [],
                  )
                }
                className="h-4 w-4 rounded border-border accent-charcoal"
              />
              <span className="tabular-nums">
                {isEn
                  ? `Select All (${selectedProducts.length}/${filteredStockProducts.length})`
                  : `ሁሉንም ምረጥ (${selectedProducts.length}/${filteredStockProducts.length})`}
              </span>
            </label>

            {selectedProducts.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {isOwner && selectedPendingCount > 0 && (
                  <>
                    <button
                      type="button"
                      disabled={isBulkApproving}
                      onClick={() => void handleBulkApproveDrafts(false)}
                      className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg bg-success px-2.5 font-semibold text-white disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        {isEn
                          ? `Approve (${selectedPendingCount})`
                          : `አጽድቅ (${selectedPendingCount})`}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={isBulkApproving}
                      onClick={() => void handleBulkApproveDrafts(true)}
                      className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg bg-sky-600 px-2.5 font-semibold text-white disabled:opacity-50"
                    >
                      <span>{isEn ? "Approve & Push All" : "ሁሉንም አጽድቅና ላክ"}</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowBulkEditPanel((v) => !v);
                    setConfirmBulkDelete(false);
                  }}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 font-semibold transition-colors ${
                    showBulkEditPanel
                      ? "border-charcoal bg-charcoal text-white"
                      : "border-border bg-background text-charcoal hover:border-accent-strong"
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>
                    {isEn
                      ? `Bulk Edit (${selectedProducts.length})`
                      : `በጅምላ አርም (${selectedProducts.length})`}
                  </span>
                </button>

                {selectedDeletableIds.length > 0 && !confirmBulkDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmBulkDelete(true)}
                    className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 font-semibold text-[#DC2626] hover:bg-[#FEE2E2]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>
                      {isEn
                        ? `Delete (${selectedDeletableIds.length})`
                        : `ሰርዝ (${selectedDeletableIds.length})`}
                    </span>
                  </button>
                )}

                {confirmBulkDelete && (
                  <div className="flex items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2 py-1">
                    <span className="font-semibold text-[#DC2626]">
                      {isEn
                        ? `Delete ${selectedDeletableIds.length} items?`
                        : `${selectedDeletableIds.length} ይሰረዝ?`}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await handleBulkDeleteProducts(selectedDeletableIds);
                        setConfirmBulkDelete(false);
                      }}
                      className="min-h-[28px] rounded bg-[#DC2626] px-2 font-bold text-white"
                    >
                      {isEn ? "Confirm" : "አዎ"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmBulkDelete(false)}
                      className="min-h-[28px] rounded border border-border bg-white px-2 font-semibold text-[#52525B]"
                    >
                      {isEn ? "Cancel" : "ተው"}
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSelectedProductIds([]);
                    setShowBulkEditPanel(false);
                    setConfirmBulkDelete(false);
                  }}
                  className="min-h-[34px] px-2 text-xs font-semibold text-[#71717A] hover:text-charcoal"
                >
                  {isEn ? "Clear" : "አጽዳ"}
                </button>
              </div>
            )}
          </div>

          {showBulkEditPanel && selectedProducts.length > 0 && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await handleBulkEditProducts(
                  selectedProducts.map((p) => p.id),
                  bulkPatch,
                );
                if (ok) {
                  setShowBulkEditPanel(false);
                  setBulkPatch({ priceMode: "keep", priceValue: "", badge: "", category: "" });
                }
              }}
              className="grid gap-2.5 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                  {isEn ? "Price Action" : "የዋጋ ማስተካከያ"}
                </label>
                <select
                  value={bulkPatch.priceMode}
                  onChange={(e) =>
                    setBulkPatch((cur) => ({
                      ...cur,
                      priceMode: e.target.value as BulkEditPatch["priceMode"],
                    }))
                  }
                  className="min-h-[38px] w-full rounded-xl border border-border bg-background px-2.5 text-xs font-semibold text-charcoal focus:border-accent-strong focus:outline-none"
                >
                  <option value="keep">{isEn ? "Keep existing prices" : "ነባር ዋጋን አቆይ"}</option>
                  <option value="percent">{isEn ? "Adjust by % (e.g. -10 or 15)" : "በመቶኛ % አስተካክል"}</option>
                  <option value="fixed">{isEn ? "Set exact Price (ETB)" : "ቋሚ ዋጋ (ብር) አስገባ"}</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                  {bulkPatch.priceMode === "percent"
                    ? isEn
                      ? "Percent (%)"
                      : "መቶኛ (%)"
                    : isEn
                      ? "Price Value (ETB)"
                      : "ዋጋ (ብር)"}
                </label>
                <input
                  type="number"
                  disabled={bulkPatch.priceMode === "keep"}
                  value={bulkPatch.priceValue}
                  onChange={(e) =>
                    setBulkPatch((cur) => ({ ...cur, priceValue: e.target.value }))
                  }
                  placeholder={bulkPatch.priceMode === "percent" ? "-10" : "3500"}
                  className="min-h-[38px] w-full rounded-xl border border-border bg-background px-3 font-mono text-xs text-charcoal disabled:opacity-45 focus:border-accent-strong focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                  {isEn ? "Update Badge" : "ባጅ ቀይር"}
                </label>
                <select
                  value={bulkPatch.badge}
                  onChange={(e) =>
                    setBulkPatch((cur) => ({
                      ...cur,
                      badge: e.target.value as BulkEditPatch["badge"],
                    }))
                  }
                  className="min-h-[38px] w-full rounded-xl border border-border bg-background px-2.5 text-xs font-semibold text-charcoal focus:border-accent-strong focus:outline-none"
                >
                  <option value="">{isEn ? "— Keep existing badge —" : "— ነባር ባጅ አቆይ —"}</option>
                  {BADGE_OPTIONS.map((b) => (
                    <option key={`bulk-b-${b}`} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                    {isEn ? "Move Category" : "ምድብ ቀይር"}
                  </label>
                  <select
                    disabled={bulkCategoryOptions.length === 0}
                    value={bulkPatch.category}
                    onChange={(e) =>
                      setBulkPatch((cur) => ({ ...cur, category: e.target.value }))
                    }
                    className="min-h-[38px] w-full rounded-xl border border-border bg-background px-2.5 text-xs font-semibold text-charcoal disabled:opacity-45 focus:border-accent-strong focus:outline-none"
                  >
                    <option value="">
                      {bulkCategoryOptions.length === 0
                        ? isEn
                          ? "Same dept required"
                          : "ተመሳሳይ ክፍል ይምረጡ"
                        : isEn
                          ? "— Keep category —"
                          : "— ነባር ምድብ —"}
                    </option>
                    {bulkCategoryOptions.map((c) => (
                      <option key={`bulk-c-${c.id}`} value={c.name}>
                        {isEn ? c.name : c.nameAm}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={isBulkSaving}
                  className="min-h-[38px] shrink-0 whitespace-nowrap rounded-xl bg-charcoal px-4 text-xs font-bold text-white hover:bg-accent-strong disabled:opacity-50"
                >
                  {isBulkSaving
                    ? isEn
                      ? "Applying…"
                      : "በማዘመን ላይ…"
                    : isEn
                      ? "Apply Changes"
                      : "ለውጦችን ተግብር"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Empty State vs Table View vs Grid View */}
      {filteredStockProducts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-white px-5 py-10 text-center text-xs text-[#71717A]">
          <p>{isEn ? "No catalog items match your active filters." : "በተመረጠው ማጣሪያ ምንም እቃ አልተገኘም።"}</p>
          <button
            type="button"
            onClick={() => onNavigateUpload()}
            className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-charcoal px-4 text-xs font-bold text-white hover:bg-accent-strong"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isEn ? "Upload New Product" : "አዲስ እቃ ጫን"}</span>
          </button>
        </div>
      ) : stocksLayoutMode === "table" ? (
        <div className="overflow-x-auto rounded-2xl border border-border bg-white">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-background/70 text-[11px] font-semibold tracking-wide text-[#71717A] uppercase">
                <th className="w-10 px-3 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all visible products"
                    checked={allFilteredSelected}
                    onChange={(e) =>
                      setSelectedProductIds(
                        e.target.checked ? filteredStockProducts.map((p) => p.id) : [],
                      )
                    }
                    className="h-4 w-4 rounded border-border accent-charcoal"
                  />
                </th>
                <th className="px-3 py-3">{isEn ? "Product & SKU" : "ምርት እና SKU"}</th>
                <th className="px-3 py-3">{isEn ? "Dept · Category" : "ክፍል · ምድብ"}</th>
                <th className="px-3 py-3">{isEn ? "Status" : "ሁኔታ"}</th>
                <th className="px-3 py-3 text-right">{isEn ? "Price (ETB)" : "ዋጋ (ብር)"}</th>
                <th className="px-3 py-3 text-right">{isEn ? "Stock" : "ክምችት"}</th>
                <th className="px-3 py-3 text-right">{isEn ? "Actions" : "ተግባራት"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredStockProducts.map((product) => {
                const isExpanded = Boolean(expandedProducts[product.id]);
                const totalStock = (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0);
                const approval = product.approvalStatus ?? "pending_approval";
                const isChecked = selectedSet.has(product.id);
                const hasSubRow =
                  isExpanded ||
                  deletingProductId === product.id ||
                  expandedCardMenuId === product.id ||
                  (isOwner && rejectingProductId === product.id);

                return (
                  <React.Fragment key={`tbl-${product.id}`}>
                    <tr
                      onClick={() => setPreviewProduct(product)}
                      className={`cursor-pointer transition-colors hover:bg-background/60 ${
                        isChecked ? "bg-accent-soft/25" : ""
                      }`}
                    >
                      <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={`Select ${product.name}`}
                          checked={isChecked}
                          onChange={(e) =>
                            setSelectedProductIds((prev) =>
                              e.target.checked
                                ? [...prev, product.id]
                                : prev.filter((id) => id !== product.id),
                            )
                          }
                          className="h-4 w-4 rounded border-border accent-charcoal"
                        />
                      </td>

                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-3">
                          {product.images?.[0] ? (
                            <img
                              src={getProductThumbnail(product, 0)}
                              alt={product.name}
                              width={40}
                              height={48}
                              loading="lazy"
                              decoding="async"
                              className="h-12 w-10 shrink-0 rounded-lg border border-border object-cover"
                            />
                          ) : (
                            <div className="flex h-12 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-[#A1A1AA]">
                              <Package className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="max-w-[230px] truncate text-xs font-bold text-charcoal">
                              {isEn ? product.name : product.nameAm || product.name}
                            </p>
                            <p className="mt-0.5 truncate font-mono text-[10px] text-[#71717A] tabular-nums">
                              {product.id}
                              {isMockupProduct(product.id)
                                ? isEn
                                  ? " · Demo"
                                  : " · ናሙና"
                                : ""}
                              {product.badge ? ` · ${product.badge}` : ""}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-2.5 text-[#52525B]">
                        <p className="font-semibold text-charcoal">
                          {departmentLabel(product.department)} · {product.category}
                        </p>
                        {product.subcategory && (
                          <p className="text-[10px] text-[#71717A]">{product.subcategory}</p>
                        )}
                      </td>

                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {approval === "rejected" ? (
                          <span className="font-semibold text-[#DC2626]">
                            {isEn ? "Rejected" : "ውድቅ"}
                          </span>
                        ) : product.status === "draft" || approval === "pending_approval" ? (
                          <span className="font-semibold text-[#92400E]">
                            {product.status === "draft"
                              ? `${t.draft} · ${isEn ? "Pending" : "በመጠበቅ"}`
                              : isEn
                                ? "Pending"
                                : "በመጠበቅ"}
                          </span>
                        ) : (
                          <span className="font-semibold text-success">
                            {isEn ? "Live" : "ቀጥታ"}
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                        <p className="font-bold text-charcoal">
                          {product.price.toLocaleString("en-US")}
                        </p>
                        {product.compareAtPrice && product.compareAtPrice > product.price && (
                          <p className="text-[10px] text-[#71717A] line-through">
                            {product.compareAtPrice.toLocaleString("en-US")}
                          </p>
                        )}
                      </td>

                      <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                        <p
                          className={`font-bold ${
                            totalStock <= 2 ? "text-[#DC2626]" : "text-success"
                          }`}
                        >
                          {totalStock}
                        </p>
                        <p className="text-[10px] text-[#71717A]">
                          {(product.variants ?? []).length} {isEn ? "var" : "ዓይነት"}
                        </p>
                      </td>

                      <td className="px-3 py-2.5">
                        <div className="flex justify-end">
                          {renderPrimaryActions(product, true)}
                        </div>
                      </td>
                    </tr>

                    {hasSubRow && (
                      <tr>
                        <td colSpan={7} className="p-0">
                          {renderSecondaryBanners(product)}
                          {isExpanded && renderVariantDrawer(product)}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filteredStockProducts.map((product) => {
            const isExpanded = Boolean(expandedProducts[product.id]);
            const totalStock = (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0);
            const approval = product.approvalStatus ?? "pending_approval";
            const isChecked = selectedSet.has(product.id);
            return (
              <article
                key={product.id}
                className={`min-w-0 overflow-hidden rounded-2xl border bg-white ${
                  isChecked ? "border-accent-strong" : "border-border"
                }`}
              >
                {/* Tappable Product Summary Row */}
                <div
                  onClick={() => setPreviewProduct(product)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setPreviewProduct(product);
                    }
                  }}
                  className="flex cursor-pointer items-center gap-3 p-3.5 transition-colors hover:bg-background/50 sm:p-4"
                >
                  <input
                    type="checkbox"
                    aria-label={`Select ${product.name}`}
                    checked={isChecked}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      setSelectedProductIds((prev) =>
                        e.target.checked
                          ? [...prev, product.id]
                          : prev.filter((id) => id !== product.id),
                      )
                    }
                    className="h-4 w-4 shrink-0 rounded border-border accent-charcoal"
                  />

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
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-bold text-charcoal">
                      {isEn ? product.name : product.nameAm || product.name}
                    </h3>
                    <p className="mt-0.5 truncate text-[11px] text-[#52525B]">
                      {[
                        departmentLabel(product.department),
                        product.category,
                        isMockupProduct(product.id)
                          ? isEn
                            ? "Demo"
                            : "ናሙና"
                          : product.status === "draft"
                            ? t.draft
                            : isEn
                              ? "Live"
                              : "ቀጥታ",
                      ].join(" · ")}
                    </p>
                    {approval !== "approved" && (
                      <p
                        className={`mt-0.5 truncate text-[11px] font-semibold ${
                          approval === "rejected" ? "text-[#DC2626]" : "text-[#92400E]"
                        }`}
                      >
                        {approval === "rejected"
                          ? product.approvalNote || (isEn ? "Rejected" : "ውድቅ")
                          : isEn
                            ? "Pending approval"
                            : "ማረጋገጫ በመጠበቅ"}
                      </p>
                    )}
                  </div>

                  <div className="shrink-0 text-right tabular-nums">
                    <p className="font-mono text-xs font-bold text-charcoal sm:text-sm">
                      ETB {product.price.toLocaleString("en-US")}
                    </p>
                    <p
                      className={`mt-0.5 font-mono text-[11px] font-semibold ${
                        totalStock <= 2 ? "text-[#DC2626]" : "text-success"
                      }`}
                    >
                      {totalStock} {isEn ? "in stock" : "ቀሪ"}
                    </p>
                  </div>
                </div>

                <div className="border-t border-border bg-background/40 px-3.5 py-2">
                  {renderPrimaryActions(product, false)}
                </div>

                {renderSecondaryBanners(product)}
                {isExpanded && renderVariantDrawer(product)}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
