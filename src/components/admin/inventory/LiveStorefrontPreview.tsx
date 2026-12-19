import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Package,
  Sparkles,
} from "lucide-react";
import {
  colorSwatchHex,
  type BranchDepartment,
  type Language,
  type Product,
} from "../../../data/belikaCatalog";
import { FREE_SIZE_LABEL } from "./inventoryConstants";

export interface LiveStorefrontPreviewProps {
  language: Language;
  newName: string;
  newNameAm: string;
  newDepartment: BranchDepartment | "";
  studioTargetDepartments: BranchDepartment[];
  newCategory: string;
  newSubcategory: string;
  newBrand: string;
  newPrice: string;
  newCompareAtPrice: string;
  newBadge: Product["badge"];
  newImages: string[];
  newThumbnails: string[];
  newImageLabels: string[];
  activePreviewPhotoIdx: number;
  setActivePreviewPhotoIdx: React.Dispatch<React.SetStateAction<number>>;
  parsedUploadColors: string[];
  effectiveUploadSizes: string[];
  totalUploadQuantity: number;
  newFabric: string;
  newPattern: string;
  newDescription: string;
  newDescriptionAm: string;
  newCareInstructions: string;
  newSizeGuidance: string;
  newCustomizable: boolean;
}

export function LiveStorefrontPreview({
  language,
  newName,
  newNameAm,
  newDepartment,
  studioTargetDepartments,
  newCategory,
  newSubcategory,
  newBrand,
  newPrice,
  newCompareAtPrice,
  newBadge,
  newImages,
  newThumbnails,
  newImageLabels,
  activePreviewPhotoIdx,
  setActivePreviewPhotoIdx,
  parsedUploadColors,
  effectiveUploadSizes,
  totalUploadQuantity,
  newFabric,
  newPattern,
  newDescription,
  newDescriptionAm,
  newCareInstructions,
  newSizeGuidance,
  newCustomizable,
}: LiveStorefrontPreviewProps) {
  const [previewLang, setPreviewLang] = useState<Language>(language);
  const [previewSurface, setPreviewSurface] = useState<"card" | "detail">("card");
  const isUiEn = language === "en";
  const isPreviewEn = previewLang === "en";

  const priceNum = Number(newPrice);
  const validPrice = Number.isFinite(priceNum) && priceNum > 0 ? Math.round(priceNum) : 0;
  const compareNum = Number(newCompareAtPrice);
  const validCompare =
    Number.isFinite(compareNum) && compareNum > validPrice ? Math.round(compareNum) : 0;
  const discountPct =
    validPrice > 0 && validCompare > validPrice
      ? Math.round(((validCompare - validPrice) / validCompare) * 100)
      : 0;

  const activePhotoSrc =
    newImages[activePreviewPhotoIdx] || newThumbnails[activePreviewPhotoIdx] || newImages[0] || "";
  const activePhotoColor = newImageLabels[activePreviewPhotoIdx] || "";
  const isUnisex =
    studioTargetDepartments.includes("Women") && studioTargetDepartments.includes("Men");
  const deptText = isUnisex
    ? isPreviewEn
      ? "Women & Men"
      : "ሴቶች እና ወንዶች"
    : newDepartment || "Women";

  const displayName = isPreviewEn
    ? newName.trim() || "Untitled Boutique Piece"
    : newNameAm.trim() || newName.trim() || "ያልተሰየመ ምርት";

  const displayDescription = isPreviewEn
    ? newDescription.trim()
    : newDescriptionAm.trim() || newDescription.trim();

  const checklist = [
    {
      key: "photo",
      ok: newImages.length > 0,
      label: isUiEn ? "Product photo added" : "የምርት ፎቶ ተጨምሯል",
    },
    {
      key: "title",
      ok: newName.trim().length > 0,
      label: isUiEn ? "Product title" : "የምርት ስም",
    },
    {
      key: "taxonomy",
      ok: Boolean((newDepartment || studioTargetDepartments.length > 0) && newCategory),
      label: isUiEn ? "Department & category" : "ክፍል እና ምድብ",
    },
    {
      key: "price",
      ok: validPrice > 0,
      label: isUiEn ? "Price set (ETB)" : "ዋጋ (ብር) ተገብቷል",
    },
    {
      key: "variants",
      ok:
        parsedUploadColors.length > 0 &&
        effectiveUploadSizes.length > 0 &&
        totalUploadQuantity > 0,
      label: isUiEn ? "Sizes, colors & stock > 0" : "መጠን፣ ቀለም እና ክምችት > 0",
    },
    {
      key: "amharic",
      ok: newNameAm.trim().length > 0,
      label: isUiEn ? "Amharic title (recommended)" : "የአማርኛ ስም (የሚመከር)",
      optional: true,
    },
  ];

  const requiredCount = checklist.filter((c) => !c.optional).length;
  const requiredMet = checklist.filter((c) => !c.optional && c.ok).length;

  return (
    <aside className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-border bg-white">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-background/70 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Eye className="h-4 w-4 shrink-0 text-accent-strong" />
            <span className="truncate text-xs font-bold tracking-tight text-charcoal">
              {isUiEn ? "Storefront Live Preview" : "የመደብር ቅድመ-እይታ"}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <div className="inline-flex rounded-lg border border-border bg-white p-0.5">
              <button
                type="button"
                onClick={() => setPreviewSurface("card")}
                className={`min-h-[28px] rounded-md px-2 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  previewSurface === "card"
                    ? "bg-charcoal text-white"
                    : "text-[#52525B] hover:text-charcoal"
                }`}
              >
                {isUiEn ? "Shop Card" : "ካርድ"}
              </button>
              <button
                type="button"
                onClick={() => setPreviewSurface("detail")}
                className={`min-h-[28px] rounded-md px-2 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  previewSurface === "detail"
                    ? "bg-charcoal text-white"
                    : "text-[#52525B] hover:text-charcoal"
                }`}
              >
                {isUiEn ? "Quick PDP" : "ዝርዝር"}
              </button>
            </div>

            <div className="inline-flex rounded-lg border border-border bg-white p-0.5">
              {(["en", "am"] as const).map((langOpt) => (
                <button
                  key={langOpt}
                  type="button"
                  onClick={() => setPreviewLang(langOpt)}
                  className={`min-h-[28px] rounded-md px-2 text-[11px] font-bold uppercase transition-colors ${
                    previewLang === langOpt
                      ? "bg-accent-strong text-white"
                      : "text-[#52525B] hover:text-charcoal"
                  }`}
                >
                  {langOpt}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Storefront Frame */}
        <div className="bg-background/60 p-4 sm:p-5">
          <div className="mx-auto max-w-[330px] overflow-hidden rounded-2xl border border-border bg-white">
            {/* Image Stage */}
            <div className="relative aspect-[3/4] w-full overflow-hidden bg-surface-subtle">
              {activePhotoSrc ? (
                <img
                  src={activePhotoSrc}
                  alt={displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-6 text-center text-[#71717A]">
                  <Package className="h-8 w-8 opacity-40" />
                  <p className="text-xs font-semibold">
                    {isUiEn ? "Upload a photo to preview card" : "ፎቶ ሲጭኑ እዚህ ይታያል"}
                  </p>
                </div>
              )}

              {/* Corner Badge & Discount */}
              <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                {newBadge && (
                  <span className="rounded-md bg-charcoal/90 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
                    {newBadge}
                  </span>
                )}
                {discountPct > 0 && (
                  <span className="rounded-md bg-[#DC2626] px-2 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                    -{discountPct}%
                  </span>
                )}
              </div>

              {activePhotoColor && (
                <span className="pointer-events-none absolute right-3 bottom-3 rounded-md bg-charcoal/85 px-2 py-0.5 text-[10px] font-semibold text-white">
                  {activePhotoColor}
                </span>
              )}

              {newImages.length > 1 && (
                <div className="absolute inset-x-2 bottom-2.5 flex items-center justify-between">
                  <button
                    type="button"
                    aria-label="Previous preview photo"
                    onClick={() =>
                      setActivePreviewPhotoIdx((cur) =>
                        cur <= 0 ? newImages.length - 1 : cur - 1,
                      )
                    }
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-charcoal shadow-xs hover:bg-white"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="rounded-md bg-charcoal/80 px-2 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                    {activePreviewPhotoIdx + 1}/{newImages.length}
                  </span>
                  <button
                    type="button"
                    aria-label="Next preview photo"
                    onClick={() =>
                      setActivePreviewPhotoIdx((cur) =>
                        cur >= newImages.length - 1 ? 0 : cur + 1,
                      )
                    }
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-charcoal shadow-xs hover:bg-white"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Thumbnail rail in PDP view */}
            {previewSurface === "detail" && newImages.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto border-b border-border bg-background/50 px-3 py-2">
                {newImages.map((src, i) => (
                  <button
                    key={`pdp-thumb-${i}`}
                    type="button"
                    onClick={() => setActivePreviewPhotoIdx(i)}
                    className={`h-11 w-9 shrink-0 overflow-hidden rounded-md border ${
                      i === activePreviewPhotoIdx
                        ? "border-accent-strong ring-1 ring-accent-strong"
                        : "border-border opacity-75 hover:opacity-100"
                    }`}
                  >
                    <img
                      src={newThumbnails[i] || src}
                      alt={`View ${i + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            {/* Editorial Copy Block */}
            <div className="space-y-2.5 p-3.5">
              <p className="truncate text-[11px] font-medium text-[#71717A]">
                {[deptText, newCategory || (isPreviewEn ? "Category" : "ምድብ"), newBrand.trim()]
                  .filter(Boolean)
                  .join(" · ")}
              </p>

              <h3 className="line-clamp-2 text-sm font-bold leading-snug text-charcoal">
                {displayName}
              </h3>

              {/* Price & Stock */}
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2 tabular-nums">
                  <span className="font-mono text-base font-bold text-charcoal">
                    {validPrice > 0
                      ? `ETB ${validPrice.toLocaleString("en-US")}`
                      : isPreviewEn
                        ? "ETB —"
                        : "ብር —"}
                  </span>
                  {validCompare > validPrice && (
                    <span className="font-mono text-xs text-[#71717A] line-through">
                      {validCompare.toLocaleString("en-US")}
                    </span>
                  )}
                </div>
                <span
                  className={`font-mono text-[11px] font-semibold tabular-nums ${
                    totalUploadQuantity > 0 ? "text-success" : "text-[#71717A]"
                  }`}
                >
                  {totalUploadQuantity > 0
                    ? isPreviewEn
                      ? `${totalUploadQuantity} ready`
                      : `${totalUploadQuantity} ዝግጁ`
                    : isPreviewEn
                      ? "No qty"
                      : "ብዛት የለም"}
                </span>
              </div>

              {/* Colors Strip */}
              {parsedUploadColors.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {parsedUploadColors.slice(0, 6).map((col) => (
                    <span
                      key={`prev-col-${col}`}
                      title={col}
                      className="inline-flex items-center gap-1 text-[11px] text-[#52525B]"
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-black/20"
                        style={{ backgroundColor: colorSwatchHex(col) }}
                      />
                      {previewSurface === "detail" && <span>{col}</span>}
                    </span>
                  ))}
                  {parsedUploadColors.length > 6 && (
                    <span className="font-mono text-[10px] font-semibold text-[#71717A]">
                      +{parsedUploadColors.length - 6}
                    </span>
                  )}
                </div>
              )}

              {/* Extra PDP Specs */}
              {previewSurface === "detail" && (
                <div className="space-y-2 border-t border-border pt-2.5 text-[11px] text-[#52525B]">
                  <div className="flex flex-wrap gap-1">
                    {(effectiveUploadSizes.length > 0
                      ? effectiveUploadSizes
                      : [FREE_SIZE_LABEL]
                    ).map((sz) => (
                      <span
                        key={`pdp-sz-${sz}`}
                        className="rounded-md border border-border bg-background px-2 py-0.5 font-mono text-[10px] font-semibold text-charcoal"
                      >
                        {sz}
                      </span>
                    ))}
                  </div>

                  {displayDescription && (
                    <p className="line-clamp-3 leading-relaxed text-[#52525B]">
                      {displayDescription}
                    </p>
                  )}

                  {(newSubcategory.trim() || newFabric.trim() || newPattern.trim()) && (
                    <p className="text-[11px] text-[#71717A]">
                      {[newSubcategory.trim(), newFabric.trim(), newPattern.trim()]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}

                  {(newSizeGuidance.trim() || newCareInstructions.trim() || newCustomizable) && (
                    <div className="space-y-0.5 text-[10px] text-[#71717A]">
                      {newSizeGuidance.trim() && <p>{newSizeGuidance.trim()}</p>}
                      {newCareInstructions.trim() && <p>{newCareInstructions.trim()}</p>}
                      {newCustomizable && (
                        <p className="font-semibold text-accent-strong">
                          {isPreviewEn ? "Custom tailoring available" : "ልዩ ስፌት ይቻላል"}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Publish Readiness Checklist */}
        <div className="space-y-2.5 border-t border-border px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-charcoal">
              <Sparkles className="h-3.5 w-3.5 text-accent-strong" />
              <span>{isUiEn ? "Publish Readiness" : "ለማተም ዝግጁነት"}</span>
            </span>
            <span className="font-mono text-xs font-bold text-charcoal tabular-nums">
              {requiredMet}/{requiredCount}
            </span>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
            <div
              className={`h-full transition-all duration-300 ${
                requiredMet === requiredCount ? "bg-success" : "bg-accent-strong"
              }`}
              style={{ width: `${Math.round((requiredMet / requiredCount) * 100)}%` }}
            />
          </div>

          <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
            {checklist.map((item) => (
              <li
                key={item.key}
                className="flex items-center gap-2 text-[11px]"
              >
                {item.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
                ) : (
                  <AlertCircle
                    className={`h-3.5 w-3.5 shrink-0 ${
                      item.optional ? "text-[#A1A1AA]" : "text-accent-strong"
                    }`}
                  />
                )}
                <span
                  className={
                    item.ok
                      ? "font-medium text-charcoal"
                      : item.optional
                        ? "text-[#71717A]"
                        : "font-medium text-[#52525B]"
                  }
                >
                  {item.label}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}
