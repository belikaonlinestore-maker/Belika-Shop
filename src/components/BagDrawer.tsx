import React from 'react';
import {
  Check,
  Heart,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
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
  if (!open) return null;

  const t = COPY[language];
  const inBagProductIds = new Set(cartItems.map((c) => c.productId));
  const recommendations = products
    .filter((p) => p.status !== 'draft' && !inBagProductIds.has(p.id))
    .slice(0, cartItems.length === 0 ? 4 : 3);

  const finalTotal = Math.max(0, cartSubtotal - promoDiscountAmount);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs transition-opacity"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl sm:rounded-l-2xl overflow-hidden"
        aria-label="Shopping bag drawer"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950 text-white">
              <ShoppingBag className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 tabular-nums">
                {t.bag} ({cartCount})
              </h2>
              <p className="text-[11px] text-slate-500 font-medium">Belika Online Store Addis</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {ordersCount > 0 && (
              <button
                type="button"
                onClick={onViewOrders}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:border-slate-900 tabular-nums"
              >
                {language === 'en' ? `Orders (${ordersCount})` : `ትዕዛዞች (${ordersCount})`}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close shopping bag"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* SHEIN-Style Free Delivery Progress Bar */}
        <div className="border-b border-slate-100 bg-gradient-to-r from-amber-50 to-orange-50 px-5 py-3">
          <div className="flex items-center justify-between text-xs font-bold text-slate-900">
            <span className="inline-flex items-center gap-1.5">
              <Truck className="h-4 w-4 text-[#C83228]" />
              {qualifiesFreeDelivery ? (
                <span className="text-emerald-800 font-black flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                  {language === 'en' ? '🎉 Free Addis Ababa Delivery Unlocked!' : '🎉 ነጻ የአዲስ አበባ ማድረስ ተከፍቷል!'}
                </span>
              ) : language === 'en' ? (
                <span>
                  Add <strong className="text-[#C83228] font-black">ETB {freeDeliveryRemaining.toLocaleString('en-US')}</strong> for Free Delivery
                </span>
              ) : (
                <span>
                  ለነጻ ማድረስ <strong className="text-[#C83228] font-black">ETB {freeDeliveryRemaining.toLocaleString('en-US')}</strong> ቀርቷል
                </span>
              )}
            </span>
            <span className="tabular-nums font-mono text-slate-700">{freeDeliveryProgressPct}%</span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-amber-200/60">
            <div
              className={`h-full transition-all duration-500 rounded-full ${
                qualifiesFreeDelivery
                  ? 'bg-emerald-600'
                  : 'bg-gradient-to-r from-[#C83228] to-amber-500'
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
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-slate-100">
                  <ShoppingBag className="h-8 w-8 text-slate-400" />
                </div>
                <p className="mt-3 text-sm font-bold text-slate-900">{t.emptyCart}</p>
                <p className="mt-1 text-xs text-slate-500 max-w-xs mx-auto">
                  {language === 'en'
                    ? 'Explore our lookbook and apply coupon BELIKA10 for 10% off your entire order.'
                    : 'በBELIKA10 10% ቅናሽ ወይም ከ5,000 ብር በላይ ነጻ ማድረስ ያግኙ።'}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl bg-slate-950 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-[#C83228]"
                  >
                    {t.bannerButton}
                  </button>
                  {ordersCount > 0 && (
                    <button
                      type="button"
                      onClick={onViewOrders}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-900 hover:bg-slate-50"
                    >
                      {t.myOrders} ({ordersCount})
                    </button>
                  )}
                </div>
              </div>

              {recommendations.length > 0 && (
                <div className="border-t border-slate-100 pt-5">
                  <p className="mb-3 text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[#C83228]" />
                    {language === 'en' ? 'Trending Right Now' : 'አሁን ተወዳጅ ምርቶች'}
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {recommendations.map((rec) => (
                      <div
                        key={`empty-rec-${rec.id}`}
                        className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xs hover:shadow-sm transition"
                      >
                        <div>
                          <div className="aspect-[3/4] w-full overflow-hidden rounded-lg bg-slate-100">
                            {rec.images?.[0] && (
                              <img
                                src={rec.images[0]}
                                alt={rec.name}
                                className="h-full w-full object-cover"
                              />
                            )}
                          </div>
                          <p className="mt-2 line-clamp-1 text-[11px] font-bold text-slate-900">
                            {language === 'en' ? rec.name : rec.nameAm}
                          </p>
                          <p className="text-xs font-black text-[#C83228] tabular-nums">
                            ETB {rec.price.toLocaleString('en-US')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onQuickAddRecommendation(rec)}
                          className="mt-2 w-full rounded-lg bg-slate-950 py-1.5 text-[10px] font-bold text-white hover:bg-[#C83228] transition"
                        >
                          + {language === 'en' ? 'Add to Bag' : 'ጨምር'}
                        </button>
                      </div>
                    ))}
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
                    className="flex gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs"
                  >
                    <div className="h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100 border border-slate-100">
                      {product.images?.[0] ? (
                        <img
                          src={product.images[0]}
                          alt={language === 'en' ? product.name : product.nameAm}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Store className="h-4 w-4 text-slate-400" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-xs font-bold text-slate-900">
                          {language === 'en' ? product.name : product.nameAm}
                        </p>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label="Remove item"
                          className="text-slate-400 hover:text-rose-600 transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                          Size {item.size}
                        </span>
                        {item.color && (
                          <span className="text-slate-600 font-medium">· {item.color}</span>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center rounded-lg border border-slate-300 bg-slate-50">
                          <button
                            type="button"
                            onClick={() => onChangeQty(item.id, -1)}
                            aria-label="Decrease"
                            className="flex h-7 w-7 items-center justify-center text-slate-700 hover:bg-slate-200 rounded-l"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="min-w-[26px] text-center text-xs font-black tabular-nums text-slate-900">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onChangeQty(item.id, 1)}
                            aria-label="Increase"
                            className="flex h-7 w-7 items-center justify-center text-slate-700 hover:bg-slate-200 rounded-r"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onMoveToWishlist(item)}
                            title={language === 'en' ? 'Save for later' : 'ለኋላ አስቀምጥ'}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-900"
                          >
                            <Heart className="h-3 w-3" />
                            <span>{language === 'en' ? 'Save' : 'አስቀምጥ'}</span>
                          </button>
                          <span className="text-xs font-black text-slate-950 tabular-nums">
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
                <div className="border-t border-slate-100 pt-4">
                  <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {language === 'en' ? 'Pair With Your Bag' : 'ከዚህ ጋር የሚሄዱ'}
                  </p>
                  <div className="space-y-2">
                    {recommendations.map((rec) => (
                      <div
                        key={`bag-rec-${rec.id}`}
                        className="flex items-center justify-between gap-2.5 rounded-lg border border-slate-200 bg-slate-50/80 p-2"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="h-11 w-9 shrink-0 overflow-hidden rounded bg-white border border-slate-200">
                            {rec.images?.[0] && (
                              <img
                                src={rec.images[0]}
                                alt={rec.name}
                                className="h-full w-full object-cover"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-slate-900">
                              {language === 'en' ? rec.name : rec.nameAm}
                            </p>
                            <p className="text-[11px] font-black text-[#C83228] tabular-nums">
                              ETB {rec.price.toLocaleString('en-US')}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onQuickAddRecommendation(rec)}
                          className="shrink-0 rounded-md bg-slate-950 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#C83228] transition"
                        >
                          + {language === 'en' ? 'Add' : 'ጨምር'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer with Coupon Bar & Checkout CTA */}
        {cartItems.length > 0 && (
          <div className="space-y-3 border-t border-slate-200 bg-white p-4 sm:p-5">
            {/* Promo Code Input & Quick Coupons */}
            <div>
              <div className="flex gap-2">
                <input
                  value={promoInput}
                  onChange={(e) => onPromoInputChange(e.target.value.toUpperCase())}
                  placeholder={t.promoPlaceholder}
                  className="min-h-[38px] flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-bold uppercase text-slate-900 focus:border-slate-950 focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => onApplyPromo()}
                  className="rounded-lg bg-slate-950 px-4 text-xs font-bold text-white hover:bg-[#C83228] transition"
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
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold transition ${
                        activePromo?.code === p.code
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-950'
                      }`}
                    >
                      <Tag className="h-2.5 w-2.5 text-[#C83228]" />
                      <span>{p.code}</span>
                      {activePromo?.code === p.code && <Check className="h-2.5 w-2.5 text-emerald-600" />}
                    </button>
                  ))}
              </div>
            </div>

            {/* Price Breakdown */}
            <div className="space-y-1.5 border-t border-slate-100 pt-2.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>{t.subtotal}</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  ETB {cartSubtotal.toLocaleString('en-US')}
                </span>
              </div>
              {promoDiscountAmount > 0 && activePromo && (
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span>Discount ({activePromo.code})</span>
                  <span className="tabular-nums">
                    −ETB {promoDiscountAmount.toLocaleString('en-US')}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Delivery (Addis Ababa)</span>
                <span className={`font-bold tabular-nums ${qualifiesFreeDelivery ? 'text-emerald-700' : 'text-slate-900'}`}>
                  {qualifiesFreeDelivery ? 'FREE' : 'Calculated at checkout'}
                </span>
              </div>
            </div>

            {/* Trust badge */}
            <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 font-medium pt-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>Cash on Delivery & Telebirr accepted upon arrival</span>
            </div>

            {/* Primary Checkout CTA */}
            <button
              type="button"
              onClick={onProceedToCheckout}
              className="min-h-[48px] w-full rounded-xl bg-slate-950 text-sm font-bold text-white shadow-lg transition-all hover:bg-[#C83228] active:scale-[0.99] flex items-center justify-center gap-2"
            >
              <span>{language === 'en' ? 'Proceed to Checkout' : 'ወደ ክፍያ ቀጥል'}</span>
              <span>·</span>
              <span className="tabular-nums font-black font-mono">
                ETB {finalTotal.toLocaleString('en-US')}
              </span>
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
