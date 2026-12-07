import React from "react";
import {
  Ban,
  Minus,
  Package,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Store,
  Tag,
  WifiOff,
  X,
} from "lucide-react";
import {
  COPY,
  colorSwatchHex,
  formatPaymentMethodLabel,
  getProductThumbnail,
  type BranchDepartment,
  type BranchInfo,
  type Department,
  type Language,
  type PaymentCatalogEntry,
  type PaymentMethod,
  type Product,
  type ProductVariant,
  type ShopSale,
} from "../../../data/belikaCatalog";
import { PaymentLogoBadge } from "../../PaymentLogoBadge";

export interface WalkInPosTabProps {
  language: Language;
  isEn: boolean;
  isOwner: boolean;
  activeScope: BranchDepartment | null;
  activeSaleBranch?: BranchInfo;
  isOffline: boolean;
  simulateOffline: boolean;
  setSimulateOffline: React.Dispatch<React.SetStateAction<boolean>>;
  offlineQueueCount: number;
  onSyncOfflineQueue?: () => void;
  branches?: Record<BranchDepartment, BranchInfo>;
  products: Product[];
  scopedProducts: Product[];
  filteredPosProducts: Product[];
  selectedPosProduct: Product | undefined;
  selectedPosVariant: ProductVariant | null | undefined;
  posSearchQuery: string;
  setPosSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  setPosProductId: React.Dispatch<React.SetStateAction<string>>;
  posVariantId: string;
  setPosVariantId: React.Dispatch<React.SetStateAction<string>>;
  posQuantity: string;
  setPosQuantity: React.Dispatch<React.SetStateAction<string>>;
  posPaymentMethod: PaymentMethod;
  setPosPaymentMethod: React.Dispatch<React.SetStateAction<PaymentMethod>>;
  posNote: string;
  setPosNote: React.Dispatch<React.SetStateAction<string>>;
  posBusy: boolean;
  activePosPaymentMethods: PaymentCatalogEntry[];
  posMetrics: {
    revenue: number;
    units: number;
    count: number;
    byDept: Record<BranchDepartment, number>;
  };
  visibleShopSales: ShopSale[];
  voidingSaleId: string | null;
  setVoidingSaleId: React.Dispatch<React.SetStateAction<string | null>>;
  voidReasonInput: string;
  setVoidReasonInput: React.Dispatch<React.SetStateAction<string>>;
  voidBusy: boolean;
  onVoidShopSale?: (
    saleId: string,
    reason?: string,
  ) => Promise<{ ok: boolean; message?: string; sale?: ShopSale }>;
  handleRecordSaleSubmit: (e: React.FormEvent) => Promise<void>;
  handleConfirmVoidSale: (saleId: string) => Promise<void>;
  setReceiptSale: React.Dispatch<React.SetStateAction<ShopSale | null>>;
  departmentLabel: (dep: Department) => string;
}

export function WalkInPosTab(props: WalkInPosTabProps) {
  const {
    language,
    isEn,
    isOwner,
    activeScope,
    activeSaleBranch,
    isOffline,
    simulateOffline,
    setSimulateOffline,
    offlineQueueCount,
    onSyncOfflineQueue,
    branches,
    scopedProducts,
    filteredPosProducts,
    selectedPosProduct,
    selectedPosVariant,
    posSearchQuery,
    setPosSearchQuery,
    setPosProductId,
    posVariantId,
    setPosVariantId,
    posQuantity,
    setPosQuantity,
    posPaymentMethod,
    setPosPaymentMethod,
    posNote,
    setPosNote,
    posBusy,
    activePosPaymentMethods,
    posMetrics,
    visibleShopSales,
    voidingSaleId,
    setVoidingSaleId,
    voidReasonInput,
    setVoidReasonInput,
    voidBusy,
    onVoidShopSale,
    handleRecordSaleSubmit,
    handleConfirmVoidSale,
    setReceiptSale,
    departmentLabel,
  } = props;
  const t = COPY[language];
  void branches;
  return (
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
  );
}
