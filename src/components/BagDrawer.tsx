import { useEffect, useState } from 'react';
import {
  Check,
  Heart,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  CartItem,
  COPY,
  FREE_DELIVERY_THRESHOLD,
  Language,
  Product,
  PromoCode,
} from '../data/belikaCatalog';

interface BagDrawerProps {
  open: boolean;
  language: Language;
  cartItems: CartItem[];
  products: Product[];
  promos: PromoCode[];
  promoInput: string;
  activePromo: PromoCode | null;
  promoDiscountAmount: number;
  cartSubtotal: number;
  cartCount: number;
  ordersCount: number;
  qualifiesFreeDelivery: boolean;
  freeDeliveryRemaining: number;
  freeDeliveryProgressPct: number;
  onClose: () => void;
  onViewOrders: () => void;
  onChangeQty: (itemId: string, diff: number) => void;
  onRemoveItem: (itemId: string) => void;
  onMoveToWishlist: (item: CartItem) => void;
  onPromoInputChange: (val: string) => void;
  onApplyPromo: (code?: string) => void;
  onQuickAddRecommendation: (product: Product) => void;
  onProceedToCheckout: () => void;
}

export function BagDrawer({
  open,
  language,
  cartItems,
  products,
  promos,
  promoInput,
  activePromo,
  promoDiscountAmount,
  cartSubtotal,
  cartCount,
  ordersCount,
  qualifiesFreeDelivery,
  freeDeliveryRemaining,
  freeDeliveryProgressPct,
  onClose,
  onViewOrders,
  onChangeQty,
  onRemoveItem,
  onMoveToWishlist,
  onPromoInputChange,
  onApplyPromo,
  onQuickAddRecommendation,
  onProceedToCheckout,
}: BagDrawerProps) {
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const t = COPY[language];
  const inBagProductIds = new Set(cartItems.map((c) => c.productId));
  const recommendations = products
    .filter((p) => p.status !== 'draft' && !inBagProductIds.has(p.id))
    .slice(0, cartItems.length === 0 ? 4 : 3);

  const finalTotal = Math.max(0, cartSubtotal - promoDiscountAmount);
  const markBroken = (key: string) =>
    setBrokenImages((prev) => (prev[key] ? prev : { ...prev, [key]: true }));

  return (
    <div
      className="animate-belika-fade fixed inset-0 z-50 flex justify-end bg-[#242024]/55 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="animate-belika-drawer-right flex h-full w-full max-w-md flex-col overflow-hidden border-l border-[#E7E1DA] bg-[#FFFFFF] shadow-2xl"
        aria-label="Shopping bag drawer"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E7E1DA] bg-[#FFFFFF] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[2px] bg-[#70243A] text-[#FFFFFF]">
              <ShoppingBag className="h-4 w-4 text-white" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#242024]">
                {t.bag}{' '}
                <span className="font-sans text-base font-bold tabular-nums lining-nums">
                  ({cartCount})
                </span>
              </h2>
              <p className="text-[11px] font-medium text-[#52525B]">Belika Boutique · Addis Ababa</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {ordersCount > 0 && (
              <button
                type="button"
                onClick={onViewOrders}
                className="min-h-[40px] rounded-[2px] border border-[#E7E1DA] bg-[#FAF7F2] px-3 py-1.5 text-[11px] font-semibold text-[#242024] transition-colors hover:border-[#70243A] tabular-nums"
              >
                {language === 'en' ? `Orders (${ordersCount})` : `ትዕዛዞች (${ordersCount})`}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close shopping bag"
              className="flex h-10 w-10 items-center justify-center rounded-[2px] border border-[#E7E1DA] bg-[#FFFFFF] text-[#242024] transition-colors hover:border-[#70243A] hover:text-[#70243A]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Free Delivery Progress Bar */}
        <div className="border-b border-[#E7E1DA] bg-[#FAF7F2] px-5 py-3">
          <div className="flex items-center justify-between text-xs font-semibold text-[#242024]">
            <span className="inline-flex items-center gap-1.5">
              <Truck className="h-4 w-4 text-[#70243A]" />
              {qualifiesFreeDelivery ? (
                <span className="flex items-center gap-1 font-semibold text-[#166534]">
                  <Check className="h-3.5 w-3.5 text-[#166534]" />
                  {language === 'en' ? 'Complimentary Addis Delivery Unlocked' : 'ነጻ የአዲስ አበባ ማድረስ ተከፍቷል'}
                </span>
              ) : language === 'en' ? (
                <span>
                  Add <strong className="font-bold text-[#70243A] tabular-nums">ETB {freeDeliveryRemaining.toLocaleString('en-US')}</strong> for Free Delivery
                </span>
              ) : (
                <span>
                  ለነጻ ማድረስ <strong className="font-bold text-[#70243A] tabular-nums">ETB {freeDeliveryRemaining.toLocaleString('en-US')}</strong> ቀርቷል
                </span>
              )}
            </span>
            <span className="font-mono text-[11px] text-[#52525B] tabular-nums">{freeDeliveryProgressPct}%</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                qualifiesFreeDelivery ? 'bg-[#166534]' : 'bg-[#70243A]'
              }`}
              style={{ width: `${Math.min(100, freeDeliveryProgressPct)}%` }}
            />
          </div>
        </div>

        {/* Cart Lines + Recommendations */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
          {cartItems.length === 0 ? (
            <div className="space-y-6 py-8">
              <div className="text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#E4CDD3] bg-[#F0E4E7]">
                  <ShoppingBag className="h-6 w-6 text-[#70243A]" />
                </div>
                <p className="mt-3 font-display text-lg font-semibold text-[#242024]">{t.emptyCart}</p>
                <p className="mx-auto mt-1 max-w-xs text-xs text-[#52525B]">
                  {language === 'en'
                    ? `Explore the collection and apply BELIKA10 for 10% off orders over ETB ${FREE_DELIVERY_THRESHOLD.toLocaleString('en-US')}.`
                    : 'በBELIKA10 10% ቅናሽ ወይም ከ5,000 ብር በላይ ነጻ ማድረስ ያግኙ።'}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-[2px] bg-[#70243A] px-5 py-2.5 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#57192C]"
                  >
                    {t.bannerButton}
                  </button>
                  {ordersCount > 0 && (
                    <button
                      type="button"
                      onClick={onViewOrders}
                      className="rounded-[2px] border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2.5 text-xs font-semibold text-[#242024] hover:border-[#242024] tabular-nums lining-nums"
                    >
                      {t.myOrders} <span className="font-sans font-bold">({ordersCount})</span>
                    </button>
                  )}
                </div>
              </div>

              {recommendations.length > 0 && (
                <div className="border-t border-[#E7E1DA] pt-5">
                  <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#52525B]">
                    {language === 'en' ? 'Curated Recommendations' : 'የተመረጡ ምርቶች'}
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {recommendations.map((rec) => {
                      const recSrc = rec.images?.[0];
                      const recKey = `empty-${rec.id}`;
                      return (
                        <div
                          key={`empty-rec-${rec.id}`}
                          className="flex flex-col justify-between rounded-[2px] border border-[#E7E1DA] bg-[#FFFFFF] p-2.5"
                        >
                          <div>
                            <div className="aspect-[3/4] w-full overflow-hidden bg-[#F4EFE8]">
                              {recSrc && !brokenImages[recKey] ? (
                                <img
                                  src={recSrc}
                                  alt={language === 'en' ? rec.name : rec.nameAm}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  onError={() => markBroken(recKey)}
                                  className="h-full w-full object-cover object-top"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center">
                                  <Store className="h-5 w-5 text-[#A1A1AA]" />
                                </div>
                              )}
                            </div>
                            <p className="mt-2 line-clamp-1 text-[11px] font-semibold text-[#242024]">
                              {language === 'en' ? rec.name : rec.nameAm}
                            </p>
                            <p className="text-xs font-bold text-[#242024] tabular-nums">
                              ETB {rec.price.toLocaleString('en-US')}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onQuickAddRecommendation(rec)}
                            className="mt-2 min-h-[36px] w-full rounded-[2px] bg-[#70243A] py-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#FFFFFF] transition-colors hover:bg-[#57192C]"
                          >
                            + {language === 'en' ? 'Add to Bag' : 'ጨምር'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              {cartItems.map((item) => {
                const product = products.find((p) => p.id === item.productId);
                if (!product) return null;
                return (
                  <div
                    key={`drawer-${item.id}`}
                    className="flex gap-3 rounded-[2px] border border-[#E7E1DA] bg-[#FFFFFF] p-3"
                  >
                    <div className="h-24 w-[72px] shrink-0 overflow-hidden border border-[#E7E1DA] bg-[#F4EFE8]">
                      {product.images?.[0] && !brokenImages[`line-${item.id}`] ? (
                        <img
                          src={product.images[0]}
                          alt={language === 'en' ? product.name : product.nameAm}
                          referrerPolicy="no-referrer"
                          onError={() => markBroken(`line-${item.id}`)}
                          className="h-full w-full object-cover object-top"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Store className="h-4 w-4 text-[#A1A1AA]" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 text-xs font-semibold leading-snug text-[#242024]">
                          {language === 'en' ? product.name : product.nameAm}
                        </p>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label="Remove item"
                          className="-mt-1.5 -mr-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] text-[#71717A] transition-colors hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#52525B]">
                        <span className="rounded-[2px] bg-[#FAF7F2] px-1.5 py-0.5 text-[10px] font-semibold text-[#242024]">
                          {language === 'en' ? 'Size' : 'መጠን'}{' '}
                          {language === 'am' && item.size.toLowerCase() === 'free size' ? 'ነጻ መጠን' : item.size}
                        </span>
                        {item.color && (
                          <span className="font-medium text-[#52525B]">
                            ·{' '}
                            {language === 'en'
                              ? item.color
                              : product.colorSwatches?.find((s) => s.name.toLowerCase() === item.color.toLowerCase())?.nameAm ||
                                product.imageLabelsAm?.[product.imageLabels?.findIndex((l) => l.toLowerCase() === item.color.toLowerCase()) ?? -1] ||
                                item.color}
                          </span>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center rounded-[2px] border border-[#E7E1DA] bg-[#FAF7F2]">
                          <button
                            type="button"
                            onClick={() => onChangeQty(item.id, -1)}
                            aria-label="Decrease"
                            className="flex h-8 w-8 items-center justify-center text-[#242024] transition-colors hover:bg-[#F0E4E7] hover:text-[#70243A]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="min-w-[28px] text-center text-xs font-bold text-[#242024] tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onChangeQty(item.id, 1)}
                            aria-label="Increase"
                            className="flex h-8 w-8 items-center justify-center text-[#242024] transition-colors hover:bg-[#F0E4E7] hover:text-[#70243A]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onMoveToWishlist(item)}
                            title={language === 'en' ? 'Save for later' : 'ለኋላ አስቀምጥ'}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-[2px] px-1.5 text-[11px] font-medium text-[#52525B] transition-colors hover:bg-[#F0E4E7]/60 hover:text-[#57192C]"
                          >
                            <Heart className="h-3 w-3" />
                            <span>{language === 'en' ? 'Save' : 'አስቀምጥ'}</span>
                          </button>
                          <span className="text-xs font-bold text-[#242024] tabular-nums">
                            ETB {(product.price * item.quantity).toLocaleString('en-US')}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Recommended Pair With Your Bag */}
              {recommendations.length > 0 && (
                <div className="border-t border-[#E7E1DA] pt-4">
                  <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#52525B]">
                    {language === 'en' ? 'Complete Your Look' : 'ከዚህ ጋር የሚሄዱ'}
                  </p>
                  <div className="space-y-2">
                    {recommendations.map((rec) => {
                      const recSrc = rec.images?.[0];
                      const recKey = `bag-${rec.id}`;
                      return (
                        <div
                          key={`bag-rec-${rec.id}`}
                          className="flex items-center justify-between gap-2.5 rounded-[2px] border border-[#E7E1DA] bg-[#FAF7F2] p-2"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="h-12 w-9 shrink-0 overflow-hidden border border-[#E7E1DA] bg-[#F4EFE8]">
                              {recSrc && !brokenImages[recKey] ? (
                                <img
                                  src={recSrc}
                                  alt={language === 'en' ? rec.name : rec.nameAm}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  onError={() => markBroken(recKey)}
                                  className="h-full w-full object-cover object-top"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center">
                                  <Store className="h-3.5 w-3.5 text-[#A1A1AA]" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="line-clamp-1 text-xs font-semibold text-[#242024]">
                                {language === 'en' ? rec.name : rec.nameAm}
                              </p>
                              <p className="text-[11px] font-bold text-[#52525B] tabular-nums">
                                ETB {rec.price.toLocaleString('en-US')}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onQuickAddRecommendation(rec)}
                            className="min-h-[34px] shrink-0 rounded-[2px] bg-[#70243A] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#FFFFFF] transition-colors hover:bg-[#57192C]"
                          >
                            + {language === 'en' ? 'Add' : 'ጨምር'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer with Coupon Bar & Checkout CTA */}
        {cartItems.length > 0 && (
          <div className="space-y-3 border-t border-[#E7E1DA] bg-[#FFFFFF] px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5 sm:pt-5">
            <div>
              <div className="flex gap-2">
                <input
                  value={promoInput}
                  onChange={(e) => onPromoInputChange(e.target.value.toUpperCase())}
                  placeholder={t.promoPlaceholder}
                  className="min-h-[38px] flex-1 rounded-[2px] border border-[#E5E7EB] bg-[#FAF7F2] px-3 text-xs font-semibold uppercase text-[#242024] focus:border-[#70243A] focus:bg-[#FFFFFF] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => onApplyPromo()}
                  className="rounded-[2px] bg-[#70243A] px-4 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#57192C]"
                >
                  {t.applyPromo}
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {promos
                  .filter((p) => p.active)
                  .slice(0, 3)
                  .map((p) => (
                    <button
                      key={`drawer-promo-${p.code}`}
                      type="button"
                      onClick={() => onApplyPromo(p.code)}
                      className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                        activePromo?.code === p.code
                          ? 'border-[#166534] bg-[#DCFCE7] text-[#166534]'
                          : 'border-[#E5E7EB] bg-[#FAF7F2] text-[#242024] hover:border-[#70243A]'
                      }`}
                    >
                      <Tag className="h-2.5 w-2.5 text-[#70243A]" />
                      <span>{p.code}</span>
                      {activePromo?.code === p.code && <Check className="h-2.5 w-2.5 text-[#166534]" />}
                    </button>
                  ))}
              </div>
            </div>

            <div className="space-y-1.5 border-t border-[#F4F4F5] pt-2.5 text-xs">
              <div className="flex justify-between text-[#52525B]">
                <span>{t.subtotal}</span>
                <span className="font-semibold text-[#242024] tabular-nums">
                  ETB {cartSubtotal.toLocaleString('en-US')}
                </span>
              </div>
              {promoDiscountAmount > 0 && activePromo && (
                <div className="flex justify-between font-semibold text-[#166534]">
                  <span>
                    {language === 'en' ? `Discount (${activePromo.code})` : `ቅናሽ (${activePromo.code})`}
                  </span>
                  <span className="tabular-nums">
                    −ETB {promoDiscountAmount.toLocaleString('en-US')}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#52525B]">
                <span>{language === 'en' ? 'Delivery (Addis Ababa)' : 'ማድረሻ (አዲስ አበባ)'}</span>
                <span className={`font-semibold tabular-nums ${qualifiesFreeDelivery ? 'text-[#166534]' : 'text-[#242024]'}`}>
                  {qualifiesFreeDelivery
                    ? language === 'en' ? 'FREE' : 'ነጻ'
                    : language === 'en' ? 'Calculated at checkout' : 'በክፍያ ላይ ይሰላል'}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] font-medium text-[#52525B]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#166534]" />
              <span>
                {language === 'en'
                  ? 'Cash on Delivery & Bank / Telebirr proof supported'
                  : 'COD፣ ቴሌብር፣ ቻፓ እና የባንክ ደረሰኝ ይቀበላል'}
              </span>
            </div>

            <button
              type="button"
              onClick={onProceedToCheckout}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[2px] bg-[#70243A] text-sm font-semibold text-[#FFFFFF] transition-colors hover:bg-[#57192C] active:scale-[0.99]"
            >
              <span>{language === 'en' ? 'Proceed to Checkout' : 'ወደ ክፍያ ቀጥል'}</span>
              <span>·</span>
              <span className="font-mono font-bold tabular-nums">
                ETB {finalTotal.toLocaleString('en-US')}
              </span>
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
