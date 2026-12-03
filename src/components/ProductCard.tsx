import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bell, Heart, Store } from 'lucide-react';
import { Language, Product } from '../data/belikaCatalog';

interface ProductCardProps {
  product: Product;
  language: Language;
  isSaved: boolean;
  onOpenDetails: (product: Product) => void;
  onToggleFavorite: (productId: string) => void;
}

export function ProductCard({
  product,
  language,
  isSaved,
  onOpenDetails,
  onToggleFavorite,
}: ProductCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [heartPop, setHeartPop] = useState(false);
  const prevSavedRef = useRef(isSaved);

  useEffect(() => {
    if (!prevSavedRef.current && isSaved) {
      setHeartPop(true);
    }
    prevSavedRef.current = isSaved;
  }, [isSaved]);

  const discountPct =
    product.compareAtPrice && product.compareAtPrice > product.price
      ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
      : null;

  const primarySrc = !imgFailed ? product.images?.[0] : undefined;
  const altSrc = !imgFailed && (product.images?.length ?? 0) > 1 ? product.images?.[1] : undefined;
  const totalStock = (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0);

  const singleBadgeLabel =
    totalStock <= 0
      ? language === 'en'
        ? 'Sold Out'
        : 'አልቋል'
      : discountPct
        ? `−${discountPct}%`
        : product.badge || null;

  const singleBadgeClass =
    totalStock <= 0
      ? 'bg-[#111111]/90 text-white'
      : discountPct
        ? 'bg-[#EA580C] text-white tabular-nums'
        : 'bg-[#111111]/85 text-white';

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-[4px] border border-[#E5E7EB] bg-[#FFFFFF] transition-colors duration-200 hover:border-[#111111]">
      {/* Studio 3:4 Portrait Media Container */}
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#FAFAFA] select-none">
        <button
          type="button"
          onClick={() => onOpenDetails(product)}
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

        {/* Single Top-Left Badge */}
        {singleBadgeLabel && (
          <div className="pointer-events-none absolute top-2 left-2 z-10">
            <span
              className={`inline-block rounded-[2px] px-2 py-0.5 text-[10px] font-semibold tracking-[0.06em] ${singleBadgeClass}`}
            >
              {singleBadgeLabel}
            </span>
          </div>
        )}

        {/* Top-Right Wishlist Toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(product.id);
          }}
          aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
          className="absolute top-2 right-2 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FFFFFF]/95 text-[#111111] transition-transform hover:scale-105 hover:border-[#F97316] active:scale-95"
        >
          <Heart
            onAnimationEnd={() => setHeartPop(false)}
            className={`h-3.5 w-3.5 transition-transform duration-200 ${
              isSaved ? 'fill-[#F97316] text-[#F97316]' : 'text-[#111111]'
            } ${heartPop ? 'animate-heart-pop' : ''}`}
          />
        </button>
      </div>

      {/* Clean Decluttered Card Body */}
      <div className="flex flex-1 flex-col justify-between p-3 sm:p-3.5">
        <button
          type="button"
          onClick={() => onOpenDetails(product)}
          className="block w-full text-left"
        >
          <h3 className="line-clamp-2 min-h-[2.45em] text-[13px] leading-snug font-medium text-[#111111] transition-colors group-hover:text-[#C2410C] sm:text-sm">
            {language === 'en' ? product.name : product.nameAm}
          </h3>
        </button>

        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span
              className={`text-sm font-bold whitespace-nowrap tabular-nums sm:text-[15px] ${
                discountPct ? 'text-[#C2410C]' : 'text-[#111111]'
              }`}
            >
              ETB {product.price.toLocaleString('en-US')}
            </span>
            {product.compareAtPrice && product.compareAtPrice > product.price && (
              <span className="text-[11px] font-normal whitespace-nowrap text-[#71717A] line-through tabular-nums">
                ETB {product.compareAtPrice.toLocaleString('en-US')}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenDetails(product)}
            className={`inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-[2px] border px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              totalStock <= 0
                ? 'border-[#111111] bg-[#FFFFFF] text-[#111111] hover:bg-[#111111] hover:text-white'
                : 'border-[#E5E7EB] bg-[#FAFAFA] text-[#111111] hover:border-[#111111] hover:bg-[#111111] hover:text-white'
            }`}
          >
            {totalStock <= 0 ? (
              <>
                <Bell className="h-3 w-3 shrink-0" />
                <span>{language === 'en' ? 'Notify Me' : 'አሳውቁኝ'}</span>
              </>
            ) : (
              <>
                <span>{language === 'en' ? 'Select Options' : 'መጠን ይምረጡ'}</span>
                <ArrowRight className="h-3 w-3 shrink-0" />
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
