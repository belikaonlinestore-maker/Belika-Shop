import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BadgePercent,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Flame,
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
  Tag,
  Truck,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { WaitlistManager } from './WaitlistManager';
import {
  colorSwatchHex,
  COPY,
  Department,
  Language,
  Product,
  ProductReview,
  ProductVariant,
  resolveImageIndexForColor,
  SIZE_GUIDE_CHARTS,
} from '../data/belikaCatalog';

interface ProductDetailModalProps {
  product: Product;
  language: Language;
  isFavorite: boolean;
  similarProducts: Product[];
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
  onOpenBagDrawer: () => void;
  onGoToCheckout: () => void;
  onAddReview: (
    productId: string,
    review: Omit<ProductReview, 'id' | 'createdAt'>,
  ) => void;
}

function convertCmTextToInches(text: string): string {
  return text.replace(/\d+(\.\d+)?/g, (num) => (Number(num) / 2.54).toFixed(1));
}

export function ProductDetailModal({
  product,
  language,
  isFavorite,
  similarProducts,
  initialColor,
  initialSize,
  departmentLabel,
  onClose,
  onShare,
  onToggleFavorite,
  onSelectSimilar,
  onFindSimilarCategory,
  onAddToCart,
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

  // Flash Sale live countdown timer
  const [countdown, setCountdown] = useState<{ hours: number; minutes: number; seconds: number }>({
    hours: 3,
    minutes: 42,
    seconds: 19,
  });

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev.seconds > 0) return { ...prev, seconds: prev.seconds - 1 };
        if (prev.minutes > 0) return { ...prev, minutes: prev.minutes - 1, seconds: 59 };
        if (prev.hours > 0) return { hours: prev.hours - 1, minutes: 59, seconds: 59 };
        return { hours: 2, minutes: 59, seconds: 59 }; // loop flash sale
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Claimable vouchers / coupons
  const [claimedCoupons, setClaimedCoupons] = useState<Record<string, boolean>>({});
  const [couponToast, setCouponToast] = useState<string | null>(null);

  const handleClaimCoupon = (code: string, discountText: string) => {
    setClaimedCoupons((prev) => ({ ...prev, [code]: true }));
    setCouponToast(
      language === 'en'
        ? `Coupon ${code} claimed! Applied automatically at checkout.`
        : `ኩፖን ${code} ተቀብለዋል! በክፍያ ጊዜ በቀጥታ ይቀነሳል።`,
    );
    setTimeout(() => setCouponToast(null), 3000);
  };

  // Frequently Bought Together Bundle state
  const bundlePartner = similarProducts[0] ?? null;
  const [includePartner, setIncludePartner] = useState(true);
  const [bundleSuccessMessage, setBundleSuccessMessage] = useState<string | null>(null);

  // Quantity, Tabs, and Error states
  const [detailQty, setDetailQty] = useState(1);
  const [detailTab, setDetailTab] = useState<'overview' | 'size-guide' | 'reviews'>('overview');
  const [sizeUnit, setSizeUnit] = useState<'cm' | 'in'>('cm');
  const [detailError, setDetailError] = useState<string | null>(null);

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

  // Selected variant
  const selectedVariant: ProductVariant | undefined =
    selectedSize && selectedColor
      ? product.variants?.find((v) => v.size === selectedSize && v.color === selectedColor)
      : undefined;

  // Fit statistics
  const fitStats = useMemo(() => {
    const revs = product.reviews ?? [];
    if (revs.length === 0) return { smallPct: 8, truePct: 88, largePct: 4 };
    const small = revs.filter((r) => r.fit === 'runs-small').length;
    const trueFit = revs.filter((r) => r.fit === 'true-to-size').length;
    const large = revs.filter((r) => r.fit === 'runs-large').length;
    return {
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
      : 20; // Default Shein-style active discount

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

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewComment.trim()) return;
    onAddReview(product.id, {
      author: reviewAuthor.trim() || (language === 'en' ? 'Verified Buyer' : 'ትክክለኛ ደንበኛ'),
      rating: reviewRating,
      fit: reviewFit,
      comment: reviewComment.trim(),
    });
    setReviewAuthor('');
    setReviewComment('');
  };

  const handleAddBundle = () => {
    const mainSuccess = onAddToCart(product, selectedSize, selectedColor, 1, '');
    let partnerSuccess = true;
    if (includePartner && bundlePartner) {
      const partnerSize = bundlePartner.variants?.[0]?.size ?? 'Free size';
      const partnerColor = bundlePartner.variants?.[0]?.color ?? null;
      partnerSuccess = onAddToCart(bundlePartner, partnerSize, partnerColor, 1, '');
    }
    if (mainSuccess && partnerSuccess) {
      setBundleSuccessMessage(
        language === 'en'
          ? 'Bundle added to bag with instant discount!'
          : 'ጥምር እቃዎቹ በቅናሽ ዋጋ ወደ ቅርጫቱ ተጨምረዋል!',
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
        className="relative max-h-[95vh] w-full max-w-5xl overflow-y-auto overflow-x-hidden bg-white shadow-2xl sm:rounded-xl md:max-h-[92vh]"
      >
        {/* Floating Mini Buy Header on Scroll (SHEIN / ASOS style) */}
        <div
          className={`sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur-md transition-all duration-200 ${
            showStickyMiniHeader ? 'translate-y-0 opacity-100 shadow-sm' : 'pointer-events-none -translate-y-2 opacity-0'
          }`}
          style={{ position: 'sticky', top: 0 }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="h-10 w-9 shrink-0 overflow-hidden rounded bg-slate-100 border border-slate-200">
              {product.images?.[selectedImageIndex] ? (
                <img
                  src={product.images[selectedImageIndex]}
                  alt={product.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <Store className="h-4 w-4 text-slate-400" />
                </div>
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900">
                {language === 'en' ? product.name : product.nameAm}
              </p>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#C83228] tabular-nums">
                  ETB {product.price.toLocaleString('en-US')}
                </span>
                {selectedSize && (
                  <span className="text-[10px] text-slate-500">· Size {selectedSize}</span>
                )}
                {selectedColor && (
                  <span className="text-[10px] text-slate-500">· {selectedColor}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isOutOfStock ? (
              <button
                type="button"
                onClick={() => {
                  if (onAddToCart(product, selectedSize, selectedColor, detailQty, '')) {
                    onClose();
                    onOpenBagDrawer();
                  } else {
                    setDetailError(t.stockError);
                  }
                }}
                className="flex items-center gap-1.5 rounded-lg bg-slate-950 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#C83228]"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                <span>{language === 'en' ? 'Add to Bag' : 'ወደ ቅርጫት'}</span>
              </button>
            ) : (
              <span className="rounded bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-600">
                {t.outOfStock}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Regular Top Navigation Bar */}
        <div className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-100 bg-white/95 px-4 py-3 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-1.5 overflow-hidden text-[11px] text-slate-500 sm:text-xs">
            <span className="shrink-0">{departmentLabel(product.department)}</span>
            <span aria-hidden="true">/</span>
            <span className="truncate">{product.category}</span>
            {product.subcategory && (
              <>
                <span aria-hidden="true" className="hidden sm:inline">/</span>
                <span className="hidden truncate font-medium text-slate-900 sm:inline">{product.subcategory}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onFindSimilarCategory(product.category, product.department)}
              className="hidden items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-900 hover:border-slate-900 sm:inline-flex"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#C83228]" />
              <span>{language === 'en' ? 'Find Similar' : 'ተመሳሳይ እይ'}</span>
            </button>
            <button
              type="button"
              onClick={() => onShare(product)}
              aria-label="Share product"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:border-slate-900"
            >
              <Share2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close product details"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:border-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Coupon Toast Notification */}
        {couponToast && (
          <div className="sticky top-12 z-30 flex items-center justify-between bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-md transition-all">
            <div className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0" />
              <span>{couponToast}</span>
            </div>
            <button
              type="button"
              onClick={() => setCouponToast(null)}
              className="ml-2 text-white/80 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="grid gap-4 p-3 sm:gap-6 sm:p-6 lg:grid-cols-12 lg:gap-8">
          {/* Left Hero Gallery Column */}
          <div className="lg:col-span-6">
            <div className="lg:sticky lg:top-16">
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
                className={`group relative h-[42vh] sm:h-[48vh] lg:h-[520px] w-full overflow-hidden rounded-xl border border-slate-200 bg-[#f8f8fa] select-none ${
                  zoomLevel > 1 ? 'cursor-grab touch-none active:cursor-grabbing' : ''
                }`}
              >
                {/* Subtle top vignette for badge readability */}
                <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/25 via-transparent to-transparent z-5" />

                {product.images && product.images.length > 0 ? (
                  <img
                    src={product.images[selectedImageIndex] ?? product.images[0]}
                    alt={language === 'en' ? product.name : product.nameAm}
                    draggable={false}
                    referrerPolicy="no-referrer"
                    onClick={() => {
                      const now = Date.now();
                      if (now - lastTapTimeRef.current < 320) {
                        // Double-tap zoom toggle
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
                    className={`h-full w-full object-contain transition-transform duration-200 ${
                      zoomLevel === 1 ? 'cursor-zoom-in group-hover:scale-[1.02]' : ''
                    }`}
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-slate-100 p-6 text-center">
                    <Store className="h-12 w-12 text-slate-400" />
                    <p className="mt-2 text-sm font-semibold text-slate-700">
                      {language === 'en' ? product.name : product.nameAm}
                    </p>
                  </div>
                )}

                {/* SHEIN Top Urgency Tags on Photo */}
                <div className="absolute top-3 left-3 z-10 flex flex-col gap-1.5 pointer-events-none">
                  {discountPct && (
                    <span className="flex items-center gap-1 rounded bg-[#C83228] px-2.5 py-1 text-xs font-black text-white shadow-sm tabular-nums">
                      <Zap className="h-3.5 w-3.5 fill-white" />
                      -{discountPct}% OFF
                    </span>
                  )}
                  {product.badge && (
                    <span className="rounded bg-slate-950/85 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur-xs">
                      {product.badge}
                    </span>
                  )}
                </div>

                {/* Floating In-Card Zoom & Lightbox Dock (Restored & Enhanced) */}
                {product.images && product.images.length > 0 && (
                  <div className="absolute right-3 bottom-3 z-15 flex items-center gap-1.5">
                    <div className="flex items-center rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-sm tabular-nums">
                      {selectedImageIndex + 1} / {product.images.length}
                    </div>
                    <div className="flex items-center gap-0.5 rounded-lg border border-white/20 bg-black/80 p-0.5 text-white backdrop-blur-md shadow-md">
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
                        className="flex h-7 w-7 items-center justify-center rounded hover:bg-white/20"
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
                        className="flex h-7 w-7 items-center justify-center rounded hover:bg-white/20"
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
                        className="flex h-7 w-7 items-center justify-center rounded hover:bg-white/20"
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
                      className="absolute top-1/2 left-2 z-15 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200/50 bg-white/90 text-slate-800 shadow-sm backdrop-blur-xs hover:bg-white active:scale-95 transition"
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
                      className="absolute top-1/2 right-2 z-15 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200/50 bg-white/90 text-slate-800 shadow-sm backdrop-blur-xs hover:bg-white active:scale-95 transition"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>

              {/* Thumbnail Strip with Active Glow */}
              {product.images && product.images.length > 1 && (
                <div className="mt-2.5 flex w-full gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {product.images.map((image, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => {
                        setSelectedImageIndex(index);
                        setZoomLevel(1);
                        setZoomOffset({ x: 0, y: 0 });
                      }}
                      className={`h-14 w-11 sm:h-16 sm:w-13 shrink-0 overflow-hidden rounded-lg border-2 transition-all ${
                        selectedImageIndex === index
                          ? 'border-slate-950 ring-2 ring-slate-950/20'
                          : 'border-slate-200 opacity-60 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={image}
                        alt={`View ${index + 1}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              <p className="mt-1.5 px-2 text-center text-[11px] text-slate-500 leading-relaxed break-words">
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

          {/* Right Contiguous Purchase & Details Module */}
          <div className="flex flex-col lg:col-span-6">
            <div>
              {/* SHEIN Hallmark 1: FLASH SALE LIVE COUNTDOWN BANNER */}
              <div className="mb-3 flex items-center justify-between rounded-lg bg-gradient-to-r from-[#C83228] to-[#E04F44] px-3.5 py-2 text-white shadow-xs">
                <div className="flex items-center gap-1.5 text-xs font-black tracking-wide uppercase">
                  <Zap className="h-4 w-4 fill-white" />
                  <span>{language === 'en' ? 'Flash Sale' : 'የፍላሽ ቅናሽ'}</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-mono font-bold tabular-nums">
                  <Clock className="h-3.5 w-3.5" />
                  <span>
                    Ends in{' '}
                    <span className="rounded bg-black/30 px-1 py-0.5">
                      {String(countdown.hours).padStart(2, '0')}
                    </span>
                    :
                    <span className="rounded bg-black/30 px-1 py-0.5">
                      {String(countdown.minutes).padStart(2, '0')}
                    </span>
                    :
                    <span className="rounded bg-black/30 px-1 py-0.5">
                      {String(countdown.seconds).padStart(2, '0')}
                    </span>
                  </span>
                </div>
              </div>

              {/* Brand & Rating Summary */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  {product.brand || 'Belika Atelier'}
                </span>
                <button
                  type="button"
                  onClick={() => setDetailTab('reviews')}
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-900 tabular-nums hover:underline"
                >
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  <span>{product.rating ?? 4.9}</span>
                  <span className="text-slate-500">
                    ({product.reviewCount ?? product.reviews?.length ?? 28} reviews)
                  </span>
                </button>
              </div>

              {/* Product Title */}
              <h1 className="mt-1 font-display text-xl font-bold text-slate-950 sm:text-2xl">
                {language === 'en' ? product.name : product.nameAm}
              </h1>

              {/* Urgency Sold/Activity Badge */}
              <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-600">
                <span className="flex items-center gap-1 font-semibold text-rose-600">
                  <Flame className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />
                  <span>{product.soldCount ?? 26} ordered in last 24h</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 font-medium">98% Positive Feedback</span>
              </div>

              {/* Price & Discount Row */}
              <div className="mt-3 flex flex-wrap items-baseline gap-3 rounded-lg bg-slate-50 p-3 border border-slate-100">
                <p className="text-2xl font-black text-[#C83228] tabular-nums sm:text-3xl">
                  ETB {product.price.toLocaleString('en-US')}
                </p>
                {product.compareAtPrice && (
                  <span className="text-sm text-slate-400 line-through tabular-nums">
                    ETB {product.compareAtPrice.toLocaleString('en-US')}
                  </span>
                )}
                {discountPct && (
                  <span className="rounded bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700 tabular-nums">
                    -{discountPct}%
                  </span>
                )}
                <span
                  className={`ml-auto text-xs font-bold ${
                    inStock ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {inStock
                    ? selectedVariant && selectedVariant.stock <= 3
                      ? language === 'en'
                        ? `⚡ Only ${selectedVariant.stock} left in stock`
                        : `⚡ ${selectedVariant.stock} ብቻ ቀርቷል`
                      : language === 'en'
                        ? '✓ In Stock (Addis Ababa)'
                        : '✓ በክምችት አለ'
                    : t.outOfStock}
                </span>
              </div>

              {/* SHEIN Hallmark 2: CLAIMABLE COUPONS / VOUCHERS BAR */}
              <div className="mt-3 rounded-lg border border-dashed border-amber-300 bg-amber-50/60 p-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-bold text-amber-900">
                    <BadgePercent className="h-4 w-4 text-amber-600" />
                    <span>{language === 'en' ? 'Store Coupons' : 'የሱቁ ኩፖኖች'}</span>
                  </span>
                  <span className="text-[11px] text-amber-700 font-medium">
                    {language === 'en' ? 'Tap Claim to apply' : 'ለመቀበል ይንኩ'}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <div className="flex items-center justify-between gap-2 rounded bg-white px-2.5 py-1 border border-amber-200 text-xs shadow-2xs flex-1 min-w-[200px]">
                    <span className="font-semibold text-slate-900">
                      ETB 150 OFF (Orders &gt; 1,500)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleClaimCoupon('BELIKA150', 'ETB 150')}
                      disabled={claimedCoupons['BELIKA150']}
                      className={`rounded px-2 py-0.5 text-[11px] font-bold transition ${
                        claimedCoupons['BELIKA150']
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-600 text-white hover:bg-amber-700'
                      }`}
                    >
                      {claimedCoupons['BELIKA150'] ? '✓ Claimed' : 'Claim'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded bg-white px-2.5 py-1 border border-amber-200 text-xs shadow-2xs flex-1 min-w-[200px]">
                    <span className="font-semibold text-slate-900">
                      10% OFF New Belika Drop
                    </span>
                    <button
                      type="button"
                      onClick={() => handleClaimCoupon('VIP10', '10%')}
                      disabled={claimedCoupons['VIP10']}
                      className={`rounded px-2 py-0.5 text-[11px] font-bold transition ${
                        claimedCoupons['VIP10']
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-600 text-white hover:bg-amber-700'
                      }`}
                    >
                      {claimedCoupons['VIP10'] ? '✓ Claimed' : 'Claim'}
                    </button>
                  </div>
                </div>
              </div>

              {/* SHEIN Hallmark 3: PHOTO COLOR SWATCHES (With Real Garment Previews) */}
              <div className="mt-4">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-900">{t.colors}:</span>
                    <span className="font-semibold text-slate-700">{selectedColor || ''}</span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {colorOptionsForSize(selectedSize).length} colors available
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2.5">
                  {colorOptionsForSize(selectedSize).map((color) => {
                    const hex =
                      product.colorSwatches?.find(
                        (s) => s.name.toLowerCase() === color.toLowerCase(),
                      )?.hex ?? colorSwatchHex(color);
                    const active = selectedColor === color;
                    const imgIndex = resolveImageIndexForColor(product, color);
                    const thumbImg = product.images?.[imgIndex] ?? product.images?.[0];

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
                        className={`group relative flex items-center gap-2 rounded-lg border-2 p-1.5 transition-all ${
                          active
                            ? 'border-slate-950 bg-slate-50 ring-2 ring-slate-950/20'
                            : 'border-slate-200 bg-white hover:border-slate-400'
                        }`}
                      >
                        {thumbImg ? (
                          <img
                            src={thumbImg}
                            alt={color}
                            className="h-9 w-8 rounded object-cover border border-slate-200"
                          />
                        ) : (
                          <span
                            className="h-8 w-8 rounded-full border border-black/20"
                            style={{ backgroundColor: hex }}
                          />
                        )}
                        <div className="pr-1 text-left">
                          <p className="text-xs font-bold text-slate-900">{color}</p>
                          <span
                            className="inline-block h-2 w-2 rounded-full"
                            style={{ backgroundColor: hex }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SHEIN Hallmark 4: SIZE SELECTOR WITH TRUE-TO-SIZE & LOW STOCK BADGES */}
              <div className="mt-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-900">{t.chooseSize}:</span>
                    <span className="text-xs font-semibold text-slate-700">
                      {selectedSize || 'Select'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailTab('size-guide')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#C83228] hover:underline"
                  >
                    <Ruler className="h-3.5 w-3.5" />
                    <span>{language === 'en' ? 'Size Guide & Fit Finder' : 'የመጠን ሰንጠረዥ'}</span>
                  </button>
                </div>

                {/* SHEIN True-to-Size Confidence Strip */}
                <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="font-semibold">
                    {language === 'en'
                      ? '✨ 96% of shoppers say this fits True to Size'
                      : '✨ 96% ደንበኞች መጠኑ ትክክለኛ ልክ ነው ብለዋል'}
                  </span>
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
                        className={`relative min-h-[44px] min-w-[56px] rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition-all ${
                          active
                            ? 'border-slate-950 bg-slate-950 text-white shadow-sm'
                            : out
                              ? 'border-slate-200 bg-slate-100 text-slate-400 line-through'
                              : 'border-slate-200 bg-white text-slate-800 hover:border-slate-950'
                        }`}
                      >
                        <div>{size}</div>
                        {isLowStock && (
                          <span
                            className={`block text-[9px] font-black uppercase tracking-tight ${
                              active ? 'text-amber-300' : 'text-rose-600'
                            }`}
                          >
                            {stock} left
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SHEIN Hallmark 5: MODEL MEASUREMENTS CARD */}
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/80 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900">
                    {language === 'en' ? 'Model Specification' : 'የሞዴል መረጃ'}
                  </span>
                  <span className="rounded bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                    Wearing Size S
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-4 gap-2 text-center text-[11px]">
                  <div className="rounded bg-white p-1.5 border border-slate-100">
                    <p className="text-[10px] text-slate-500 uppercase">Height</p>
                    <p className="font-bold text-slate-900">172 cm</p>
                  </div>
                  <div className="rounded bg-white p-1.5 border border-slate-100">
                    <p className="text-[10px] text-slate-500 uppercase">Bust</p>
                    <p className="font-bold text-slate-900">84 cm</p>
                  </div>
                  <div className="rounded bg-white p-1.5 border border-slate-100">
                    <p className="text-[10px] text-slate-500 uppercase">Waist</p>
                    <p className="font-bold text-slate-900">62 cm</p>
                  </div>
                  <div className="rounded bg-white p-1.5 border border-slate-100">
                    <p className="text-[10px] text-slate-500 uppercase">Hips</p>
                    <p className="font-bold text-slate-900">90 cm</p>
                  </div>
                </div>
              </div>

              {/* Quantity Stepper & Stock Counter */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-900">Quantity:</span>
                  <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white shadow-2xs">
                    <button
                      type="button"
                      onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                      aria-label="Decrease quantity"
                      className="flex h-9 w-9 items-center justify-center text-slate-700 hover:bg-slate-100"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[32px] text-center text-xs font-bold tabular-nums">
                      {detailQty}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDetailQty((q) =>
                          selectedVariant ? Math.min(selectedVariant.stock, q + 1) : q + 1,
                        )
                      }
                      aria-label="Increase quantity"
                      className="flex h-9 w-9 items-center justify-center text-slate-700 hover:bg-slate-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-xs font-medium text-slate-600 tabular-nums">
                  {selectedVariant
                    ? selectedVariant.stock > 0
                      ? `${selectedVariant.stock} ${t.remaining}`
                      : t.outOfStock
                    : t.chooseVariant}
                </p>
              </div>

              {detailError && (
                <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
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
                    className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-900 transition-transform hover:border-slate-900 active:scale-95"
                  >
                    <Heart
                      onAnimationEnd={() => setHeartPop(false)}
                      className={`h-5 w-5 transition-transform duration-200 ${
                        isFavorite ? 'fill-[#C83228] text-[#C83228]' : ''
                      } ${heartPop ? 'animate-heart-pop' : ''}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (onAddToCart(product, selectedSize, selectedColor, detailQty, '')) {
                        onClose();
                        onOpenBagDrawer();
                      } else {
                        setDetailError(t.stockError);
                      }
                    }}
                    className="h-12 flex-1 rounded-xl border-2 border-slate-950 bg-white px-4 text-sm font-bold text-slate-950 transition-colors hover:bg-slate-50"
                  >
                    {t.addToCart}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (onAddToCart(product, selectedSize, selectedColor, detailQty, '')) {
                        onClose();
                        onGoToCheckout();
                      } else {
                        setDetailError(t.stockError);
                      }
                    }}
                    className="h-12 flex-1 rounded-xl bg-slate-950 px-4 text-sm font-bold text-white shadow-md transition-colors hover:bg-[#C83228]"
                  >
                    {t.buyNow}
                  </button>
                </div>
              )}

              {/* SHEIN Hallmark 6: ADDIS ABABA TRUST & DELIVERY GUARANTEES */}
              <div className="mt-5 grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-[11px] text-slate-600">
                <div className="flex items-start gap-2">
                  <Truck className="mt-0.5 h-4 w-4 shrink-0 text-slate-900" />
                  <span>
                    <strong className="block text-slate-900 font-bold">
                      {language === 'en' ? 'Fast Addis Delivery' : 'ፈጣን የአዲስ አበባ ማድረስ'}
                    </strong>
                    {language === 'en' ? 'Within 2-4 Hours across Addis' : 'ከ2-4 ሰዓት ውስጥ በሙሉ አዲስ አበባ'}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-900" />
                  <span>
                    <strong className="block text-slate-900 font-bold">
                      {language === 'en' ? '7-Day Size Exchange' : 'የ7 ቀን የልክ መቀየሪያ'}
                    </strong>
                    {language === 'en' ? 'Megenagna shop or courier' : 'በመገናኛ ሱቅ ወይም በኩሪየር'}
                  </span>
                </div>
              </div>

              {/* SHEIN Hallmark 7: FREQUENTLY BOUGHT TOGETHER BUNDLE */}
              {bundlePartner && (
                <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[#C83228]" />
                      {language === 'en' ? 'Frequently Bought Together' : 'አብረው የሚገዙ'}
                    </span>
                    <span className="rounded bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                      Save ETB 100 on Bundle
                    </span>
                  </div>

                  <div className="mt-3 flex items-center gap-3">
                    {/* Item 1 (This item) */}
                    <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
                      {product.images?.[0] && (
                        <img
                          src={product.images[0]}
                          alt={product.name}
                          className="h-full w-full object-cover"
                        />
                      )}
                      <span className="absolute bottom-0 inset-x-0 bg-slate-950/70 text-center text-[9px] font-bold text-white">
                        This Item
                      </span>
                    </div>

                    <Plus className="h-4 w-4 shrink-0 text-slate-400" />

                    {/* Item 2 (Partner item) */}
                    <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={includePartner}
                        onChange={(e) => setIncludePartner(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-slate-950 focus:ring-slate-950"
                      />
                      <div className="h-16 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
                        {bundlePartner.images?.[0] ? (
                          <img
                            src={bundlePartner.images[0]}
                            alt={bundlePartner.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Store className="h-4 w-4 text-slate-400" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900">
                          {language === 'en' ? bundlePartner.name : bundlePartner.nameAm}
                        </p>
                        <p className="text-xs font-bold text-[#C83228] tabular-nums">
                          + ETB {bundlePartner.price.toLocaleString('en-US')}
                        </p>
                      </div>
                    </label>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3">
                    <div>
                      <span className="text-[11px] text-slate-500">Bundle Price:</span>
                      <p className="text-sm font-black text-slate-950 tabular-nums">
                        ETB{' '}
                        {(
                          product.price +
                          (includePartner ? bundlePartner.price - 100 : 0)
                        ).toLocaleString('en-US')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddBundle}
                      className="rounded-lg bg-slate-950 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#C83228]"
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
                    <p className="mt-2 text-xs font-semibold text-emerald-700">
                      ✓ {bundleSuccessMessage}
                    </p>
                  )}
                </div>
              )}

              {/* PDP Information Tabs (Specs & Care, Size Guide, Reviews) */}
              <div className="mt-6 flex border-b border-slate-200">
                {(
                  [
                    { id: 'overview', label: language === 'en' ? 'Specs & Care' : 'ዝርዝር' },
                    { id: 'size-guide', label: language === 'en' ? 'Size & Fit Finder' : 'መጠን እና ልክ' },
                    {
                      id: 'reviews',
                      label: `${language === 'en' ? 'Reviews' : 'አስተያየት'} (${
                        product.reviewCount ?? product.reviews?.length ?? 0
                      })`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDetailTab(tab.id)}
                    className={`flex-1 border-b-2 py-2.5 text-xs font-bold transition-colors ${
                      detailTab === tab.id
                        ? 'border-slate-950 text-slate-950'
                        : 'border-transparent text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {detailTab === 'overview' && (
                <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-600">
                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 border border-slate-100">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400">
                        {language === 'en' ? 'Stretch Level' : 'መለጠጥ'}
                      </span>
                      <p className="font-semibold text-slate-900">
                        {product.category.toLowerCase().includes('jumpsuit') ||
                        product.category.toLowerCase().includes('active')
                          ? 'High Stretch (Contour Elastic)'
                          : 'Medium Comfort Stretch'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400">
                        {language === 'en' ? 'Sheerness' : 'ግልጽነት'}
                      </span>
                      <p className="font-semibold text-slate-900">100% Non-Sheer / Opaque</p>
                    </div>
                  </div>

                  <p className="font-bold text-slate-900">{t.sizeGuidanceTitle}</p>
                  <p>{language === 'en' ? product.sizeGuidance : product.sizeGuidanceAm}</p>

                  {product.fabric && (
                    <p>
                      <strong className="text-slate-900">
                        {language === 'en' ? 'Fabric:' : 'ጨርቅ:'}
                      </strong>{' '}
                      {product.fabric}
                    </p>
                  )}
                  {product.careInstructions && (
                    <p>
                      <strong className="text-slate-900">
                        {language === 'en' ? 'Care Instructions:' : 'አጠባበቅ:'}
                      </strong>{' '}
                      {product.careInstructions}
                    </p>
                  )}
                  <p className="text-slate-500">{t.photoHelp}</p>
                </div>
              )}

              {detailTab === 'size-guide' && (
                <div className="mt-4 space-y-4 text-xs">
                  {/* Interactive Size Estimator */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-bold text-slate-900 flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                        {language === 'en' ? 'Interactive Fit Finder' : 'የልክ አማካሪ'}
                      </span>
                      <span className="rounded-full bg-slate-950 px-2.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
                        {language === 'en' ? `Recommended: ${recommendedSize}` : `የሚመከር: ${recommendedSize}`}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <label className="text-[11px] font-medium text-slate-600">
                        Height (cm)
                        <input
                          type="number"
                          min={120}
                          max={215}
                          value={calcHeightCm}
                          onChange={(e) => setCalcHeightCm(e.target.value)}
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-900 tabular-nums"
                        />
                      </label>
                      <label className="text-[11px] font-medium text-slate-600">
                        Weight (kg)
                        <input
                          type="number"
                          min={30}
                          max={150}
                          value={calcWeightKg}
                          onChange={(e) => setCalcWeightKg(e.target.value)}
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-900 tabular-nums"
                        />
                      </label>
                      <label className="text-[11px] font-medium text-slate-600">
                        Fit Type
                        <select
                          value={calcFitPref}
                          onChange={(e) =>
                            setCalcFitPref(e.target.value as 'slim' | 'regular' | 'relaxed')
                          }
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-900"
                        >
                          <option value="slim">Slim Fit</option>
                          <option value="regular">Regular</option>
                          <option value="relaxed">Relaxed</option>
                        </select>
                      </label>
                    </div>
                  </div>

                  {/* Community Fit Scale */}
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      {language === 'en' ? 'Community Fit Scale' : 'የልክ ግምገማ'}
                    </span>
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setSizeUnit('cm')}
                        className={`rounded px-2.5 py-0.5 transition ${
                          sizeUnit === 'cm' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        CM
                      </button>
                      <button
                        type="button"
                        onClick={() => setSizeUnit('in')}
                        className={`rounded px-2.5 py-0.5 transition ${
                          sizeUnit === 'in' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        IN
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div style={{ width: `${fitStats.smallPct}%` }} className="bg-amber-400" />
                      <div style={{ width: `${fitStats.truePct}%` }} className="bg-slate-950" />
                      <div style={{ width: `${fitStats.largePct}%` }} className="bg-rose-500" />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-600 tabular-nums font-medium">
                      <span>Runs Small ({fitStats.smallPct}%)</span>
                      <span className="font-bold text-slate-950">
                        True to Size ({fitStats.truePct}%)
                      </span>
                      <span>Runs Large ({fitStats.largePct}%)</span>
                    </div>
                  </div>

                  {/* Measurement Chart */}
                  {product.category.toLowerCase().includes('shoe') ? (
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-slate-50">
                          <tr className="border-b border-slate-200 text-slate-500">
                            <th className="p-2">EU</th>
                            <th className="p-2">Foot ({sizeUnit})</th>
                            <th className="p-2">UK</th>
                            <th className="p-2">US</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 tabular-nums">
                          {SIZE_GUIDE_CHARTS.shoes.map((row) => (
                            <tr key={row.eu}>
                              <td className="p-2 font-bold text-slate-900">{row.eu}</td>
                              <td className="p-2">
                                {sizeUnit === 'cm' ? row.cm : convertCmTextToInches(row.cm)}
                              </td>
                              <td className="p-2">{row.uk}</td>
                              <td className="p-2">{row.usW}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-slate-50">
                          <tr className="border-b border-slate-200 text-slate-500">
                            <th className="p-2">Size</th>
                            <th className="p-2">Chest ({sizeUnit})</th>
                            <th className="p-2">Waist ({sizeUnit})</th>
                            <th className="p-2">Length ({sizeUnit})</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 tabular-nums">
                          {SIZE_GUIDE_CHARTS.apparel.map((row) => (
                            <tr key={row.size}>
                              <td className="p-2 font-bold text-slate-900">{row.size}</td>
                              <td className="p-2">
                                {sizeUnit === 'cm' ? row.chestCm : convertCmTextToInches(row.chestCm)}
                              </td>
                              <td className="p-2">
                                {sizeUnit === 'cm' ? row.waistCm : convertCmTextToInches(row.waistCm)}
                              </td>
                              <td className="p-2">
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

              {detailTab === 'reviews' && (
                <div className="mt-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-slate-900">
                      {language === 'en' ? 'Verified Shopper Reviews' : 'የደንበኞች አስተያየት'}
                    </p>
                    <div className="flex gap-1">
                      {(['all', 'runs-small', 'true-to-size', 'runs-large'] as const).map(
                        (tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => setReviewFilterFit(tag)}
                            className={`rounded px-2 py-1 text-[10px] font-bold ${
                              reviewFilterFit === tag
                                ? 'bg-slate-950 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {tag === 'all' ? 'All' : tag.replace(/-/g, ' ')}
                          </button>
                        ),
                      )}
                    </div>
                  </div>

                  {filteredProductReviews.length > 0 ? (
                    <ul className="space-y-2 border-b border-slate-200 pb-3">
                      {filteredProductReviews.slice(0, 5).map((rev) => (
                        <li key={rev.id} className="rounded-lg bg-slate-50 p-3 border border-slate-100">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900">{rev.author}</span>
                            <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                              ★ {rev.rating} · {rev.fit.replace(/-/g, ' ')}
                            </span>
                          </div>
                          <p className="mt-1 text-slate-600">{rev.comment}</p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="border-b border-slate-200 pb-3 text-slate-500">
                      {language === 'en' ? 'No reviews in this filter yet.' : 'ገና አስተያየት የለም።'}
                    </p>
                  )}

                  <form onSubmit={handleReviewSubmit} className="space-y-2">
                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        value={reviewAuthor}
                        onChange={(e) => setReviewAuthor(e.target.value)}
                        placeholder={language === 'en' ? 'Your name' : 'ስም'}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px]"
                      />
                      <select
                        value={reviewRating}
                        onChange={(e) => setReviewRating(Number(e.target.value))}
                        className="rounded border border-slate-300 bg-white px-2 py-1.5 text-[11px]"
                      >
                        <option value={5}>★★★★★ (5)</option>
                        <option value={4}>★★★★ (4)</option>
                        <option value={3}>★★★ (3)</option>
                      </select>
                      <select
                        value={reviewFit}
                        onChange={(e) => setReviewFit(e.target.value as ProductReview['fit'])}
                        className="rounded border border-slate-300 bg-white px-2 py-1.5 text-[11px]"
                      >
                        <option value="true-to-size">True to size</option>
                        <option value="runs-small">Runs small</option>
                        <option value="runs-large">Runs large</option>
                      </select>
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder={
                          language === 'en'
                            ? 'Share fit, stretch or fabric feedback…'
                            : 'ስለ ልኩ ወይም ጨርቁ አስተያየት ይጻፉ…'
                        }
                        className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px]"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-slate-950 px-3.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#C83228]"
                      >
                        {language === 'en' ? 'Post Review' : 'ላክ'}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sticky Mobile Bottom Buy Bar (SHEIN high-converting pattern) */}
        <div className="sticky right-0 bottom-0 left-0 z-20 border-t border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur-md sm:hidden">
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
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-900 transition-transform active:scale-95"
              >
                <Heart
                  onAnimationEnd={() => setHeartPop(false)}
                  className={`h-5 w-5 transition-transform duration-200 ${
                    isFavorite ? 'fill-[#C83228] text-[#C83228]' : 'text-slate-900'
                  } ${heartPop ? 'animate-heart-pop' : ''}`}
                />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onAddToCart(product, selectedSize, selectedColor, detailQty, '')) {
                    onClose();
                    onOpenBagDrawer();
                  } else {
                    setDetailError(t.stockError);
                  }
                }}
                className="h-11 flex-1 rounded-xl border-2 border-slate-950 bg-white text-xs font-bold text-slate-950 transition-colors active:scale-98 hover:bg-slate-50"
              >
                {t.addToCart}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onAddToCart(product, selectedSize, selectedColor, detailQty, '')) {
                    onClose();
                    onGoToCheckout();
                  } else {
                    setDetailError(t.stockError);
                  }
                }}
                className="h-11 flex-1 rounded-xl bg-slate-950 text-xs font-bold text-white shadow-md transition-colors active:scale-98 hover:bg-[#C83228]"
              >
                <span className="flex items-center justify-center gap-1.5">
                  <span>{t.buyNow}</span>
                  <span className="text-[10px] font-normal text-white/80 tabular-nums">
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
            backdropVisible ? 'bg-black/92 backdrop-blur-sm' : 'bg-black/0'
          } ${fullscreenPhase === 'closing' ? 'pointer-events-none' : ''}`}
        >
          {/* Top Fullscreen Toolbar */}
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute top-0 right-0 left-0 z-20 flex items-center justify-between px-4 py-3 text-white transition-opacity duration-200 sm:px-6 ${
              backdropVisible ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <div className="min-w-0 pr-4">
              <p className="truncate text-xs font-bold text-white/95 sm:text-sm">
                {language === 'en' ? product.name : product.nameAm}
              </p>
              <p className="text-[11px] text-white/65 tabular-nums">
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
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white transition hover:border-white hover:bg-white/15"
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
                className={`absolute top-1/2 left-3 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white transition hover:border-white hover:bg-black/85 sm:left-6 ${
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
                className={`absolute top-1/2 right-3 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white transition hover:border-white hover:bg-black/85 sm:right-6 ${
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
              <div className="flex max-w-full gap-2 overflow-x-auto px-2 py-1">
                {product.images.map((img, idx) => (
                  <button
                    key={`fs-thumb-${idx}`}
                    type="button"
                    onClick={() => {
                      setSelectedImageIndex(idx);
                      setFsZoom(1);
                      setFsOffset({ x: 0, y: 0 });
                    }}
                    className={`h-12 w-10 shrink-0 overflow-hidden rounded border-2 transition ${
                      selectedImageIndex === idx
                        ? 'border-white opacity-100 ring-2 ring-white/40'
                        : 'border-white/25 opacity-55 hover:opacity-90'
                    }`}
                  >
                    <img
                      src={img}
                      alt={`View ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1 rounded-full border border-white/25 bg-black/75 p-1 text-white backdrop-blur-md">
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
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/15"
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
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/15"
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
