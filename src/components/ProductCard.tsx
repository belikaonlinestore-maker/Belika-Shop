import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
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
    : ['Standard'];

  const discountPct =
    product.compareAtPrice && product.compareAtPrice > product.price
      ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
      : null;

  const cardImgIdx = currentColor ? resolveImageIndexForColor(product, currentColor) : 0;
  const primarySrc = !imgFailed ? product.images?.[cardImgIdx] ?? product.images?.[0] : undefined;
  const altSrc = !imgFailed ? product.images?.find((_, idx) => idx !== cardImgIdx) : undefined;

  const totalStock = (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0);

  // Quick Buy mini-modal state
  const [modalColor, setModalColor] = useState<string>(currentColor || swatches[0]?.name || '');
  const [modalSize, setModalSize] = useState<string>('');
  const [modalQty, setModalQty] = useState<number>(1);

  // Initialize modal selection when opened or when currentColor changes
  useEffect(() => {
    if (isQuickAddOpen) {
      const initialColor = currentColor || swatches[0]?.name || '';
      setModalColor(initialColor);
      setModalQty(1);

      const matchingVariant = product.variants?.find(
        (v) => (initialColor ? v.color === initialColor : true) && v.stock > 0,
      );
      if (matchingVariant) {
        setModalSize(matchingVariant.size);
      } else {
        const anyInStock = product.variants?.find((v) => v.stock > 0);
        if (anyInStock) {
          setModalColor(anyInStock.color);
          setModalSize(anyInStock.size);
        } else if (sizes.length > 0) {
          setModalSize(sizes[0]);
        }
      }
    }
  }, [isQuickAddOpen, currentColor]);

  // Close modal on Escape key press
  useEffect(() => {
    if (!isQuickAddOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onToggleQuickAdd(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isQuickAddOpen, onToggleQuickAdd]);

  const selectedModalVariant = product.variants?.find(
    (v) => (modalColor ? v.color === modalColor : true) && (modalSize ? v.size === modalSize : true),
  );
  const modalImgIdx = modalColor ? resolveImageIndexForColor(product, modalColor) : cardImgIdx;
  const modalImgSrc = !imgFailed
    ? product.images?.[modalImgIdx] ?? product.images?.[0]
    : undefined;
  const modalVariantStock = selectedModalVariant?.stock ?? 0;
  const isModalVariantInStock = modalVariantStock > 0;

  const handleSelectModalColor = (colorName: string) => {
    setModalColor(colorName);
    onSelectCardColor(product.id, colorName);
    const sizeInNewColor = product.variants?.find(
      (v) => v.color === colorName && v.size === modalSize && v.stock > 0,
    );
    if (!sizeInNewColor) {
      const firstAvail = product.variants?.find((v) => v.color === colorName && v.stock > 0);
      if (firstAvail) {
        setModalSize(firstAvail.size);
      }
    }
  };

  return (
    <article className="group relative flex flex-col bg-white transition-transform duration-200 hover:-translate-y-0.5">
      {/* Studio 3:4 Portrait Media Container with Swipe Gesture Support */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="relative aspect-[3/4] w-full overflow-hidden bg-[#F7F7F5] select-none"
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
                className={`h-full w-full object-cover object-center transition-all duration-300 group-hover:scale-[1.03] ${
                  altSrc ? 'group-hover:opacity-0' : ''
                } ${totalStock <= 0 ? 'opacity-75' : ''}`}
              />
              {altSrc && (
                <img
                  src={altSrc}
                  alt={`${product.name} alternate view`}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover object-center opacity-0 transition-all duration-300 group-hover:scale-[1.03] group-hover:opacity-100"
                />
              )}
            </>
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-[#F2F2EF] p-4 text-center">
              <Store className="h-7 w-7 text-[#8A8A86]" />
              <span className="mt-2 line-clamp-2 text-xs font-medium text-[#4A4A48]">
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
              className="absolute left-1.5 top-1/2 hidden -translate-y-1/2 items-center justify-center rounded-full bg-white/90 p-1 text-[#111111] shadow-sm transition-all hover:bg-white active:scale-95 group-hover:flex"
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
              className="absolute right-1.5 top-1/2 hidden -translate-y-1/2 items-center justify-center rounded-full bg-white/90 p-1 text-[#111111] shadow-sm transition-all hover:bg-white active:scale-95 group-hover:flex"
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

        {/* Single Restraint Corner Tag */}
        {totalStock <= 0 ? (
          <span className="pointer-events-none absolute top-2.5 left-2.5 bg-[#111111]/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
            {language === 'en' ? 'Sold Out' : 'አልቋል'}
          </span>
        ) : discountPct ? (
          <span className="pointer-events-none absolute top-2.5 left-2.5 bg-[#C83228] px-2 py-0.5 text-[10px] font-bold tracking-wide text-white tabular-nums">
            -{discountPct}%
          </span>
        ) : product.badge ? (
          <span className="pointer-events-none absolute top-2.5 left-2.5 bg-[#111111] px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white">
            {product.badge}
          </span>
        ) : null}

        {/* Top-Right Wishlist Heart */}
        <button
          type="button"
          onClick={() => onToggleFavorite(product.id)}
          aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
          className="absolute top-2.5 right-2.5 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#111111] transition-transform hover:scale-105 hover:bg-white active:scale-95"
        >
          <Heart
            onAnimationEnd={() => setHeartPop(false)}
            className={`h-4 w-4 transition-transform duration-200 ${
              isSaved ? 'fill-[#C83228] text-[#C83228]' : 'text-[#333331]'
            } ${heartPop ? 'animate-heart-pop' : ''}`}
          />
        </button>

        {/* Desktop SHEIN-Style Hover Quick-Size Strip */}
        {totalStock > 0 && (
          <div className="pointer-events-none absolute inset-x-2 bottom-2 hidden translate-y-2 opacity-0 transition-all duration-200 group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100 lg:block">
            <div className="border border-[#E6E6E2] bg-white/95 p-2 backdrop-blur-xs">
              <p className="mb-1.5 text-center text-[10px] font-semibold tracking-wide text-[#5E5E5B]">
                {chooseSizeLabel}
              </p>
              <div className="flex flex-wrap justify-center gap-1">
                {sizes.slice(0, 6).map((sz) => {
                  const matchVar = currentColor
                    ? product.variants?.find((v) => v.size === sz && v.color === currentColor)
                    : product.variants?.find((v) => v.size === sz);
                  const out = !matchVar || matchVar.stock <= 0;
                  return (
                    <button
                      key={sz}
                      type="button"
                      disabled={out}
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickAddSize(product, sz);
                      }}
                      className={`min-w-[30px] border px-1.5 py-1 text-[10px] font-semibold transition-colors ${
                        out
                          ? 'cursor-not-allowed border-[#EAEAE6] text-[#B5B5B0] line-through'
                          : 'border-[#DCDCD7] bg-white text-[#111111] hover:border-[#111111] hover:bg-[#111111] hover:text-white'
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Product Metadata Body */}
      <div className="flex flex-1 flex-col justify-between pt-2.5 pb-1 sm:pt-3">
        <div>
          {/* Clean Unboxed Metadata Line */}
          <div className="flex items-center justify-between gap-1.5 text-[11px] text-[#666664]">
            <span className="truncate">
              <span className="hidden sm:inline">
                {product.brand || departmentLabel(product.department)} ·{' '}
              </span>
              {product.category}
            </span>
            {product.rating && (
              <span className="inline-flex shrink-0 items-center gap-0.5 text-[#111111] tabular-nums sm:gap-1">
                <Star className="h-3 w-3 fill-[#C99D54] text-[#C99D54]" />
                <span className="font-semibold">{product.rating}</span>
                {product.soldCount ? (
                  <span className="hidden text-[#787874] sm:inline">({product.soldCount})</span>
                ) : null}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenDetails(product, currentColor)}
            className="mt-1 block w-full text-left"
          >
            <h3 className="line-clamp-2 min-h-[2.65em] text-[13px] leading-snug font-medium text-[#111111] transition-colors hover:text-[#C83228] sm:text-sm">
              {language === 'en' ? product.name : product.nameAm}
            </h3>
          </button>

          {/* Interactive Color Swatches */}
          {swatches.length > 0 && (
            <div className="mt-1.5 flex items-center justify-between gap-2 sm:mt-2">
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
                          ? 'scale-110 border-[#111111] ring-1 ring-[#111111] ring-offset-1'
                          : 'border-black/20 hover:scale-110'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  );
                })}
                {swatches.length > 4 && (
                  <span className="text-[10px] text-[#666664] tabular-nums">
                    +{swatches.length - 4}
                  </span>
                )}
              </div>
              <span className="truncate text-[11px] text-[#666664]">{product.sizes}</span>
            </div>
          )}

          {/* Mobile / Click Quick-Add Size Drawer */}
          {isQuickAddOpen && (
            <div className="mt-2.5 border border-[#E6E6E2] bg-[#F7F7F5] p-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="truncate text-[10px] font-semibold text-[#111111]">
                  {chooseSizeLabel} · {currentColor || 'Standard'}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleQuickAdd(null)}
                  aria-label="Close size picker"
                  className="text-[#5E5E5B] hover:text-[#111111]"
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
                  return (
                    <button
                      key={sz}
                      type="button"
                      disabled={out}
                      onClick={() => onQuickAddSize(product, sz)}
                      className={`border px-2 py-1 text-[11px] font-semibold transition-colors ${
                        out
                          ? 'border-[#EAEAE6] bg-white/50 text-[#B5B5B0] line-through'
                          : 'border-[#D4D4CE] bg-white text-[#111111] hover:border-[#111111] hover:bg-[#111111] hover:text-white'
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Aligned Price & Action Baseline — Never collides on narrow mobile columns */}
        <div className="mt-2.5 flex flex-col gap-2 border-t border-[#F0F0EC] pt-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-baseline gap-x-1.5 whitespace-nowrap">
            <span
              className={`text-sm font-bold tabular-nums sm:text-[15px] ${
                discountPct ? 'text-[#C83228]' : 'text-[#111111]'
              }`}
            >
              ETB {product.price.toLocaleString('en-US')}
            </span>
            {product.compareAtPrice && (
              <span className="text-[11px] text-[#8E8E89] line-through tabular-nums">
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
              className={`flex h-8 w-8 shrink-0 items-center justify-center border text-[11px] transition-colors ${
                isCompared
                  ? 'border-[#111111] bg-[#111111] text-white'
                  : 'border-[#E6E6E2] bg-white text-[#5E5E5B] hover:border-[#111111] hover:text-[#111111]'
              }`}
            >
              <Scale className="h-3.5 w-3.5" />
            </button>
            {totalStock <= 0 ? (
              <button
                type="button"
                onClick={() => onOpenDetails(product, currentColor)}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1 border border-[#111111] bg-white px-2.5 text-[11px] font-semibold text-[#111111] whitespace-nowrap transition-colors hover:bg-[#111111] hover:text-white sm:flex-initial"
              >
                <Bell className="h-3 w-3 shrink-0" />
                <span>{language === 'en' ? 'Notify Me' : 'አሳውቁኝ'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onToggleQuickAdd(isQuickAddOpen ? null : product.id)}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1 bg-[#111111] px-2.5 text-[11px] font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#C83228] sm:flex-initial"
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
