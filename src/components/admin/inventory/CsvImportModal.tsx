import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from "lucide-react";
import type {
  BranchDepartment,
  Language,
  Product,
  StoreCategory,
} from "../../../data/belikaCatalog";
import {
  buildCatalogBatchFromCsvRows,
  generateInventoryCsvTemplate,
  parseCsvText,
  triggerCsvFileDownload,
  type CsvImportParseResult,
} from "./inventoryCsvUtils";

export interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  isEn: boolean;
  isOwner: boolean;
  activeScope: BranchDepartment | null;
  submittedBy: string;
  products: Product[];
  categories: StoreCategory[];
  exportingCsvType: "sales" | "inventory" | null;
  onDownloadCsvReport: (type: "sales" | "inventory") => Promise<void>;
  onCommitBatch: (products: Product[]) => Promise<boolean>;
}

export function CsvImportModal({
  open,
  onClose,
  isEn,
  isOwner,
  activeScope,
  submittedBy,
  products,
  categories,
  exportingCsvType,
  onDownloadCsvReport,
  onCommitBatch,
}: CsvImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState("");
  const [parseResult, setParseResult] = useState<CsvImportParseResult | null>(null);
  const [committing, setCommitting] = useState(false);

  if (!open) return null;

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    const rows = parseCsvText(text);
    const parsed = buildCatalogBatchFromCsvRows({
      rows,
      existingProducts: products,
      categories,
      activeScope,
      isOwner,
      submittedBy,
    });
    setParseResult(parsed);
  };

  const handleResetAndClose = () => {
    setFileName("");
    setParseResult(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/55 p-3 sm:p-5"
      onClick={handleResetAndClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? "CSV Catalog Batch Import & Export" : "የCSV ካታሎግ ማስገቢያ እና ማውጫ"}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border bg-background/70 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 shrink-0 text-accent-strong" />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-charcoal">
                {isEn ? "Catalog CSV Batch Import & Export" : "የካታሎግ CSV ጅምላ ማስገቢያ"}
              </h2>
              <p className="truncate text-[11px] text-[#71717A]">
                {isEn
                  ? "Round-trip exported Inventory CSVs to update stock & prices, or import new products"
                  : "የወጣውን CSV በመመለስ ክምችት እና ዋጋ ያዘምኑ ወይም አዲስ እቃዎችን ያስገቡ"}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close CSV dialog"
            onClick={handleResetAndClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-white text-[#52525B] hover:text-charcoal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Quick Export / Template Strip */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                const csv = generateInventoryCsvTemplate(activeScope ?? "Women");
                triggerCsvFileDownload("belika-catalog-template.csv", csv);
              }}
              className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-border bg-background px-3.5 py-2.5 text-left transition-colors hover:border-accent-strong hover:bg-white"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-charcoal">
                  {isEn ? "Download CSV Template" : "የCSV ናሙና አውርድ"}
                </p>
                <p className="text-[11px] text-[#71717A]">
                  {isEn ? "Sample format for new items & variants" : "ለአዲስ እቃዎች የተዘጋጀ ናሙና"}
                </p>
              </div>
              <Download className="h-4 w-4 shrink-0 text-accent-strong" />
            </button>

            <button
              type="button"
              disabled={exportingCsvType === "inventory"}
              onClick={() => void onDownloadCsvReport("inventory")}
              className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-border bg-background px-3.5 py-2.5 text-left transition-colors hover:border-accent-strong hover:bg-white disabled:opacity-50"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-charcoal">
                  {exportingCsvType === "inventory"
                    ? isEn
                      ? "Exporting Inventory…"
                      : "በማውረድ ላይ…"
                    : isEn
                      ? "Export Current Inventory CSV"
                      : "የአሁኑን ክምችት CSV አውርድ"}
                </p>
                <p className="text-[11px] text-[#71717A]">
                  {isEn ? "Edit prices/stock in Excel & re-import" : "በExcel አርመው መልሰው ያስገቡ"}
                </p>
              </div>
              <Download className="h-4 w-4 shrink-0 text-charcoal" />
            </button>
          </div>

          {/* File Picker */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              void handleFileSelected(e.target.files?.[0]);
              e.target.value = "";
            }}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[96px] w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#D6D3CD] bg-background/70 px-4 py-5 text-center transition-colors hover:border-accent-strong"
          >
            <Upload className="h-5 w-5 text-accent-strong" />
            <p className="text-xs font-bold text-charcoal">
              {fileName
                ? `${isEn ? "Selected:" : "የተመረጠ:"} ${fileName}`
                : isEn
                  ? "Click to choose a .csv file to validate & import"
                  : "ለማረጋገጥ እና ለማስገባት .csv ፋይል ይምረጡ"}
            </p>
            <p className="text-[11px] text-[#71717A]">
              {isEn
                ? "Required columns: ProductName, PriceETB · Optional: ProductID, Department, Category, Size, Color, Stock"
                : "የሚያስፈልጉ ዓምዶች፦ ProductName, PriceETB"}
            </p>
          </button>

          {/* Parse Summary & Preview */}
          {parseResult && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-3 tabular-nums">
                  <span className="font-bold text-success">
                    {parseResult.createCount} {isEn ? "New" : "አዲስ"}
                  </span>
                  <span className="text-[#A1A1AA]">·</span>
                  <span className="font-bold text-charcoal">
                    {parseResult.updateCount} {isEn ? "Updates" : "ማዘመኛ"}
                  </span>
                  <span className="text-[#A1A1AA]">·</span>
                  <span
                    className={`font-bold ${
                      parseResult.errors.length > 0 ? "text-[#DC2626]" : "text-[#71717A]"
                    }`}
                  >
                    {parseResult.errors.length} {isEn ? "Errors" : "ስህተቶች"}
                  </span>
                </div>
                {activeScope && (
                  <span className="text-[11px] font-semibold text-[#52525B]">
                    {isEn ? `Branch scope: ${activeScope}` : `ቅርንጫፍ: ${activeScope}`}
                  </span>
                )}
              </div>

              {parseResult.errors.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs">
                  <p className="flex items-center gap-1.5 font-bold text-[#DC2626]">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>
                      {isEn
                        ? "Rows skipped due to validation issues:"
                        : "በስህተት ምክንያት የታለፉ መስመሮች:"}
                    </span>
                  </p>
                  <ul className="max-h-28 space-y-1 overflow-y-auto text-[11px] text-[#7F1D1D]">
                    {parseResult.errors.map((err, i) => (
                      <li key={`csv-err-${i}`} className="tabular-nums">
                        Row {err.rowNumber} ({err.productName}): {err.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {parseResult.items.length > 0 && (
                <div className="max-h-60 overflow-auto rounded-xl border border-border">
                  <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-border bg-background/80 text-[10px] font-semibold tracking-wide text-[#71717A] uppercase">
                        <th className="px-3 py-2">{isEn ? "Action" : "ተግባር"}</th>
                        <th className="px-3 py-2">{isEn ? "Product" : "ምርት"}</th>
                        <th className="px-3 py-2">{isEn ? "Dept · Category" : "ክፍል · ምድብ"}</th>
                        <th className="px-3 py-2 text-right">{isEn ? "Variants" : "ዓይነት"}</th>
                        <th className="px-3 py-2 text-right">{isEn ? "Price (ETB)" : "ዋጋ"}</th>
                        <th className="px-3 py-2 text-right">{isEn ? "Stock" : "ክምችት"}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {parseResult.items.map((item) => (
                        <tr key={item.product.id}>
                          <td className="px-3 py-2 font-semibold whitespace-nowrap">
                            {item.mode === "create" ? (
                              <span className="text-success">
                                {isEn ? "Create" : "አዲስ"}
                              </span>
                            ) : (
                              <span className="text-accent-strong">
                                {isEn ? "Update" : "አዘምን"}
                              </span>
                            )}
                          </td>
                          <td className="max-w-[200px] truncate px-3 py-2 font-bold text-charcoal">
                            {item.product.name}
                          </td>
                          <td className="px-3 py-2 text-[#52525B]">
                            {item.product.department} · {item.product.category}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {item.variantCount}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold tabular-nums">
                            {item.product.price.toLocaleString("en-US")}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold tabular-nums">
                            {item.totalStock}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-background/70 px-5 py-3">
          <button
            type="button"
            onClick={handleResetAndClose}
            className="min-h-[40px] rounded-xl border border-border bg-white px-4 text-xs font-semibold text-charcoal hover:border-charcoal"
          >
            {isEn ? "Close" : "ዝጋ"}
          </button>
          <button
            type="button"
            disabled={committing || !parseResult || parseResult.validProducts.length === 0}
            onClick={async () => {
              if (!parseResult || parseResult.validProducts.length === 0) return;
              setCommitting(true);
              try {
                const ok = await onCommitBatch(parseResult.validProducts);
                if (ok) handleResetAndClose();
              } finally {
                setCommitting(false);
              }
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-charcoal px-4 text-xs font-bold text-white hover:bg-accent-strong disabled:opacity-45"
          >
            <CheckCircle2 className="h-4 w-4 text-accent" />
            <span>
              {committing
                ? isEn
                  ? "Importing…"
                  : "በማስገባት ላይ…"
                : parseResult
                  ? isEn
                    ? `Import ${parseResult.validProducts.length} Product(s)`
                    : `${parseResult.validProducts.length} ምርት አስገባ`
                  : isEn
                    ? "Import Batch"
                    : "አስገባ"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
