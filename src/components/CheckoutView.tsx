import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Copy,
  ImagePlus,
  Lock,
  MapPin,
  MessageCircle,
  Minus,
  Navigation,
  Plus,
  RotateCcw,
  ShoppingBag,
  ShieldCheck,
  Store,
  Tag,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  ADDIS_SUBCITIES,
  AuthUser,
  BELIKA_SHOP_COORDS,
  BranchInfo,
  CartItem,
  computeDistanceKm,
  COPY,
  DELIVERY_PROVIDERS,
  DeliveryCoordinates,
  DeliveryProvider,
  estimateAddisDeliveryFee,
  ETHIOPIA_REGIONAL_CITIES,
  FREE_DELIVERY_THRESHOLD,
  getActivePaymentMethods,
  Language,
  OrderStatus,
  PaymentMethod,
  Product,
  PromoCode,
  StoreOrder,
} from '../data/belikaCatalog';
import {
  DeliveryAddressMap,
  SelectedDeliveryLocation,
} from './DeliveryAddressMap';

interface CheckoutViewProps {
  language: Language;
  currentUser: AuthUser | null;
  authToken?: string | null;
  submittingOrder?: boolean;
  cartItems: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  products: Product[];
  promos: PromoCode[];
  orders: StoreOrder[];
  activeBranchInfo: BranchInfo;
  activePromo: PromoCode | null;
  promoDiscountAmount: number;
  promoInput: string;
  qualifiesFreeDelivery: boolean;
  freeDeliveryRemaining: number;
  freeDeliveryProgressPct: number;
  effectiveDeliveryFee: number;
  orderTotalWithDelivery: number;
  orderNotice: { type: 'success' | 'error'; text: string } | null;

  customerName: string;
  customerPhone: string;
  customerEmail: string;
  saveProfileInfo: boolean;
  fulfillment: 'pickup' | 'delivery';
  deliveryProvider: DeliveryProvider;
  deliveryCity: string;
  customCityInput: string;
  deliverySubcity: string;
  deliveryAddress: string;
  deliveryLandmark: string;
  deliveryDistanceKm?: number;
  estimatedDeliveryFee: number;
  gpsLoading: boolean;
  paymentMethod: PaymentMethod;
  paymentReference: string;
  paymentProofImage: string | null;
  chapaConfigured?: boolean;

  onBackToShop: () => void;
  onChangeQty: (itemId: string, diff: number) => void;
  onRemoveItem: (itemId: string) => void;
  onOpenAuth: (mode: 'signin' | 'signup') => void;
  onOpenSupport: (orderId?: string) => void;

  onSetCustomerName: (v: string) => void;
  onSetCustomerPhone: (v: string) => void;
  onSetCustomerEmail: (v: string) => void;
  onSetSaveProfileInfo: (v: boolean) => void;
  onSetFulfillment: (v: 'pickup' | 'delivery') => void;
  onSetDeliveryProvider: (v: DeliveryProvider) => void;
  onSetDeliveryCity: (v: string) => void;
  onSetCustomCityInput: (v: string) => void;
  onSetDeliverySubcity: (v: string) => void;
  onSetDeliveryAddress: (v: string) => void;
  onSetDeliveryLandmark: (v: string) => void;
  onSetDeliveryCoords: (coords: DeliveryCoordinates) => void;
  onSetDeliveryZone: (zone: string) => void;
  onSetDeliveryDistanceKm: (km: number) => void;
  onSetEstimatedDeliveryFee: (fee: number) => void;
  onShareGps: () => void;
  onMapLocation: (loc: SelectedDeliveryLocation) => void;
  onSetPaymentMethod: (m: PaymentMethod) => void;
  onSetPaymentReference: (v: string) => void;
  onSelectPaymentProof: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClearPaymentProof: () => void;
  onSetPromoInput: (v: string) => void;
  onApplyPromo: (code?: string) => void;
  onSubmitOrder: (e: React.FormEvent) => void;
  onViewOrderReceipt: (order: StoreOrder) => void;
  onReorder: (order: StoreOrder) => void;
  onCopyText: (value: string, label: string) => void;
  orderStatusLabel: (status: OrderStatus) => string;
  renderOrderStepper: (status: OrderStatus) => React.ReactNode;
}

export function CheckoutView({
  language,
  currentUser,
  authToken,
  submittingOrder = false,
  cartItems,
  cartCount,
  cartSubtotal,
  products,
  promos,
  orders,
  activeBranchInfo,
  activePromo,
  promoDiscountAmount,
  promoInput,
  qualifiesFreeDelivery,
  freeDeliveryRemaining,
  freeDeliveryProgressPct,
  effectiveDeliveryFee,
  orderTotalWithDelivery,
  orderNotice,
  customerName,
  customerPhone,
  customerEmail,
  saveProfileInfo,
  fulfillment,
  deliveryProvider,
  deliveryCity,
  customCityInput,
  deliverySubcity,
  deliveryAddress,
  deliveryLandmark,
  deliveryDistanceKm,
  estimatedDeliveryFee,
  gpsLoading: _gpsLoading,
  paymentMethod,
  paymentReference,
  paymentProofImage,
  chapaConfigured = false,
  onBackToShop,
  onChangeQty,
  onRemoveItem,
  onOpenAuth,
  onOpenSupport,
  onSetCustomerName,
  onSetCustomerPhone,
  onSetCustomerEmail,
  onSetSaveProfileInfo,
  onSetFulfillment,
  onSetDeliveryProvider,
  onSetDeliveryCity,
  onSetCustomCityInput,
  onSetDeliverySubcity,
  onSetDeliveryAddress,
  onSetDeliveryLandmark,
  onSetDeliveryCoords,
  onSetDeliveryZone,
  onSetDeliveryDistanceKm,
  onSetEstimatedDeliveryFee,
  onShareGps: _onShareGps,
  onMapLocation,
  onSetPaymentMethod,
  onSetPaymentReference,
  onSelectPaymentProof,
  onClearPaymentProof,
  onSetPromoInput,
  onApplyPromo,
  onSubmitOrder,
  onViewOrderReceipt,
  onReorder,
  onCopyText,
  orderStatusLabel,
  renderOrderStepper,
}: CheckoutViewProps) {
  const t = COPY[language];
  const [orderFilter, setOrderFilter] = useState<'all' | OrderStatus>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const filteredOrders =
    orderFilter === 'all' ? orders : orders.filter((o) => o.status === orderFilter);

  const activePaymentMethods = getActivePaymentMethods(activeBranchInfo, language, chapaConfigured);
  const selectedPaymentOption =
    activePaymentMethods.find((m) => m.id === paymentMethod) ?? null;

  useEffect(() => {
    if (!activePaymentMethods.some((m) => m.id === paymentMethod)) {
      onSetPaymentMethod('cod');
    }
  }, [activePaymentMethods, paymentMethod, onSetPaymentMethod]);

  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [paymentVerifyResult, setPaymentVerifyResult] = useState<{
    verified: boolean;
    queuedForMerchantReview?: boolean;
    gatewayTransactionId?: string;
    verifiedAmount: number;
    timestamp: string;
    message?: string;
  } | null>(null);
  const [verifyErrorMsg, setVerifyErrorMsg] = useState<string | null>(null);
  const [initializingChapa, setInitializingChapa] = useState(false);
  const [chapaCheckoutUrl, setChapaCheckoutUrl] = useState<string | null>(null);
  const [chapaInitError, setChapaInitError] = useState<string | null>(null);

  const handleInitializeChapa = async () => {
    if (!currentUser) {
      setChapaInitError(
        language === 'en'
          ? 'Please sign in first to launch Chapa checkout.'
          : 'ቻፓ ክፍያ ለመክፈት እባክዎ መጀመሪያ ይግቡ።',
      );
      return;
    }
    setInitializingChapa(true);
    setChapaInitError(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/payments/chapa/initialize', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          amount: orderTotalWithDelivery,
          customerName,
          customerEmail,
          customerPhone,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        checkoutUrl?: string;
        txRef?: string;
        error?: string;
      };
      if (!res.ok || !data.checkoutUrl || !data.txRef) {
        setChapaInitError(data.error || 'Could not start Chapa payment session.');
        return;
      }
      onSetPaymentReference(data.txRef);
      setPaymentVerifyResult(null);
      setVerifyErrorMsg(null);
      setChapaCheckoutUrl(data.checkoutUrl);
    } catch {
      setChapaInitError('Network error while connecting to Chapa.');
    } finally {
      setInitializingChapa(false);
    }
  };

  const handleRunVerifyPayment = async () => {
    if (!currentUser) {
      setVerifyErrorMsg(
        language === 'en'
          ? 'Please sign in first to validate a transfer reference.'
          : 'የክፍያ ማረጋገጫ ቁጥር ለመመርመር እባክዎ መጀመሪያ ይግቡ።',
      );
      return;
    }
    if (!paymentReference.trim()) {
      setVerifyErrorMsg(
        language === 'en'
          ? 'Please enter a reference number first.'
          : 'እባክዎ መጀመሪያ የክፍያ ማረጋገጫ ቁጥር ያስገቡ።',
      );
      return;
    }
    setIsVerifyingPayment(true);
    setVerifyErrorMsg(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/payments/verify', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          paymentMethod,
          paymentReference: paymentReference.trim(),
          expectedAmount: orderTotalWithDelivery,
        }),
      });
      const data = await res.json();
      if (res.ok && data.verified) {
        setPaymentVerifyResult({
          verified: true,
          gatewayTransactionId: data.gatewayTransactionId,
          verifiedAmount: data.verifiedAmount,
          timestamp: data.timestamp,
          message: data.message,
        });
        setVerifyErrorMsg(null);
      } else if (res.ok && data.queuedForMerchantReview) {
        setPaymentVerifyResult({
          verified: false,
          queuedForMerchantReview: true,
          verifiedAmount: data.verifiedAmount,
          timestamp: data.timestamp,
          message: data.message,
        });
        setVerifyErrorMsg(null);
      } else {
        setPaymentVerifyResult(null);
        setVerifyErrorMsg(data.error || 'Payment reference check failed.');
      }
    } catch {
      setPaymentVerifyResult(null);
      setVerifyErrorMsg('Could not reach Belika payment server.');
    } finally {
      setIsVerifyingPayment(false);
    }
  };

  const handleCopyAccount = (val: string, label: string) => {
    onCopyText(val, label);
    setCopiedKey(label);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  return (
    <main className="mx-auto max-w-[1280px] px-4 py-6 pb-20 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E6E2] pb-4">
        <div>
          <button
            type="button"
            onClick={onBackToShop}
            className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E5E5B] hover:text-[#111111]"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>{t.backToShop}</span>
          </button>
          <h1 className="font-display text-3xl font-semibold text-[#111111]">
            {t.cartTitle}
          </h1>
        </div>
        <span className="text-xs font-semibold uppercase tracking-wider text-[#5E5E5B] tabular-nums">
          {cartCount} {language === 'en' ? 'items in bag' : 'እቃ'}
        </span>
      </div>

      {orderNotice && (
        <div
          className={`mb-6 border p-4 text-sm font-medium ${
            orderNotice.type === 'success'
              ? 'border-[#B9DEC7] bg-[#F2FAF5] text-[#1F5E3B]'
              : 'border-[#F2C6C2] bg-[#FDF2F2] text-[#C83228]'
          }`}
        >
          {orderNotice.text}
        </div>
      )}

      {cartItems.length === 0 ? (
        <div className="border border-[#E6E6E2] bg-[#F7F7F5] p-12 text-center">
          <ShoppingBag className="mx-auto h-10 w-10 text-[#9E9E99]" />
          <p className="mt-3 text-sm text-[#5E5E5B]">{t.emptyCart}</p>
          <button
            type="button"
            onClick={onBackToShop}
            className="mt-5 min-h-[44px] bg-[#111111] px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#C83228]"
          >
            {t.bannerButton}
          </button>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left: Bag Items */}
          <div className="space-y-3 lg:col-span-6">
            <div className="border border-[#E6E6E2] bg-[#F7F7F5] p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-[#111111]">
                <span className="inline-flex items-center gap-1.5">
                  <Truck className="h-4 w-4 text-[#C83228]" />
                  {qualifiesFreeDelivery
                    ? language === 'en'
                      ? 'Unlocked: Free Addis Ababa Delivery!'
                      : 'ነጻ የአዲስ አበባ ማድረስ ተከፍቷል!'
                    : language === 'en'
                      ? `Add ETB ${freeDeliveryRemaining.toLocaleString('en-US')} for Free Addis Delivery (ETB ${FREE_DELIVERY_THRESHOLD.toLocaleString('en-US')}+)`
                      : `ለነጻ ማድረስ ETB ${freeDeliveryRemaining.toLocaleString('en-US')} ይጨምሩ`}
                </span>
                <span className="tabular-nums">{freeDeliveryProgressPct}%</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden bg-[#E6E6E2]">
                <div
                  className="h-full bg-[#111111] transition-all duration-300"
                  style={{ width: `${freeDeliveryProgressPct}%` }}
                />
              </div>
            </div>

            {cartItems.map((item) => {
              const product = products.find((candidate) => candidate.id === item.productId);
              if (!product) return null;
              return (
                <div
                  key={item.id}
                  className="flex gap-4 border border-[#E6E6E2] bg-white p-4"
                >
                  <div className="h-28 w-22 shrink-0 overflow-hidden bg-[#F7F7F5]">
                    {product.images?.[0] ? (
                      <img
                        src={product.images[0]}
                        alt={language === 'en' ? product.name : product.nameAm}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Store className="h-6 w-6 text-[#8A8A86]" />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-[#111111] sm:text-base">
                          {language === 'en' ? product.name : product.nameAm}
                        </h3>
                        <p className="mt-0.5 text-xs text-[#666664]">
                          {t.sizes}: {item.size} · {item.color}
                        </p>
                        {item.customNote && (
                          <p className="mt-1 bg-[#F7F7F5] px-2 py-0.5 text-[11px] font-medium text-[#4A4A48]">
                            {language === 'en' ? 'Custom fit:' : 'ልዩ ማስታወሻ:'} {item.customNote}
                          </p>
                        )}
                      </div>
                      <span className="text-sm font-bold text-[#111111] tabular-nums">
                        ETB {(product.price * item.quantity).toLocaleString('en-US')}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <div className="inline-flex items-center border border-[#DCDCD7] bg-[#F7F7F5]">
                        <button
                          type="button"
                          onClick={() => onChangeQty(item.id, -1)}
                          aria-label="Decrease quantity"
                          className="flex min-h-[36px] min-w-[36px] items-center justify-center text-[#111111]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[28px] text-center text-xs font-bold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onChangeQty(item.id, 1)}
                          aria-label="Increase quantity"
                          className="flex min-h-[36px] min-w-[36px] items-center justify-center text-[#111111]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.id)}
                        className="inline-flex min-h-[36px] items-center gap-1 px-2 text-xs font-semibold text-[#C83228] hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t.remove}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Checkout Form */}
          <form
            onSubmit={onSubmitOrder}
            className="h-fit border border-[#E6E6E2] bg-white p-5 sm:p-6 lg:col-span-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E6E2] pb-3">
              <h2 className="font-display text-2xl font-semibold text-[#111111]">
                {t.orderRequest}
              </h2>
              <button
                type="button"
                onClick={() => onOpenSupport(undefined)}
                className="inline-flex items-center gap-1.5 border border-[#DCDCD7] bg-[#F7F7F5] px-3 py-1.5 text-[11px] font-semibold text-[#111111] hover:border-[#111111]"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#C83228]" />
                <span>{language === 'en' ? 'Customer Support' : 'የደንበኛ ድጋፍ'}</span>
              </button>
            </div>

            {!currentUser ? (
              <div className="mt-4 border border-[#E6E6E2] bg-[#F7F7F5] p-3.5 text-xs">
                <div className="flex items-start gap-2.5">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#C83228]" />
                  <div className="flex-1">
                    <p className="font-bold text-[#111111]">
                      {language === 'en'
                        ? 'Account required to place an order'
                        : 'ትዕዛዝ ለማስገባት መለያ ያስፈልጋል'}
                    </p>
                    <p className="mt-0.5 text-[#5E5E5B]">
                      {language === 'en'
                        ? 'Browsing is open to all. Sign up or sign in to confirm delivery and track your order.'
                        : 'እንደ እንግዳ ማየት ይችላሉ፤ ለማዘዝ ግን በስልክ ወይም ኢሜይል ይግቡ።'}
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenAuth('signup')}
                        className="bg-[#111111] px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        {language === 'en' ? 'Create Account' : 'መለያ ፍጠር'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAuth('signin')}
                        className="border border-[#111111] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#111111]"
                      >
                        {language === 'en' ? 'Sign In' : 'ግባ'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-3 border border-[#B9DEC7] bg-[#F2FAF5] px-3 py-2 text-xs font-semibold text-[#1F5E3B]">
                ✓ {language === 'en' ? 'Ordering as' : 'በስም'} {currentUser.name} ({currentUser.identifier})
              </p>
            )}

            <div className="mt-4 space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#111111]">
                    {t.customerName}
                  </label>
                  <input
                    value={customerName}
                    onChange={(e) => onSetCustomerName(e.target.value)}
                    placeholder={t.customerName}
                    className="min-h-[42px] w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3.5 text-sm text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#111111]">
                    {t.customerPhone}
                  </label>
                  <input
                    value={customerPhone}
                    onChange={(e) => onSetCustomerPhone(e.target.value)}
                    placeholder="09..."
                    type="tel"
                    className="min-h-[42px] w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3.5 text-sm text-[#111111] tabular-nums focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#111111]">
                  {language === 'en' ? 'Email (optional)' : 'ኢሜይል (አማራጭ)'}
                </label>
                <input
                  value={customerEmail}
                  onChange={(e) => onSetCustomerEmail(e.target.value)}
                  placeholder="name@example.com"
                  type="email"
                  className="min-h-[40px] w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3.5 text-sm text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[#5E5E5B]">
                <input
                  type="checkbox"
                  checked={saveProfileInfo}
                  onChange={(e) => onSetSaveProfileInfo(e.target.checked)}
                  className="h-4 w-4 accent-[#111111]"
                />
                <span>
                  {language === 'en'
                    ? 'Save my contact & city address for faster checkout'
                    : 'ለቀጣይ ግዢ ስሜን እና አድራሻዬን አስቀምጥ'}
                </span>
              </label>

              {/* Fulfillment Toggle */}
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[#111111]">
                  {t.fulfillment}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(['delivery', 'pickup'] as const).map((choice) => (
                    <button
                      key={choice}
                      type="button"
                      onClick={() => onSetFulfillment(choice)}
                      className={`min-h-[42px] border px-3 py-2 text-xs font-semibold transition-colors ${
                        fulfillment === choice
                          ? 'border-[#111111] bg-[#111111] text-white'
                          : 'border-[#DCDCD7] bg-white text-[#111111] hover:border-[#111111]'
                      }`}
                    >
                      {choice === 'pickup' ? t.pickup : t.delivery}
                    </button>
                  ))}
                </div>
              </div>

              {fulfillment === 'delivery' && (
                <div className="space-y-3 border border-[#E6E6E2] bg-[#F7F7F5] p-3.5">
                  <div>
                    <span className="mb-1.5 block text-xs font-semibold text-[#111111]">
                      {language === 'en' ? 'Delivery Partner' : 'የማድረሻ አገልግሎት'}
                    </span>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {DELIVERY_PROVIDERS.map((prov) => (
                        <button
                          key={prov.id}
                          type="button"
                          onClick={() => onSetDeliveryProvider(prov.id)}
                          className={`border p-2 text-left text-[11px] transition-colors ${
                            deliveryProvider === prov.id
                              ? 'border-[#111111] bg-[#111111] text-white'
                              : 'border-[#DCDCD7] bg-white text-[#111111]'
                          }`}
                        >
                          <p className="truncate font-bold">
                            {language === 'en' ? prov.label : prov.labelAm}
                          </p>
                          <p
                            className={`mt-0.5 truncate text-[10px] ${
                              deliveryProvider === prov.id ? 'text-[#D4D4D0]' : 'text-[#666664]'
                            }`}
                          >
                            {language === 'en' ? prov.note : prov.noteAm}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#111111]">
                        {language === 'en' ? 'City / Region' : 'ከተማ / ክልል'}
                      </label>
                      <select
                        value={deliveryCity}
                        onChange={(e) => {
                          const nextCity = e.target.value;
                          onSetDeliveryCity(nextCity);
                          if (nextCity !== 'Addis Ababa') {
                            onSetEstimatedDeliveryFee(280);
                            onSetDeliveryZone(nextCity === 'Other' ? 'Regional Ethiopia' : nextCity);
                            if (deliveryProvider !== 'regional-parcel') {
                              onSetDeliveryProvider('regional-parcel');
                            }
                          }
                        }}
                        className="min-h-[40px] w-full border border-[#DCDCD7] bg-white px-3 text-xs font-semibold text-[#111111]"
                      >
                        <option value="Addis Ababa">Addis Ababa (አዲስ አበባ)</option>
                        {ETHIOPIA_REGIONAL_CITIES.map((city) => (
                          <option key={city.id} value={city.label}>
                            {language === 'en' ? city.label : `${city.labelAm} (${city.label})`}
                          </option>
                        ))}
                      </select>
                    </div>

                    {deliveryCity === 'Addis Ababa' ? (
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#111111]">
                          {language === 'en' ? 'Addis Subcity' : 'ክፍለ ከተማ'}
                        </label>
                        <select
                          value={deliverySubcity}
                          onChange={(e) => {
                            const sub = ADDIS_SUBCITIES.find((s) => s.label === e.target.value);
                            onSetDeliverySubcity(e.target.value);
                            if (sub) {
                              const dist = computeDistanceKm(BELIKA_SHOP_COORDS, sub.coords);
                              onSetDeliveryCoords(sub.coords);
                              onSetDeliveryDistanceKm(dist);
                              onSetEstimatedDeliveryFee(estimateAddisDeliveryFee(dist));
                              onSetDeliveryZone(sub.label);
                              if (!deliveryAddress.trim()) {
                                onSetDeliveryAddress(`${sub.label} Subcity, Addis Ababa`);
                              }
                            }
                          }}
                          className="min-h-[40px] w-full border border-[#DCDCD7] bg-white px-3 text-xs font-semibold text-[#111111]"
                        >
                          {ADDIS_SUBCITIES.map((s) => (
                            <option key={s.id} value={s.label}>
                              {language === 'en' ? s.label : s.labelAm}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : deliveryCity === 'Other' ? (
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#111111]">
                          {language === 'en' ? 'Specify City / Town' : 'ከተማውን ይጻፉ'}
                        </label>
                        <input
                          value={customCityInput}
                          onChange={(e) => onSetCustomCityInput(e.target.value)}
                          placeholder="e.g. Debre Birhan, Kombolcha…"
                          className="min-h-[40px] w-full border border-[#DCDCD7] bg-white px-3 text-xs text-[#111111]"
                        />
                      </div>
                    ) : (
                      <div className="flex items-end">
                        <p className="w-full border border-[#DCDCD7] bg-white px-3 py-2.5 text-[11px] font-medium text-[#111111]">
                          Regional dispatch via bus/courier · Est. ETB 280
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 pt-1 text-xs font-semibold text-[#111111]">
                    <MapPin className="h-3.5 w-3.5 text-[#C83228]" />
                    <span>
                      {language === 'en'
                        ? 'Pin Delivery Location on Google Maps'
                        : 'በGoogle Maps የማድረሻ ቦታዎን ይምረጡ'}
                    </span>
                  </div>

                  <DeliveryAddressMap
                    language={language}
                    address={deliveryAddress}
                    focusCoords={
                      deliveryCity === 'Addis Ababa'
                        ? ADDIS_SUBCITIES.find((s) => s.label === deliverySubcity)?.coords ?? null
                        : null
                    }
                    onLocationChange={onMapLocation}
                  />

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#111111]">
                      {t.deliveryAddress}
                    </label>
                    <input
                      value={deliveryAddress}
                      onChange={(e) => onSetDeliveryAddress(e.target.value)}
                      placeholder={t.deliveryAddress}
                      className="min-h-[42px] w-full border border-[#DCDCD7] bg-white px-3.5 text-sm text-[#111111] focus:border-[#111111] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#111111]">
                      {t.deliveryLandmark}
                    </label>
                    <input
                      value={deliveryLandmark}
                      onChange={(e) => onSetDeliveryLandmark(e.target.value)}
                      placeholder={t.deliveryLandmark}
                      className="min-h-[42px] w-full border border-[#DCDCD7] bg-white px-3.5 text-sm text-[#111111] focus:border-[#111111] focus:outline-none"
                    />
                  </div>
                  <p className="text-[11px] text-[#666664]">{t.deliveryFeeNote}</p>
                </div>
              )}

              {/* Ethiopian Payment Methods + 1-Click Account Copy */}
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[#111111]">
                  {t.paymentMethodLabel}
                </span>
                <div className="grid gap-2 sm:grid-cols-3">
                  {activePaymentMethods.map((method) => (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => onSetPaymentMethod(method.id)}
                      className={`min-h-[40px] border px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                        paymentMethod === method.id
                          ? 'border-[#111111] bg-[#111111] text-white'
                          : 'border-[#DCDCD7] bg-[#F7F7F5] text-[#111111] hover:border-[#111111]'
                      }`}
                    >
                      {method.label}
                    </button>
                  ))}
                </div>

                {selectedPaymentOption &&
                  selectedPaymentOption.id !== 'cod' &&
                  (selectedPaymentOption.account || selectedPaymentOption.id === 'chapa') && (
                    <div className="mt-2 space-y-2 border border-[#E6E6E2] bg-[#F7F7F5] p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-[#111111]">
                          {selectedPaymentOption.id === 'chapa'
                            ? language === 'en'
                              ? 'Chapa Live Reference Verification'
                              : 'ቻፓ ቀጥታ የክፍያ ማረጋገጫ'
                            : selectedPaymentOption.id === 'telebirr'
                              ? 'Telebirr Merchant: '
                              : `${selectedPaymentOption.label}: `}
                          {selectedPaymentOption.account ? (
                            <span className="font-mono tabular-nums">
                              {selectedPaymentOption.account}
                            </span>
                          ) : null}
                        </p>
                        {selectedPaymentOption.account ? (
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyAccount(
                                selectedPaymentOption.account,
                                selectedPaymentOption.id,
                              )
                            }
                            className="inline-flex shrink-0 items-center gap-1 border border-[#DCDCD7] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#111111] hover:border-[#111111]"
                          >
                            {copiedKey === selectedPaymentOption.id ? (
                              <Check className="h-3 w-3 text-[#1F5E3B]" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            <span>
                              {copiedKey === selectedPaymentOption.id ? 'Copied' : 'Copy'}
                            </span>
                          </button>
                        ) : null}
                      </div>
                      {selectedPaymentOption.id === 'chapa' && (
                        <div className="space-y-2 border border-[#DCDCD7] bg-white p-2.5">
                          <button
                            type="button"
                            disabled={initializingChapa}
                            onClick={() => void handleInitializeChapa()}
                            className="inline-flex min-h-[38px] w-full items-center justify-center bg-[#1F5E3B] px-3 py-2 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                          >
                            {initializingChapa
                              ? language === 'en'
                                ? 'Creating Chapa Link...'
                                : 'የቻፓ ሊንክ በመፍጠር ላይ...'
                              : language === 'en'
                                ? 'Create Chapa Checkout Link'
                                : 'የቻፓ ክፍያ ሊንክ ፍጠር'}
                          </button>
                          {chapaCheckoutUrl && (
                            <a
                              href={chapaCheckoutUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[36px] w-full items-center justify-center border border-[#1F5E3B] bg-[#F0FDF4] px-3 py-1.5 text-xs font-bold text-[#166534] hover:bg-[#DCFCE7]"
                            >
                              {language === 'en'
                                ? 'Open Chapa Payment Page ↗'
                                : 'የቻፓ ክፍያ ገጽ ክፈት ↗'}
                            </a>
                          )}
                          {chapaInitError && (
                            <p className="text-[11px] font-medium text-[#DC2626]">{chapaInitError}</p>
                          )}
                        </div>
                      )}
                      <input
                        value={paymentReference}
                        onChange={(e) => {
                          onSetPaymentReference(e.target.value);
                          setPaymentVerifyResult(null);
                          setVerifyErrorMsg(null);
                        }}
                        placeholder={
                          language === 'en'
                            ? 'Transfer reference / FT number (e.g. FT24...)'
                            : 'የክፍያ ማረጋገጫ ቁጥር (ለምሳሌ FT24...)'
                        }
                        className="w-full border border-[#DCDCD7] bg-white px-3 py-1.5 text-xs text-[#111111]"
                      />
                      <p className="text-[11px] text-[#5E5E5B]">
                        {language === 'en'
                          ? 'Belika staff confirms incoming Telebirr & bank transfers against the store account before dispatch.'
                          : 'የበሊካ ሰራተኞች የገባውን ክፍያ ከመላክ በፊት በሱቁ ሂሳብ ላይ ያረጋግጣሉ።'}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 border border-[#DCDCD7] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#111111] hover:border-[#111111]">
                          <ImagePlus className="h-3.5 w-3.5 text-[#C83228]" />
                          <span>
                            {paymentProofImage
                              ? language === 'en'
                                ? 'Change Payment Screenshot'
                                : 'ማረጋገጫ ፎቶ ቀይር'
                              : language === 'en'
                                ? 'Attach Payment Screenshot (Optional)'
                                : 'የክፍያ ስክሪንሾት አያይዝ (አማራጭ)'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={onSelectPaymentProof}
                            className="sr-only"
                          />
                        </label>
                        {paymentProofImage && (
                          <div className="flex items-center gap-1.5">
                            <img
                              src={paymentProofImage}
                              alt="Payment proof"
                              className="h-9 w-9 border border-[#DCDCD7] object-cover"
                            />
                            <button
                              type="button"
                              onClick={onClearPaymentProof}
                              className="text-[11px] font-semibold text-[#C83228] hover:underline"
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={isVerifyingPayment || !paymentReference.trim()}
                        onClick={() => void handleRunVerifyPayment()}
                        className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 bg-[#111111] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#C83228] disabled:opacity-50"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        <span>
                          {isVerifyingPayment
                            ? (language === 'en' ? 'Checking transfer reference…' : 'ማረጋገጫውን እየፈተሸ ነው…')
                            : (language === 'en' ? 'Check Reference & Reserve Payment' : 'የክፍያ ማረጋገጫ ቁጥሩን ፈትሽ')}
                        </span>
                      </button>

                      {verifyErrorMsg && (
                        <div className="border border-[#DC2626]/40 bg-[#FEF2F2] p-2.5 text-xs text-[#DC2626]">
                          <div className="flex items-center justify-between font-bold">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="h-2 w-2 rounded-full bg-[#DC2626]" />
                              {language === 'en' ? 'Reference Rejected / Duplicate' : 'የክፍያ ቁጥር አልተቀበለም'}
                            </span>
                            <span className="bg-[#DC2626] px-2 py-0.5 text-[10px] text-white">Action Needed</span>
                          </div>
                          <p className="mt-1.5 text-[11px] text-[#991B1B]">{verifyErrorMsg}</p>
                        </div>
                      )}

                      {paymentVerifyResult && paymentVerifyResult.verified && (
                        <div className="border border-[#16A34A]/40 bg-[#EBF5EE] p-2.5 text-xs text-[#16A34A]">
                          <div className="flex items-center justify-between font-bold">
                            <span className="inline-flex items-center gap-1.5">
                              <Check className="h-4 w-4 shrink-0" />
                              {language === 'en' ? 'Gateway Verified' : 'በጌትዌይ ተረጋግጧል'}
                            </span>
                            <span className="bg-[#16A34A] px-2 py-0.5 text-[10px] uppercase text-white">Verified</span>
                          </div>
                          <p className="mt-1.5 text-[11px] text-[#111111]">
                            Gateway Ref: <strong>{paymentVerifyResult.gatewayTransactionId}</strong> · Amount Matched: <strong>ETB {paymentVerifyResult.verifiedAmount.toLocaleString('en-US')}</strong>
                          </p>
                        </div>
                      )}

                      {paymentVerifyResult && !paymentVerifyResult.verified && paymentVerifyResult.queuedForMerchantReview && (
                        <div className="border border-[#C5A059]/60 bg-[#FAF6EC] p-2.5 text-xs text-[#7A5B1D]">
                          <div className="flex items-center justify-between font-bold">
                            <span className="inline-flex items-center gap-1.5">
                              <ShieldCheck className="h-4 w-4 shrink-0 text-[#B48222]" />
                              {language === 'en' ? 'Reference Valid · Awaits Store Confirmation' : 'ቁጥሩ ትክክል ነው · በሱቅ ይረጋገጣል'}
                            </span>
                            <span className="bg-[#B48222] px-2 py-0.5 text-[10px] uppercase text-white">Pending Review</span>
                          </div>
                          <p className="mt-1.5 text-[11px] text-[#4B3A16]">
                            {paymentVerifyResult.message ||
                              `Expected ETB ${paymentVerifyResult.verifiedAmount.toLocaleString('en-US')}. Belika staff will confirm receipt before dispatch.`}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
              </div>

              {/* Promo Code */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#111111]">
                  {language === 'en' ? 'Promo / Voucher Code' : 'የቅናሽ ኮድ'}
                </label>
                <div className="flex gap-2">
                  <input
                    value={promoInput}
                    onChange={(e) => onSetPromoInput(e.target.value.toUpperCase())}
                    placeholder={t.promoPlaceholder}
                    className="min-h-[40px] flex-1 border border-[#DCDCD7] bg-[#F7F7F5] px-3 text-xs font-semibold uppercase text-[#111111]"
                  />
                  <button
                    type="button"
                    onClick={() => onApplyPromo()}
                    className="bg-[#111111] px-4 text-xs font-semibold text-white hover:bg-[#C83228]"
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
                        key={p.code}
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
            </div>

            {/* Order Summary */}
            <div className="mt-5 border-t border-[#E6E6E2] pt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#666664]">
                {t.orderSummary}
              </p>
              <div className="mt-2.5 space-y-1.5 text-xs text-[#5E5E5B]">
                <div className="flex justify-between">
                  <span>{t.subtotal}</span>
                  <span className="font-semibold text-[#111111] tabular-nums">
                    ETB {cartSubtotal.toLocaleString('en-US')}
                  </span>
                </div>
                {promoDiscountAmount > 0 && activePromo && (
                  <div className="flex justify-between text-[#1F5E3B]">
                    <span>Promo ({activePromo.code})</span>
                    <span className="font-semibold tabular-nums">
                      −ETB {promoDiscountAmount.toLocaleString('en-US')}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>{t.fulfillment}</span>
                  <span>
                    {fulfillment === 'pickup'
                      ? t.pickup
                      : `${DELIVERY_PROVIDERS.find((p) => p.id === deliveryProvider)?.label ?? 'Delivery'} · ${deliveryCity}`}
                  </span>
                </div>
                {fulfillment === 'delivery' && (
                  <div className="flex justify-between">
                    <span>
                      {language === 'en' ? 'Courier Fee' : 'የማድረሻ ክፍያ'}
                      {deliveryDistanceKm ? ` (${deliveryDistanceKm} km)` : ''}
                    </span>
                    <span className="font-semibold text-[#111111] tabular-nums">
                      {qualifiesFreeDelivery
                        ? 'FREE (ETB 5,000+)'
                        : estimatedDeliveryFee > 0
                          ? `ETB ${estimatedDeliveryFee.toLocaleString('en-US')}`
                          : 'TBD'}
                    </span>
                  </div>
                )}
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[#E6E6E2] pt-3">
                <span className="text-sm font-bold text-[#111111]">{t.total}</span>
                <span className="text-xl font-bold text-[#111111] tabular-nums">
                  ETB {orderTotalWithDelivery.toLocaleString('en-US')}
                </span>
              </div>

              <button
                type="submit"
                disabled={submittingOrder}
                className="mt-4 min-h-[48px] w-full bg-[#C83228] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#AA271E] disabled:opacity-60"
              >
                {submittingOrder
                  ? language === 'en'
                    ? 'Submitting Order…'
                    : 'ትዕዛዝ በመላክ ላይ…'
                  : currentUser
                    ? t.submitRequest
                    : language === 'en'
                      ? 'Sign In / Create Account to Order'
                      : 'ለማዘዝ ይግቡ / መለያ ይፍጠሩ'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Order History & Tracking with Status Filters + 1-Click Reorder */}
      {orders.length > 0 && (
        <section className="mt-12 border-t border-[#E6E6E2] pt-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-semibold text-[#111111]">
              {t.myOrders} ({orders.length})
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: language === 'en' ? 'All' : 'ሁሉም' },
                  { id: 'requested', label: t.requested },
                  { id: 'confirmed', label: t.confirmed },
                  { id: 'out-for-delivery', label: t.outForDelivery },
                  { id: 'completed', label: t.completed },
                ] as const
              ).map((tab) => (
                <button
                  key={`ord-filter-${tab.id}`}
                  type="button"
                  onClick={() => setOrderFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                    orderFilter === tab.id
                      ? 'bg-[#111111] text-white'
                      : 'border border-[#E6E6E2] bg-white text-[#5E5E5B] hover:text-[#111111]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {filteredOrders.slice(0, 8).map((order) => (
              <div
                key={`cust-${order.id}`}
                className="border border-[#E6E6E2] bg-white p-4"
              >
                <div className="flex items-center justify-between border-b border-[#F0F0EC] pb-2">
                  <span className="font-mono text-sm font-bold text-[#111111] tabular-nums">
                    {order.id}
                  </span>
                  <span className="bg-[#F7F7F5] px-2.5 py-1 text-xs font-semibold text-[#111111]">
                    {orderStatusLabel(order.status)}
                  </span>
                </div>
                {renderOrderStepper(order.status)}
                <p className="mt-2.5 text-xs text-[#5E5E5B]">
                  {order.fulfillment === 'pickup' ? t.pickup : order.deliveryAddress}
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F0F0EC] pt-2.5">
                  <p className="text-sm font-bold text-[#111111] tabular-nums">
                    ETB {order.total.toLocaleString('en-US')} · {order.items.length}{' '}
                    {language === 'en' ? 'lines' : 'አይነት'}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onReorder(order)}
                      className="inline-flex items-center gap-1 border border-[#DCDCD7] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#111111] hover:border-[#111111]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{language === 'en' ? 'Reorder' : 'እንደገና እዘዝ'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onViewOrderReceipt(order)}
                      className="text-xs font-semibold text-[#C83228] hover:underline"
                    >
                      {language === 'en' ? 'View Receipt' : 'ደረሰኝ እይ'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
