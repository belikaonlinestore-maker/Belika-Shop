import React from "react";
import { AlertTriangle, Check, Clipboard, Printer, Share2, X } from "lucide-react";
import {
  COPY,
  formatPaymentMethodLabel,
  isMockupProduct,
  type Language,
  type Product,
  type ShopSale,
} from "../../../data/belikaCatalog";
import { triggerSheetPrint } from "../../../utils/adminPrintAndSound";
import { AdminProductPreviewModal } from "../AdminProductPreviewModal";

export interface InventoryActionModalsProps {
  language: Language;
  isEn: boolean;
  isOwner: boolean;
  products: Product[];
  confirmClearUploadedModal: boolean;
  setConfirmClearUploadedModal: React.Dispatch<React.SetStateAction<boolean>>;
  clearingUploaded: boolean;
  handleClearUploadedInternal: () => Promise<void>;
  previewProduct: Product | null;
  setPreviewProduct: React.Dispatch<React.SetStateAction<Product | null>>;
  handleStartEditingProduct: (product: Product) => void;
  handleDeleteProductInternal: (productId: string) => Promise<void>;
  handleLoadIntoStudio: (product: Product) => void;
  onApproveProduct?: (
    productId: string,
    decision: "approved" | "rejected",
    note?: string,
  ) => Promise<{ ok: boolean; message?: string }>;
  onToast: (type: "info" | "error", text: string) => void;
  receiptSale: ShopSale | null;
  setReceiptSale: React.Dispatch<React.SetStateAction<ShopSale | null>>;
  receiptCopied: boolean;
  handleCopyReceipt: (sale: ShopSale) => Promise<void>;
  handleShareReceipt: (sale: ShopSale) => Promise<void>;
  authToken?: string | null;
}

export function InventoryActionModals(props: InventoryActionModalsProps) {
  const {
    language,
    isEn,
    isOwner,
    products,
    confirmClearUploadedModal,
    setConfirmClearUploadedModal,
    clearingUploaded,
    handleClearUploadedInternal,
    previewProduct,
    setPreviewProduct,
    handleStartEditingProduct,
    handleDeleteProductInternal,
    handleLoadIntoStudio,
    onApproveProduct,
    onToast,
    receiptSale,
    setReceiptSale,
    receiptCopied,
    handleCopyReceipt,
    handleShareReceipt,
    authToken,
  } = props;
  const t = COPY[language];
  return (
    <>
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
        authToken={authToken}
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
    </>
  );
}
