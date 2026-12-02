import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Scale,
  ShoppingBag,
  Star,
  Store,
  X,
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
        const nextIdx = (activeIndex + 1) % swatches.length;
        onSelectCardColor(product.id, swatches[nextIdx].name);
      } else {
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
    <article className="group relative flex flex-col overflow-hidden rounded-[3px] border border-[#E5E7EB] bg-[#FFFFFF] transition-colors duration-300 hover:border-[#F97316]">
      {/* Studio 3:4 Portrait Media Container */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="relative aspect-[3/4] w-full overflow-hidden bg-[#FAFAFA] select-none"
      >
        <button
          type="button"
          onClick={() => {
            if (isSwipingRef.current) return;
            onOpenDetails(product, currentColor);
          }}
          className="relative block h-full w-full text-left focus-visible:outline-2 focus-visible:outline-[#111111]"
        >
          {primarySrc ? (
            <>
              <img
                src={primarySrc}
                alt={language === 'en' ? product.name : product.nameAm}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className={`h-full w-full object-cover object-center transition-all duration-500 group-hover:scale-[1.03] ${
                  altSrc ? 'group-hover:opacity-0' : ''
                } ${totalStock <= 0 ? 'opacity-70' : ''}`}
              />
              {altSrc && (
                <img
                  src={altSrc}
                  alt={`${product.name} alternate view`}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover object-center opacity-0 transition-all duration-500 group-hover:scale-[1.03] group-hover:opacity-100"
                />
              )}
            </>
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-[#F4F4F5] p-4 text-center">
              <Store className="h-7 w-7 text-[#52525B]" />
              <span className="mt-2 line-clamp-2 text-xs font-medium text-[#52525B]">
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
              className="absolute top-1/2 left-2 hidden -translate-y-1/2 items-center justify-center rounded-[2px] border border-[#E5E7EB] bg-[#FFFFFF]/95 p-1 text-[#111111] transition-colors hover:border-[#111111] group-hover:flex"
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
              className="absolute top-1/2 right-2 hidden -translate-y-1/2 items-center justify-center rounded-[2px] border border-[#E5E7EB] bg-[#FFFFFF]/95 p-1 text-[#111111] transition-colors hover:border-[#111111] group-hover:flex"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        {/* Color Swatch Pagination Dots */}
        {swatches.length > 1 && (
          <div className="pointer-events-none absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-[2px] bg-[#111111]/60 px-2 py-0.5">
            {swatches.map((sw, idx) => (
              <span
                key={sw.name}
                className={`h-1 rounded-full transition-all duration-200 ${
                  idx === activeIndex ? 'w-3 bg-[#FFFFFF]' : 'w-1 bg-[#FFFFFF]/50'
                }`}
              />
            ))}
          </div>
        )}

        {/* Single Top-Left Editorial Tag */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 z-10">
          {totalStock <= 0 ? (
            <span className="inline-block rounded-[2px] bg-[#111111]/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#FFFFFF]">
              {language === 'en' ? 'Sold Out' : 'አልቋል'}
            </span>
          ) : discountPct ? (
            <span className="inline-block rounded-[2px] bg-[#EA580C] px-2 py-0.5 text-[10px] font-semibold tracking-[0.08em] text-[#FFFFFF] tabular-nums">
              −{discountPct}%
            </span>
          ) : product.badge ? (
            <span className="inline-block rounded-[2px] bg-[#111111]/85 px-2 py-0.5 text-[10px] font-semibold tracking-[0.08em] text-[#FFFFFF]">
              {product.badge}
            </span>
          ) : null}
        </div>

        {/* Top-Right Wishlist Heart */}
        <button
          type="button"
          onClick={() => onToggleFavorite(product.id)}
          aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
          className="absolute top-2.5 right-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FFFFFF]/95 text-[#111111] transition-transform hover:scale-105 hover:border-[#F97316] hover:bg-[#FFFFFF] active:scale-95"
        >
          <Heart
            onAnimationEnd={() => setHeartPop(false)}
            className={`h-3.5 w-3.5 transition-transform duration-200 ${
              isSaved ? 'fill-[#F97316] text-[#F97316]' : 'text-[#111111]'
            } ${heartPop ? 'animate-heart-pop' : ''}`}
          />
        </button>

        {/* Desktop Hover Quick-Size Bar */}
        {totalStock > 0 && (
          <div className="pointer-events-none absolute inset-x-2 bottom-2 z-10 hidden translate-y-2 opacity-0 transition-all duration-200 group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100 lg:block">
            <div className="rounded-[2px] border border-[#E5E7EB] bg-[#FFFFFF]/96 p-2 shadow-md">
              <p className="mb-1.5 text-center text-[10px] font-semibold uppercase tracking-[0.08em] text-[#52525B]">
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
                      className={`min-w-[30px] rounded-[2px] border px-1.5 py-1 text-[10px] font-semibold transition-colors ${
                        isSuccess
                          ? 'border-[#166534] bg-[#166534] text-[#FFFFFF]'
                          : out
                            ? 'cursor-not-allowed border-[#E5E7EB] bg-[#FAFAFA] text-[#A1A1AA] line-through'
                            : 'border-[#E5E7EB] bg-[#FFFFFF] text-[#111111] hover:border-[#F97316] hover:bg-[#F97316] hover:text-[#FFFFFF]'
                      }`}
                    >
                      {isSuccess ? <Check className="mx-auto h-3 w-3" /> : sz}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Product Metadata Body (Clean 4-datum grid) */}
      <div className="flex flex-1 flex-col justify-between p-3 sm:p-3.5">
        <div>
          <div className="flex items-start justify-between gap-1.5 text-[11px] text-[#52525B]">
            <span className="min-w-0 leading-snug font-medium">
              <span className="hidden sm:inline">
                {product.brand || departmentLabel(product.department)} ·{' '}
              </span>
              {product.category}
            </span>
            {product.rating && (
              <span className="inline-flex shrink-0 items-center gap-1 text-[#111111] tabular-nums">
                <Star className="h-3 w-3 fill-[#F97316] text-[#F97316]" />
                <span className="font-semibold">{product.rating}</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenDetails(product, currentColor)}
            className="mt-1 block w-full text-left"
          >
            <h3 className="line-clamp-2 min-h-[2.5em] text-[13px] leading-snug font-medium text-[#111111] transition-colors hover:text-[#EA580C] sm:text-sm">
              {language === 'en' ? product.name : product.nameAm}
            </h3>
          </button>

          {swatches.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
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
                          ? 'scale-110 border-[#111111] ring-1 ring-[#F97316] ring-offset-1'
                          : 'border-black/20 hover:scale-110'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  );
                })}
                {swatches.length > 4 && (
                  <span className="text-[10px] font-medium text-[#52525B] tabular-nums">
                    +{swatches.length - 4}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-medium whitespace-nowrap text-[#52525B]">{product.sizes}</span>
            </div>
          )}

          {/* Mobile Quick-Add Size Drawer */}
          {isQuickAddOpen && (
            <div className="mt-2.5 rounded-[2px] border border-[#E5E7EB] bg-[#FAFAFA] p-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="min-w-0 text-[10px] font-semibold leading-snug text-[#111111]">
                  {chooseSizeLabel} · {currentColor || 'Standard'}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleQuickAdd(null)}
                  aria-label="Close size picker"
                  className="shrink-0 text-[#52525B] hover:text-[#111111]"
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
                      className={`rounded-[2px] border px-2 py-1 text-[11px] font-semibold transition-colors ${
                        isSuccess
                          ? 'border-[#166534] bg-[#166534] text-[#FFFFFF]'
                          : out
                            ? 'border-[#E5E7EB] bg-[#FFFFFF]/60 text-[#A1A1AA] line-through'
                            : 'border-[#E5E7EB] bg-[#FFFFFF] text-[#111111] hover:border-[#F97316] hover:bg-[#F97316] hover:text-[#FFFFFF]'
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
        <div className="mt-3 flex flex-col gap-2 border-t border-[#F4F4F5] pt-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-baseline gap-x-1.5 whitespace-nowrap">
            <span
              className={`text-sm font-bold tabular-nums sm:text-[15px] ${
                discountPct ? 'text-[#C2410C]' : 'text-[#111111]'
              }`}
            >
              ETB {product.price.toLocaleString('en-US')}
            </span>
            {product.compareAtPrice && (
              <span className="text-[11px] font-normal text-[#71717A] line-through tabular-nums">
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
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] border text-[11px] transition-colors ${
                isCompared
                  ? 'border-[#F97316] bg-[#F97316] text-[#FFFFFF]'
                  : 'border-[#E5E7EB] bg-[#FFFFFF] text-[#52525B] hover:border-[#111111] hover:text-[#111111]'
              }`}
            >
              <Scale className="h-3.5 w-3.5" />
            </button>
            {totalStock <= 0 ? (
              <button
                type="button"
                onClick={() => onOpenDetails(product, currentColor)}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-[2px] border border-[#111111] bg-[#FFFFFF] px-2.5 text-[11px] font-semibold text-[#111111] whitespace-nowrap transition-colors hover:bg-[#111111] hover:text-[#FFFFFF] sm:flex-initial"
              >
                <Bell className="h-3 w-3 shrink-0" />
                <span>{language === 'en' ? 'Notify Me' : 'አሳውቁኝ'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onToggleQuickAdd(isQuickAddOpen ? null : product.id)}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-[2px] bg-[#111111] px-3 text-[11px] font-semibold text-[#FFFFFF] whitespace-nowrap transition-colors hover:bg-[#F97316] sm:flex-initial"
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
