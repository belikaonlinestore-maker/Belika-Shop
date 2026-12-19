import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Heart,
  Maximize2,
  Minus,
  Plus,
  Ruler,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Truck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { WaitlistManager } from './WaitlistManager';
import {
  colorSwatchHex,
  COPY,
  DEFAULT_CATEGORIES,
  Department,
  getProductThumbnail,
  Language,
  Product,
  ProductReview,
  ProductVariant,
  resolveImageIndexForColor,
  SIZE_GUIDE_CHARTS,
} from '../data/belikaCatalog';
import { SmartProductImage } from './SmartProductImage';

function getLocalizedColor(product: Product, colorName: string | null, language: Language): string {
  if (!colorName) return '';
  if (language === 'en') return colorName;
  const swatch = product.colorSwatches?.find((s) => s.name.toLowerCase() === colorName.toLowerCase());
  if (swatch?.nameAm) return swatch.nameAm;
  const idx = product.imageLabels?.findIndex((l) => l.toLowerCase() === colorName.toLowerCase()) ?? -1;
  if (idx >= 0 && product.imageLabelsAm?.[idx]) return product.imageLabelsAm[idx];
  return colorName;
}

function getLocalizedSize(sizeName: string | null, language: Language): string {
  if (!sizeName) return '';
  if (language === 'am' && sizeName.toLowerCase() === 'free size') return 'ነጻ መጠን';
  return sizeName;
}

function getLocalizedCategory(category: string, language: Language): string {
  if (language === 'en') return category;
  const match = DEFAULT_CATEGORIES.find((c) => c.name.toLowerCase() === category.toLowerCase());
  return match?.nameAm || category;
}

interface ProductDetailModalProps {
  product: Product;
  language: Language;
  isFavorite: boolean;
  similarProducts: Product[];
  bundlePartner?: Product | null;
  bundlePromo?: {
    code: string;
    type: 'percent' | 'fixed';
    value: number;
    minSubtotal?: number;
  } | null;
  initialColor: string | null;
  initialSize: string | null;
  departmentLabel: (dep: Department) => string;
  onClose: () => void;
  onShare: (product: Product) => void;
  onToggleFavorite: (id: string) => void;
  onSelectSimilar: (product: Product) => void;
  onFindSimilarCategory: (category: string, department: Department) => void;
  onAddToCart: (
    product: Product,
    size: string | null,
    color: string | null,
    qty: number,
    customNote: string,
  ) => boolean;
  onApplyBundlePromo?: (code: string) => void;
  onOpenBagDrawer: () => void;
  onGoToCheckout: () => void;
  onAddReview: (
    productId: string,
    review: Omit<ProductReview, 'id' | 'createdAt'>,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
}

function convertCmTextToInches(text: string): string {
  return text.replace(/\d+(\.\d+)?/g, (num) => (Number(num) / 2.54).toFixed(1));
}

export function ProductDetailModal({
  product,
  language,
  isFavorite,
  similarProducts,
  bundlePartner: bundlePartnerProp,
  bundlePromo,
  initialColor,
  initialSize,
  departmentLabel,
  onClose,
  onShare,
  onToggleFavorite,
  onSelectSimilar,
  onFindSimilarCategory,
  onAddToCart,
  onApplyBundlePromo,
  onOpenBagDrawer,
  onGoToCheckout,
  onAddReview,
}: ProductDetailModalProps) {
  const t = COPY[language];

  // Sizes & Variant calculation
  const sizeOptions = useMemo(
    () =>
      product.variants?.length
        ? [...new Set(product.variants.map((v) => v.size))]
        : ['Free size'],
    [product],
  );

  const colorOptionsForSize = useCallback(
    (sz?: string | null) => {
      const variants = product.variants ?? [];
      return [
        ...new Set(
          variants.filter((v) => !sz || v.size === sz).map((v) => v.color),
        ),
      ];
    },
    [product],
  );

  const [selectedSize, setSelectedSize] = useState<string | null>(
    initialSize ?? sizeOptions[0] ?? null,
  );
  const [selectedColor, setSelectedColor] = useState<string | null>(
    initialColor ?? colorOptionsForSize(initialSize ?? sizeOptions[0])[0] ?? null,
  );
  const [selectedImageIndex, setSelectedImageIndex] = useState<number>(
    initialColor ? resolveImageIndexForColor(product, initialColor) : 0,
  );
  const [brokenGallerySrcs, setBrokenGallerySrcs] = useState<Record<string, boolean>>({});

  // In-card zoom & pan state
  const [zoomLevel, setZoomLevel] = useState(1);
  const [zoomOffset, setZoomOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDraggingZoom, setIsDraggingZoom] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);
  const lastTapTimeRef = useRef<number>(0);

  // Mobile swipe gestures on hero image
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  // Full-screen zoomable photo lightbox with shared-bounds FLIP animation
  const [fullscreenPhase, setFullscreenPhase] = useState<'closed' | 'entering' | 'open' | 'closing'>('closed');
  const [flipTransform, setFlipTransform] = useState<string>('translate3d(0px, 0px, 0) scale(1)');
  const [flipTransitionEnabled, setFlipTransitionEnabled] = useState(false);
  const [backdropVisible, setBackdropVisible] = useState(false);
  const [fsZoom, setFsZoom] = useState(1);
  const [fsOffset, setFsOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDraggingFs, setIsDraggingFs] = useState(false);
  const fsDragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);
  const imageContainerRef = useRef<HTMLDivElement | null>(null);
  const modalScrollRef = useRef<HTMLDivElement | null>(null);
  const fsFrameRef = useRef<HTMLDivElement | null>(null);
  const sourceRectRef = useRef<DOMRect | null>(null);
  const rafRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  // Sticky Mini Bar visibility on scroll
  const [showStickyMiniHeader, setShowStickyMiniHeader] = useState(false);

  // Frequently Bought Together Bundle state
  const activeBundlePartner =
    bundlePartnerProp !== undefined ? bundlePartnerProp : (similarProducts[0] ?? null);
  const [includePartner, setIncludePartner] = useState(true);
  const [bundleSuccessMessage, setBundleSuccessMessage] = useState<string | null>(null);

  // Quantity, Accordions, and Error states
  const [detailQty, setDetailQty] = useState(1);
  const [openAccordions, setOpenAccordions] = useState<{
    overview: boolean;
    sizeGuide: boolean;
    reviews: boolean;
  }>({
    overview: true,
    sizeGuide: false,
    reviews: false,
  });
  const sizeGuideRef = useRef<HTMLDivElement | null>(null);
  const reviewsRef = useRef<HTMLDivElement | null>(null);
  const [sizeUnit, setSizeUnit] = useState<'cm' | 'in'>('cm');
  const [detailError, setDetailError] = useState<string | null>(null);

  const openAndScrollSection = useCallback((section: 'sizeGuide' | 'reviews') => {
    setOpenAccordions((prev) => ({ ...prev, [section]: true }));
    window.setTimeout(() => {
      const target = section === 'sizeGuide' ? sizeGuideRef.current : reviewsRef.current;
      target?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  }, []);

  // Interactive Size & Fit Estimator (Height cm + Weight kg + Preference)
  const [calcHeightCm, setCalcHeightCm] = useState('170');
  const [calcWeightKg, setCalcWeightKg] = useState('65');
  const [calcFitPref, setCalcFitPref] = useState<'slim' | 'regular' | 'relaxed'>('regular');

  // Customer Reviews state
  const [reviewAuthor, setReviewAuthor] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewFit, setReviewFit] = useState<ProductReview['fit']>('true-to-size');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewFilterFit, setReviewFilterFit] = useState<'all' | ProductReview['fit']>('all');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Selected variant
  const selectedVariant: ProductVariant | undefined =
    selectedSize && selectedColor
      ? product.variants?.find((v) => v.size === selectedSize && v.color === selectedColor)
      : undefined;

  useEffect(() => {
    if (selectedVariant && selectedVariant.stock > 0) {
      setDetailQty((q) => Math.max(1, Math.min(selectedVariant.stock, q)));
    } else {
      setDetailQty(1);
    }
  }, [selectedVariant]);

  const validateAndAddToCart = (openDrawerAfter: boolean, goCheckoutAfter: boolean) => {
    if (!selectedSize || !selectedColor || !selectedVariant) {
      setDetailError(t.chooseVariant);
      return;
    }
    if (selectedVariant.stock <= 0) {
      setDetailError(t.outOfStock);
      return;
    }
    if (onAddToCart(product, selectedSize, selectedColor, detailQty, '')) {
      onClose();
      if (openDrawerAfter) onOpenBagDrawer();
      if (goCheckoutAfter) onGoToCheckout();
    } else {
      setDetailError(t.stockError);
    }
  };

  // Fit statistics — computed only from real submitted reviews
  const fitStats = useMemo(() => {
    const revs = product.reviews ?? [];
    if (revs.length === 0) return null;
    const small = revs.filter((r) => r.fit === 'runs-small').length;
    const trueFit = revs.filter((r) => r.fit === 'true-to-size').length;
    const large = revs.filter((r) => r.fit === 'runs-large').length;
    return {
      total: revs.length,
      smallPct: Math.round((small / revs.length) * 100),
      truePct: Math.round((trueFit / revs.length) * 100),
      largePct: Math.round((large / revs.length) * 100),
    };
  }, [product]);

  const filteredProductReviews = useMemo(() => {
    const list = product.reviews ?? [];
    if (reviewFilterFit === 'all') return list;
    return list.filter((r) => r.fit === reviewFilterFit);
  }, [product, reviewFilterFit]);

  // Size recommender
  const recommendedSize = useMemo(() => {
    if (sizeOptions.includes('Free size')) return 'Free size';
    const isShoes = product.category.toLowerCase().includes('shoe');
    if (isShoes) return sizeOptions[Math.floor(sizeOptions.length / 2)] ?? sizeOptions[0];
    const h = Number(calcHeightCm) || 170;
    const w = Number(calcWeightKg) || 65;
    let score = (w - 50) * 0.6 + (h - 160) * 0.35;
    if (calcFitPref === 'slim') score -= 4;
    if (calcFitPref === 'relaxed') score += 5;
    let ideal = 'M';
    if (score < 8) ideal = sizeOptions.includes('S') ? 'S' : 'M';
    else if (score < 16) ideal = 'M';
    else if (score < 24) ideal = 'L';
    else if (score < 32) ideal = 'XL';
    else if (score < 40) ideal = 'XXL';
    else ideal = sizeOptions.includes('3XL') ? '3XL' : 'XXL';
    return sizeOptions.includes(ideal) ? ideal : sizeOptions[0];
  }, [calcHeightCm, calcWeightKg, calcFitPref, sizeOptions, product.category]);

  const discountPct =
    product.compareAtPrice && product.compareAtPrice > product.price
      ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
      : null;

  const totalAvailable = (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0);
  const inStock = selectedVariant ? selectedVariant.stock > 0 : totalAvailable > 0;
  const isOutOfStock = !inStock;

  const [heartPop, setHeartPop] = useState(false);
  const prevFavoriteRef = useRef(isFavorite);

  useEffect(() => {
    if (!prevFavoriteRef.current && isFavorite) {
      setHeartPop(true);
    }
    prevFavoriteRef.current = isFavorite;
  }, [isFavorite]);

  // Track scroll position for floating mini-header
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const top = e.currentTarget.scrollTop;
    if (top > 260 && !showStickyMiniHeader) {
      setShowStickyMiniHeader(true);
    } else if (top <= 260 && showStickyMiniHeader) {
      setShowStickyMiniHeader(false);
    }
  };

  // Multi-touch pinch-to-zoom, pan, and swipe for mobile gallery
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      // 2 fingers = pinch-to-zoom
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      if (touch1 && touch2) {
        const dist = Math.hypot(touch2.clientX - touch1.clientX, touch2.clientY - touch1.clientY);
        pinchStartDistRef.current = dist;
        pinchStartZoomRef.current = zoomLevel;
      }
      touchStartRef.current = null;
      return;
    }

    if (e.touches.length === 1) {
      const touch = e.touches[0];
      if (!touch) return;

      if (zoomLevel > 1) {
        // When zoomed in, 1 finger drags to pan the fabric view
        setIsDraggingZoom(true);
        dragStartRef.current = {
          x: touch.clientX,
          y: touch.clientY,
          origX: zoomOffset.x,
          origY: zoomOffset.y,
        };
      } else {
        // When at 1x, 1 finger tracks swipe between photos
        touchStartRef.current = { x: touch.clientX, y: touch.clientY };
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    // Two-finger pinch gesture
    if (e.touches.length === 2 && pinchStartDistRef.current !== null) {
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      if (touch1 && touch2) {
        const dist = Math.hypot(touch2.clientX - touch1.clientX, touch2.clientY - touch1.clientY);
        const scale = dist / pinchStartDistRef.current;
        const nextZoom = Math.max(1, Math.min(3.5, Number((pinchStartZoomRef.current * scale).toFixed(2))));
        setZoomLevel(nextZoom);
        if (nextZoom === 1) {
          setZoomOffset({ x: 0, y: 0 });
        }
      }
      return;
    }

    // One-finger pan gesture when zoomed
    if (e.touches.length === 1 && isDraggingZoom && dragStartRef.current && zoomLevel > 1) {
      const touch = e.touches[0];
      if (!touch) return;
      const maxShift = (zoomLevel - 1) * 140;
      const nx = Math.max(
        -maxShift,
        Math.min(maxShift, dragStartRef.current.origX + (touch.clientX - dragStartRef.current.x)),
      );
      const ny = Math.max(
        -maxShift,
        Math.min(maxShift, dragStartRef.current.origY + (touch.clientY - dragStartRef.current.y)),
      );
      setZoomOffset({ x: nx, y: ny });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (pinchStartDistRef.current !== null) {
      pinchStartDistRef.current = null;
    }
    if (isDraggingZoom) {
      setIsDraggingZoom(false);
      dragStartRef.current = null;
    }

    if (zoomLevel <= 1 && touchStartRef.current) {
      const touch = e.changedTouches[0];
      if (touch && product.images && product.images.length > 1) {
        const dx = touch.clientX - touchStartRef.current.x;
        const dy = touch.clientY - touchStartRef.current.y;
        // Horizontal swipe threshold 40px, dy < 80px to avoid scroll interference
        if (Math.abs(dx) > 40 && Math.abs(dy) < 80) {
          if (dx < 0) {
            // Next image
            setSelectedImageIndex((idx) => (idx === product.images!.length - 1 ? 0 : idx + 1));
          } else {
            // Prev image
            setSelectedImageIndex((idx) => (idx === 0 ? product.images!.length - 1 : idx - 1));
          }
        }
      }
    }
    touchStartRef.current = null;
  };

  const handleWheelZoom = (e: React.WheelEvent) => {
    const delta = e.deltaY < 0 ? 0.3 : -0.3;
    setZoomLevel((z) => {
      const next = Math.max(1, Math.min(3.5, Number((z + delta).toFixed(1))));
      if (next === 1) setZoomOffset({ x: 0, y: 0 });
      return next;
    });
  };

  // Lightbox transition calculations
  const computeFlipFromRect = useCallback((srcRect: DOMRect | null, destRect: DOMRect | null) => {
    if (!srcRect || !destRect || destRect.width === 0 || destRect.height === 0) {
      return 'translate3d(0px, 16px, 0) scale(0.92)';
    }
    const srcCenterX = srcRect.left + srcRect.width / 2;
    const srcCenterY = srcRect.top + srcRect.height / 2;
    const destCenterX = destRect.left + destRect.width / 2;
    const destCenterY = destRect.top + destRect.height / 2;
    const dx = srcCenterX - destCenterX;
    const dy = srcCenterY - destCenterY;
    const scale = Math.max(0.25, Math.min(1, Math.min(srcRect.width / destRect.width, srcRect.height / destRect.height)));
    return `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
  }, []);

  const openFullscreenPhoto = useCallback(() => {
    if (!product.images || product.images.length === 0) return;
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    sourceRectRef.current = imageContainerRef.current?.getBoundingClientRect() ?? null;
    setFsZoom(1);
    setFsOffset({ x: 0, y: 0 });
    setFlipTransitionEnabled(false);
    setBackdropVisible(false);
    setFullscreenPhase('entering');
  }, [product.images]);

  const closeFullscreenPhoto = useCallback(() => {
    if (fullscreenPhase === 'closed' || fullscreenPhase === 'closing') return;
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const targetRect = imageContainerRef.current?.getBoundingClientRect() ?? sourceRectRef.current;
    const currentRect = fsFrameRef.current?.getBoundingClientRect() ?? null;
    setFsZoom(1);
    setFsOffset({ x: 0, y: 0 });
    setFlipTransitionEnabled(true);
    setBackdropVisible(false);
    setFullscreenPhase('closing');
    setFlipTransform(computeFlipFromRect(targetRect, currentRect));
    closeTimerRef.current = window.setTimeout(() => {
      setFullscreenPhase('closed');
      setFlipTransitionEnabled(false);
      closeTimerRef.current = null;
    }, 300);
  }, [computeFlipFromRect, fullscreenPhase]);

  useLayoutEffect(() => {
    if (fullscreenPhase !== 'entering') return;
    const initialTransform = computeFlipFromRect(
      sourceRectRef.current,
      fsFrameRef.current?.getBoundingClientRect() ?? null,
    );
    setFlipTransitionEnabled(false);
    setFlipTransform(initialTransform);

    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = window.requestAnimationFrame(() => {
        setFlipTransitionEnabled(true);
        setBackdropVisible(true);
        setFlipTransform('translate3d(0px, 0px, 0) scale(1)');
        setFullscreenPhase('open');
        rafRef.current = null;
      });
    });
  }, [fullscreenPhase, computeFlipFromRect]);

  useEffect(() => {
    if (fullscreenPhase === 'closed') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeFullscreenPhoto();
      } else if (e.key === 'ArrowLeft' && product.images && product.images.length > 1) {
        setFsZoom(1);
        setFsOffset({ x: 0, y: 0 });
        setSelectedImageIndex((idx) => (idx === 0 ? product.images!.length - 1 : idx - 1));
      } else if (e.key === 'ArrowRight' && product.images && product.images.length > 1) {
        setFsZoom(1);
        setFsOffset({ x: 0, y: 0 });
        setSelectedImageIndex((idx) => (idx === product.images!.length - 1 ? 0 : idx + 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreenPhase, closeFullscreenPhoto, product.images]);

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewComment.trim() || reviewSubmitting) return;
    setReviewError(null);
    setReviewSubmitting(true);
    try {
      const result = await onAddReview(product.id, {
        author: reviewAuthor.trim() || (language === 'en' ? 'Belika Shopper' : 'ደንበኛ'),
        rating: reviewRating,
        fit: reviewFit,
        comment: reviewComment.trim(),
      });
      if (result && result.ok === false) {
        setReviewError(
          result.error ||
            (language === 'en'
              ? 'Please sign in to post a review.'
              : 'አስተያየት ለመጻፍ እባክዎ መጀመሪያ ይግቡ።'),
        );
        return;
      }
      setReviewAuthor('');
      setReviewComment('');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const rawBundleTotal =
    product.price + (includePartner && activeBundlePartner ? activeBundlePartner.price : 0);
  const bundlePromoQualified = Boolean(
    includePartner &&
      activeBundlePartner &&
      bundlePromo &&
      (!bundlePromo.minSubtotal || rawBundleTotal >= bundlePromo.minSubtotal),
  );
  const bundleSavings =
    bundlePromoQualified && bundlePromo
      ? bundlePromo.type === 'percent'
        ? Math.round((rawBundleTotal * bundlePromo.value) / 100)
        : Math.min(rawBundleTotal, bundlePromo.value)
      : 0;
  const finalBundleTotal = Math.max(0, rawBundleTotal - bundleSavings);

  const handleAddBundle = () => {
    const mainSuccess = onAddToCart(product, selectedSize, selectedColor, 1, '');
    let partnerSuccess = true;
    if (includePartner && activeBundlePartner) {
      const firstAvailable =
        activeBundlePartner.variants?.find((v) => v.stock > 0) ?? activeBundlePartner.variants?.[0];
      const partnerSize = firstAvailable?.size ?? 'Free size';
      const partnerColor = firstAvailable?.color ?? null;
      partnerSuccess = onAddToCart(activeBundlePartner, partnerSize, partnerColor, 1, '');
    }
    if (mainSuccess && partnerSuccess) {
      if (bundlePromoQualified && bundlePromo) {
        onApplyBundlePromo?.(bundlePromo.code);
      }
      setBundleSuccessMessage(
        bundlePromoQualified && bundlePromo
          ? language === 'en'
            ? `Added to bag · ${bundlePromo.code} discount applied!`
            : `ወደ ቅርጫት ተጨምሯል · የ${bundlePromo.code} ቅናሽ ተተግብሯል!`
          : language === 'en'
            ? 'Look added to your bag!'
            : 'እቃዎቹ ወደ ቅርጫቱ ተጨምረዋል!',
      );
      setTimeout(() => setBundleSuccessMessage(null), 3500);
      onOpenBagDrawer();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs sm:items-center sm:p-4 md:p-6"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        ref={modalScrollRef}
        onScroll={handleScroll}
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[95vh] w-full max-w-5xl overflow-y-auto lg:max-w-6xl xl:max-w-7xl overflow-x-hidden rounded-[3px] border border-[#E5E7EB] bg-white shadow-2xl md:max-h-[92vh]"
      >
        {/* Single Sticky Top Header (zero top blank gap; swaps cleanly to mini buy bar on scroll) */}
        <div className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-md">
          {showStickyMiniHeader ? (
            <div className="flex h-14 items-center justify-between gap-2 px-3 sm:px-6">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <div className="h-10 w-8 shrink-0 overflow-hidden rounded-[2px] border border-[#E5E7EB] bg-background">
                  {product.images?.[selectedImageIndex] ? (
                    <img
                      src={getProductThumbnail(product, selectedImageIndex)}
                      alt={product.name}
                      width={48}
                      height={64}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Store className="h-4 w-4 text-[#71717A]" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs leading-tight font-semibold text-charcoal">
                    {language === 'en' ? product.name : product.nameAm}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] leading-tight text-[#52525B] tabular-nums">
                    <span className="font-bold text-charcoal">
                      ETB {product.price.toLocaleString('en-US')}
                    </span>
                    {selectedSize ? ` · ${getLocalizedSize(selectedSize, language)}` : ''}
                    {selectedColor ? ` · ${getLocalizedColor(product, selectedColor, language)}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {!isOutOfStock ? (
                  <button
                    type="button"
                    onClick={() => validateAndAddToCart(true, false)}
                    className="hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[2px] bg-charcoal px-3 text-[11px] font-bold text-white transition hover:bg-accent-strong sm:inline-flex"
                  >
                    <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
                    <span>{language === 'en' ? 'Add to Bag' : 'ወደ ቅርጫት'}</span>
                  </button>
                ) : (
                  <span className="shrink-0 whitespace-nowrap rounded-[2px] bg-[#FEF2F2] px-2 py-1 text-[11px] font-semibold text-[#DC2626]">
                    {t.outOfStock}
                  </span>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close product details"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] border border-[#E5E7EB] bg-white text-[#52525B] hover:border-charcoal hover:text-charcoal sm:h-9 sm:w-9"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex min-h-13 items-center justify-between gap-2 px-3 py-2 sm:px-6">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] leading-snug text-[#52525B] sm:text-xs">
                <span className="shrink-0">{departmentLabel(product.department)}</span>
                <span aria-hidden="true">/</span>
                <span className="break-words">{getLocalizedCategory(product.category, language)}</span>
                {product.subcategory && (
                  <>
                    <span aria-hidden="true" className="hidden sm:inline">/</span>
                    <span className="hidden break-words font-medium text-charcoal sm:inline">
                      {product.subcategory}
                    </span>
                  </>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => onFindSimilarCategory(product.category, product.department)}
                  className="hidden items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[#E5E7EB] bg-background px-3 py-1.5 text-[11px] font-semibold text-charcoal hover:border-charcoal sm:inline-flex"
                >
                  <Sparkles className="h-3.5 w-3.5 text-accent-strong" />
                  <span>{language === 'en' ? 'Find Similar' : 'ተመሳሳይ እይ'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onShare(product)}
                  aria-label="Share product"
                  className="flex h-11 w-11 items-center justify-center rounded-[2px] border border-border bg-white text-[#52525B] transition-colors hover:border-accent-strong hover:text-accent-strong sm:h-9 sm:w-9"
                >
                  <Share2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close product details"
                  className="flex h-11 w-11 items-center justify-center rounded-[2px] border border-border bg-white text-[#52525B] transition-colors hover:border-accent-strong hover:text-accent-strong sm:h-9 sm:w-9"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="grid gap-4 p-3 sm:gap-6 sm:p-6 lg:grid-cols-12 lg:gap-8">
          {/* Left Hero Gallery Column */}
          <div className="lg:col-span-6">
            <div className="lg:sticky lg:top-16 lg:flex lg:items-start lg:gap-3.5">{product.images&&product.images.length>1&&(<div className="hidden lg:flex lg:w-16 lg:shrink-0 lg:flex-col lg:gap-2">{product.images.map((_,idx)=>(<button key={'pr-'+idx} type="button" onClick={()=>{setSelectedImageIndex(idx);setZoomLevel(1);setZoomOffset({x:0,y:0});}} className={'aspect-[3/4] w-full overflow-hidden rounded-[2px] border-2 bg-[#F6F3EE] '+(selectedImageIndex===idx?'border-charcoal':'border-border opacity-75 hover:opacity-100')}><SmartProductImage src={getProductThumbnail(product,idx)} alt={product.name} containClassName="object-contain object-center p-0.5 bg-[#F6F3EE]" className="h-full w-full"/></button>))}</div>)}<div className="min-w-0 flex-1">
              {/* Main Full-Bleed Carousel / Photo Frame with Pinch & Wheel Zoom */}
              <div
                ref={imageContainerRef}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onWheel={handleWheelZoom}
                onPointerDown={(e) => {
                  if (zoomLevel <= 1) return;
                  setIsDraggingZoom(true);
                  dragStartRef.current = {
                    x: e.clientX,
                    y: e.clientY,
                    origX: zoomOffset.x,
                    origY: zoomOffset.y,
                  };
                }}
                onPointerMove={(e) => {
                  if (!isDraggingZoom || !dragStartRef.current || zoomLevel <= 1) return;
                  const maxShift = (zoomLevel - 1) * 140;
                  const nx = Math.max(
                    -maxShift,
                    Math.min(maxShift, dragStartRef.current.origX + (e.clientX - dragStartRef.current.x)),
                  );
                  const ny = Math.max(
                    -maxShift,
                    Math.min(maxShift, dragStartRef.current.origY + (e.clientY - dragStartRef.current.y)),
                  );
                  setZoomOffset({ x: nx, y: ny });
                }}
                onPointerUp={() => {
                  setIsDraggingZoom(false);
                  dragStartRef.current = null;
                }}
                onPointerLeave={() => {
                  setIsDraggingZoom(false);
                  dragStartRef.current = null;
                }}
                className={`group relative aspect-[3/4] w-full max-h-[62vh] sm:max-h-[540px] lg:max-h-[640px] overflow-hidden rounded-[2px] border border-[#E5E7EB] bg-background select-none ${
                  zoomLevel > 1 ? 'cursor-grab touch-none active:cursor-grabbing' : ''
                }`}
              >
                <div className="pointer-events-none absolute inset-x-0 top-0 z-5 h-16 bg-gradient-to-b from-black/15 via-transparent to-transparent" />

                {product.images &&
                product.images.length > 0 &&
                !brokenGallerySrcs[product.images[selectedImageIndex] ?? product.images[0]] ? (
                  <SmartProductImage
                    src={product.images[selectedImageIndex] ?? product.images[0]}
                    alt={language === 'en' ? product.name : product.nameAm}
                    width={900}
                    height={1200}
                    decoding="async"
                    draggable={false}
                    referrerPolicy="no-referrer"
                    forceContain={zoomLevel > 1}
                    coverClassName="object-cover object-top cursor-zoom-in group-hover:scale-[1.02]"
                    containClassName={
                      zoomLevel === 1
                        ? 'object-contain object-center p-2 bg-[#F6F3EE] cursor-zoom-in'
                        : 'object-contain object-center'
                    }
                    onError={() => {
                      const failedSrc = product.images?.[selectedImageIndex] ?? product.images?.[0];
                      if (!failedSrc) return;
                      setBrokenGallerySrcs((prev) => ({ ...prev, [failedSrc]: true }));
                    }}
                    onClick={() => {
                      const now = Date.now();
                      if (now - lastTapTimeRef.current < 320) {
                        setZoomLevel((z) => {
                          if (z > 1) {
                            setZoomOffset({ x: 0, y: 0 });
                            return 1;
                          }
                          return 2.5;
                        });
                      } else {
                        if (zoomLevel === 1) {
                          openFullscreenPhoto();
                        }
                      }
                      lastTapTimeRef.current = now;
                    }}
                    style={{
                      transform: `translate(${zoomOffset.x}px, ${zoomOffset.y}px) scale(${zoomLevel})`,
                    }}
                    className="h-full w-full transition-transform duration-200"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-surface-subtle p-6 text-center">
                    <Store className="h-12 w-12 text-[#A1A1AA]" />
                    <p className="mt-2 text-sm font-semibold text-[#52525B]">
                      {language === 'en' ? product.name : product.nameAm}
                    </p>
                  </div>
                )}

                {/* Single Editorial Tag */}
                {(discountPct !== null && discountPct > 0) || product.badge ? (
                  <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-col gap-1.5">
                    {discountPct !== null && discountPct > 0 ? (
                      <span className="rounded-[2px] bg-accent-strong px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-white tabular-nums">
                        −{discountPct}%
                      </span>
                    ) : product.badge ? (
                      <span className="rounded-[2px] bg-charcoal/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-white">
                        {product.badge}
                      </span>
                    ) : null}
                  </div>
                ) : null}

                {/* Floating In-Card Zoom & Lightbox Dock */}
                {product.images && product.images.length > 0 && (
                  <div className="absolute right-3 bottom-3 z-15 flex items-center gap-1.5">
                    <div className="flex items-center rounded-[2px] bg-charcoal/75 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-sm tabular-nums">
                      {selectedImageIndex + 1} / {product.images.length}
                    </div>
                    <div className="flex items-center gap-0.5 rounded-[2px] border border-white/20 bg-charcoal/85 p-0.5 text-white backdrop-blur-md shadow-md">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setZoomLevel((z) => {
                            const next = Math.max(1, Number((z - 0.5).toFixed(1)));
                            if (next === 1) setZoomOffset({ x: 0, y: 0 });
                            return next;
                          });
                        }}
                        aria-label="Zoom out"
                        className="flex h-9 w-9 items-center justify-center rounded-[2px] hover:bg-white/20 sm:h-7 sm:w-7"
                      >
                        <ZoomOut className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-[28px] text-center text-[11px] font-bold tabular-nums">
                        {zoomLevel}×
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setZoomLevel((z) => Math.min(3.5, Number((z + 0.5).toFixed(1))));
                        }}
                        aria-label="Zoom in"
                        className="flex h-9 w-9 items-center justify-center rounded-[2px] hover:bg-white/20 sm:h-7 sm:w-7"
                      >
                        <ZoomIn className="h-3.5 w-3.5" />
                      </button>
                      <span className="mx-0.5 h-3.5 w-px bg-white/25" aria-hidden="true" />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openFullscreenPhoto();
                        }}
                        aria-label={language === 'en' ? 'Open full-screen photo' : 'ፎቶውን በሙሉ ስክሪን እይ'}
                        title={language === 'en' ? 'Full-screen zoom' : 'ሙሉ ስክሪን'}
                        className="flex h-9 w-9 items-center justify-center rounded-[2px] hover:bg-white/20 sm:h-7 sm:w-7"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Left/Right Carousel Nav Arrows */}
                {product.images && product.images.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setZoomLevel(1);
                        setZoomOffset({ x: 0, y: 0 });
                        setSelectedImageIndex((idx) =>
                          idx === 0 ? product.images!.length - 1 : idx - 1,
                        );
                      }}
                      aria-label="Previous image"
                      className="absolute top-1/2 left-2 z-15 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-[2px] border border-[#E5E7EB] bg-white/90 text-charcoal shadow-sm backdrop-blur-xs transition hover:bg-white active:scale-95 sm:h-8 sm:w-8"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setZoomLevel(1);
                        setZoomOffset({ x: 0, y: 0 });
                        setSelectedImageIndex((idx) =>
                          idx === product.images!.length - 1 ? 0 : idx + 1,
                        );
                      }}
                      aria-label="Next image"
                      className="absolute top-1/2 right-2 z-15 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-[2px] border border-[#E5E7EB] bg-white/90 text-charcoal shadow-sm backdrop-blur-xs transition hover:bg-white active:scale-95 sm:h-8 sm:w-8"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>

              {/* Thumbnail Strip */}
              {product.images && product.images.length > 1 && (
                <div className="mt-2.5 flex w-full gap-2 overflow-x-auto pb-1 scrollbar-none lg:hidden">
                  {product.images.map((image, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => {
                        setSelectedImageIndex(index);
                        setZoomLevel(1);
                        setZoomOffset({ x: 0, y: 0 });
                      }}
                      className={`h-14 w-11 sm:h-16 sm:w-13 shrink-0 overflow-hidden rounded-[2px] border transition-all ${
                        selectedImageIndex === index
                          ? 'border-charcoal ring-1 ring-charcoal'
                          : 'border-[#E5E7EB] opacity-65 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={product.thumbnails?.[index] || image}
                        alt={`View ${index + 1}`}
                        width={80}
                        height={104}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              <p className="mt-1.5 px-2 text-center text-[11px] leading-relaxed text-[#71717A]">
                {zoomLevel > 1
                  ? language === 'en'
                    ? 'Drag photo to inspect stitching & fabric weave · Double-tap to reset.'
                    : 'ጨርቁን ለማየት ፎቶውን ይጎትቱ · ወደ ነበረበት ለመመለስ ሁለቴ ይንኩ።'
                  : language === 'en'
                    ? 'Pinch or use zoom controls to inspect fabric texture. Swipe to browse photos.'
                    : 'ጨርቁን ለማየት በ2 ጣት ይቆንጥጡ ወይም +/- ይጠቀሙ። ፎቶዎችን ለማየት ያንሸራትቱ።'}
              </p>
            </div>
</div>
          </div>

          {/* Right Contiguous Purchase & Details Module */}
          <div className="flex flex-col lg:col-span-6">
            <div>
              {/* Brand & Rating Summary */}
              {(() => {
                const revCount = product.reviewCount ?? product.reviews?.length ?? 0;
                return (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#52525B]">
                      {product.brand || 'Belika Atelier'}
                    </span>
                    <button
                      type="button"
                      onClick={() => openAndScrollSection('reviews')}
                      className="inline-flex min-h-[36px] items-center gap-1 py-1 text-xs font-semibold text-charcoal tabular-nums hover:underline sm:min-h-0"
                    >
                      {revCount > 0 ? (
                        <>
                          <Star className="h-3.5 w-3.5 fill-accent text-accent" />
                          <span>{Number(product.rating || 5).toFixed(1)}</span>
                          <span className="text-[#52525B]">
                            ({revCount} {language === 'en' ? 'reviews' : 'አስተያየቶች'})
                          </span>
                        </>
                      ) : (
                        <>
                          <Star className="h-3.5 w-3.5 text-[#A1A1AA]" />
                          <span className="text-[#52525B]">
                            {language === 'en' ? 'No reviews yet' : 'ገና አስተያየት የለም'}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })()}

              {/* Product Title */}
              <h1 className="mt-1.5 font-display text-2xl font-semibold text-charcoal sm:text-3xl">
                {language === 'en' ? product.name : product.nameAm}
              </h1>

              {/* Price & Stock Row */}
              <div className="mt-3 flex flex-wrap items-baseline gap-3 rounded-[2px] border border-[#E5E7EB] bg-background p-3.5">
                <p className="text-2xl font-bold text-charcoal tabular-nums sm:text-3xl">
                  ETB {product.price.toLocaleString('en-US')}
                </p>
                {product.compareAtPrice && product.compareAtPrice > product.price && (
                  <span className="text-sm text-[#71717A] line-through tabular-nums">
                    ETB {product.compareAtPrice.toLocaleString('en-US')}
                  </span>
                )}
                {discountPct !== null && discountPct > 0 && (
                  <span className="rounded-[2px] bg-accent-strong px-2 py-0.5 text-xs font-bold text-white tabular-nums">
                    −{discountPct}%
                  </span>
                )}
                <span
                  className={`ml-auto text-xs font-semibold ${
                    inStock ? 'text-success' : 'text-[#DC2626]'
                  }`}
                >
                  {inStock
                    ? selectedVariant && selectedVariant.stock <= 3
                      ? language === 'en'
                        ? `Only ${selectedVariant.stock} left in stock`
                        : `${selectedVariant.stock} ብቻ ቀርቷል`
                      : language === 'en'
                        ? 'In Stock · Addis Ababa'
                        : 'በክምችት አለ'
                    : t.outOfStock}
                </span>
              </div>

              {/* Color Swatches */}
              <div className="mt-4">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-charcoal">{t.colors}:</span>
                    <span className="font-medium text-[#52525B]">
                      {getLocalizedColor(product, selectedColor, language) || (language === 'en' ? 'Select' : 'ይምረጡ')}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#71717A]">
                    {colorOptionsForSize(selectedSize).length}{' '}
                    {language === 'en' ? 'colors available' : 'ቀለሞች'}
                  </span>
                </div>
                <div
                  className={`mt-2 grid grid-cols-2 gap-2 ${
                    colorOptionsForSize(selectedSize).length === 4
                      ? 'sm:grid-cols-2'
                      : 'sm:flex sm:flex-wrap'
                  }`}
                >
                  {colorOptionsForSize(selectedSize).map((color) => {
                    const hex =
                      product.colorSwatches?.find(
                        (s) => s.name.toLowerCase() === color.toLowerCase(),
                      )?.hex ?? colorSwatchHex(color);
                    const active = selectedColor === color;
                    const imgIndex = resolveImageIndexForColor(product, color);
                    const thumbImg = product.images?.[imgIndex] ?? product.images?.[0];
                    const localizedColor = getLocalizedColor(product, color, language);

                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() => {
                          setSelectedColor(color);
                          setDetailError(null);
                          setZoomLevel(1);
                          setZoomOffset({ x: 0, y: 0 });
                          setSelectedImageIndex(imgIndex);
                        }}
                        className={`group flex min-h-[44px] min-w-0 items-center gap-2 rounded-[2px] border px-2 py-1.5 transition-all sm:max-w-[200px] ${
                          active
                            ? 'border-charcoal bg-background ring-1 ring-charcoal'
                            : 'border-[#E5E7EB] bg-white hover:border-charcoal'
                        }`}
                      >
                        {thumbImg ? (
                          <SmartProductImage
                            src={thumbImg}
                            alt={localizedColor}
                            width={28}
                            height={34}
                            loading="lazy"
                            decoding="async"
                            coverClassName="object-cover object-top"
                            containClassName="object-contain object-center bg-[#F6F3EE]"
                            className="h-8 w-7 shrink-0 rounded-[2px] border border-[#E5E7EB]"
                          />
                        ) : (
                          <span
                            className="h-6 w-6 shrink-0 rounded-full border border-black/20"
                            style={{ backgroundColor: hex }}
                          />
                        )}
                        <span className="min-w-0 flex-1 truncate text-left text-xs font-semibold text-charcoal">
                          {localizedColor}
                        </span>
                        <span
                          className="h-2 w-2 shrink-0 rounded-full border border-black/15"
                          style={{ backgroundColor: hex }}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Size Selector */}
              <div className="mt-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-charcoal">{t.chooseSize}:</span>
                    <span className="text-xs font-medium text-[#52525B]">
                      {getLocalizedSize(selectedSize, language) || (language === 'en' ? 'Select' : 'ይምረጡ')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openAndScrollSection('sizeGuide')}
                    className="inline-flex min-h-[36px] items-center gap-1 py-1 text-xs font-semibold text-charcoal underline hover:text-accent-strong-hover sm:min-h-0"
                  >
                    <Ruler className="h-3.5 w-3.5 text-accent-strong" />
                    <span>{language === 'en' ? 'Size Guide & Fit Finder' : 'የመጠን ሰንጠረዥ'}</span>
                  </button>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-2">
                  {sizeOptions.map((size) => {
                    const matchVar = selectedColor
                      ? product.variants?.find((v) => v.size === size && v.color === selectedColor)
                      : product.variants?.find((v) => v.size === size);
                    const stock = matchVar?.stock ?? 0;
                    const out = !matchVar || stock <= 0;
                    const isLowStock = !out && stock <= 3;
                    const active = selectedSize === size;

                    return (
                      <button
                        key={size}
                        type="button"
                        onClick={() => {
                          setSelectedSize(size);
                          setDetailError(null);
                          const availableColors = colorOptionsForSize(size);
                          const nextColor = availableColors.includes(selectedColor ?? '')
                            ? selectedColor
                            : availableColors[0] ?? null;
                          setSelectedColor(nextColor);
                          if (nextColor) {
                            setSelectedImageIndex(resolveImageIndexForColor(product, nextColor));
                          }
                        }}
                        className={`relative min-h-[44px] min-w-[56px] rounded-[2px] border px-3 py-1.5 text-xs font-bold transition-all ${
                          active
                            ? 'border-charcoal bg-charcoal text-white'
                            : out
                              ? 'border-[#E5E7EB] bg-background text-[#A1A1AA] line-through'
                              : 'border-[#E5E7EB] bg-white text-charcoal hover:border-charcoal'
                        }`}
                      >
                        <div>{getLocalizedSize(size, language)}</div>
                        {isLowStock && (
                          <span
                            className={`block text-[9px] font-bold uppercase tracking-tight ${
                              active ? 'text-accent-border' : 'text-accent-strong'
                            }`}
                          >
                            {language === 'en' ? `${stock} left` : `${stock} ቀሪ`}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quantity Stepper & Active Variant SKU / Stock */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-charcoal">
                    {language === 'en' ? 'Quantity:' : 'ብዛት:'}
                  </span>
                  <div className="inline-flex items-center rounded-[2px] border border-[#E5E7EB] bg-white">
                    <button
                      type="button"
                      disabled={detailQty <= 1}
                      onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                      aria-label={language === 'en' ? 'Decrease quantity' : 'ብዛት ቀንስ'}
                      className="flex h-11 w-11 items-center justify-center text-[#52525B] hover:bg-background disabled:opacity-40 sm:h-9 sm:w-9"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[32px] text-center text-xs font-bold text-charcoal tabular-nums">
                      {detailQty}
                    </span>
                    <button
                      type="button"
                      disabled={!selectedVariant || detailQty >= selectedVariant.stock}
                      onClick={() =>
                        setDetailQty((q) =>
                          selectedVariant ? Math.min(selectedVariant.stock, q + 1) : q + 1,
                        )
                      }
                      aria-label={language === 'en' ? 'Increase quantity' : 'ብዛት ጨምር'}
                      className="flex h-11 w-11 items-center justify-center text-[#52525B] hover:bg-background disabled:opacity-40 sm:h-9 sm:w-9"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-xs font-semibold tabular-nums">
                  {selectedVariant ? (
                    <span className={selectedVariant.stock > 0 ? 'text-success' : 'text-[#DC2626]'}>
                      {selectedVariant.stock > 0
                        ? selectedVariant.stock <= 3
                          ? language === 'en'
                            ? `Only ${selectedVariant.stock} left`
                            : `${selectedVariant.stock} ብቻ ቀሪ`
                          : `${selectedVariant.stock} ${t.remaining}`
                        : t.outOfStock}
                    </span>
                  ) : (
                    <span className="text-[#52525B]">{t.chooseVariant}</span>
                  )}
                </p>
              </div>

              {detailError && (
                <p className="mt-3 rounded-[2px] border border-[#DC2626]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#DC2626]">
                  {detailError}
                </p>
              )}

              {/* Desktop Direct Purchase Buttons */}
              {isOutOfStock ? (
                <div className="mt-5">
                  <WaitlistManager
                    mode="variant-notify"
                    product={product}
                    selectedSize={selectedSize}
                    selectedColor={selectedColor}
                    selectedVariant={selectedVariant}
                    language={language}
                    isFavorite={isFavorite}
                    onToggleFavorite={onToggleFavorite}
                    onError={setDetailError}
                  />
                </div>
              ) : (
                <div className="mt-5 hidden items-center gap-3 sm:flex">
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(product.id)}
                    aria-label="Toggle wishlist"
                    className="flex h-12 w-12 items-center justify-center rounded-[2px] border border-[#E5E7EB] bg-white text-charcoal transition-transform hover:border-charcoal active:scale-95"
                  >
                    <Heart
                      onAnimationEnd={() => setHeartPop(false)}
                      className={`h-5 w-5 transition-transform duration-200 ${
                        isFavorite ? 'fill-accent-strong text-accent-strong' : ''
                      } ${heartPop ? 'animate-heart-pop' : ''}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => validateAndAddToCart(true, false)}
                    className="h-12 flex-1 rounded-[2px] border border-charcoal bg-white px-4 text-xs font-bold uppercase tracking-[0.06em] text-charcoal transition-colors hover:bg-background"
                  >
                    {t.addToCart}
                  </button>
                  <button
                    type="button"
                    onClick={() => validateAndAddToCart(false, true)}
                    className="h-12 flex-1 rounded-[2px] bg-accent-strong px-4 text-xs font-bold uppercase tracking-[0.06em] text-white transition-colors hover:bg-accent-strong-hover"
                  >
                    {t.buyNow}
                  </button>
                </div>
              )}

              {/* Addis Ababa Delivery & Exchange Guarantees */}
              <div className="mt-5 grid grid-cols-2 gap-2.5 rounded-[2px] border border-[#E5E7EB] bg-background p-3 text-[11px] text-[#52525B]">
                <div className="flex items-start gap-2">
                  <Truck className="mt-0.5 h-4 w-4 shrink-0 text-charcoal" />
                  <span>
                    <strong className="block font-bold text-charcoal">
                      {language === 'en' ? 'Addis Ababa Delivery' : 'የአዲስ አበባ ማድረስ'}
                    </strong>
                    {language === 'en' ? 'Free delivery ETB 5,000+ · 2–4 hrs' : 'ከ5,000 ብር በላይ ነጻ · ከ2–4 ሰዓት'}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-charcoal" />
                  <span>
                    <strong className="block font-bold text-charcoal">
                      {language === 'en' ? '7-Day Size Exchange' : 'የ7 ቀን የልክ መቀየሪያ'}
                    </strong>
                    {language === 'en' ? 'Megenagna shop or courier' : 'በመገናኛ ሱቅ ወይም በኩሪየር'}
                  </span>
                </div>
              </div>

              {/* Frequently Bought Together / Complete the Look */}
              {activeBundlePartner && (
                <div className="mt-6 rounded-[2px] border border-[#E5E7EB] bg-background p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-charcoal">
                      <Sparkles className="h-3.5 w-3.5 text-accent-strong" />
                      {language === 'en' ? 'Complete the Look' : 'አብረው የሚለበሱ'}
                    </span>
                    {bundlePromoQualified && bundlePromo ? (
                      <span className="rounded-[2px] bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent-strong">
                        {language === 'en'
                          ? `Save ${bundlePromo.type === 'percent' ? `${bundlePromo.value}%` : `ETB ${bundlePromo.value.toLocaleString('en-US')}`} · ${bundlePromo.code}`
                          : `በ${bundlePromo.code} ${bundlePromo.type === 'percent' ? `${bundlePromo.value}%` : `ETB ${bundlePromo.value}`} ቅናሽ`}
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-[#71717A]">
                        {language === 'en' ? '2-Piece Pairing' : 'ጥምር ምርጫ'}
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex items-center gap-2.5 sm:gap-3">
                    <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-[2px] border border-[#E5E7EB] bg-white">
                      {product.images?.[0] && (
                        <img
                          src={getProductThumbnail(product, 0)}
                          alt={product.name}
                          width={72}
                          height={96}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      )}
                      <span className="absolute inset-x-0 bottom-0 bg-charcoal/85 py-0.5 text-center text-[9px] font-bold text-white">
                        {language === 'en' ? 'This Item' : 'ይህ ዕቃ'}
                      </span>
                    </div>

                    <Plus className="h-4 w-4 shrink-0 text-[#71717A]" />

                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={includePartner}
                        onChange={(e) => setIncludePartner(e.target.checked)}
                        className="h-4 w-4 shrink-0 rounded-[2px] border-[#D1D5DB] text-charcoal focus:ring-charcoal"
                      />
                      <div className="h-16 w-14 shrink-0 overflow-hidden rounded-[2px] border border-[#E5E7EB] bg-white">
                        {activeBundlePartner.images?.[0] ? (
                          <img
                            src={getProductThumbnail(activeBundlePartner, 0)}
                            alt={activeBundlePartner.name}
                            width={72}
                            height={96}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Store className="h-4 w-4 text-[#71717A]" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-xs font-semibold leading-snug text-charcoal">
                          {language === 'en' ? activeBundlePartner.name : activeBundlePartner.nameAm}
                        </p>
                        <p className="mt-0.5 text-xs font-bold text-accent-strong tabular-nums">
                          + ETB {activeBundlePartner.price.toLocaleString('en-US')}
                        </p>
                      </div>
                    </label>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3">
                    <div>
                      <span className="text-[11px] text-[#52525B]">
                        {language === 'en' ? 'Look Total:' : 'ጠቅላላ ዋጋ:'}
                      </span>
                      <div className="flex items-baseline gap-1.5">
                        <p className="text-sm font-bold text-charcoal tabular-nums">
                          ETB {finalBundleTotal.toLocaleString('en-US')}
                        </p>
                        {bundleSavings > 0 && (
                          <span className="text-[11px] text-[#71717A] line-through tabular-nums">
                            ETB {rawBundleTotal.toLocaleString('en-US')}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddBundle}
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-[2px] bg-charcoal px-3.5 py-2 text-xs font-bold uppercase tracking-[0.06em] text-white transition hover:bg-accent-strong"
                    >
                      {includePartner
                        ? language === 'en'
                          ? 'Add Both to Bag'
                          : 'ሁለቱንም ወደ ቅርጫት ጨምር'
                        : language === 'en'
                          ? 'Add Item to Bag'
                          : 'ወደ ቅርጫት ጨምር'}
                    </button>
                  </div>

                  {bundleSuccessMessage && (
                    <p className="mt-2 text-xs font-semibold text-success">
                      ✓ {bundleSuccessMessage}
                    </p>
                  )}
                </div>
              )}

              {/* Collapsible Details, Size & Fit Finder, and Reviews Accordions */}
              <div className="mt-6 divide-y divide-[#E5E7EB] border-y border-[#E5E7EB]">
                {/* 1. Specs & Care (Open by default) */}
                <div>
                  <button
                    type="button"
                    aria-expanded={openAccordions.overview}
                    onClick={() =>
                      setOpenAccordions((prev) => ({ ...prev, overview: !prev.overview }))
                    }
                    className="flex w-full items-center justify-between gap-2 py-3 text-left"
                  >
                    <span className="text-xs font-bold uppercase tracking-[0.06em] text-charcoal">
                      {language === 'en' ? 'Description & Care' : 'መግለጫ እና ዝርዝር'}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#52525B] transition-transform duration-200 ${
                        openAccordions.overview ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {openAccordions.overview && (
                    <div className="space-y-2.5 pb-4 text-xs leading-relaxed text-[#52525B]">
                      {(language === 'am' ? product.descriptionAm || product.description : product.description || product.descriptionAm) && (
                        <p>
                          <strong className="text-charcoal">
                            {language === 'en' ? 'Description:' : 'መግለጫ:'}
                          </strong>{' '}
                          {language === 'am'
                            ? product.descriptionAm || product.description
                            : product.description || product.descriptionAm}
                        </p>
                      )}
                      {product.careInstructions && product.careInstructions !== product.description && (
                        <p>
                          <strong className="text-charcoal">
                            {(() => {
                              const looksLikeCare =
                                product.careInstructions.length <= 60 &&
                                /\b(wash|dry|iron|clean|bleach|steam|hand)\b/i.test(
                                  product.careInstructions,
                                );
                              if (looksLikeCare) {
                                return language === 'en' ? 'Care Instructions:' : 'አጠባበቅ:';
                              }
                              return language === 'en' ? 'Details:' : 'ዝርዝር:';
                            })()}
                          </strong>{' '}
                          {product.careInstructions}
                        </p>
                      )}

                      <div>
                        <p className="font-bold text-charcoal">{t.sizeGuidanceTitle}</p>
                        <p className="mt-0.5">
                          {language === 'en' ? product.sizeGuidance : product.sizeGuidanceAm}
                        </p>
                      </div>

                      {product.fabric && (
                        <p>
                          <strong className="text-charcoal">
                            {language === 'en' ? 'Fabric:' : 'ጨርቅ:'}
                          </strong>{' '}
                          {product.fabric}
                        </p>
                      )}
                      {product.pattern && (
                        <p>
                          <strong className="text-charcoal">
                            {language === 'en' ? 'Pattern:' : 'ንድፍ:'}
                          </strong>{' '}
                          {product.pattern}
                        </p>
                      )}
                      {selectedVariant && (
                        <p className="pt-0.5 text-[11px] text-[#71717A] tabular-nums">
                          {language === 'en' ? 'Item Ref:' : 'መለያ:'}{' '}
                          {selectedVariant.id.slice(-8).toUpperCase()}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* 2. Size & Fit Finder (Folded by default) */}
                <div ref={sizeGuideRef}>
                  <button
                    type="button"
                    aria-expanded={openAccordions.sizeGuide}
                    onClick={() =>
                      setOpenAccordions((prev) => ({ ...prev, sizeGuide: !prev.sizeGuide }))
                    }
                    className="flex w-full items-center justify-between gap-2 py-3 text-left"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-[0.06em] text-charcoal">
                        {language === 'en' ? 'Size & Fit Finder' : 'መጠን እና ልክ'}
                      </span>
                      <span className="truncate text-[11px] font-medium text-[#71717A]">
                        · {recommendedSize}
                      </span>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#52525B] transition-transform duration-200 ${
                        openAccordions.sizeGuide ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {openAccordions.sizeGuide && (
                    <div className="space-y-4 pb-4 text-xs">
                      {/* Interactive Size Estimator */}
                      <div className="rounded-[2px] border border-[#E5E7EB] bg-background p-3.5">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 font-bold text-charcoal">
                            <Sparkles className="h-3.5 w-3.5 text-accent-strong" />
                            {language === 'en' ? 'Interactive Fit Finder' : 'የልክ አማካሪ'}
                          </span>
                          <span className="rounded-[2px] bg-charcoal px-2.5 py-0.5 text-[11px] font-bold text-accent-border tabular-nums">
                            {language === 'en'
                              ? `Recommended: ${recommendedSize}`
                              : `የሚመከር: ${recommendedSize}`}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <label className="text-[11px] font-medium text-[#52525B]">
                            {language === 'en' ? 'Height (cm)' : 'ቁመት (cm)'}
                            <input
                              type="number"
                              min={120}
                              max={215}
                              value={calcHeightCm}
                              onChange={(e) => setCalcHeightCm(e.target.value)}
                              className="mt-1 w-full rounded-[2px] border border-[#E5E7EB] bg-white px-2 py-1 text-xs font-bold text-charcoal tabular-nums"
                            />
                          </label>
                          <label className="text-[11px] font-medium text-[#52525B]">
                            {language === 'en' ? 'Weight (kg)' : 'ክብደት (kg)'}
                            <input
                              type="number"
                              min={30}
                              max={150}
                              value={calcWeightKg}
                              onChange={(e) => setCalcWeightKg(e.target.value)}
                              className="mt-1 w-full rounded-[2px] border border-[#E5E7EB] bg-white px-2 py-1 text-xs font-bold text-charcoal tabular-nums"
                            />
                          </label>
                          <label className="text-[11px] font-medium text-[#52525B]">
                            {language === 'en' ? 'Fit Type' : 'የልክ ምርጫ'}
                            <select
                              value={calcFitPref}
                              onChange={(e) =>
                                setCalcFitPref(e.target.value as 'slim' | 'regular' | 'relaxed')
                              }
                              className="mt-1 w-full rounded-[2px] border border-[#E5E7EB] bg-white px-2 py-1 text-xs font-bold text-charcoal"
                            >
                              <option value="slim">
                                {language === 'en' ? 'Slim Fit' : 'ጠበብ ያለ'}
                              </option>
                              <option value="regular">
                                {language === 'en' ? 'Regular' : 'መደበኛ'}
                              </option>
                              <option value="relaxed">
                                {language === 'en' ? 'Relaxed' : 'ሰፋ ያለ'}
                              </option>
                            </select>
                          </label>
                        </div>
                      </div>

                      {/* Community Fit Scale */}
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-charcoal">
                          {language === 'en' ? 'Community Fit Scale' : 'የልክ ግምገማ'}
                        </span>
                        <div className="inline-flex rounded-[2px] border border-[#E5E7EB] bg-background p-0.5 text-[11px] font-bold">
                          <button
                            type="button"
                            onClick={() => setSizeUnit('cm')}
                            className={`rounded-[2px] px-2.5 py-0.5 transition ${
                              sizeUnit === 'cm' ? 'bg-white text-charcoal' : 'text-[#52525B]'
                            }`}
                          >
                            CM
                          </button>
                          <button
                            type="button"
                            onClick={() => setSizeUnit('in')}
                            className={`rounded-[2px] px-2.5 py-0.5 transition ${
                              sizeUnit === 'in' ? 'bg-white text-charcoal' : 'text-[#52525B]'
                            }`}
                          >
                            IN
                          </button>
                        </div>
                      </div>

                      {fitStats ? (
                        <div className="space-y-1.5">
                          <div className="flex h-2 w-full overflow-hidden rounded-[2px] bg-[#E5E7EB]">
                            <div style={{ width: `${fitStats.smallPct}%` }} className="bg-charcoal" />
                            <div style={{ width: `${fitStats.truePct}%` }} className="bg-success" />
                            <div
                              style={{ width: `${fitStats.largePct}%` }}
                              className="bg-[#DC2626]"
                            />
                          </div>
                          <div className="flex justify-between text-[11px] font-medium text-[#52525B] tabular-nums">
                            <span>
                              {language === 'en'
                                ? `Runs Small (${fitStats.smallPct}%)`
                                : `ጠበብ ይላል (${fitStats.smallPct}%)`}
                            </span>
                            <span className="font-bold text-charcoal">
                              {language === 'en'
                                ? `True to Size (${fitStats.truePct}%)`
                                : `ትክክለኛ ልክ (${fitStats.truePct}%)`}
                            </span>
                            <span>
                              {language === 'en'
                                ? `Runs Large (${fitStats.largePct}%)`
                                : `ሰፋ ይላል (${fitStats.largePct}%)`}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <p className="rounded-[2px] border border-[#E5E7EB] bg-background px-3 py-2 text-[11px] text-[#52525B]">
                          {language === 'en'
                            ? 'No shopper fit feedback yet — submit a review below to contribute.'
                            : 'ገና የልክ ግምገማ የለም — አስተያየትዎን ከታች ያስገቡ።'}
                        </p>
                      )}

                      {/* Measurement Chart */}
                      {product.category.toLowerCase().includes('shoe') ? (
                        <div className="overflow-x-auto rounded-[2px] border border-[#E5E7EB]">
                          <table className="w-full text-left text-[11px]">
                            <thead className="bg-background">
                              <tr className="border-b border-[#E5E7EB] text-[#52525B]">
                                <th className="p-2">EU</th>
                                <th className="p-2">
                                  {language === 'en' ? `Foot (${sizeUnit})` : `እግር (${sizeUnit})`}
                                </th>
                                <th className="p-2">UK</th>
                                <th className="p-2">US</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F4F4F5] tabular-nums">
                              {SIZE_GUIDE_CHARTS.shoes.map((row) => (
                                <tr key={row.eu}>
                                  <td className="p-2 font-bold text-charcoal">{row.eu}</td>
                                  <td className="p-2 text-[#52525B]">
                                    {sizeUnit === 'cm' ? row.cm : convertCmTextToInches(row.cm)}
                                  </td>
                                  <td className="p-2 text-[#52525B]">{row.uk}</td>
                                  <td className="p-2 text-[#52525B]">{row.usW}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="overflow-x-auto rounded-[2px] border border-[#E5E7EB]">
                          <table className="w-full text-left text-[11px]">
                            <thead className="bg-background">
                              <tr className="border-b border-[#E5E7EB] text-[#52525B]">
                                <th className="p-2">{language === 'en' ? 'Size' : 'መጠን'}</th>
                                <th className="p-2">
                                  {language === 'en' ? `Chest (${sizeUnit})` : `ደረት (${sizeUnit})`}
                                </th>
                                <th className="p-2">
                                  {language === 'en' ? `Waist (${sizeUnit})` : `ወገብ (${sizeUnit})`}
                                </th>
                                <th className="p-2">
                                  {language === 'en' ? `Length (${sizeUnit})` : `ርዝመት (${sizeUnit})`}
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F4F4F5] tabular-nums">
                              {SIZE_GUIDE_CHARTS.apparel.map((row) => (
                                <tr key={row.size}>
                                  <td className="p-2 font-bold text-charcoal">{row.size}</td>
                                  <td className="p-2 text-[#52525B]">
                                    {sizeUnit === 'cm'
                                      ? row.chestCm
                                      : convertCmTextToInches(row.chestCm)}
                                  </td>
                                  <td className="p-2 text-[#52525B]">
                                    {sizeUnit === 'cm'
                                      ? row.waistCm
                                      : convertCmTextToInches(row.waistCm)}
                                  </td>
                                  <td className="p-2 text-[#52525B]">
                                    {sizeUnit === 'cm'
                                      ? row.lengthCm
                                      : convertCmTextToInches(row.lengthCm)}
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

                {/* 3. Customer Reviews (Folded by default) */}
                <div ref={reviewsRef}>
                  <button
                    type="button"
                    aria-expanded={openAccordions.reviews}
                    onClick={() =>
                      setOpenAccordions((prev) => ({ ...prev, reviews: !prev.reviews }))
                    }
                    className="flex w-full items-center justify-between gap-2 py-3 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-[0.06em] text-charcoal">
                        {language === 'en' ? 'Reviews' : 'አስተያየቶች'} (
                        {product.reviewCount ?? product.reviews?.length ?? 0})
                      </span>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#52525B] transition-transform duration-200 ${
                        openAccordions.reviews ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {openAccordions.reviews && (
                    <div className="space-y-3 pb-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-bold text-charcoal">
                          {language === 'en' ? 'Shopper Reviews' : 'የደንበኞች አስተያየት'}
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {(
                            [
                              { id: 'all', en: 'All', am: 'ሁሉም' },
                              { id: 'runs-small', en: 'Runs small', am: 'ጠበብ ይላል' },
                              { id: 'true-to-size', en: 'True to size', am: 'ትክክለኛ' },
                              { id: 'runs-large', en: 'Runs large', am: 'ሰፋ ይላል' },
                            ] as const
                          ).map((tag) => (
                            <button
                              key={tag.id}
                              type="button"
                              onClick={() => setReviewFilterFit(tag.id)}
                              className={`rounded-[2px] px-2 py-1 text-[10px] font-bold ${
                                reviewFilterFit === tag.id
                                  ? 'bg-charcoal text-white'
                                  : 'bg-background text-[#52525B] hover:text-charcoal'
                              }`}
                            >
                              {language === 'en' ? tag.en : tag.am}
                            </button>
                          ))}
                        </div>
                      </div>

                      {filteredProductReviews.length > 0 ? (
                        <ul className="space-y-2 border-b border-[#E5E7EB] pb-3">
                          {filteredProductReviews.slice(0, 6).map((rev) => (
                            <li
                              key={rev.id}
                              className="rounded-[2px] border border-[#E5E7EB] bg-background p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-bold text-charcoal">{rev.author}</span>
                                  {rev.verifiedPurchase && (
                                    <span className="rounded-[2px] bg-[#DCFCE7] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.06em] text-success">
                                      {language === 'en' ? 'Verified Buyer' : 'የተረጋገጠ ገዢ'}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] font-medium text-[#52525B] tabular-nums">
                                  ★ {rev.rating} ·{' '}
                                  {language === 'en'
                                    ? rev.fit.replace(/-/g, ' ')
                                    : rev.fit === 'true-to-size'
                                      ? 'ትክክለኛ ልክ'
                                      : rev.fit === 'runs-small'
                                        ? 'ጠበብ ይላል'
                                        : 'ሰፋ ይላል'}
                                </span>
                              </div>
                              <p className="mt-1 text-[#52525B]">{rev.comment}</p>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="border-b border-[#E5E7EB] pb-3 text-[#71717A]">
                          {language === 'en'
                            ? 'No reviews in this filter yet.'
                            : 'ገና አስተያየት የለም።'}
                        </p>
                      )}

                      <form onSubmit={handleReviewSubmit} className="space-y-2">
                        {reviewError && (
                          <p className="rounded-[2px] border border-[#DC2626]/30 bg-[#FEF2F2] px-2.5 py-1.5 text-[11px] font-medium text-[#DC2626]">
                            {reviewError}
                          </p>
                        )}
                        <div className="grid grid-cols-3 gap-1.5">
                          <input
                            value={reviewAuthor}
                            onChange={(e) => setReviewAuthor(e.target.value)}
                            placeholder={language === 'en' ? 'Your name' : 'ስም'}
                            className="rounded-[2px] border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11px] text-charcoal"
                          />
                          <select
                            value={reviewRating}
                            onChange={(e) => setReviewRating(Number(e.target.value))}
                            className="rounded-[2px] border border-[#E5E7EB] bg-white px-2 py-1.5 text-[11px] text-charcoal"
                          >
                            <option value={5}>★★★★★ (5)</option>
                            <option value={4}>★★★★ (4)</option>
                            <option value={3}>★★★ (3)</option>
                            <option value={2}>★★ (2)</option>
                            <option value={1}>★ (1)</option>
                          </select>
                          <select
                            value={reviewFit}
                            onChange={(e) => setReviewFit(e.target.value as ProductReview['fit'])}
                            className="rounded-[2px] border border-[#E5E7EB] bg-white px-2 py-1.5 text-[11px] text-charcoal"
                          >
                            <option value="true-to-size">
                              {language === 'en' ? 'True to size' : 'ትክክለኛ ልክ'}
                            </option>
                            <option value="runs-small">
                              {language === 'en' ? 'Runs small' : 'ጠበብ ይላል'}
                            </option>
                            <option value="runs-large">
                              {language === 'en' ? 'Runs large' : 'ሰፋ ይላል'}
                            </option>
                          </select>
                        </div>
                        <div className="flex gap-2">
                          <input
                            value={reviewComment}
                            onChange={(e) => setReviewComment(e.target.value)}
                            placeholder={
                              language === 'en'
                                ? 'Share fit or fabric feedback…'
                                : 'ስለ ልኩ ወይም ጨርቁ አስተያየት ይጻፉ…'
                            }
                            className="flex-1 rounded-[2px] border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11px] text-charcoal"
                          />
                          <button
                            type="submit"
                            disabled={reviewSubmitting}
                            className="rounded-[2px] bg-charcoal px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-white transition hover:bg-accent-strong disabled:opacity-50"
                          >
                            {reviewSubmitting
                              ? language === 'en'
                                ? 'Saving…'
                                : 'በመላክ ላይ…'
                              : language === 'en'
                                ? 'Post Review'
                                : 'ላክ'}
                          </button>
                        </div>
                      </form>
                    </div>
                  )}
                </div>
              </div>

              {/* Similar Products / You Might Also Like Section */}
              {similarProducts.filter((p) => p.id !== product.id).length > 0 && (
                <div className="mt-8 border-t border-[#E5E7EB] pt-6 pb-6 sm:pb-2">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-[0.08em] text-charcoal">
                      {language === 'en' ? 'You Might Also Like' : 'እርስዎ ሊወዷቸው የሚችሉ'}
                    </span>
                    <span className="text-[11px] text-[#71717A]">
                      {departmentLabel(product.department)} · {getLocalizedCategory(product.category, language)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {similarProducts
                      .filter((p) => p.id !== product.id)
                      .slice(0, 4)
                      .map((sim) => {
                        const simThumb = sim.thumbnails?.[0] || sim.thumbnail || sim.images?.[0];
                        const simHasDiscount = Boolean(
                          sim.compareAtPrice && sim.compareAtPrice > sim.price,
                        );
                        return (
                          <button
                            key={`sim-card-${sim.id}`}
                            type="button"
                            onClick={() => onSelectSimilar(sim)}
                            className="group flex flex-col overflow-hidden rounded-[2px] border border-[#E5E7EB] bg-white text-left transition hover:border-charcoal"
                          >
                            <div className="relative aspect-[3/4] w-full overflow-hidden bg-background">
                              {simThumb ? (
                                <img
                                  src={simThumb}
                                  alt={sim.name}
                                  width={160}
                                  height={213}
                                  loading="lazy"
                                  className="h-full w-full object-cover object-top transition duration-300 group-hover:scale-105"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center">
                                  <Store className="h-6 w-6 text-[#A1A1AA]" />
                                </div>
                              )}
                            </div>
                            <div className="flex flex-1 flex-col justify-between gap-1 p-2.5">
                              <p className="line-clamp-2 min-h-[2.4em] text-xs leading-snug font-medium text-charcoal">
                                {language === 'en' ? sim.name : sim.nameAm}
                              </p>
                              <div className="flex flex-wrap items-baseline gap-1.5 tabular-nums">
                                <span
                                  className={`text-xs font-bold ${
                                    simHasDiscount ? 'text-accent-strong' : 'text-charcoal'
                                  }`}
                                >
                                  ETB {sim.price.toLocaleString('en-US')}
                                </span>
                                {simHasDiscount && sim.compareAtPrice && (
                                  <span className="text-[10px] text-[#71717A] line-through">
                                    {sim.compareAtPrice.toLocaleString('en-US')}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Compact Mobile Bottom Buy Bar */}
        <div className="sticky right-0 bottom-0 left-0 z-20 border-t border-border bg-white/95 px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(36,36,44,0.06)] backdrop-blur-md sm:hidden">
          {isOutOfStock ? (
            <WaitlistManager
              mode="variant-notify"
              compact
              product={product}
              selectedSize={selectedSize}
              selectedColor={selectedColor}
              selectedVariant={selectedVariant}
              language={language}
              isFavorite={isFavorite}
              onToggleFavorite={onToggleFavorite}
              onError={setDetailError}
            />
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleFavorite(product.id)}
                aria-label="Toggle wishlist"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] border border-[#E5E7EB] bg-white text-charcoal transition-transform active:scale-95"
              >
                <Heart
                  onAnimationEnd={() => setHeartPop(false)}
                  className={`h-5 w-5 transition-transform duration-200 ${
                    isFavorite ? 'fill-accent-strong text-accent-strong' : 'text-charcoal'
                  } ${heartPop ? 'animate-heart-pop' : ''}`}
                />
              </button>
              <button
                type="button"
                onClick={() => validateAndAddToCart(true, false)}
                className="h-11 flex-1 rounded-[2px] border border-charcoal bg-white text-xs font-bold uppercase tracking-[0.04em] text-charcoal transition-colors hover:bg-background"
              >
                {t.addToCart}
              </button>
              <button
                type="button"
                onClick={() => validateAndAddToCart(false, true)}
                className="h-11 flex-1 rounded-[2px] bg-accent-strong px-2 text-xs font-bold uppercase tracking-[0.04em] text-white transition-colors hover:bg-accent-strong-hover"
              >
                <span className="flex items-center justify-center gap-1 whitespace-nowrap">
                  <span>{t.buyNow}</span>
                  <span className="text-[11px] font-semibold text-white/95 tabular-nums">
                    · ETB {product.price.toLocaleString('en-US')}
                  </span>
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Full-Screen Zoomable Lightbox */}
      {fullscreenPhase !== 'closed' && product.images && product.images.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={language === 'en' ? 'Full-screen product photo' : 'ሙሉ ስክሪን የምርት ፎቶ'}
          onClick={(e) => {
            e.stopPropagation();
            closeFullscreenPhoto();
          }}
          className={`fixed inset-0 z-[70] flex flex-col items-center justify-center transition-colors duration-300 ease-out ${
            backdropVisible ? 'bg-charcoal/94 backdrop-blur-sm' : 'bg-black/0'
          } ${fullscreenPhase === 'closing' ? 'pointer-events-none' : ''}`}
        >
          {/* Top Fullscreen Toolbar */}
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute top-3 right-3 left-3 z-20 flex items-center justify-between gap-3 rounded-[4px] bg-black/55 px-3.5 py-2.5 text-white backdrop-blur-md transition-opacity duration-200 sm:top-4 sm:right-6 sm:left-6 sm:px-4 ${
              backdropVisible ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <div className="min-w-0 flex-1 pr-2">
              <p className="truncate text-xs font-bold text-white/95 sm:text-sm">
                {language === 'en' ? product.name : product.nameAm}
              </p>
              <p className="truncate text-[11px] text-white/75 tabular-nums">
                {selectedImageIndex + 1} / {product.images.length} ·{' '}
                {fsZoom > 1
                  ? language === 'en'
                    ? 'Drag to pan · Double-tap to reset'
                    : 'ለማንቀሳቀስ ይጎትቱ'
                  : language === 'en'
                    ? 'Double-tap or use + to zoom'
                    : 'ለማጉላት ሁለቴ ይንኩ'}
              </p>
            </div>
            <button
              type="button"
              onClick={closeFullscreenPhoto}
              aria-label={language === 'en' ? 'Close full-screen photo' : 'ዝጋ'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] border border-white/25 bg-black/60 text-white transition hover:border-white hover:bg-white/15"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Animated Shared-Bounds Stage */}
          <div
            ref={fsFrameRef}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={() => {
              if (fsZoom > 1) {
                setFsZoom(1);
                setFsOffset({ x: 0, y: 0 });
              } else {
                setFsZoom(2);
              }
            }}
            onWheel={(e) => {
              const delta = e.deltaY < 0 ? 0.25 : -0.25;
              setFsZoom((z) => {
                const next = Math.max(1, Math.min(4, Number((z + delta).toFixed(2))));
                if (next === 1) setFsOffset({ x: 0, y: 0 });
                return next;
              });
            }}
            onPointerDown={(e) => {
              if (fsZoom <= 1) return;
              setIsDraggingFs(true);
              fsDragStartRef.current = {
                x: e.clientX,
                y: e.clientY,
                origX: fsOffset.x,
                origY: fsOffset.y,
              };
            }}
            onPointerMove={(e) => {
              if (!isDraggingFs || !fsDragStartRef.current || fsZoom <= 1) return;
              const maxShift = (fsZoom - 1) * 260;
              const nx = Math.max(
                -maxShift,
                Math.min(maxShift, fsDragStartRef.current.origX + (e.clientX - fsDragStartRef.current.x)),
              );
              const ny = Math.max(
                -maxShift,
                Math.min(maxShift, fsDragStartRef.current.origY + (e.clientY - fsDragStartRef.current.y)),
              );
              setFsOffset({ x: nx, y: ny });
            }}
            onPointerUp={() => {
              setIsDraggingFs(false);
              fsDragStartRef.current = null;
            }}
            onPointerLeave={() => {
              setIsDraggingFs(false);
              fsDragStartRef.current = null;
            }}
            style={{
              transform: flipTransform,
              transition: flipTransitionEnabled
                ? 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease-out'
                : 'none',
              opacity: fullscreenPhase === 'closing' ? 0.85 : 1,
            }}
            className={`relative flex max-h-[80vh] max-w-[92vw] items-center justify-center overflow-hidden bg-black/40 will-change-transform select-none sm:max-h-[84vh] sm:max-w-[82vw] ${
              fsZoom > 1 ? 'cursor-grab touch-none active:cursor-grabbing' : 'cursor-zoom-in'
            }`}
          >
            <img
              src={product.images[selectedImageIndex] ?? product.images[0]}
              alt={language === 'en' ? product.name : product.nameAm}
              width={1200}
              height={1600}
              decoding="async"
              draggable={false}
              referrerPolicy="no-referrer"
              style={{
                transform: `translate3d(${fsOffset.x}px, ${fsOffset.y}px, 0) scale(${fsZoom})`,
              }}
              className={`max-h-[80vh] max-w-[92vw] object-contain sm:max-h-[84vh] sm:max-w-[82vw] ${
                isDraggingFs ? '' : 'transition-transform duration-200 ease-out'
              }`}
            />
          </div>

          {/* Left/Right Navigation Arrows */}
          {product.images.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setFsZoom(1);
                  setFsOffset({ x: 0, y: 0 });
                  setSelectedImageIndex((idx) =>
                    idx === 0 ? product.images!.length - 1 : idx - 1,
                  );
                }}
                aria-label="Previous photo"
                className={`absolute top-1/2 left-3 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-[2px] border border-white/30 bg-black/70 text-white shadow-lg transition hover:border-white hover:bg-black/90 sm:left-6 ${
                  backdropVisible ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setFsZoom(1);
                  setFsOffset({ x: 0, y: 0 });
                  setSelectedImageIndex((idx) =>
                    idx === product.images!.length - 1 ? 0 : idx + 1,
                  );
                }}
                aria-label="Next photo"
                className={`absolute top-1/2 right-3 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-[2px] border border-white/30 bg-black/70 text-white shadow-lg transition hover:border-white hover:bg-black/90 sm:right-6 ${
                  backdropVisible ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}

          {/* Bottom Fullscreen Controls */}
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute right-4 bottom-4 left-4 z-20 flex flex-col items-center gap-3 transition-opacity duration-200 ${
              backdropVisible ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {product.images.length > 1 && (
              <div className="flex max-w-full gap-2 overflow-x-auto px-2 py-1 scrollbar-none">
                {product.images.map((img, idx) => (
                  <button
                    key={`fs-thumb-${idx}`}
                    type="button"
                    onClick={() => {
                      setSelectedImageIndex(idx);
                      setFsZoom(1);
                      setFsOffset({ x: 0, y: 0 });
                    }}
                    className={`h-12 w-10 shrink-0 overflow-hidden rounded-[2px] border-2 transition ${
                      selectedImageIndex === idx
                        ? 'border-white opacity-100 ring-2 ring-white/40'
                        : 'border-white/25 opacity-55 hover:opacity-90'
                    }`}
                  >
                    <img
                      src={product.thumbnails?.[idx] || img}
                      alt={`View ${idx + 1}`}
                      width={64}
                      height={80}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1 rounded-[2px] border border-white/25 bg-black/75 p-1 text-white backdrop-blur-md">
              <button
                type="button"
                onClick={() =>
                  setFsZoom((z) => {
                    const next = Math.max(1, Number((z - 0.5).toFixed(1)));
                    if (next === 1) setFsOffset({ x: 0, y: 0 });
                    return next;
                  })
                }
                aria-label="Zoom out full-screen"
                className="flex h-9 w-9 items-center justify-center rounded-[2px] hover:bg-white/15"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="min-w-[44px] text-center text-xs font-bold tabular-nums">
                {fsZoom}×
              </span>
              <button
                type="button"
                onClick={() => setFsZoom((z) => Math.min(4, Number((z + 0.5).toFixed(1))))}
                aria-label="Zoom in full-screen"
                className="flex h-9 w-9 items-center justify-center rounded-[2px] hover:bg-white/15"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              {fsZoom > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setFsZoom(1);
                    setFsOffset({ x: 0, y: 0 });
                  }}
                  className="ml-1 border-l border-white/20 px-3 py-1 text-[11px] font-bold text-white/90 hover:bg-white/15"
                >
                  {language === 'en' ? 'Reset' : 'መልስ'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
