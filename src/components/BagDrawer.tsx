import React from 'react';
import { Heart, Minus, Plus, ShoppingBag, Store, Tag, Trash2, Truck, X } from 'lucide-react';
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

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
        aria-label="Shopping bag drawer"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E6E6E2] px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-[#111111]" />
            <h2 className="font-display text-xl font-bold text-[#111111] tabular-nums">
              {t.bag} ({cartCount})
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {ordersCount > 0 && (
              <button
                type="button"
                onClick={onViewOrders}
                className="border border-[#DCDCD7] bg-[#F7F7F5] px-2.5 py-1.5 text-[11px] font-semibold text-[#111111] hover:border-[#111111] tabular-nums"
              >
                {language === 'en' ? `Orders (${ordersCount})` : `ትዕዛዞች (${ordersCount})`}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close shopping bag"
              className="flex h-9 w-9 items-center justify-center border border-[#DCDCD7] bg-white text-[#111111] hover:border-[#111111]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Free Delivery Progress */}
        <div className="border-b border-[#E6E6E2] bg-[#F7F7F5] px-5 py-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#111111]">
            <span className="inline-flex items-center gap-1.5">
              <Truck className="h-3.5 w-3.5 text-[#C83228]" />
              {qualifiesFreeDelivery
                ? language === 'en'
                  ? 'Free Addis Ababa delivery unlocked!'
                  : 'ነጻ የአዲስ አበባ ማድረስ ተከፍቷል!'
                : language === 'en'
                  ? `ETB ${freeDeliveryRemaining.toLocaleString('en-US')} away from free delivery (ETB ${FREE_DELIVERY_THRESHOLD.toLocaleString('en-US')}+)`
                  : `ለነጻ ማድረስ ETB ${freeDeliveryRemaining.toLocaleString('en-US')} ቀርቷል`}
            </span>
            <span className="tabular-nums">{freeDeliveryProgressPct}%</span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-[#E6E6E2]">
            <div
              className="h-full bg-[#111111] transition-all duration-300"
              style={{ width: `${freeDeliveryProgressPct}%` }}
            />
          </div>
        </div>

        {/* Cart Lines + Recommendations */}
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {cartItems.length === 0 ? (
            <div className="space-y-6 py-8">
              <div className="text-center">
                <ShoppingBag className="mx-auto h-10 w-10 text-[#9E9E99]" />
                <p className="mt-3 text-sm font-medium text-[#111111]">{t.emptyCart}</p>
                <p className="mt-1 text-xs text-[#666664]">
                  {language === 'en'
                    ? 'Add pieces to unlock code BELIKA10 (10% off) or free Addis delivery at ETB 5,000+.'
                    : 'በBELIKA10 10% ቅናሽ ወይም ከ5,000 ብር በላይ ነጻ ማድረስ ያግኙ።'}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#C83228]"
                  >
                    {t.bannerButton}
                  </button>
                  {ordersCount > 0 && (
                    <button
                      type="button"
                      onClick={onViewOrders}
                      className="border border-[#111111] bg-white px-4 py-2.5 text-xs font-semibold text-[#111111]"
                    >
                      {t.myOrders} ({ordersCount})
                    </button>
                  )}
                </div>
              </div>

              {recommendations.length > 0 && (
                <div className="border-t border-[#E6E6E2] pt-5">
                  <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-[#5E5E5B]">
                    {language === 'en' ? 'Trending Right Now' : 'አሁን ተወዳጅ ምርቶች'}
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {recommendations.map((rec) => (
                      <div
                        key={`empty-rec-${rec.id}`}
                        className="flex flex-col justify-between border border-[#E6E6E2] bg-white p-2"
                      >
                        <div>
                          <div className="aspect-[3/4] w-full overflow-hidden bg-[#F7F7F5]">
                            {rec.images?.[0] && (
                              <img
                                src={rec.images[0]}
                                alt={rec.name}
                                className="h-full w-full object-cover"
                              />
                            )}
                          </div>
                          <p className="mt-1.5 line-clamp-1 text-[11px] font-semibold text-[#111111]">
                            {language === 'en' ? rec.name : rec.nameAm}
                          </p>
                          <p className="text-[11px] font-bold text-[#C83228] tabular-nums">
                            ETB {rec.price.toLocaleString('en-US')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onQuickAddRecommendation(rec)}
                          className="mt-2 w-full bg-[#111111] py-1.5 text-[10px] font-semibold text-white hover:bg-[#C83228]"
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
                    className="flex gap-3 border border-[#E6E6E2] bg-white p-3"
                  >
                    <div className="h-20 w-16 shrink-0 overflow-hidden bg-[#F7F7F5]">
                      {product.images?.[0] ? (
                        <img
                          src={product.images[0]}
                          alt={language === 'en' ? product.name : product.nameAm}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Store className="h-4 w-4 text-[#8A8A86]" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-[#111111]">
                          {language === 'en' ? product.name : product.nameAm}
                        </p>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label="Remove item"
                          className="text-[#8E8E89] hover:text-[#C83228]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#666664]">
                        {item.size} · {item.color}
                      </p>
                      {item.customNote && (
                        <p className="mt-1 bg-[#F7F7F5] px-2 py-0.5 text-[10px] text-[#4A4A48]">
                          {item.customNote}
                        </p>
                      )}
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center border border-[#DCDCD7] bg-[#F7F7F5]">
                          <button
                            type="button"
                            onClick={() => onChangeQty(item.id, -1)}
                            aria-label="Decrease"
                            className="flex h-7 w-7 items-center justify-center text-[#111111]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="min-w-[24px] text-center text-xs font-bold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onChangeQty(item.id, 1)}
                            aria-label="Increase"
                            className="flex h-7 w-7 items-center justify-center text-[#111111]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onMoveToWishlist(item)}
                            title={language === 'en' ? 'Save for later' : 'ለኋላ አስቀምጥ'}
                            className="inline-flex items-center gap-1 text-[10px] font-medium text-[#5E5E5B] hover:text-[#111111]"
                          >
                            <Heart className="h-3 w-3" />
                            <span>{language === 'en' ? 'Save' : 'አስቀምጥ'}</span>
                          </button>
                          <span className="text-xs font-bold text-[#111111] tabular-nums">
                            ETB {(product.price * item.quantity).toLocaleString('en-US')}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Recommended Add-Ons */}
              {recommendations.length > 0 && (
                <div className="border-t border-[#E6E6E2] pt-4">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#666664]">
                    {language === 'en' ? 'Pair With Your Bag' : 'ከዚህ ጋር የሚሄዱ'}
                  </p>
                  <div className="space-y-2">
                    {recommendations.map((rec) => (
                      <div
                        key={`bag-rec-${rec.id}`}
                        className="flex items-center justify-between gap-2.5 border border-[#E6E6E2] bg-[#F7F7F5] p-2"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="h-11 w-9 shrink-0 overflow-hidden bg-white">
                            {rec.images?.[0] && (
                              <img
                                src={rec.images[0]}
                                alt={rec.name}
                                className="h-full w-full object-cover"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-[11px] font-semibold text-[#111111]">
                              {language === 'en' ? rec.name : rec.nameAm}
                            </p>
                            <p className="text-[11px] font-bold text-[#C83228] tabular-nums">
                              ETB {rec.price.toLocaleString('en-US')}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onQuickAddRecommendation(rec)}
                          className="shrink-0 border border-[#111111] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#111111] hover:bg-[#111111] hover:text-white"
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

        {/* Footer */}
        {cartItems.length > 0 && (
          <div className="space-y-3 border-t border-[#E6E6E2] bg-white p-5">
            <div>
              <div className="flex gap-2">
                <input
                  value={promoInput}
                  onChange={(e) => onPromoInputChange(e.target.value.toUpperCase())}
                  placeholder={t.promoPlaceholder}
                  className="min-h-[38px] flex-1 border border-[#DCDCD7] bg-[#F7F7F5] px-3 text-xs font-semibold uppercase text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => onApplyPromo()}
                  className="border border-[#111111] px-4 text-xs font-semibold text-[#111111] hover:bg-[#111111] hover:text-white"
                >
                  {t.applyPromo}
                </button>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {promos
                  .filter((p) => p.active)
                  .slice(0, 3)
                  .map((p) => (
                    <button
                      key={`drawer-promo-${p.code}`}
                      type="button"
                      onClick={() => onApplyPromo(p.code)}
                      className="inline-flex items-center gap-1 border border-[#E6E6E2] bg-[#F7F7F5] px-2 py-0.5 text-[10px] font-semibold text-[#111111] hover:border-[#111111]"
                    >
                      <Tag className="h-2.5 w-2.5 text-[#C83228]" />
                      {p.code}
                    </button>
                  ))}
              </div>
            </div>

            <div className="space-y-1 border-t border-[#F0F0EC] pt-2.5 text-xs">
              <div className="flex justify-between text-[#5E5E5B]">
                <span>{t.subtotal}</span>
                <span className="font-semibold text-[#111111] tabular-nums">
                  ETB {cartSubtotal.toLocaleString('en-US')}
                </span>
              </div>
              {promoDiscountAmount > 0 && activePromo && (
                <div className="flex justify-between text-[#1F5E3B]">
                  <span>{activePromo.code}</span>
                  <span className="font-semibold tabular-nums">
                    −ETB {promoDiscountAmount.toLocaleString('en-US')}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onProceedToCheckout}
              className="min-h-[46px] w-full bg-[#111111] text-sm font-semibold text-white transition-colors hover:bg-[#C83228]"
            >
              {language === 'en' ? 'Proceed to Checkout' : 'ወደ ክፍያ ቀጥል'} · ETB{' '}
              {(cartSubtotal - promoDiscountAmount).toLocaleString('en-US')}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
