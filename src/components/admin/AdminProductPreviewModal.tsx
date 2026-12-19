import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  Package,
  Pencil,
  ShieldAlert,
  Store,
  Tag,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  colorSwatchHex,
  Department,
  isMockupProduct,
  Language,
  Product,
} from '../../data/belikaCatalog';
import { TelegramIcon } from '../BrandIcons';
import { SmartProductImage } from '../SmartProductImage';

export interface AdminProductPreviewModalProps {
  product: Product | null;
  language: Language;
  isOwner: boolean;
  focusVariant?: {
    size?: string;
    color?: string;
    quantity?: number;
    customNote?: string;
    variantId?: string;
  } | null;
  onClose: () => void;
  onEdit?: (product: Product) => void;
  onDeleteProduct?: (productId: string) => Promise<{ ok: boolean; message?: string } | void>;
  onLoadIntoStudio?: (product: Product) => void;
  onApproveProduct?: (
    productId: string,
    decision: 'approved' | 'rejected',
    note?: string,
  ) => Promise<{ ok: boolean; message?: string }>;
  authToken?: string | null;
  onToast?: (type: 'info' | 'error', text: string) => void;
}

export function AdminProductPreviewModal({
  product,
  language,
  isOwner,
  focusVariant = null,
  onClose,
  onEdit,
  onDeleteProduct,
  onLoadIntoStudio,
  onApproveProduct,
  authToken,
  onToast,
}: AdminProductPreviewModalProps) {
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [publishingTg, setPublishingTg] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({});
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectNote, setRejectNote] = useState('');
  const [busyDecision, setBusyDecision] = useState<'approved' | 'rejected' | null>(null);
  const [confirmDeleteProduct, setConfirmDeleteProduct] = useState(false);
  const [deletingProduct, setDeletingProduct] = useState(false);
  const [localTgPublishedAt, setLocalTgPublishedAt] = useState<string | null>(null);

  const variants = product?.variants ?? [];
  const totalStock = useMemo(
    () => variants.reduce((sum, v) => sum + v.stock, 0),
    [variants],
  );
  const uniqueSizes = useMemo(() => {
    const fromVariants = variants.map((v) => v.size.trim()).filter(Boolean);
    if (fromVariants.length > 0) return [...new Set(fromVariants)];
    const fromField = String(product?.sizes ?? '')
      .split(/[,/]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return [...new Set(fromField)];
  }, [variants, product?.sizes]);
  const uniqueColors = useMemo(() => {
    const fromVariants = variants.map((v) => v.color.trim()).filter(Boolean);
    const fromSwatches = (product?.colorSwatches ?? [])
      .map((c) => c.name.trim())
      .filter(Boolean);
    const base = [...fromVariants, ...fromSwatches];
    const source =
      base.length > 0
        ? base
        : (product?.imageLabels ?? [])
            .map((l) => String(l ?? '').trim())
            .filter((l) => Boolean(l) && !l.includes('/'));
    const seen = new Set<string>();
    const merged: string[] = [];
    for (const c of source) {
      const key = c.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(c);
      }
    }
    return merged;
  }, [variants, product?.colorSwatches, product?.imageLabels]);

  const swatchHexByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const sw of product?.colorSwatches ?? []) {
      const name = String(sw?.name ?? '').trim().toLowerCase();
      const hex = String(sw?.hex ?? '').trim();
      if (name && /^#[0-9a-fA-F]{3,8}$/.test(hex)) {
        map.set(name, hex);
      }
    }
    return map;
  }, [product?.colorSwatches]);

  if (!product) return null;

  const resolveColorHex = (colorName: string) =>
    swatchHexByName.get(colorName.trim().toLowerCase()) || colorSwatchHex(colorName);

  const images = product.images ?? [];
  const safeImgIdx = selectedImageIdx < images.length ? selectedImageIdx : 0;
  const activeImg = images[safeImgIdx];
  const approval = product.approvalStatus ?? 'pending_approval';
  const discountPct =
    product.compareAtPrice && product.compareAtPrice > product.price
      ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
      : null;

  const deptDisplay = (dep: Department) =>
    dep === 'Men'
      ? 'Belika Men'
      : dep === 'Women'
        ? 'Belika Women'
        : dep === 'Kids'
          ? 'Belika Kids'
          : 'All Shops';

  const handleDecision = async (decision: 'approved' | 'rejected') => {
    if (!onApproveProduct) return;
    setBusyDecision(decision);
    try {
      const res = await onApproveProduct(
        product.id,
        decision,
        decision === 'rejected'
          ? rejectNote.trim() || 'Needs revision before publishing'
          : undefined,
      );
      onToast?.(
        res.ok ? 'info' : 'error',
        res.message ||
          (res.ok
            ? decision === 'approved'
              ? `Approved & published "${product.name}".`
              : `Rejected "${product.name}".`
            : 'Could not update approval status.'),
      );
      if (res.ok) {
        onClose();
      }
    } finally {
      setBusyDecision(null);
    }
  };

  const tgPublishedAt = localTgPublishedAt || product.telegramPublishedAt || '';
  const isReadyForTelegram =
    product.status === 'published' && approval === 'approved' && product.price > 0;

  const handlePublishToTelegram = async () => {
    setPublishingTg(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) {
        headers['Authorization'] = `Bearer ${authToken}`;
      }
      const res = await fetch(`/api/admin/products/${encodeURIComponent(product.id)}/publish-telegram`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify(tgPublishedAt ? { forceRepost: true } : {}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        channel?: string;
        telegramPublishedAt?: string;
      };
      if (res.ok && data.ok) {
        if (data.telegramPublishedAt) setLocalTgPublishedAt(data.telegramPublishedAt);
        onToast?.(
          'info',
          data.channel
            ? `${tgPublishedAt ? 'Reposted' : 'Posted'} to ${data.channel}!`
            : 'Published to Telegram department channel successfully!',
        );
      } else {
        onToast?.('error', data.error || 'Failed to post to Telegram.');
      }
    } catch (err) {
      onToast?.('error', err instanceof Error ? err.message : 'Network error');
    } finally {
      setPublishingTg(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal/65 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Product Preview: ${product.name}`}
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-[#E5E7EB] bg-white shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E5E7EB] bg-[#FFFFFF] px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-accent-border bg-accent-soft px-2.5 py-0.5 text-[10px] font-bold text-accent-strong">
                <Store className="h-3 w-3 shrink-0" />
                <span>{deptDisplay(product.department)}</span>
              </span>
              <span
                className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                  approval === 'approved'
                    ? 'bg-[#DCFCE7] text-success'
                    : approval === 'rejected'
                      ? 'bg-[#FEF2F2] text-[#DC2626]'
                      : 'bg-[#FEF3C7] text-[#92400E]'
                }`}
              >
                {approval === 'approved'
                  ? 'Approved'
                  : approval === 'rejected'
                    ? 'Rejected'
                    : 'Pending Approval'}
              </span>
              <span className="whitespace-nowrap rounded-full border border-[#E5E7EB] bg-background px-2 py-0.5 font-mono text-[10px] font-semibold text-[#52525B]">
                SKU: {product.id}
              </span>
            </div>
            <h2 className="mt-1 text-base font-bold text-charcoal sm:text-lg">
              {language === 'en' ? product.name : product.nameAm || product.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close product preview"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-background text-charcoal hover:border-charcoal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="grid gap-5 md:grid-cols-12">
            {/* Left Gallery Column */}
            <div className="space-y-2.5 md:col-span-5">
              <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl border border-[#E5E7EB] bg-background">
                {activeImg && !brokenImages[safeImgIdx] ? (
                  <SmartProductImage
                    src={activeImg}
                    alt={product.name}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setBrokenImages((prev) => ({ ...prev, [safeImgIdx]: true }))
                    }
                    coverClassName="object-cover object-top"
                    containClassName="object-contain object-center p-1.5 bg-[#F6F3EE]"
                    className="h-full w-full"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center text-[#71717A]">
                    <Package className="h-10 w-10 text-[#A1A1AA]" />
                    <p className="mt-2 text-xs font-semibold text-charcoal">{product.name}</p>
                    <p className="mt-0.5 text-[11px]">No preview photo available</p>
                  </div>
                )}

                {discountPct !== null && discountPct > 0 && (
                  <span className="absolute top-3 left-3 rounded-lg bg-[#DC2626] px-2 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                    −{discountPct}%
                  </span>
                )}

                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedImageIdx((idx) => (idx === 0 ? images.length - 1 : idx - 1))
                      }
                      aria-label="Previous photo"
                      className="absolute top-1/2 left-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white/95 text-charcoal shadow-sm"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedImageIdx((idx) => (idx === images.length - 1 ? 0 : idx + 1))
                      }
                      aria-label="Next photo"
                      className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white/95 text-charcoal shadow-sm"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>

              {images.length > 1 && (
                <div className="flex flex-wrap gap-2 pb-1">
                  {images.map((src, idx) => (
                    <button
                      key={`prev-thumb-${idx}`}
                      type="button"
                      onClick={() => setSelectedImageIdx(idx)}
                      className={`h-14 w-12 shrink-0 overflow-hidden rounded-xl border bg-[#F4F4F5] transition-all ${
                        safeImgIdx === idx
                          ? 'border-accent-strong ring-2 ring-accent-strong/30'
                          : 'border-[#E5E7EB] opacity-80 hover:opacity-100'
                      }`}
                    >
                      <SmartProductImage
                        src={src}
                        alt={`Thumbnail ${idx + 1}`}
                        loading="eager"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (img.dataset.retried) return;
                          img.dataset.retried = '1';
                          img.src = images[idx] || src;
                        }}
                        coverClassName="object-cover object-top"
                        containClassName="object-contain object-center p-0.5 bg-[#F6F3EE]"
                        className="h-full w-full"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right Metadata & Variants Column */}
            <div className="space-y-4 md:col-span-7">
              {/* Price & Department Summary Box */}
              <div className="rounded-2xl border border-[#E5E7EB] bg-background p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-mono text-2xl font-bold text-charcoal tabular-nums">
                      ETB {product.price.toLocaleString('en-US')}
                    </span>
                    {product.compareAtPrice && product.compareAtPrice > product.price && (
                      <span className="font-mono text-xs text-[#71717A] line-through tabular-nums">
                        ETB {product.compareAtPrice.toLocaleString('en-US')}
                      </span>
                    )}
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums ${
                      totalStock > 0
                        ? 'bg-[#DCFCE7] text-success'
                        : 'bg-[#FEF2F2] text-[#DC2626]'
                    }`}
                  >
                    {totalStock} total in stock
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-2 text-xs text-[#52525B]">
                  <span className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 font-semibold text-charcoal">
                    <Tag className="h-3 w-3 text-accent-strong" />
                    <span>
                      {product.category}
                      {product.subcategory ? ` · ${product.subcategory}` : ''}
                    </span>
                  </span>
                  {product.brand && (
                    <span className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.06em] text-charcoal">
                      {product.brand}
                    </span>
                  )}
                  {product.submittedBy && (
                    <span className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 font-medium text-[#52525B]">
                      Submitted by: <strong className="text-charcoal">{product.submittedBy}</strong>
                    </span>
                  )}
                </div>
              </div>

              {/* Ordered Line-Item Highlight (when opened from Orders & Dispatch) */}
              {focusVariant && (
                <div className="rounded-2xl border border-accent-border bg-accent-soft p-3.5 text-xs">
                  <p className="font-bold uppercase tracking-[0.06em] text-accent-strong">
                    Ordered Line Item
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-charcoal">
                    {focusVariant.color && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 font-semibold">
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-black/20"
                          style={{ backgroundColor: resolveColorHex(focusVariant.color) }}
                        />
                        <span>{focusVariant.color}</span>
                      </span>
                    )}
                    {focusVariant.size && (
                      <span className="rounded-lg bg-white px-2.5 py-1 font-semibold">
                        Size {focusVariant.size}
                      </span>
                    )}
                    {typeof focusVariant.quantity === 'number' && (
                      <span className="rounded-lg bg-white px-2.5 py-1 font-mono font-bold tabular-nums">
                        Qty ×{focusVariant.quantity}
                      </span>
                    )}
                    {focusVariant.variantId && (
                      <span className="rounded-lg bg-white px-2.5 py-1 font-mono text-[11px] text-[#52525B]">
                        Variant: {focusVariant.variantId}
                      </span>
                    )}
                  </div>
                  {focusVariant.customNote && (
                    <p className="mt-1.5 font-medium text-charcoal">
                      Customer Note: {focusVariant.customNote}
                    </p>
                  )}
                </div>
              )}

              {/* Rejection / Revision Note if flagged */}
              {product.approvalNote && (
                <div className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#DC2626]">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-bold">Approval Note</p>
                    <p>{product.approvalNote}</p>
                  </div>
                </div>
              )}

              {/* Colors & Sizes Summary */}
              <div className="space-y-2.5 rounded-2xl border border-[#E5E7EB] bg-white p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-charcoal">
                    <Layers className="h-3.5 w-3.5 text-accent-strong" />
                    <span>Available Colors ({uniqueColors.length}) & Sizes ({uniqueSizes.length})</span>
                  </span>
                </div>

                {uniqueColors.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {uniqueColors.map((color) => (
                      <span
                        key={`prev-col-${color}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-background px-2.5 py-1 text-xs font-semibold text-charcoal"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-black/20"
                          style={{ backgroundColor: resolveColorHex(color) }}
                        />
                        <span>{color}</span>
                      </span>
                    ))}
                  </div>
                )}

                {variants.length > 0 && (
                  <div className="max-h-48 divide-y divide-[#E5E7EB] overflow-y-auto rounded-xl border border-[#E5E7EB]">
                    {variants.map((v) => {
                      const isHighlighted =
                        focusVariant &&
                        ((focusVariant.variantId && v.id === focusVariant.variantId) ||
                          (focusVariant.size === v.size && focusVariant.color === v.color));
                      return (
                        <div
                          key={v.id}
                          className={`flex items-center justify-between gap-2 px-3 py-2 text-xs ${
                            isHighlighted ? 'bg-accent-soft font-semibold' : 'bg-white'
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            <span
                              className="h-3 w-3 shrink-0 rounded-full border border-black/20"
                              style={{ backgroundColor: resolveColorHex(v.color) }}
                            />
                            <span className="truncate font-semibold text-charcoal">
                              Size {v.size} · {v.color}
                            </span>
                            <span className="hidden shrink-0 whitespace-nowrap font-mono text-[10px] text-[#71717A] sm:inline">
                              {v.id}
                            </span>
                          </div>
                          <span
                            className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                              v.stock <= 2
                                ? 'bg-[#FEF2F2] text-[#DC2626]'
                                : 'bg-[#DCFCE7] text-success'
                            }`}
                          >
                            {v.stock} left
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Material & Fit Details */}
              {(product.fabric || product.description || product.descriptionAm || product.careInstructions || product.sizeGuidance) && (
                <div className="space-y-1.5 rounded-2xl border border-[#E5E7EB] bg-background p-3.5 text-xs text-[#52525B]">
                  {product.fabric && (
                    <p>
                      <strong className="text-charcoal">Fabric / Material:</strong> {product.fabric}
                    </p>
                  )}
                  {(language === 'am' ? product.descriptionAm || product.description : product.description || product.descriptionAm) && (
                    <p>
                      <strong className="text-charcoal">Description:</strong>{' '}
                      {language === 'am'
                        ? product.descriptionAm || product.description
                        : product.description || product.descriptionAm}
                    </p>
                  )}
                  {product.careInstructions && product.careInstructions !== product.description && (
                    <p>
                      <strong className="text-charcoal">Care:</strong> {product.careInstructions}
                    </p>
                  )}
                  {product.sizeGuidance && (
                    <p>
                      <strong className="text-charcoal">Fit Guidance:</strong>{' '}
                      {language === 'en'
                        ? product.sizeGuidance
                        : product.sizeGuidanceAm || product.sizeGuidance}
                    </p>
                  )}
                </div>
              )}

              {/* Reject Note Box */}
              {isOwner && showRejectBox && onApproveProduct && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3">
                  <input
                    value={rejectNote}
                    onChange={(e) => setRejectNote(e.target.value)}
                    placeholder="Reason for revision / rejection (optional)…"
                    className="min-h-[40px] min-w-[180px] flex-1 rounded-xl border border-[#FECACA] bg-white px-3 text-xs text-charcoal focus:border-[#DC2626] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={busyDecision !== null}
                    onClick={() => void handleDecision('rejected')}
                    className="min-h-[40px] shrink-0 whitespace-nowrap rounded-xl bg-[#DC2626] px-3.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {busyDecision === 'rejected' ? 'Rejecting…' : 'Confirm Reject'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sticky Footer Action Bar */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E5E7EB] bg-[#FFFFFF] px-4 py-3 sm:px-5">
          {isOwner && approval !== 'approved' && onApproveProduct && (
            <>
              <button
                type="button"
                disabled={busyDecision !== null}
                onClick={() => void handleDecision('approved')}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-charcoal px-4 text-xs font-semibold text-white hover:bg-success disabled:opacity-50 sm:flex-initial"
              >
                <CheckCircle2 className="h-4 w-4 text-[#4ADE80]" />
                <span>{busyDecision === 'approved' ? 'Approving…' : 'Approve & Publish'}</span>
              </button>
              <button
                type="button"
                disabled={busyDecision !== null}
                onClick={() => setShowRejectBox((v) => !v)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2]"
              >
                <XCircle className="h-4 w-4" />
                <span>Reject</span>
              </button>
            </>
          )}

          {isReadyForTelegram && (
            <button
              type="button"
              disabled={publishingTg}
              onClick={() => void handlePublishToTelegram()}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 text-xs font-bold disabled:opacity-50 ${
                tgPublishedAt
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'border-[#0088cc] bg-[#F0F9FF] text-[#0369A1] hover:bg-[#E0F2FE]'
              }`}
            >
              <TelegramIcon className={`h-3.5 w-3.5 ${tgPublishedAt ? 'text-emerald-700' : 'text-[#0088cc]'}`} />
              <span>
                {publishingTg
                  ? (language === 'en' ? 'Posting…' : 'እየላከ ነው…')
                  : tgPublishedAt
                    ? (language === 'en' ? 'Repost ✓' : 'እንደገና ላክ ✓')
                    : (language === 'en' ? 'Post to Telegram' : 'በቴሌግራም አጋራ')}
              </span>
            </button>
          )}

          {onLoadIntoStudio && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onLoadIntoStudio(product);
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-background px-3.5 text-xs font-semibold text-charcoal hover:border-accent-strong"
            >
              <Upload className="h-3.5 w-3.5 text-accent-strong" />
              <span>{language === 'en' ? 'Load into Studio' : 'ወደ ማዘጋጃ ቅጽ'}</span>
            </button>
          )}

          {onEdit && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(product);
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-background px-4 text-xs font-semibold text-charcoal hover:border-accent-strong"
            >
              <Pencil className="h-3.5 w-3.5 text-accent-strong" />
              <span>{language === 'en' ? 'Edit Item' : 'አርም'}</span>
            </button>
          )}

          {!isMockupProduct(product.id) && onDeleteProduct && (
            <>
              {!confirmDeleteProduct ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteProduct(true)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{language === 'en' ? 'Delete' : 'ሰርዝ'}</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={deletingProduct}
                    onClick={async () => {
                      setDeletingProduct(true);
                      await onDeleteProduct(product.id);
                      setDeletingProduct(false);
                      onClose();
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-[#DC2626] px-3 text-xs font-bold text-white hover:bg-[#B91C1C] disabled:opacity-50"
                  >
                    <span>
                      {deletingProduct
                        ? language === 'en'
                          ? 'Deleting…'
                          : 'በመሰረዝ ላይ…'
                        : language === 'en'
                          ? 'Confirm Delete?'
                          : 'እርግጠኛ ነዎት?'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteProduct(false)}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-[#52525B]"
                  >
                    {language === 'en' ? 'Cancel' : 'ተው'}
                  </button>
                </div>
              )}
            </>
          )}

          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-white px-4 text-xs font-semibold text-[#52525B] hover:border-charcoal hover:text-charcoal"
          >
            {language === 'en' ? 'Close' : 'ዝጋ'}
          </button>
        </div>
      </div>
    </div>
  );
}
