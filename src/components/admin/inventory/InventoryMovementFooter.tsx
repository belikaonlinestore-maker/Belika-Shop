import React from "react";
import { ChevronDown, ChevronRight, Download } from "lucide-react";
import { COPY, type Language, type StockMovement } from "../../../data/belikaCatalog";

export interface InventoryMovementFooterProps {
  language: Language;
  isEn: boolean;
  showMovementLog: boolean;
  setShowMovementLog: React.Dispatch<React.SetStateAction<boolean>>;
  scopedMovements: StockMovement[];
  exportingCsvType: "sales" | "inventory" | null;
  onDownloadCsvReport: (type: "sales" | "inventory") => Promise<void>;
}

export function InventoryMovementFooter({
  language,
  isEn,
  showMovementLog,
  setShowMovementLog,
  scopedMovements,
  exportingCsvType,
  onDownloadCsvReport,
}: InventoryMovementFooterProps) {
  const t = COPY[language];
  return (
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
  );
}
