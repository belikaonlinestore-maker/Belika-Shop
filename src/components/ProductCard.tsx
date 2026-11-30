import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Heart,
  Minus,
  Plus,
  Scale,
  ShoppingBag,
  Star,
  Store,
  X,
  Zap,
} from 'lucide-react';
import {
  colorSwatchHex,
  Department,
  Language,
  Product,
  resolveImageIndexForColor,
} from '../data/belikaCatalog';

interface ProductCardProps {
  product: Product;
  language: Language;
  isSaved: boolean;
  isCompared: boolean;
  isQuickAddOpen: boolean;
  activeCardColor?: string;
  departmentLabel: (dep: Department) => string;
  quickAddLabel: string;
  chooseSizeLabel: string;
  compareLabel: string;
  onOpenDetails: (product: Product, preferredColor?: string) => void;
  onSelectCardColor: (productId: string, colorName: string) => void;
  onToggleFavorite: (productId: string) => void;
  onToggleCompare: (productId: string) => void;
  onToggleQuickAdd: (productId: string | null) => void;
  onQuickAddSize: (product: Product, size: string, color?: string, qty?: number) => void;
}

export function ProductCard({
  product,
  language,
  isSaved,
  isCompared,
  isQuickAddOpen,
  activeCardColor,
  departmentLabel,
  quickAddLabel,
  chooseSizeLabel,
  compareLabel,
  onOpenDetails,
  onSelectCardColor,
  onToggleFavorite,
  onToggleCompare,
  onToggleQuickAdd,
  onQuickAddSize,
}: ProductCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [heartPop, setHeartPop] = useState(false);
  const [justAddedSize, setJustAddedSize] = useState<string | null>(null);
  const prevSavedRef = useRef(isSaved);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const touchEndRef = useRef<{ x: number; y: number } | null>(null);
  const isSwipingRef = useRef(false);

  useEffect(() => {
    if (!prevSavedRef.current && isSaved) {
      setHeartPop(true);
    }
    prevSavedRef.current = isSaved;
  }, [isSaved]);

  const swatches =
    product.colorSwatches ??
    (product.imageLabels ?? []).map((name) => ({
      name,
      hex: colorSwatchHex(name),
    }));

  const currentColor = activeCardColor ?? swatches[0]?.name;
  const currentSwatchIndex = swatches.findIndex((s) => s.name === currentColor);
  const activeIndex = currentSwatchIndex >= 0 ? currentSwatchIndex : 0;

  const handleTouchStart = (e: React.TouchEvent) => {
    if (swatches.length <= 1) return;
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    touchEndRef.current = { x: touch.clientX, y: touch.clientY };
    isSwipingRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const touch = e.touches[0];
    touchEndRef.current = { x: touch.clientX, y: touch.clientY };
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
      isSwipingRef.current = true;
    }
  };

  const handleTouchEnd = () => {
    if (!touchStartRef.current || !touchEndRef.current || swatches.length <= 1) {
      touchStartRef.current = null;
      touchEndRef.current = null;
      return;
    }

    const dx = touchEndRef.current.x - touchStartRef.current.x;
    const dy = touchEndRef.current.y - touchStartRef.current.y;
    const isHorizontalSwipe = Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy) * 1.1;

    if (isHorizontalSwipe) {
      if (dx < 0) {
        // Swiped left -> next color swatch
        const nextIdx = (activeIndex + 1) % swatches.length;
        onSelectCardColor(product.id, swatches[nextIdx].name);
      } else {
        // Swiped right -> prev color swatch
        const prevIdx = (activeIndex - 1 + swatches.length) % swatches.length;
        onSelectCardColor(product.id, swatches[prevIdx].name);
      }
    }

    touchStartRef.current = null;
    touchEndRef.current = null;
    window.setTimeout(() => {
      isSwipingRef.current = false;
    }, 80);
  };

  const sizes = product.variants?.length
    ? [...new Set(product.variants.map((v) => v.size))]
    : ['Free size'];

  const discountPct =
    product.compareAtPrice && product.compareAtPrice > product.price
      ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
      : null;

  const cardImgIdx = currentColor ? resolveImageIndexForColor(product, currentColor) : 0;
  const primarySrc = !imgFailed ? product.images?.[cardImgIdx] ?? product.images?.[0] : undefined;
  const altSrc = !imgFailed ? product.images?.find((_, idx) => idx !== cardImgIdx) : undefined;

  const totalStock = (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0);

  const handleQuickAddClick = (sz: string) => {
    setJustAddedSize(sz);
    onQuickAddSize(product, sz, currentColor);
    setTimeout(() => {
      setJustAddedSize(null);
      onToggleQuickAdd(null);
    }, 900);
  };

  return (
    <article className="group relative flex flex-col rounded-xl bg-white border border-slate-200/90 shadow-2xs transition-all duration-300 hover:-translate-y-1 hover:shadow-lg overflow-hidden">
      {/* Studio 3:4 Portrait Media Container with Swipe Gesture Support */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="relative aspect-[3/4] w-full overflow-hidden bg-slate-50 select-none"
      >
        <button
          type="button"
          onClick={() => {
            if (isSwipingRef.current) return;
            onOpenDetails(product, currentColor);
          }}
          className="relative block h-full w-full text-left focus-visible:outline-2 focus-visible:outline-slate-950"
        >
          {primarySrc ? (
            <>
              <img
                src={primarySrc}
                alt={language === 'en' ? product.name : product.nameAm}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className={`h-full w-full object-cover object-center transition-all duration-500 group-hover:scale-[1.04] ${
                  altSrc ? 'group-hover:opacity-0' : ''
                } ${totalStock <= 0 ? 'opacity-75' : ''}`}
              />
              {altSrc && (
                <img
                  src={altSrc}
                  alt={`${product.name} alternate view`}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover object-center opacity-0 transition-all duration-500 group-hover:scale-[1.04] group-hover:opacity-100"
                />
              )}
            </>
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-slate-100 p-4 text-center">
              <Store className="h-7 w-7 text-slate-400" />
              <span className="mt-2 line-clamp-2 text-xs font-semibold text-slate-600">
                {language === 'en' ? product.name : product.nameAm}
              </span>
            </div>
          )}
        </button>

        {/* Desktop Quick-Switch Arrows on Hover */}
        {swatches.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous color swatch"
              onClick={(e) => {
                e.stopPropagation();
                const prevIdx = (activeIndex - 1 + swatches.length) % swatches.length;
                onSelectCardColor(product.id, swatches[prevIdx].name);
              }}
              className="absolute left-1.5 top-1/2 hidden -translate-y-1/2 items-center justify-center rounded-full bg-white/90 p-1 text-slate-900 shadow-sm transition-all hover:bg-white active:scale-95 group-hover:flex"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Next color swatch"
              onClick={(e) => {
                e.stopPropagation();
                const nextIdx = (activeIndex + 1) % swatches.length;
                onSelectCardColor(product.id, swatches[nextIdx].name);
              }}
              className="absolute right-1.5 top-1/2 hidden -translate-y-1/2 items-center justify-center rounded-full bg-white/90 p-1 text-slate-900 shadow-sm transition-all hover:bg-white active:scale-95 group-hover:flex"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        {/* Color Swatch Pagination Dots Indicator */}
        {swatches.length > 1 && (
          <div className="pointer-events-none absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 backdrop-blur-xs">
            {swatches.map((sw, idx) => (
              <span
                key={sw.name}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  idx === activeIndex ? 'w-3 bg-white' : 'w-1.5 bg-white/50'
                }`}
              />
            ))}
          </div>
        )}

        {/* Top-Left Corner Tags (SHEIN Style) */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-col gap-1 z-10">
          {totalStock <= 0 ? (
            <span className="rounded bg-slate-950/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-xs backdrop-blur-xs">
              {language === 'en' ? 'Sold Out' : 'አልቋል'}
            </span>
          ) : discountPct ? (
            <span className="flex items-center gap-1 rounded bg-[#C83228] px-2 py-0.5 text-[10px] font-black tracking-wide text-white shadow-xs tabular-nums">
              <Zap className="h-3 w-3 fill-white" />
              -{discountPct}%
            </span>
          ) : product.badge ? (
            <span className="rounded bg-slate-950/85 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white shadow-xs backdrop-blur-xs">
              {product.badge}
            </span>
          ) : null}
        </div>

        {/* Top-Right Wishlist Heart */}
        <button
          type="button"
          onClick={() => onToggleFavorite(product.id)}
          aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
          className="absolute top-2.5 right-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-sm backdrop-blur-xs transition-transform hover:scale-110 hover:bg-white active:scale-95"
        >
          <Heart
            onAnimationEnd={() => setHeartPop(false)}
            className={`h-4 w-4 transition-transform duration-200 ${
              isSaved ? 'fill-[#C83228] text-[#C83228]' : 'text-slate-700'
            } ${heartPop ? 'animate-heart-pop' : ''}`}
          />
        </button>

        {/* Desktop SHEIN-Style Hover Quick-Size Bar */}
        {totalStock > 0 && (
          <div className="pointer-events-none absolute inset-x-2 bottom-2 hidden translate-y-2 opacity-0 transition-all duration-200 group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100 lg:block z-10">
            <div className="rounded-lg border border-slate-200 bg-white/95 p-2 shadow-lg backdrop-blur-md">
              <p className="mb-1.5 text-center text-[10px] font-bold tracking-wide text-slate-600">
                {chooseSizeLabel}
              </p>
              <div className="flex flex-wrap justify-center gap-1">
                {sizes.slice(0, 6).map((sz) => {
                  const matchVar = currentColor
                    ? product.variants?.find((v) => v.size === sz && v.color === currentColor)
                    : product.variants?.find((v) => v.size === sz);
                  const out = !matchVar || matchVar.stock <= 0;
                  const isSuccess = justAddedSize === sz;

                  return (
                    <button
                      key={sz}
                      type="button"
                      disabled={out}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleQuickAddClick(sz);
                      }}
                      className={`min-w-[32px] rounded border px-1.5 py-1 text-[10px] font-bold transition-all ${
                        isSuccess
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : out
                            ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 line-through'
                            : 'border-slate-300 bg-white text-slate-900 hover:border-slate-950 hover:bg-slate-950 hover:text-white'
                      }`}
                    >
                      {isSuccess ? <Check className="h-3 w-3 mx-auto" /> : sz}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Product Metadata Body */}
      <div className="flex flex-1 flex-col justify-between p-3">
        <div>
          {/* Brand/Category & Star Rating */}
          <div className="flex items-center justify-between gap-1.5 text-[11px] text-slate-500">
            <span className="truncate font-medium">
              <span className="hidden sm:inline">
                {product.brand || departmentLabel(product.department)} ·{' '}
              </span>
              {product.category}
            </span>
            {product.rating && (
              <span className="inline-flex shrink-0 items-center gap-0.5 text-slate-900 tabular-nums sm:gap-1">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                <span className="font-bold">{product.rating}</span>
                {product.soldCount ? (
                  <span className="hidden text-slate-400 sm:inline">({product.soldCount})</span>
                ) : null}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenDetails(product, currentColor)}
            className="mt-1 block w-full text-left"
          >
            <h3 className="line-clamp-2 min-h-[2.5em] text-[13px] leading-snug font-semibold text-slate-900 transition-colors hover:text-[#C83228] sm:text-sm">
              {language === 'en' ? product.name : product.nameAm}
            </h3>
          </button>

          {/* Color Dots + Sizes preview */}
          {swatches.length > 0 && (
            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {swatches.slice(0, 4).map((sw) => {
                  const selected = currentColor === sw.name;
                  return (
                    <button
                      key={sw.name}
                      type="button"
                      title={sw.name}
                      aria-label={`Preview ${sw.name}`}
                      onClick={() => onSelectCardColor(product.id, sw.name)}
                      className={`h-3.5 w-3.5 rounded-full border transition-transform ${
                        selected
                          ? 'scale-110 border-slate-950 ring-2 ring-slate-950/20 ring-offset-1'
                          : 'border-black/20 hover:scale-110'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  );
                })}
                {swatches.length > 4 && (
                  <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                    +{swatches.length - 4}
                  </span>
                )}
              </div>
              <span className="truncate text-[11px] font-medium text-slate-500">
                {product.sizes}
              </span>
            </div>
          )}

          {/* Mobile Quick-Add Size Drawer */}
          {isQuickAddOpen && (
            <div className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="truncate text-[10px] font-bold text-slate-900">
                  {chooseSizeLabel} · {currentColor || 'Standard'}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleQuickAdd(null)}
                  aria-label="Close size picker"
                  className="text-slate-400 hover:text-slate-900"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {sizes.map((sz) => {
                  const matchVar = currentColor
                    ? product.variants?.find((v) => v.size === sz && v.color === currentColor)
                    : product.variants?.find((v) => v.size === sz);
                  const out = !matchVar || matchVar.stock <= 0;
                  const isSuccess = justAddedSize === sz;

                  return (
                    <button
                      key={sz}
                      type="button"
                      disabled={out}
                      onClick={() => handleQuickAddClick(sz)}
                      className={`rounded border px-2 py-1 text-[11px] font-bold transition-all ${
                        isSuccess
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : out
                            ? 'border-slate-200 bg-white/50 text-slate-400 line-through'
                            : 'border-slate-300 bg-white text-slate-900 hover:border-slate-950 hover:bg-slate-950 hover:text-white'
                      }`}
                    >
                      {isSuccess ? <Check className="h-3 w-3" /> : sz}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Aligned Price & Action Row */}
        <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-baseline gap-x-1.5 whitespace-nowrap">
            <span
              className={`text-sm font-black tabular-nums sm:text-[15px] ${
                discountPct ? 'text-[#C83228]' : 'text-slate-950'
              }`}
            >
              ETB {product.price.toLocaleString('en-US')}
            </span>
            {product.compareAtPrice && (
              <span className="text-[11px] text-slate-400 line-through tabular-nums font-normal">
                {product.compareAtPrice.toLocaleString('en-US')}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleCompare(product.id)}
              title={compareLabel}
              aria-label={compareLabel}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-[11px] transition-colors ${
                isCompared
                  ? 'border-slate-950 bg-slate-950 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-950 hover:text-slate-950'
              }`}
            >
              <Scale className="h-3.5 w-3.5" />
            </button>
            {totalStock <= 0 ? (
              <button
                type="button"
                onClick={() => onOpenDetails(product, currentColor)}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-bold text-slate-900 whitespace-nowrap transition-colors hover:bg-slate-950 hover:text-white sm:flex-initial"
              >
                <Bell className="h-3 w-3 shrink-0" />
                <span>{language === 'en' ? 'Notify Me' : 'አሳውቁኝ'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onToggleQuickAdd(isQuickAddOpen ? null : product.id)}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-slate-950 px-3 text-[11px] font-bold text-white whitespace-nowrap transition-colors hover:bg-[#C83228] sm:flex-initial shadow-xs"
              >
                <ShoppingBag className="h-3 w-3 shrink-0" />
                <span>{quickAddLabel}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
