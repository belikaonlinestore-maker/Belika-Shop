import React from "react";
import { ChevronDown, ChevronRight, Layers, Plus, Trash2, Upload, X } from "lucide-react";
import {
  COPY,
  colorSwatchHex,
  isMockupProduct,
  matchesCategoryFilter,
  type BranchDepartment,
  type Department,
  type Language,
  type Product,
  type StoreCategory,
} from "../../../data/belikaCatalog";
import { BADGE_OPTIONS, FREE_SIZE_LABEL } from "./inventoryConstants";

export interface EditProductModalProps {
  language: Language;
  isEn: boolean;
  isOwner: boolean;
  activeScope: BranchDepartment | null;
  categories: StoreCategory[];
  editingProduct: Product | null;
  setEditingProduct: React.Dispatch<React.SetStateAction<Product | null>>;
  editSubcategory: string;
  setEditSubcategory: React.Dispatch<React.SetStateAction<string>>;
  editBadge: string;
  setEditBadge: React.Dispatch<React.SetStateAction<string>>;
  editCompareAtPrice: string;
  setEditCompareAtPrice: React.Dispatch<React.SetStateAction<string>>;
  editColorsText: string;
  setEditColorsText: React.Dispatch<React.SetStateAction<string>>;
  editSelectedSizes: string[];
  editCustomSizeInput: string;
  setEditCustomSizeInput: React.Dispatch<React.SetStateAction<string>>;
  editVariantQuantities: Record<string, string>;
  setEditVariantQuantities: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  editQuickSizeOptions: string[];
  effectiveEditSizes: string[];
  parsedEditColors: string[];
  totalEditQuantity: number;
  showEditMatrixFold: boolean;
  setShowEditMatrixFold: React.Dispatch<React.SetStateAction<boolean>>;
  editPattern: string;
  setEditPattern: React.Dispatch<React.SetStateAction<string>>;
  editStyleTagsText: string;
  setEditStyleTagsText: React.Dispatch<React.SetStateAction<string>>;
  editSizeGuidance: string;
  setEditSizeGuidance: React.Dispatch<React.SetStateAction<string>>;
  editSizeGuidanceAm: string;
  setEditSizeGuidanceAm: React.Dispatch<React.SetStateAction<string>>;
  editCustomizable: boolean;
  setEditCustomizable: React.Dispatch<React.SetStateAction<boolean>>;
  confirmDeleteInEdit: boolean;
  setConfirmDeleteInEdit: React.Dispatch<React.SetStateAction<boolean>>;
  editPhotoInputRef: React.RefObject<HTMLInputElement | null>;
  savingEditProduct?: boolean;
  handleSaveEditedProduct: (e: React.FormEvent) => void | Promise<void>;
  handleEditPhotos: (files: FileList | null) => Promise<void>;
  handleToggleEditSize: (sz: string) => void;
  handleAddCustomEditSize: () => void;
  handleEditFillAllQuantities: (qty: number) => void;
  handleDeleteProductInternal: (productId: string) => Promise<void>;
  handleLoadIntoStudio: (product: Product) => void;
}

export function EditProductModal(props: EditProductModalProps) {
  const {
    language,
    isEn,
    activeScope,
    categories,
    editingProduct,
    setEditingProduct,
    editSubcategory,
    setEditSubcategory,
    editBadge,
    setEditBadge,
    editCompareAtPrice,
    setEditCompareAtPrice,
    editColorsText,
    setEditColorsText,
    editSelectedSizes,
    editCustomSizeInput,
    setEditCustomSizeInput,
    editVariantQuantities,
    setEditVariantQuantities,
    editQuickSizeOptions,
    effectiveEditSizes,
    parsedEditColors,
    totalEditQuantity,
    showEditMatrixFold,
    setShowEditMatrixFold,
    editPattern,
    setEditPattern,
    editStyleTagsText,
    setEditStyleTagsText,
    editSizeGuidance,
    setEditSizeGuidance,
    editSizeGuidanceAm,
    setEditSizeGuidanceAm,
    editCustomizable,
    setEditCustomizable,
    confirmDeleteInEdit,
    setConfirmDeleteInEdit,
    editPhotoInputRef,
    savingEditProduct = false,
    handleSaveEditedProduct,
    handleEditPhotos,
    handleToggleEditSize,
    handleAddCustomEditSize,
    handleEditFillAllQuantities,
    handleDeleteProductInternal,
    handleLoadIntoStudio,
  } = props;
  const t = COPY[language];
  void (undefined as unknown as BranchDepartment);
  if (!editingProduct) return null;
  return (
    <>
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
                                  : '',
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
                    <option value="" disabled>{isEn ? 'Select category' : 'ምድብ ይምረጡ'}</option>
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
                        ? 'Choose Free Size or one or more sizes. No size is selected automatically.'
                        : 'ነጻ መጠን ወይም አንድ ወይም ከዚያ በላይ መጠኖችን ይምረጡ። ምንም መጠን በራስ-ሰር አይመረጥም።'}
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
                      ? editSelectedSizes.includes(FREE_SIZE_LABEL)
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
                <div>
                  <label className="mb-1 block font-semibold text-charcoal">
                    {isEn ? 'Product Description' : 'የምርት መግለጫ'}
                  </label>
                  <textarea
                    rows={2}
                    value={editingProduct.description ?? ''}
                    onChange={(e) =>
                      setEditingProduct((prev) =>
                        prev ? { ...prev, description: e.target.value } : null,
                      )
                    }
                    className="w-full rounded-xl border border-[#E5E7EB] bg-background p-2.5 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-charcoal">
                    {isEn ? 'Care Instructions' : 'የአጠባበቅ መመሪያ'}
                  </label>
                  <textarea
                    rows={2}
                    value={editingProduct.careInstructions ?? ''}
                    placeholder={
                      isEn ? 'e.g. Hand wash cold, iron low heat' : 'ለምሳሌ፦ በቀዝቃዛ ውሃ በእጅ ይጠቡ'
                    }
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
                  disabled={savingEditProduct}
                  className="min-h-[40px] rounded-xl bg-charcoal px-4 text-xs font-bold text-white hover:bg-accent-strong disabled:opacity-50"
                >
                  {savingEditProduct
                    ? isEn
                      ? 'Saving…'
                      : 'በማስቀመጥ ላይ…'
                    : isEn
                      ? 'Save Changes'
                      : 'ለውጦችን አስቀምጥ'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
