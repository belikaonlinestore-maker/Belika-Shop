import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Heart, Plus, Scale, Store } from 'lucide-react';
import {
  colorSwatchHex,
  getProductBannerImageIndex,
  getProductCardImageIndex,
  getProductThumbnail,
  isCompositeImageLabel,
  Language,
  Product,
  resolveImageIndexForColor,
} from '../data/belikaCatalog';
import { SmartProductImage } from './SmartProductImage';

interface ProductCardProps {
  product: Product;
  language: Language;
  isSaved: boolean;
  isCompared?: boolean;
  onOpenDetails: (product: Product, initialColor?: string, initialSize?: string) => void;
  onToggleFavorite: (productId: string) => void;
  onToggleCompare?: (productId: string) => void;
  onQuickAdd?: (product: Product, size: string, color: string) => void;
}

export function ProductCard({
  product,
  language,
  isSaved,
  isCompared = false,
  onOpenDetails,
  onToggleFavorite,
  onToggleCompare,
  onQuickAdd,
}: ProductCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [altImgFailed, setAltImgFailed] = useState(false);
  const [heartPop, setHeartPop] = useState(false);
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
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

  const defaultCardImgIdx = useMemo(() => getProductCardImageIndex(product), [product]);
  const bannerImgIdx = useMemo(() => getProductBannerImageIndex(product), [product]);

  const selectedColorImageIdx = useMemo(() => {
    if (!selectedColor) return defaultCardImgIdx;
    const resolved = resolveImageIndexForColor(product, selectedColor);
    if (resolved >= 0 && resolved < (product.images?.length ?? 0)) return resolved;
    return defaultCardImgIdx;
  }, [selectedColor, product, defaultCardImgIdx]);

  const altImgIdx = useMemo(() => {
    const images = product.images ?? [];
    if (images.length <= 1) return -1;
    const labels = product.imageLabels ?? [];
    const hasBannerCover =
      product.bannerImageIndex === bannerImgIdx || isCompositeImageLabel(labels[bannerImgIdx]);
    // Prefer a second single-color photo on hover rather than flashing the wide group cover
    const cleanAlt = images.findIndex(
      (_, i) =>
        i !== defaultCardImgIdx &&
        !(hasBannerCover && i === bannerImgIdx) &&
        !isCompositeImageLabel(labels[i]),
    );
    if (cleanAlt >= 0) return cleanAlt;
    const anyAlt = images.findIndex((_, i) => i !== defaultCardImgIdx);
    return anyAlt;
  }, [product.images, product.imageLabels, product.bannerImageIndex, defaultCardImgIdx, bannerImgIdx]);

  const primarySrc = !imgFailed ? getProductThumbnail(product, selectedColorImageIdx) : undefined;
  const altSrc =
    !imgFailed && !altImgFailed && !selectedColor && altImgIdx >= 0
      ? getProductThumbnail(product, altImgIdx)
      : undefined;

  const totalStock = useMemo(
    () => (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0),
    [product.variants],
  );

  // Extract genuine color swatches (excluding composite/all-in-one banner labels)
  const swatches = useMemo(() => {
    if (product.colorSwatches && product.colorSwatches.length > 0) {
      return product.colorSwatches
        .filter((sw) => !isCompositeImageLabel(sw.name))
        .slice(0, 4)
        .map((sw) => ({
          name: sw.name,
          hex: sw.hex || colorSwatchHex(sw.name),
        }));
    }
    const seen = new Set<string>();
    const list: Array<{ name: string; hex: string }> = [];
    for (const v of product.variants ?? []) {
      const key = v.color.trim().toLowerCase();
      if (!key || seen.has(key) || isCompositeImageLabel(v.color)) continue;
      seen.add(key);
      list.push({ name: v.color, hex: colorSwatchHex(v.color) });
      if (list.length >= 4) break;
    }
    return list;
  }, [product.colorSwatches, product.variants]);

  const totalSwatchCount = useMemo(() => {
    if (product.colorSwatches && product.colorSwatches.length > 0) {
      return product.colorSwatches.filter((sw) => !isCompositeImageLabel(sw.name)).length;
    }
    return new Set(
      (product.variants ?? [])
        .map((v) => v.color.trim().toLowerCase())
        .filter((c) => Boolean(c) && !isCompositeImageLabel(c)),
    ).size;
  }, [product.colorSwatches, product.variants]);

  // Distinct in-stock sizes for quick-select hover bar
  const availableSizes = useMemo(() => {
    const map = new Map<string, { size: string; inStock: boolean; firstColor?: string }>();
    for (const v of product.variants ?? []) {
      const matchesSelected =
        !selectedColor || v.color.trim().toLowerCase() === selectedColor.trim().toLowerCase();
      const existing = map.get(v.size);
      if (!existing) {
        map.set(v.size, {
          size: v.size,
          inStock: v.stock > 0 && (matchesSelected || !selectedColor),
          firstColor: v.stock > 0 ? v.color : undefined,
        });
      } else {
        if (matchesSelected && v.stock > 0) {
          existing.inStock = true;
          existing.firstColor = v.color;
        } else if (!existing.inStock && v.stock > 0 && !selectedColor) {
          existing.inStock = true;
          existing.firstColor = v.color;
        }
      }
    }
    return Array.from(map.values()).slice(0, 5);
  }, [product.variants, selectedColor]);

  const inStockVariants = useMemo(
    () => (product.variants ?? []).filter((v) => v.stock > 0),
    [product.variants],
  );
  const singleQuickVariant = useMemo(() => {
    if (selectedColor) {
      const forColor = inStockVariants.filter(
        (v) => v.color.trim().toLowerCase() === selectedColor.trim().toLowerCase(),
      );
      return forColor.length === 1 ? forColor[0] : null;
    }
    return inStockVariants.length === 1 ? inStockVariants[0] : null;
  }, [inStockVariants, selectedColor]);

  const singleBadgeLabel =
    totalStock <= 0
      ? language === 'en'
        ? 'Sold Out'
        : 'አልቋል'
      : discountPct
        ? `−${discountPct}%`
        : totalStock > 0 && totalStock <= 3
          ? language === 'en'
            ? `Only ${totalStock} left`
            : `${totalStock} ብቻ ቀረ`
          : product.badge || null;

  const singleBadgeClass =
    totalStock <= 0
      ? 'bg-charcoal/90 text-white'
      : discountPct
        ? 'bg-accent-strong text-white tabular-nums'
        : totalStock > 0 && totalStock <= 3
          ? 'bg-[#FFFBEB]/95 text-[#92400E] border border-[#F59E0B]/40 tabular-nums'
          : 'bg-paper/92 text-charcoal border border-border';

  const displayName = language === 'en' ? product.name : product.nameAm;
  const kickerText = product.brand ? product.brand : product.category;

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-[4px] border border-border bg-[#FFFFFF] transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-accent hover:shadow-[0_12px_28px_-14px_rgba(36,36,44,0.18)]">
      {/* Studio 3:4 Portrait Media Container */}
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-surface-subtle select-none">
        <button
          type="button"
          onClick={() => onOpenDetails(product, selectedColor ?? undefined)}
          className="relative block h-full w-full text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-strong"
        >
          {primarySrc ? (
            <>
              <SmartProductImage
                src={primarySrc}
                alt={displayName}
                width={400}
                height={533}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                containClassName="object-contain object-center p-1 bg-[#F6F3EE]"
                className={`h-full w-full transition-[transform,opacity] duration-500 ease-out group-hover:scale-[1.04] ${
                  altSrc ? 'group-hover:opacity-0' : ''
                } ${totalStock <= 0 ? 'opacity-65 grayscale-[20%]' : ''}`}
              />
              {altSrc && (
                <SmartProductImage
                  src={altSrc}
                  alt={`${displayName} alternate view`}
                  width={400}
                  height={533}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setAltImgFailed(true)}
                  containClassName="object-contain object-center p-1 bg-[#F6F3EE]"
                  className="absolute inset-0 h-full w-full opacity-0 transition-[transform,opacity] duration-500 ease-out group-hover:scale-[1.04] group-hover:opacity-100"
                />
              )}
            </>
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-background to-accent-soft/60 p-4 text-center">
              <Store className="h-7 w-7 text-accent-strong/60" strokeWidth={1.6} />
              <span className="mt-2 line-clamp-2 font-display text-sm font-semibold text-charcoal">
                {displayName}
              </span>
            </div>
          )}
        </button>

        {/* Single Restrained Editorial Top-Left Tag */}
        {singleBadgeLabel && (
          <div className="pointer-events-none absolute top-2.5 left-2.5 z-10">
            <span
              className={`inline-block rounded-[2px] px-2 py-0.5 text-[10px] font-semibold tracking-[0.06em] backdrop-blur-xs ${singleBadgeClass}`}
            >
              {singleBadgeLabel}
            </span>
          </div>
        )}

        {/* Top-Right Wishlist & Discreet Compare Controls */}
        <div className="absolute top-2 right-2 z-10 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(product.id);
            }}
            aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
            aria-pressed={isSaved}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-[#FFFFFF]/92 text-charcoal shadow-[0_2px_8px_rgba(36,36,44,0.08)] backdrop-blur-xs transition-[transform,border-color,background-color] duration-150 hover:scale-105 hover:border-accent-strong active:scale-95 focus-visible:outline-2 focus-visible:outline-accent-strong sm:h-9 sm:w-9"
          >
            <Heart
              onAnimationEnd={() => setHeartPop(false)}
              className={`h-4 w-4 transition-transform duration-200 ${
                isSaved ? 'fill-accent-strong text-accent-strong' : 'text-charcoal'
              } ${heartPop ? 'animate-heart-pop' : ''}`}
              strokeWidth={1.9}
            />
          </button>

          {onToggleCompare && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleCompare(product.id);
              }}
              aria-label={isCompared ? 'Remove from compare' : 'Compare item'}
              aria-pressed={isCompared}
              title={language === 'en' ? 'Compare' : 'አወዳድር'}
              className={`hidden h-8 w-8 items-center justify-center rounded-full border backdrop-blur-xs transition-[opacity,transform,border-color,background-color] duration-150 hover:scale-105 active:scale-95 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent-strong sm:flex ${
                isCompared
                  ? 'border-charcoal bg-charcoal text-white opacity-100'
                  : 'border-border bg-[#FFFFFF]/92 text-charcoal opacity-0 group-hover:opacity-100 hover:border-accent-strong'
              }`}
            >
              <Scale className="h-3.5 w-3.5" strokeWidth={1.9} />
            </button>
          )}
        </div>

        {/* Desktop Quick-Add Size Hover Bar */}
        {totalStock > 0 && availableSizes.length > 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 hidden translate-y-2 bg-gradient-to-t from-charcoal/80 via-charcoal/50 to-transparent px-2.5 pt-6 pb-2.5 opacity-0 transition-[transform,opacity] duration-200 ease-out group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100 lg:block">
            <p className="mb-1.5 text-center text-[9.5px] font-semibold tracking-[0.12em] text-white/90 uppercase">
              {onQuickAdd
                ? language === 'en'
                  ? 'Quick Add Size'
                  : 'ፈጣን መጨመሪያ'
                : language === 'en'
                  ? 'Quick Select Size'
                  : 'መጠን ይምረጡ'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-1">
              {availableSizes.map((entry) => (
                <button
                  key={`${product.id}-qs-${entry.size}`}
                  type="button"
                  disabled={!entry.inStock}
                  onClick={(e) => {
                    e.stopPropagation();
                    const chosenColor = selectedColor || entry.firstColor;
                    if (onQuickAdd && chosenColor) {
                      onQuickAdd(product, entry.size, chosenColor);
                    } else {
                      onOpenDetails(product, chosenColor, entry.size);
                    }
                  }}
                  className={`min-w-[28px] rounded-[2px] px-1.5 py-1 text-[10px] font-semibold leading-none transition-colors ${
                    entry.inStock
                      ? 'bg-paper/95 text-charcoal hover:bg-accent-strong hover:text-white'
                      : 'cursor-not-allowed bg-white/30 text-white/60 line-through'
                  }`}
                >
                  {entry.size.length > 6 ? entry.size.slice(0, 4) : entry.size}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Editorial Card Body — Uniform Field Order & Aligned Baselines */}
      <div className="flex flex-1 flex-col justify-between p-3 sm:p-3.5">
        <div>
          {/* Quiet Metadata Kicker */}
          <div className="flex items-center justify-between gap-2 text-[10px] text-[#71717A]">
            <span className="truncate font-semibold tracking-[0.06em] uppercase">{kickerText}</span>
            {product.rating && product.rating > 0 && (
              <span className="shrink-0 font-medium text-[#52525B] tabular-nums">
                <span className="text-accent" aria-hidden="true">★</span>{' '}
                {product.rating.toFixed(1)}
              </span>
            )}
          </div>

          {/* Product Title */}
          <button
            type="button"
            onClick={() => onOpenDetails(product, selectedColor ?? undefined)}
            className="mt-1 block w-full text-left focus-visible:outline-2 focus-visible:outline-accent-strong"
          >
            <h3 className="line-clamp-2 min-h-[2.5em] text-[13px] leading-[1.3] font-medium text-charcoal transition-colors group-hover:text-accent-strong sm:text-[14px]">
              {displayName}
            </h3>
          </button>
        </div>

        <div className="mt-2.5 space-y-2">
          {/* Price Baseline + Interactive Color Swatch Dots */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
              <span
                className={`text-[13.5px] font-bold whitespace-nowrap tabular-nums sm:text-[15px] ${
                  discountPct ? 'text-accent-strong' : 'text-charcoal'
                }`}
              >
                ETB {product.price.toLocaleString('en-US')}
              </span>
              {product.compareAtPrice && product.compareAtPrice > product.price && (
                <span className="text-[11px] font-normal whitespace-nowrap text-[#71717A] line-through tabular-nums">
                  {product.compareAtPrice.toLocaleString('en-US')}
                </span>
              )}
            </div>

            {swatches.length > 0 && (
              <div
                className="flex shrink-0 items-center gap-1"
                aria-label={`${totalSwatchCount} colors available`}
              >
                {swatches.map((sw) => {
                  const isActiveSw =
                    selectedColor?.trim().toLowerCase() === sw.name.trim().toLowerCase();
                  return (
                    <button
                      key={`${product.id}-sw-${sw.name}`}
                      type="button"
                      title={sw.name}
                      aria-label={`Select color ${sw.name}`}
                      aria-pressed={isActiveSw}
                      onClick={(e) => {
                        e.stopPropagation();
                        setImgFailed(false);
                        setSelectedColor((cur) =>
                          cur?.trim().toLowerCase() === sw.name.trim().toLowerCase() ? null : sw.name,
                        );
                      }}
                      className={`block h-3.5 w-3.5 rounded-full border transition-transform hover:scale-110 ${
                        isActiveSw
                          ? 'scale-110 border-charcoal ring-1 ring-charcoal ring-offset-1'
                          : 'border-charcoal/25'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  );
                })}
                {totalSwatchCount > swatches.length && (
                  <span className="text-[10px] font-medium text-[#71717A] tabular-nums">
                    +{totalSwatchCount - swatches.length}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Quick Add / Notify Action */}
          {totalStock <= 0 ? (
            <button
              type="button"
              onClick={() => onOpenDetails(product)}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-[2px] border border-charcoal bg-paper px-2.5 text-[11px] font-semibold text-charcoal whitespace-nowrap transition-colors hover:bg-charcoal hover:text-white active:scale-[0.99] sm:h-9"
            >
              <Bell className="h-3 w-3 shrink-0" />
              <span>{language === 'en' ? 'Notify When Back' : 'ሲመጣ አሳውቁኝ'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (onQuickAdd && singleQuickVariant) {
                  onQuickAdd(product, singleQuickVariant.size, singleQuickVariant.color);
                } else {
                  onOpenDetails(product, selectedColor ?? undefined);
                }
              }}
              className="inline-flex h-10 w-full items-center justify-center gap-1 rounded-[2px] border border-border bg-background px-2.5 text-[11px] font-semibold text-charcoal whitespace-nowrap transition-colors hover:border-charcoal hover:bg-charcoal hover:text-white active:scale-[0.99] sm:h-8.5"
            >
              <Plus className="h-3 w-3 shrink-0" strokeWidth={2.2} />
              <span>
                {singleQuickVariant
                  ? language === 'en'
                    ? 'Add to Bag'
                    : 'ወደ ቦርሳ ጨምር'
                  : language === 'en'
                    ? 'Quick Shop'
                    : 'መጠን ይምረጡ'}
              </span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
