import React, { useState, useEffect, useRef } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  Check,
  ChevronRight,
  Copy,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  Heart,
  LogOut,
  Mail,
  PackageSearch,
  Phone,
  RotateCcw,
  Search,
  Send,
  ShoppingBag,
  Truck,
  User,
  X,
} from 'lucide-react';
import {
  AppNotification,
  AuthUser,
  BranchInfo,
  CartItem,
  COPY,
  Department,
  formatPaymentMethodLabel,
  Language,
  OrderStatus,
  Product,
  StoreOrder,
  SupportMessage,
} from '../data/belikaCatalog';
import { TelegramIcon } from './BrandIcons';
import { PaymentLogoBadge } from './PaymentLogoBadge';

function resolveOrderItemMeta(
  item: StoreOrder['items'][number] & { productName?: string; unitPrice?: number },
  products: Product[],
) {
  const prod = products.find((p) => p.id === item.productId);
  const name = prod?.name || item.productName || item.productId;
  const unitPrice = prod?.price ?? item.unitPrice ?? 0;
  return { name, unitPrice };
}

function formatOrderReceiptText(order: StoreOrder, products: Product[] = []): string {
  const lines = order.items
    .map((item) => {
      const { name, unitPrice } = resolveOrderItemMeta(item, products);
      return unitPrice > 0
        ? `• ${name} (${item.size} · ${item.color}) × ${item.quantity} — ETB ${(unitPrice * item.quantity).toLocaleString('en-US')}`
        : `• ${name} (${item.size} · ${item.color}) × ${item.quantity}`;
    })
    .join('\n');
  const locationLine =
    order.fulfillment === 'pickup'
      ? 'Fulfillment: Store Pickup'
      : `Delivery: ${order.deliveryProvider ? `${order.deliveryProvider.toUpperCase()} · ` : ''}${order.deliveryCity ? `${order.deliveryCity}${order.deliverySubcity ? ` (${order.deliverySubcity})` : ''} · ` : ''}${order.deliveryAddress || ''}`;
  const paymentLine = order.paymentMethod
    ? `Payment: ${formatPaymentMethodLabel(order.paymentMethod, 'en')}${order.paymentReference ? ` (Ref: ${order.paymentReference})` : ''}`
    : '';
  return [
    `Belika Online Store — Order ${order.id}`,
    `Customer: ${order.customerName} (${order.customerPhone})`,
    locationLine,
    paymentLine,
    '',
    lines,
    '',
    `Total: ETB ${order.total.toLocaleString('en-US')}`,
  ]
    .filter(Boolean)
    .join('\n');
}

interface TrackingReceiptModalProps {
  order: StoreOrder | null;
  language: Language;
  products?: Product[];
  telegramUrl?: string;
  onClose: () => void;
  onMessageSupport: (orderId: string) => void;
  onToast?: (msg: string) => void;
  orderStatusLabel: (status: OrderStatus) => string;
  renderOrderStepper: (status: OrderStatus) => React.ReactNode;
  onCancelOrder?: (orderId: string, reason?: string) => Promise<{ ok: boolean }> | void;
}

export function TrackingReceiptModal({
  order,
  language,
  products = [],
  telegramUrl,
  onClose,
  onMessageSupport,
  onToast,
  orderStatusLabel,
  renderOrderStepper,
  onCancelOrder,
}: TrackingReceiptModalProps) {
  const [copiedReceipt, setCopiedReceipt] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);

  if (!order) return null;
  const t = COPY[language];

  const handleCopyReceipt = async (fromTelegramAction = false) => {
    try {
      await navigator.clipboard.writeText(formatOrderReceiptText(order, products));
      setCopiedReceipt(true);
      window.setTimeout(() => setCopiedReceipt(false), 2000);
      onToast?.(
        fromTelegramAction
          ? language === 'en'
            ? 'Receipt copied! Paste it into Belika Telegram.'
            : 'ደረሰኙ ተቀድቷል! በበሊካ ቴሌግራም ላይ ይለጥፉት።'
          : language === 'en'
            ? 'Order receipt copied'
            : 'የትዕዛዝ ደረሰኝ ተቀድቷል',
      );
    } catch {
      // Ignore clipboard failure
    }
  };

  const isCancelable =
    order.status === 'requested' || (order.status === 'confirmed' && order.paymentMethod === 'cod');

  const handleDoCancel = async () => {
    if (!onCancelOrder) return;
    setCancelLoading(true);
    try {
      await onCancelOrder(order.id, 'Customer cancelled order');
      setConfirmCancel(false);
    } finally {
      setCancelLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-md overflow-y-auto border border-[#E5E7EB] bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center bg-[#DCFCE7] text-[#166534]">
              <Check className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-mono text-lg font-bold text-[#111111] tabular-nums">
                {order.id}
              </h3>
              <p className="text-xs text-[#52525B]">{orderStatusLabel(order.status)}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="flex h-9 w-9 items-center justify-center border border-[#E5E7EB] bg-white text-[#111111] hover:border-[#111111]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {renderOrderStepper(order.status)}

        {/* Assigned Delivery Driver Banner */}
        {order.deliveryRiderName && (
          <div className="mt-3 flex items-center justify-between border border-[#166534]/30 bg-[#DCFCE7] p-3 text-xs">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center bg-[#166534] text-white">
                <Truck className="h-4 w-4" />
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#166534]">
                  Assigned Delivery Rider
                </span>
                <span className="block font-bold text-[#111111]">{order.deliveryRiderName}</span>
              </div>
            </div>
            {order.deliveryRiderPhone && (
              <a
                href={`tel:${order.deliveryRiderPhone}`}
                className="inline-flex items-center gap-1.5 bg-[#166534] px-2.5 py-1 text-xs font-bold text-white transition hover:bg-[#111111]"
              >
                <Phone className="h-3 w-3" /> Call Rider
              </a>
            )}
          </div>
        )}

        {/* Product Confirmation List */}
        <div className="mt-4 border border-[#E5E7EB]">
          <div className="bg-[#FAFAFA] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
            Confirmed Items ({order.items.length})
          </div>
          <div className="divide-y divide-[#E5E7EB] bg-white">
            {order.items.map((item) => {
              const prod = products.find((p) => p.id === item.productId);
              const img = prod?.images?.[0];
              return (
                <div key={item.id} className="flex items-center gap-2.5 p-2.5 text-xs">
                  {img ? (
                    <img
                      src={img}
                      alt={prod?.name || item.productId}
                      className="h-10 w-10 border border-[#E5E7EB] object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center bg-[#FAFAFA] text-[10px] text-[#71717A]">
                      IMG
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug text-[#111111]">
                      {prod?.name || item.productId}
                    </p>
                    <p className="text-[11px] text-[#52525B]">
                      Size: <strong className="text-[#111111]">{item.size}</strong> · Color:{' '}
                      <strong className="text-[#111111]">{item.color}</strong>
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="font-bold text-[#111111]">× {item.quantity}</span>
                    {prod?.price ? (
                      <p className="text-[10px] text-[#52525B]">
                        ETB {(prod.price * item.quantity).toLocaleString('en-US')}
                      </p>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-3 space-y-2 border border-[#E5E7EB] bg-[#FAFAFA] p-3 text-xs">
          <p className="font-semibold text-[#111111]">
            {order.customerName} · {order.customerPhone}
          </p>
          <p className="text-[#52525B]">
            {order.fulfillment === 'pickup'
              ? t.pickup
              : `${order.deliveryProvider ? `${order.deliveryProvider.toUpperCase()} · ` : ''}${order.deliveryCity ? `${order.deliveryCity}${order.deliverySubcity ? ` (${order.deliverySubcity})` : ''} · ` : ''}${order.deliveryAddress}`}
          </p>
          {order.paymentMethod && (
            <div className="flex items-center gap-1.5 text-[#111111]">
              <span className="text-[#52525B]">{language === 'en' ? 'Payment:' : 'ክፍያ:'}</span>
              <PaymentLogoBadge method={order.paymentMethod} size="xs" className="h-4 w-4 shrink-0 rounded-[2px]" />
              <span className="font-semibold">{formatPaymentMethodLabel(order.paymentMethod, language)}</span>
              {order.paymentReference ? (
                <span className="font-mono text-[11px] text-[#71717A]">({order.paymentReference})</span>
              ) : null}
            </div>
          )}
          {order.cancellationReason && (
            <p className="text-[#DC2626]">
              Cancellation reason: <strong>{order.cancellationReason}</strong>
            </p>
          )}
          {order.paymentProofImage && (
            <div className="pt-1">
              <img
                src={order.paymentProofImage}
                alt="Payment screenshot"
                className="h-24 w-auto border border-[#E5E7EB] object-contain"
              />
            </div>
          )}
          <div className="flex justify-between border-t border-[#E5E7EB] pt-2 text-sm font-bold text-[#111111] tabular-nums">
            <span>{t.total}</span>
            <span>ETB {order.total.toLocaleString('en-US')}</span>
          </div>
        </div>

        {/* Cancellation Box for Cash on Delivery or Requested Orders */}
        {isCancelable && onCancelOrder && (
          <div className="mt-3 border border-[#E5E7EB] bg-[#FEF2F2]/60 p-2.5 text-xs">
            {confirmCancel ? (
              <div className="space-y-2">
                <p className="font-semibold text-[#DC2626]">
                  Are you sure you want to cancel this order?
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={cancelLoading}
                    onClick={handleDoCancel}
                    className="flex-1 bg-[#DC2626] py-1.5 text-xs font-bold text-white hover:bg-[#B91C1C]"
                  >
                    {cancelLoading ? 'Cancelling…' : 'Yes, Cancel Order'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(false)}
                    className="border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#111111]"
                  >
                    Keep Order
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#52525B]">
                  {order.paymentMethod === 'cod'
                    ? 'Cash on Delivery order — you can cancel before dispatch.'
                    : 'Pending confirmation — you can cancel anytime.'}
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmCancel(true)}
                  className="shrink-0 border border-[#DC2626]/40 bg-white px-2.5 py-1 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
                >
                  Cancel Order
                </button>
              </div>
            )}
          </div>
        )}

        <div className="mt-3 flex gap-2">
          <a
            href={telegramUrl || 'https://t.me/belikawomen'}
            target="_blank"
            rel="noreferrer"
            onClick={() => {
              void handleCopyReceipt(true);
            }}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 bg-[#111111] px-3 text-xs font-semibold text-white transition hover:bg-[#EA580C]"
          >
            <TelegramIcon className="h-3.5 w-3.5 text-[#38bdf8]" />
            <span>
              {language === 'en' ? 'Send Receipt on Telegram' : 'ደረሰኝ በቴሌግራም ላክ'}
            </span>
          </a>
          <button
            type="button"
            onClick={() => void handleCopyReceipt(false)}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#111111] hover:border-[#111111]"
          >
            {copiedReceipt ? (
              <Check className="h-3.5 w-3.5 text-[#166534]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>
              {copiedReceipt
                ? language === 'en'
                  ? 'Copied'
                  : 'ተቀድቷል'
                : language === 'en'
                  ? 'Copy'
                  : 'ቅዳ'}
            </span>
          </button>
        </div>

        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            onClick={() => onMessageSupport(order.id)}
            className="min-h-[40px] flex-1 border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#111111] hover:border-[#111111]"
          >
            {language === 'en' ? 'Message Support' : 'ድጋፍ ጠይቅ'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] flex-1 border border-[#111111] bg-white text-xs font-semibold text-[#111111] hover:bg-[#FAFAFA]"
          >
            {language === 'en' ? 'Done' : 'ጨርስ'}
          </button>
        </div>
      </div>
    </div>
  );
}


interface AuthAccountModalProps {
  open: boolean;
  language: Language;
  logoSrc: string;
  currentUser: AuthUser | null;
  isStaffUser: boolean;
  authMode: 'signin' | 'signup' | 'claim-owner';
  authStatus: { hasOwner: boolean; ownerIdentifier?: string | null; passcodeRequired: boolean };
  authName: string;
  authIdentifier: string;
  authPassword: string;
  authConfirmPassword?: string;
  authPasscode: string;
  authLoading: boolean;
  authError: string | null;
  showOtpStep?: boolean;
  otpCode?: string;
  pendingOtpEmail?: string;
  devOtpHint?: string | null;
  resetStep?: 'request' | 'verify' | 'passcode' | null;
  resetIdentifier?: string;
  resetEmail?: string;
  resetCode?: string;
  resetNewPassword?: string;
  resetOwnerPasscode?: string;
  devResetHint?: string | null;
  notifications?: AppNotification[];
  unreadNotificationCount?: number;
  ordersCount: number;
  favoritesCount: number;
  orders?: StoreOrder[];
  products?: Product[];
  onCancelOrder?: (orderId: string, reason?: string) => Promise<{ ok: boolean }> | void;
  orderStatusLabel?: (status: OrderStatus) => string;
  renderOrderStepper?: (status: OrderStatus) => React.ReactNode;
  onMessageSupport?: (orderId?: string) => void;
  onClose: () => void;
  onSetAuthMode: (mode: 'signin' | 'signup' | 'claim-owner') => void;
  onSetAuthName: (val: string) => void;
  onSetAuthIdentifier: (val: string) => void;
  onSetAuthPassword: (val: string) => void;
  onSetAuthConfirmPassword?: (val: string) => void;
  onSetAuthPasscode: (val: string) => void;
  onSetOtpCode?: (code: string) => void;
  onVerifyOtp?: (e: React.FormEvent) => void;
  onCancelOtp?: () => void;
  onStartForgotPassword?: () => void;
  onSetResetIdentifier?: (val: string) => void;
  onSetResetCode?: (val: string) => void;
  onSetResetNewPassword?: (val: string) => void;
  onSetResetOwnerPasscode?: (val: string) => void;
  onSetResetStep?: (step: 'request' | 'verify' | 'passcode' | null) => void;
  onRequestResetOtp?: (e: React.FormEvent) => void;
  onCompleteResetPassword?: (e: React.FormEvent) => void;
  onCompleteOwnerPasscodeReset?: (e: React.FormEvent) => void;
  onCancelReset?: () => void;
  onMarkNotificationsRead?: (id?: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onSignOut: () => void;
  onGoToStaff: () => void;
  onGoToOrders: () => void;
  onGoToWishlist: () => void;
  onOpenTrackOrder?: () => void;
  onOpenOrderById?: (orderId: string) => void;
  onOpenProductById?: (productId: string, color?: string, size?: string) => void;
  onOpenDownloads?: () => void;
}

export function AuthAccountModal({
  open,
  language,
  logoSrc,
  currentUser,
  isStaffUser,
  authMode,
  authStatus,
  authName,
  authIdentifier,
  authPassword,
  authConfirmPassword,
  authPasscode,
  authLoading,
  authError,
  showOtpStep = false,
  otpCode = '',
  pendingOtpEmail = '',
  devOtpHint = null,
  resetStep = null,
  resetIdentifier = '',
  resetEmail = '',
  resetCode = '',
  resetNewPassword = '',
  resetOwnerPasscode = '',
  devResetHint = null,
  notifications = [],
  unreadNotificationCount = 0,
  ordersCount,
  favoritesCount,
  orders = [],
  products = [],
  onCancelOrder,
  orderStatusLabel = (status) => status,
  renderOrderStepper,
  onMessageSupport,
  onClose,
  onSetAuthMode,
  onSetAuthName,
  onSetAuthIdentifier,
  onSetAuthPassword,
  onSetAuthConfirmPassword,
  onSetAuthPasscode,
  onSetOtpCode,
  onVerifyOtp,
  onCancelOtp,
  onStartForgotPassword,
  onSetResetIdentifier,
  onSetResetCode,
  onSetResetNewPassword,
  onSetResetOwnerPasscode,
  onSetResetStep,
  onRequestResetOtp,
  onCompleteResetPassword,
  onCompleteOwnerPasscodeReset,
  onCancelReset,
  onMarkNotificationsRead,
  onSubmit,
  onSignOut,
  onGoToStaff,
  onGoToOrders,
  onGoToWishlist,
  onOpenTrackOrder,
  onOpenOrderById,
  onOpenProductById,
  onOpenDownloads,
}: AuthAccountModalProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showOwnerResetPasscode, setShowOwnerResetPasscode] = useState(false);
  const [customerTab, setCustomerTab] = useState<'orders' | 'messages' | 'profile'>('orders');
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState<string>('Changed my mind');
  const [isCancelling, setIsCancelling] = useState(false);

  if (!open) return null;
  const t = COPY[language];

  // Match orders belonging to this user or fallback to recent store orders
  const userOrders = orders.filter((o) => {
    if (!currentUser) return false;
    const currentDigits = currentUser.identifier.replace(/\D/g, '').slice(-9);
    const orderPhoneDigits = (o.customerPhone || '').replace(/\D/g, '').slice(-9);
    if (currentDigits && orderPhoneDigits && currentDigits === orderPhoneDigits) return true;
    if (
      o.customerName &&
      currentUser.name &&
      o.customerName.trim().toLowerCase() === currentUser.name.trim().toLowerCase()
    ) {
      return true;
    }
    return o.customerPhone === currentUser.identifier;
  });
  const displayOrders = userOrders.length > 0 ? userOrders : orders;

  const handleExecuteCancel = async (orderId: string) => {
    if (!onCancelOrder) return;
    setIsCancelling(true);
    try {
      await onCancelOrder(orderId, cancelReason);
      setCancellingOrderId(null);
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`max-h-[92vh] w-full overflow-y-auto border border-[#E5E7EB] bg-white p-5 md:p-6 shadow-2xl ${
          currentUser ? 'max-w-xl' : 'max-w-md'
        }`}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <img src={logoSrc} alt="Belika" className="h-8 w-auto object-contain" />
            <div>
              <h3 className="font-display text-lg font-bold text-[#111111]">
                {currentUser
                  ? language === 'en'
                    ? 'Customer Dashboard'
                    : 'የደንበኛ ዳሽቦርድ'
                  : resetStep
                    ? language === 'en'
                      ? 'Reset Password'
                      : 'የይለፍ ቃል ቀይር'
                    : showOtpStep
                      ? language === 'en'
                        ? 'Verify Email Address'
                        : 'ኢሜይልዎን ያረጋግጡ'
                      : authMode === 'signup'
                        ? language === 'en'
                          ? 'Create Customer Account'
                          : 'የደንበኛ መለያ ይፍጠሩ'
                        : authMode === 'claim-owner'
                          ? language === 'en'
                            ? 'Setup Store Owner Account'
                            : 'የባለቤት መለያ አዘጋጅ'
                          : language === 'en'
                            ? 'Sign In'
                            : 'ወደ መለያ ይግቡ'}
              </h3>
              <p className="text-[11px] text-[#52525B]">
                {currentUser
                  ? `${currentUser.name} (${currentUser.identifier})`
                  : resetStep === 'passcode'
                    ? language === 'en'
                      ? 'Reset your Store Owner password using your Admin Setup Passcode'
                      : 'የባለቤት የይለፍ ቃልዎን በአስተዳዳሪ ሚስጥር ቃል ይቀይሩ'
                    : resetStep
                      ? language === 'en'
                        ? 'Verify with the 6-digit code sent to your email'
                        : 'በኢሜይል የተላከውን የ6 አሃዝ ኮድ ያስገቡ'
                    : showOtpStep
                      ? language === 'en'
                        ? 'Enter the 6-digit verification code sent to your email'
                        : 'ወደ ኢሜይልዎ የተላከውን የ6 አሃዝ ማረጋገጫ ኮድ ያስገቡ'
                      : language === 'en'
                        ? 'Customers & Belika Staff use the same sign-in'
                        : 'ደንበኞች እና የበሊካ ሰራተኞች በአንድ መለያ ይገባሉ'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account dialog"
            className="flex h-9 w-9 items-center justify-center border border-[#E5E7EB] bg-white text-[#111111] hover:border-[#111111]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {currentUser ? (
          <div className="mt-4 space-y-4">
            {/* Customer Dashboard Navigation Tabs */}
            <div className="flex border border-[#E5E7EB] bg-[#FAFAFA] p-1 text-xs">
              <button
                type="button"
                onClick={() => setCustomerTab('orders')}
                className={`flex flex-1 items-center justify-center gap-1.5 py-2 font-semibold transition ${
                  customerTab === 'orders'
                    ? 'bg-[#111111] text-white'
                    : 'text-[#52525B] hover:text-[#111111]'
                }`}
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                <span>
                  {language === 'en' ? 'My Orders' : 'ትዕዛዞቼ'} <span className="font-sans font-bold tabular-nums lining-nums">({displayOrders.length})</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCustomerTab('messages')}
                className={`flex flex-1 items-center justify-center gap-1.5 py-2 font-semibold transition ${
                  customerTab === 'messages'
                    ? 'bg-[#111111] text-white'
                    : 'text-[#52525B] hover:text-[#111111]'
                }`}
              >
                <Bell className="h-3.5 w-3.5" />
                <span>{language === 'en' ? 'Messages' : 'መልእክቶች'}</span>
                {unreadNotificationCount > 0 && (
                  <span className="rounded-full bg-[#F97316] px-1.5 py-0.2 text-[10px] font-bold text-white tabular-nums">
                    {unreadNotificationCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setCustomerTab('profile')}
                className={`flex flex-1 items-center justify-center gap-1.5 py-2 font-semibold transition ${
                  customerTab === 'profile'
                    ? 'bg-[#111111] text-white'
                    : 'text-[#52525B] hover:text-[#111111]'
                }`}
              >
                <User className="h-3.5 w-3.5" />
                <span>{language === 'en' ? 'Profile' : 'መረጃ'}</span>
              </button>
            </div>

            {/* TAB 1: MY ORDERS & DELIVERIES */}
            {customerTab === 'orders' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#111111]">
                    {language === 'en' ? 'Active & Past Orders' : 'የትዕዛዝ ታሪክ'}
                  </span>
                  <span className="text-[11px] text-[#52525B] tabular-nums">
                    {displayOrders.length}{' '}
                    {language === 'en' ? 'orders registered' : 'ትዕዛዞች'}
                  </span>
                </div>

                {displayOrders.length === 0 ? (
                  <div className="border border-dashed border-[#E5E7EB] bg-[#FAFAFA] p-6 text-center text-xs">
                    <ShoppingBag className="mx-auto h-8 w-8 text-[#A1A1AA]" />
                    <p className="mt-2 font-semibold text-[#111111]">
                      {language === 'en' ? 'No orders placed yet' : 'እስካሁን ምንም ትዕዛዝ አልተቀመጠም'}
                    </p>
                    <p className="mt-1 text-[11px] text-[#52525B]">
                      {language === 'en'
                        ? 'Your placed orders, delivery rider assignments, and receipts will appear here.'
                        : 'የተዘዙ እቃዎች፣ የማድረሻ ሰራተኛ ስልክ እና ደረሰኝ እዚህ ይታያሉ።'}
                    </p>
                    <button
                      type="button"
                      onClick={onClose}
                      className="mt-3 bg-[#111111] px-4 py-2 font-semibold text-white transition-colors hover:bg-[#EA580C]"
                    >
                      {language === 'en' ? 'Explore Store Catalog' : 'እቃዎችን ይመልከቱ'}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {displayOrders.map((ord) => {
                      const isCancelable =
                        ord.status === 'requested' ||
                        (ord.status === 'confirmed' && ord.paymentMethod === 'cod');

                      return (
                        <div
                          key={ord.id}
                          className="border border-[#E5E7EB] bg-white p-3.5 text-xs shadow-xs"
                        >
                          {/* Order Header */}
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2.5">
                            <div>
                              <span className="font-mono text-sm font-bold text-[#111111] tabular-nums">
                                #{ord.id}
                              </span>
                              <span className="ml-2 text-[10px] text-[#71717A]">
                                {new Date(ord.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                ord.status === 'completed'
                                  ? 'border border-[#166534]/30 bg-[#DCFCE7] text-[#166534]'
                                  : ord.status === 'out-for-delivery'
                                    ? 'border border-[#F97316]/35 bg-[#FFF7ED] text-[#C2410C]'
                                    : ord.status === 'confirmed'
                                      ? 'border border-[#111111]/20 bg-[#FAFAFA] text-[#111111]'
                                      : ord.status === 'cancelled'
                                        ? 'border border-[#DC2626]/30 bg-[#FEF2F2] text-[#DC2626]'
                                        : 'border border-[#FED7AA] bg-[#FFF7ED] text-[#C2410C]'
                              }`}
                            >
                              {orderStatusLabel(ord.status)}
                            </span>
                          </div>

                          {/* Stepper Progress */}
                          {renderOrderStepper && (
                            <div className="mt-2">{renderOrderStepper(ord.status)}</div>
                          )}

                          {/* Assigned Delivery Driver Banner */}
                          {ord.deliveryRiderName && (
                            <div className="mt-2.5 flex items-center justify-between border border-[#166534]/30 bg-[#DCFCE7] p-2.5 text-xs">
                              <div className="flex items-center gap-2">
                                <div className="flex h-7 w-7 items-center justify-center bg-[#166534] text-white">
                                  <Truck className="h-4 w-4" />
                                </div>
                                <div>
                                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#166534]">
                                    {language === 'en'
                                      ? 'Assigned Delivery Driver'
                                      : 'የተመደበ የማድረስ ሰራተኛ'}
                                  </span>
                                  <span className="block font-bold text-[#111111]">
                                    {ord.deliveryRiderName}
                                  </span>
                                </div>
                              </div>
                              {ord.deliveryRiderPhone && (
                                <a
                                  href={`tel:${ord.deliveryRiderPhone}`}
                                  className="inline-flex items-center gap-1.5 bg-[#166534] px-2.5 py-1 text-xs font-bold text-white transition hover:bg-[#111111]"
                                >
                                  <Phone className="h-3 w-3" />
                                  <span>{ord.deliveryRiderPhone}</span>
                                </a>
                              )}
                            </div>
                          )}

                          {/* Product Confirmation Items */}
                          <div className="mt-3 border border-[#E5E7EB]">
                            <div className="bg-[#FAFAFA] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                              {language === 'en'
                                ? `Confirmed Products (${ord.items.length})`
                                : `የተረጋገጡ እቃዎች (${ord.items.length})`}
                            </div>
                            <div className="divide-y divide-[#E5E7EB] bg-white">
                              {ord.items.map((item) => {
                                const prod = products.find((p) => p.id === item.productId);
                                const img = prod?.images?.[0];
                                return (
                                  <div
                                    key={item.id}
                                    className="flex items-center gap-2.5 p-2 text-xs"
                                  >
                                    {img ? (
                                      <img
                                        src={img}
                                        alt={prod?.name || item.productId}
                                        className="h-10 w-10 border border-[#E5E7EB] object-cover"
                                      />
                                    ) : (
                                      <div className="flex h-10 w-10 items-center justify-center bg-[#FAFAFA] text-[10px] text-[#71717A]">
                                        IMG
                                      </div>
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <p className="font-semibold leading-snug text-[#111111]">
                                        {prod?.name || item.productId}
                                      </p>
                                      <p className="text-[11px] text-[#52525B]">
                                        Size:{' '}
                                        <strong className="text-[#111111]">{item.size}</strong> ·
                                        Color:{' '}
                                        <strong className="text-[#111111]">{item.color}</strong>
                                      </p>
                                    </div>
                                    <div className="text-right tabular-nums">
                                      <span className="font-bold text-[#111111]">
                                        × {item.quantity}
                                      </span>
                                      {prod?.price ? (
                                        <p className="text-[10px] text-[#52525B]">
                                          ETB {(prod.price * item.quantity).toLocaleString('en-US')}
                                        </p>
                                      ) : null}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Fulfillment, Address, and Total */}
                          <div className="mt-2.5 space-y-1 bg-[#FAFAFA] p-2.5 text-xs text-[#52525B]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-[#111111]">
                                {ord.fulfillment === 'pickup'
                                  ? 'Pickup: Belika Store'
                                  : `Delivery: ${ord.deliveryCity || 'Addis Ababa'}${
                                      ord.deliverySubcity ? ` (${ord.deliverySubcity})` : ''
                                    } · ${ord.deliveryAddress || ''}`}
                              </span>
                              <span className="shrink-0 font-bold text-[#111111] tabular-nums">
                                ETB {ord.total.toLocaleString('en-US')}
                              </span>
                            </div>
                            {ord.paymentMethod && (
                              <p className="text-[11px]">
                                {language === 'en' ? 'Payment: ' : 'ክፍያ: '}
                                <span className="font-medium text-[#111111]">
                                  {formatPaymentMethodLabel(ord.paymentMethod, language)}
                                </span>
                                {ord.paymentReference && ` (Ref: ${ord.paymentReference})`}
                              </p>
                            )}
                          </div>

                          {/* Cancellation Status & Actions */}
                          {ord.status === 'cancelled' ? (
                            <div className="mt-2.5 border border-[#DC2626]/30 bg-[#FEF2F2] p-2 text-xs text-[#DC2626]">
                              <span className="font-bold">
                                {language === 'en' ? 'Order Cancelled: ' : 'ትዕዛዝ ተሰርዟል: '}
                              </span>
                              <span>{ord.cancellationReason || 'Customer requested'}</span>
                            </div>
                          ) : isCancelable ? (
                            <div className="mt-2.5 border border-[#E5E7EB] bg-[#FAFAFA] p-2">
                              {cancellingOrderId === ord.id ? (
                                <div className="space-y-2">
                                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#DC2626]">
                                    <AlertCircle className="h-3.5 w-3.5" />
                                    <span>
                                      {language === 'en'
                                        ? 'Are you sure you want to cancel this order?'
                                        : 'ይህን ትዕዛዝ በእርግጥ መሰረዝ ይፈልጋሉ?'}
                                    </span>
                                  </div>
                                  <select
                                    value={cancelReason}
                                    onChange={(e) => setCancelReason(e.target.value)}
                                    className="min-h-[34px] w-full border border-[#E5E7EB] bg-white px-2 text-xs"
                                  >
                                    <option value="Changed my mind">Changed my mind</option>
                                    <option value="Found better alternative">Found better alternative</option>
                                    <option value="Incorrect address or phone">Incorrect address or phone</option>
                                    <option value="Wrong size or color ordered">Wrong size or color ordered</option>
                                    <option value="Ordered by mistake">Ordered by mistake</option>
                                  </select>
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      disabled={isCancelling}
                                      onClick={() => void handleExecuteCancel(ord.id)}
                                      className="bg-[#DC2626] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#B91C1C] disabled:opacity-60"
                                    >
                                      {isCancelling
                                        ? 'Cancelling…'
                                        : language === 'en'
                                          ? 'Yes, Cancel Order'
                                          : 'አዎ፣ ትዕዛዙን ሰርዝ'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setCancellingOrderId(null)}
                                      className="border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#111111]"
                                    >
                                      {language === 'en' ? 'Keep Order' : 'ይቅር'}
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] text-[#52525B]">
                                    {ord.paymentMethod === 'cod'
                                      ? language === 'en'
                                        ? 'Cash on Delivery order — free cancellation before rider dispatches.'
                                        : 'የእጅ በእጅ ክፍያ — ከመላኩ በፊት መሰረዝ ይችላሉ።'
                                      : language === 'en'
                                        ? 'Pending confirmation — free cancellation.'
                                        : 'ገና ያልተረጋገጠ — በማንኛውም ጊዜ መሰረዝ ይችላሉ።'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCancellingOrderId(ord.id);
                                      setCancelReason('Changed my mind');
                                    }}
                                    className="shrink-0 border border-[#DC2626]/40 bg-white px-2.5 py-1 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
                                  >
                                    {language === 'en' ? 'Cancel Order' : 'ትዕዛዝ ሰርዝ'}
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : null}

                          {/* Order Actions */}
                          <div className="mt-2.5 flex justify-end gap-2">
                            {onMessageSupport && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onMessageSupport(ord.id);
                                }}
                                className="border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-semibold text-[#111111] hover:border-[#111111]"
                              >
                                {language === 'en' ? 'Message Support' : 'ድጋፍ ጠይቅ'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: MESSAGES & ALERTS */}
            {customerTab === 'messages' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-[#111111]">
                    <Bell className="h-3.5 w-3.5 text-[#F97316]" />
                    <span>
                      {language === 'en'
                        ? 'Notification & Message Center'
                        : 'የማሳወቂያ እና የመልእክት ማዕከል'}
                    </span>
                  </div>
                  {unreadNotificationCount > 0 && onMarkNotificationsRead && (
                    <button
                      type="button"
                      onClick={() => onMarkNotificationsRead()}
                      className="text-[11px] font-semibold text-[#C2410C] underline"
                    >
                      {language === 'en' ? 'Mark all read' : 'ሁሉንም አንብብ'}
                    </button>
                  )}
                </div>

                {notifications.length === 0 ? (
                  <div className="border border-dashed border-[#E5E7EB] bg-[#FAFAFA] p-6 text-center text-xs">
                    <Bell className="mx-auto h-7 w-7 text-[#A1A1AA]" />
                    <p className="mt-2 font-semibold text-[#111111]">
                      {language === 'en' ? 'No new messages' : 'ምንም አዲስ መልእክት የለም'}
                    </p>
                    <p className="mt-1 text-[11px] text-[#52525B]">
                      {language === 'en'
                        ? 'Payment confirmations, assigned rider dispatch alerts, and store replies appear here instantly.'
                        : 'የክፍያ ማረጋገጫ፣ የማድረስ ሰራተኛ ስልክ እና መልእክቶች እዚህ ይደርሳሉ።'}
                    </p>
                  </div>
                ) : (
                  <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                    {notifications.map((item) => {
                      const linkedOrder = item.orderId ? orders.find((o) => o.id === item.orderId) : null;
                      const firstLine = linkedOrder?.items?.[0];
                      const linkedProduct =
                        (item.productId ? products.find((p) => p.id === item.productId) : null) ||
                        (firstLine ? products.find((p) => p.id === firstLine.productId) : null);
                      const summary = item.itemSummary;
                      const thumb = summary?.thumbnail || linkedProduct?.images?.[0];
                      const displayProductName =
                        summary?.productName ||
                        (linkedProduct
                          ? language === 'en'
                            ? linkedProduct.name
                            : linkedProduct.nameAm || linkedProduct.name
                          : item.orderId || '');
                      const variantLine = summary
                        ? `${summary.color ? `${summary.color} · ` : ''}${summary.size ? `Size ${summary.size} · ` : ''}${summary.quantity ? `×${summary.quantity}` : ''}`
                        : firstLine
                          ? `${firstLine.color} · Size ${firstLine.size} · ×${firstLine.quantity}`
                          : '';
                      const displayPrice =
                        summary?.price ?? linkedOrder?.total ?? linkedProduct?.price ?? 0;

                      const handleOpenNotificationRef = () => {
                        if (!item.isRead && onMarkNotificationsRead) {
                          onMarkNotificationsRead(item.id);
                        }
                        if (item.orderId && onOpenOrderById) {
                          onOpenOrderById(item.orderId);
                          return;
                        }
                        if (item.productId && onOpenProductById) {
                          onOpenProductById(item.productId, summary?.color, summary?.size);
                          return;
                        }
                        if (item.orderId) {
                          setCustomerTab('orders');
                        }
                      };

                      const hasRef = Boolean(item.orderId || item.productId || summary);

                      return (
                        <div
                          key={item.id}
                          onClick={hasRef ? handleOpenNotificationRef : undefined}
                          className={`block w-full border p-3 text-left transition ${
                            hasRef ? 'cursor-pointer hover:border-[#111111]' : ''
                          } ${
                            item.isRead
                              ? 'border-[#E5E7EB] bg-white text-[#52525B]'
                              : 'border-[#FED7AA] bg-[#FFF7ED] text-[#111111] shadow-xs'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-xs">
                              {language === 'en' ? item.title : item.titleAm}
                            </span>
                            {!item.isRead && (
                              <span className="h-2 w-2 shrink-0 rounded-full bg-[#F97316]" />
                            )}
                          </div>
                          <p className="mt-1 text-xs">
                            {language === 'en' ? item.body : item.bodyAm}
                          </p>

                          {/* Linked Order / Product Card */}
                          {hasRef && (
                            <div className="mt-2.5 flex items-center gap-2.5 border border-[#E5E7EB] bg-[#FAFAFA] p-2">
                              <div className="relative h-12 w-12 shrink-0 overflow-hidden border border-[#E5E7EB] bg-white">
                                {thumb ? (
                                  <img
                                    src={thumb}
                                    alt={displayProductName || 'Product'}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center bg-[#F4F4F5] text-[9px] font-bold text-[#71717A]">
                                    BELIKA
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="font-bold leading-snug text-xs text-[#111111]">
                                  {displayProductName || linkedOrder?.id}
                                </p>
                                <p className="mt-0.5 text-[10px] text-[#52525B]">
                                  {variantLine ? `${variantLine} · ` : ''}
                                  {displayPrice > 0 && (
                                    <strong className="text-[#111111] tabular-nums">
                                      ETB {displayPrice.toLocaleString('en-US')}
                                    </strong>
                                  )}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!item.isRead && onMarkNotificationsRead) {
                                    onMarkNotificationsRead(item.id);
                                  }
                                  if (item.orderId && onOpenOrderById) {
                                    onOpenOrderById(item.orderId);
                                  } else if (item.productId && onOpenProductById) {
                                    onOpenProductById(item.productId, summary?.color, summary?.size);
                                  } else {
                                    onClose();
                                    if (onOpenTrackOrder) onOpenTrackOrder();
                                    else onGoToOrders();
                                  }
                                }}
                                className="inline-flex shrink-0 items-center gap-1 bg-[#111111] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#EA580C]"
                              >
                                <span>
                                  {item.orderId
                                    ? language === 'en'
                                      ? 'Open Order'
                                      : 'ትዕዛዝ ክፈት'
                                    : language === 'en'
                                      ? 'View Item'
                                      : 'ምርት እይ'}
                                </span>
                              </button>
                            </div>
                          )}

                          <div
                            className="mt-1.5 flex items-center justify-between text-[10px] text-[#71717A]"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span>
                              {new Date(item.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {!item.isRead && onMarkNotificationsRead && (
                              <button
                                type="button"
                                onClick={() => onMarkNotificationsRead(item.id)}
                                className="font-semibold text-[#C2410C] underline"
                              >
                                {language === 'en' ? 'Mark read' : 'አንብቤዋለሁ'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {onMessageSupport && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onMessageSupport();
                    }}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 border border-[#111111] bg-white text-xs font-semibold text-[#111111] transition hover:bg-[#FAFAFA]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>
                      {language === 'en'
                        ? 'Send Message to Customer Support'
                        : 'ለደንበኛ ድጋፍ መልእክት ላክ'}
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* TAB 3: PROFILE & DETAILS */}
            {customerTab === 'profile' && (
              <div className="space-y-3 text-xs">
                <div className="border border-[#E5E7EB] bg-[#FAFAFA] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-base font-bold text-[#111111]">{currentUser.name}</p>
                      <p className="text-[#52525B]">{currentUser.identifier}</p>
                    </div>
                    <span className="shrink-0 bg-[#111111] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                      {currentUser.role === 'owner' ? 'Owner Admin' : currentUser.role}
                    </span>
                  </div>
                </div>

                <div className="border border-[#E5E7EB] bg-white p-3 text-xs text-[#52525B]">
                  <p className="font-bold text-[#111111]">
                    {language === 'en' ? 'Store & Delivery Policy' : 'የማድረስ መመሪያ'}
                  </p>
                  <p className="mt-1">
                    • <strong>Addis Ababa:</strong> Flat 300 ETB store delivery fee. Delivered directly to your home or office.
                  </p>
                  <p className="mt-0.5">
                    • <strong>Regional (Hawassa, Bahir Dar, etc.):</strong> Dispatched safely via regional bus/cargo service with tracking.
                  </p>
                </div>

                <div className={`grid gap-2 ${isStaffUser ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  <button
                    type="button"
                    onClick={onGoToWishlist}
                    className="group flex items-center justify-between border border-[#FED7AA] bg-[#FFF7ED] p-3.5 pr-4 sm:pr-5 text-left transition-colors hover:border-[#F97316] hover:bg-[#FFEDD5]"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#F97316] text-white">
                        <Heart className="h-4 w-4 fill-white" />
                      </div>
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#C2410C]">
                          {t.wishlist}
                        </p>
                        <p className="mt-0.5 text-base font-bold text-[#111111] tabular-nums lining-nums">
                          {favoritesCount} {language === 'en' ? 'saved' : 'እቃ'}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-white/80 px-2.5 py-1 text-xs font-bold text-[#C2410C] shadow-xs transition-all group-hover:bg-white group-hover:translate-x-0.5">
                      <span>{language === 'en' ? 'Open' : 'ክፈት'}</span>
                      <ChevronRight className="h-4 w-4" />
                    </span>
                  </button>
                  {isStaffUser && (
                    <button
                      type="button"
                      onClick={onGoToStaff}
                      className="flex items-center justify-between border border-[#111111] bg-[#111111] p-3.5 text-left text-white transition-colors hover:bg-[#EA580C] hover:border-[#EA580C]"
                    >
                      <div>
                        <p className="text-[11px] text-[#FED7AA]">Merchant Portal</p>
                        <p className="mt-0.5 text-sm font-bold">Staff Console →</p>
                      </div>
                    </button>
                  )}
                </div>

                {currentUser.role === 'owner' && onOpenDownloads && (
                  <button
                    type="button"
                    onClick={onOpenDownloads}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 border border-[#111111] bg-[#111111] px-3 text-xs font-bold text-[#FED7AA] transition hover:bg-[#EA580C] hover:border-[#EA580C] hover:text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      {language === 'en'
                        ? 'Download Expo Bundle & Full Project (.zip)'
                        : 'የExpo እና ሙሉ ፕሮጀክት ፋይሎችን አውርድ (.zip)'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 border border-[#FECACA] bg-[#FEF2F2] text-xs font-semibold text-[#DC2626] transition hover:bg-[#FEE2E2]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{language === 'en' ? 'Sign Out' : 'ውጣ'}</span>
                </button>
              </div>
            )}
          </div>
        ) : resetStep === 'request' ? (
          <form onSubmit={onRequestResetOtp} className="mt-4 space-y-3">
            <p className="text-xs text-[#52525B]">
              {language === 'en'
                ? 'Enter the email address or phone linked to your Belika account to receive a 6-digit password reset code.'
                : 'የ6 አሃዝ የይለፍ ቃል መቀየሪያ ኮድ ለማግኘት የተመዘገበ ኢሜይል ወይም ስልክ ያስገቡ።'}
            </p>
            <input
              value={resetIdentifier}
              onChange={(e) => onSetResetIdentifier?.(e.target.value)}
              placeholder={language === 'en' ? 'Email or registered phone' : 'ኢሜይል ወይም ስልክ'}
              autoFocus
              className="min-h-[42px] w-full border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 text-sm focus:border-[#111111] focus:bg-white focus:outline-none"
            />
            {authError && (
              <p className="border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {authError}
              </p>
            )}
            <button
              type="submit"
              disabled={authLoading}
              className="min-h-[44px] w-full bg-[#111111] text-sm font-semibold text-white transition-colors hover:bg-[#EA580C] disabled:opacity-60"
            >
              {authLoading
                ? (language === 'en' ? 'Sending code…' : 'እየላከ ነው…')
                : (language === 'en' ? 'Send Reset Code' : 'የመቀየሪያ ኮድ ላክ')}
            </button>
            <button
              type="button"
              onClick={onCancelReset}
              className="flex w-full items-center justify-center gap-1.5 py-1 text-xs text-[#52525B] underline hover:text-[#111111]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{language === 'en' ? 'Back to Sign In' : 'ወደ መግቢያ ተመለስ'}</span>
            </button>
            {authStatus.hasOwner && authStatus.passcodeRequired && onCompleteOwnerPasscodeReset && onSetResetStep && (
              <div className="border-t border-[#E5E7EB] pt-3">
                <button
                  type="button"
                  onClick={() => onSetResetStep('passcode')}
                  className="min-h-[40px] w-full border border-[#FED7AA] bg-[#FFF7ED] px-3 text-xs font-semibold text-[#C2410C] transition hover:border-[#F97316] hover:bg-[#FFEDD5]"
                >
                  {language === 'en'
                    ? 'Store Owner? Reset instantly with Admin Passcode'
                    : 'የመደብሩ ባለቤት ነዎት? በአስተዳዳሪ ሚስጥር ቃል ይቀይሩ'}
                </button>
              </div>
            )}
          </form>
        ) : resetStep === 'passcode' ? (
          <form onSubmit={onCompleteOwnerPasscodeReset} className="mt-4 space-y-3">
            <div className="border border-[#FED7AA] bg-[#FFF7ED] p-3 text-xs text-[#7C2D12]">
              {language === 'en'
                ? 'Enter your Owner login email, your Admin Setup Passcode, and a new password to sign in immediately.'
                : 'የባለቤት ኢሜይልዎን፣ የአስተዳዳሪ ሚስጥር ቃልን እና አዲስ የይለፍ ቃል ያስገቡ።'}
            </div>
            <input
              value={resetIdentifier}
              onChange={(e) => onSetResetIdentifier?.(e.target.value)}
              placeholder={authStatus.ownerIdentifier || (language === 'en' ? 'Owner email' : 'የባለቤት ኢሜይል')}
              className="min-h-[42px] w-full border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 text-sm focus:border-[#111111] focus:bg-white focus:outline-none"
            />
            <div className="relative">
              <input
                type={showOwnerResetPasscode ? 'text' : 'password'}
                value={resetOwnerPasscode}
                onChange={(e) => onSetResetOwnerPasscode?.(e.target.value)}
                placeholder={language === 'en' ? 'Admin Setup Passcode' : 'የአስተዳዳሪ ሚስጥር ቃል'}
                autoFocus
                className="min-h-[42px] w-full border border-[#E5E7EB] bg-[#FAFAFA] pl-3.5 pr-10 text-sm focus:border-[#111111] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowOwnerResetPasscode((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#52525B] hover:text-[#111111]"
                aria-label={showOwnerResetPasscode ? 'Hide passcode' : 'Show passcode'}
              >
                {showOwnerResetPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div className="relative">
              <input
                type={showResetPassword ? 'text' : 'password'}
                value={resetNewPassword}
                onChange={(e) => onSetResetNewPassword?.(e.target.value)}
                placeholder={language === 'en' ? 'New Owner Password (6+ chars)' : 'አዲስ የይለፍ ቃል (6+)'}
                className="min-h-[42px] w-full border border-[#E5E7EB] bg-[#FAFAFA] pl-3.5 pr-10 text-sm focus:border-[#111111] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowResetPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#52525B] hover:text-[#111111]"
                aria-label={showResetPassword ? 'Hide password' : 'Show password'}
              >
                {showResetPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {authError && (
              <p className="border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {authError}
              </p>
            )}
            <button
              type="submit"
              disabled={authLoading}
              className="min-h-[44px] w-full bg-[#111111] text-sm font-semibold text-white transition-colors hover:bg-[#EA580C] disabled:opacity-60"
            >
              {authLoading
                ? (language === 'en' ? 'Updating password…' : 'እየቀየረ ነው…')
                : (language === 'en' ? 'Reset Owner Password & Sign In' : 'የባለቤት የይለፍ ቃል ቀይርና ግባ')}
            </button>
            <button
              type="button"
              onClick={() => onSetResetStep?.('request')}
              className="flex w-full items-center justify-center gap-1.5 py-1 text-xs text-[#52525B] underline hover:text-[#111111]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{language === 'en' ? 'Use Email Reset Code instead' : 'በኢሜይል ኮድ ተጠቀም'}</span>
            </button>
          </form>
        ) : resetStep === 'verify' ? (
          <form onSubmit={onCompleteResetPassword} className="mt-4 space-y-3">
            <div className="border border-[#E5E7EB] bg-[#FAFAFA] p-3 text-xs text-[#52525B]">
              <div className="flex items-center gap-2 font-semibold text-[#111111]">
                <Mail className="h-4 w-4 text-[#F97316]" />
                <span>
                  {language === 'en'
                    ? `Reset code sent to ${resetEmail}`
                    : `ኮድ ወደ ${resetEmail} ተልኳል`}
                </span>
              </div>
              {devResetHint && (
                <p className="mt-1.5 font-bold text-[#C2410C]">
                  {language === 'en' ? `[Dev/Demo Code]: ${devResetHint}` : `[የሙከራ ኮድ]: ${devResetHint}`}
                </p>
              )}
            </div>
            <input
              type="text"
              value={resetCode}
              onChange={(e) => onSetResetCode?.(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              maxLength={6}
              autoFocus
              className="min-h-[44px] w-full border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 text-center text-xl font-bold tracking-[6px] text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
            />
            <div className="relative">
              <input
                type={showResetPassword ? 'text' : 'password'}
                value={resetNewPassword}
                onChange={(e) => onSetResetNewPassword?.(e.target.value)}
                placeholder={language === 'en' ? 'New Password (6+ chars)' : 'አዲስ የይለፍ ቃል (6+)'}
                className="min-h-[42px] w-full border border-[#E5E7EB] bg-[#FAFAFA] pl-3.5 pr-10 text-sm focus:border-[#111111] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowResetPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#52525B] hover:text-[#111111]"
                aria-label={showResetPassword ? 'Hide password' : 'Show password'}
              >
                {showResetPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {authError && (
              <p className="border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {authError}
              </p>
            )}
            <button
              type="submit"
              disabled={authLoading}
              className="min-h-[44px] w-full bg-[#111111] text-sm font-semibold text-white transition-colors hover:bg-[#EA580C] disabled:opacity-60"
            >
              {authLoading
                ? (language === 'en' ? 'Updating password…' : 'እየቀየረ ነው…')
                : (language === 'en' ? 'Update Password & Sign In' : 'የይለፍ ቃል ቀይርና ግባ')}
            </button>
            <button
              type="button"
              onClick={onCancelReset}
              className="flex w-full items-center justify-center gap-1.5 py-1 text-xs text-[#52525B] underline hover:text-[#111111]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{language === 'en' ? 'Cancel' : 'ሰርዝ'}</span>
            </button>
          </form>
        ) : showOtpStep ? (
          <div className="mt-4 space-y-4">
            <div className="border border-[#E5E7EB] bg-[#FAFAFA] p-3 text-xs text-[#52525B]">
              <div className="flex items-center gap-2 font-semibold text-[#111111]">
                <Mail className="h-4 w-4 text-[#F97316]" />
                <span>{language === 'en' ? 'Check your email' : 'ኢሜይልዎን ይፈትሹ'}</span>
              </div>
              <p className="mt-1">
                {language === 'en'
                  ? `We sent a 6-digit verification code to ${pendingOtpEmail}.`
                  : `የ6 አሃዝ ማረጋገጫ ኮድ ወደ ${pendingOtpEmail} ልከናል።`}
              </p>
              {devOtpHint && (
                <p className="mt-1.5 font-bold text-[#C2410C]">
                  {language === 'en' ? `[Dev/Demo Code]: ${devOtpHint}` : `[የሙከራ ኮድ]: ${devOtpHint}`}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111111]">
                {language === 'en' ? '6-Digit Verification Code' : 'የ6 አሃዝ ማረጋገጫ ኮድ'}
              </label>
              <input
                type="text"
                value={otpCode}
                onChange={(e) => onSetOtpCode?.(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                maxLength={6}
                autoFocus
                className="min-h-[44px] w-full border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 text-center text-xl font-bold tracking-[6px] text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
              />
            </div>

            {authError && (
              <p className="border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {authError}
              </p>
            )}

            <button
              type="button"
              disabled={authLoading}
              onClick={onVerifyOtp}
              className="min-h-[44px] w-full bg-[#111111] text-sm font-semibold text-white transition hover:bg-[#EA580C] disabled:opacity-60"
            >
              {authLoading
                ? (language === 'en' ? 'Verifying…' : 'እያረጋገጠ ነው…')
                : (language === 'en' ? 'Verify & Complete Account' : 'ኮዱን አረጋግጥና መለያ ፍጠር')}
            </button>

            <button
              type="button"
              onClick={onCancelOtp}
              className="flex w-full items-center justify-center gap-1.5 py-1 text-xs text-[#52525B] underline hover:text-[#111111]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{language === 'en' ? 'Back to registration details' : 'ወደ መለያ መሙያ ተመለስ'}</span>
            </button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-4 space-y-3">
            <div className="flex border border-[#E5E7EB] bg-[#FAFAFA] p-1">
              <button
                type="button"
                onClick={() => onSetAuthMode('signin')}
                className={`flex-1 py-1.5 text-xs font-semibold ${
                  authMode === 'signin' ? 'bg-[#111111] text-white' : 'text-[#52525B]'
                }`}
              >
                {language === 'en' ? 'Sign In' : 'ግባ'}
              </button>
              <button
                type="button"
                onClick={() => onSetAuthMode('signup')}
                className={`flex-1 py-1.5 text-xs font-semibold ${
                  authMode === 'signup' ? 'bg-[#111111] text-white' : 'text-[#52525B]'
                }`}
              >
                {language === 'en' ? 'Sign Up' : 'ተመዝገብ'}
              </button>
              {!authStatus.hasOwner && (
                <button
                  type="button"
                  onClick={() => onSetAuthMode('claim-owner')}
                  className={`flex-1 py-1.5 text-xs font-semibold ${
                    authMode === 'claim-owner' ? 'bg-[#F97316] text-white' : 'text-[#C2410C]'
                  }`}
                >
                  Owner Setup
                </button>
              )}
            </div>

            {authStatus.hasOwner && authMode === 'signin' && (
              <div className="border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 text-[11px] text-[#52525B]">
                <p>
                  {language === 'en'
                    ? 'Owner Admin is active on this store.'
                    : 'የባለቤት መለያ ቀድሞውኑ ነቅቷል።'}
                </p>
                {authStatus.ownerIdentifier && (
                  <p className="mt-0.5 font-bold text-[#111111]">
                    Owner Login: <span className="underline select-all">{authStatus.ownerIdentifier}</span>
                  </p>
                )}
                <p className="mt-1 text-[10px] text-[#71717A]">
                  {language === 'en'
                    ? 'Enter your Owner email/phone and password above to open Merchant Studio.'
                    : 'ወደ መደብር አስተዳዳሪ ለመግባት ከላይ በባለቤት መረጃ ይግቡ።'}
                </p>
              </div>
            )}

            {(authMode === 'signup' || authMode === 'claim-owner') && (
              <input
                value={authName}
                onChange={(e) => onSetAuthName(e.target.value)}
                placeholder={language === 'en' ? 'Full Name' : 'ሙሉ ስም'}
                className="min-h-[42px] w-full border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 text-sm focus:border-[#111111] focus:bg-white focus:outline-none"
              />
            )}
            <input
              value={authIdentifier}
              onChange={(e) => onSetAuthIdentifier(e.target.value)}
              placeholder={
                language === 'en'
                  ? 'Phone number (09...) or Email'
                  : 'ስልክ ቁጥር (09...) ወይም ኢሜይል'
              }
              className="min-h-[42px] w-full border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 text-sm focus:border-[#111111] focus:bg-white focus:outline-none"
            />
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={authPassword}
                onChange={(e) => onSetAuthPassword(e.target.value)}
                placeholder={language === 'en' ? 'Password / Merchant PIN' : 'የይለፍ ቃል / ፒን'}
                className="min-h-[42px] w-full border border-[#E5E7EB] bg-[#FAFAFA] pl-3.5 pr-10 text-sm focus:border-[#111111] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#52525B] hover:text-[#111111]"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {authMode === 'signin' && onStartForgotPassword && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onStartForgotPassword}
                  className="text-xs font-semibold text-[#52525B] underline hover:text-[#EA580C]"
                >
                  {language === 'en' ? 'Forgot password?' : 'የይለፍ ቃል ረሱ?'}
                </button>
              </div>
            )}
            {authMode === 'signup' && (
              <div className="relative">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={authConfirmPassword}
                  onChange={(e) => onSetAuthConfirmPassword?.(e.target.value)}
                  placeholder={language === 'en' ? 'Confirm Password' : 'የይለፍ ቃል ያረጋግጡ'}
                  className="min-h-[42px] w-full border border-[#E5E7EB] bg-[#FAFAFA] pl-3.5 pr-10 text-sm focus:border-[#111111] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#52525B] hover:text-[#111111]"
                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            )}
            {authMode === 'claim-owner' && authStatus.passcodeRequired && (
              <input
                type="password"
                value={authPasscode}
                onChange={(e) => onSetAuthPasscode(e.target.value)}
                placeholder="Admin setup passcode"
                className="min-h-[42px] w-full border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 text-sm"
              />
            )}
            {authError && (
              <p className="border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {authError}
              </p>
            )}
            <button
              type="submit"
              disabled={authLoading}
              className="min-h-[44px] w-full bg-[#111111] text-sm font-semibold text-white transition-colors hover:bg-[#EA580C] disabled:opacity-60"
            >
              {authLoading
                ? 'Please wait…'
                : authMode === 'signup'
                  ? language === 'en'
                    ? 'Create Account'
                    : 'መለያ ፍጠር'
                  : authMode === 'claim-owner'
                    ? 'Activate Owner Admin'
                    : language === 'en'
                      ? 'Sign In'
                      : 'ግባ'}
            </button>
          </form>
        )}

        {!currentUser && !resetStep && !showOtpStep && onOpenTrackOrder && (
          <div className="mt-4 border-t border-[#E5E7EB] pt-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTrackOrder();
              }}
              className="inline-flex w-full items-center justify-center gap-1.5 border border-[#E5E7EB] bg-[#FAFAFA] py-2.5 text-xs font-semibold text-[#111111] transition hover:border-[#111111]"
            >
              <PackageSearch className="h-3.5 w-3.5 text-[#F97316]" />
              <span>
                {language === 'en' ? 'Track an Order (Order ID + Phone)' : 'ትዕዛዝ ተከታተል'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

interface SupportModalProps {
  open: boolean;
  language: Language;
  activeBranchInfo: BranchInfo;
  supportDepartment: Department;
  supportContact: string;
  supportTopic: string;
  supportBody: string;
  supportSending: boolean;
  supportMessages: SupportMessage[];
  onClose: () => void;
  onSetDepartment: (d: Department) => void;
  onSetContact: (v: string) => void;
  onSetTopic: (v: string) => void;
  onSetBody: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function SupportModal({
  open,
  language,
  activeBranchInfo,
  supportDepartment,
  supportContact,
  supportTopic,
  supportBody,
  supportSending,
  supportMessages,
  onClose,
  onSetDepartment,
  onSetContact,
  onSetTopic,
  onSetBody,
  onSubmit,
}: SupportModalProps) {
  const messageInputRef = useRef<HTMLTextAreaElement>(null);

  if (!open) return null;

  const quickActions = [
    {
      id: 'payment',
      topicEn: 'Check Payment',
      topicAm: 'ክፍያ አረጋግጥ',
      promptEn: 'Please verify my Telebirr / bank transfer payment for Order #: ',
      promptAm: 'የትዕዛዝ ቁጥር # የባንክ/ቴሌብር ክፍያዬን ያረጋግጡልኝ፡ ',
      icon: <CreditCard className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'order',
      topicEn: 'Check Order',
      topicAm: 'ትዕዛዝ ፈትሽ',
      promptEn: 'I would like a delivery / pickup status update on Order #: ',
      promptAm: 'ስለ ትዕዛዝ ቁጥር # ሁኔታ ማወቅ እፈልጋለሁ፡ ',
      icon: <PackageSearch className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'resize',
      topicEn: 'Return or Resize',
      topicAm: 'መመለስ ወይም መጠን መቀየር',
      promptEn: 'I would like to exchange size or return an item from Order #: ',
      promptAm: 'ከትዕዛዝ ቁጥር # መጠን መቀየር ወይም መመለስ እፈልጋለሁ፡ ',
      icon: <RotateCcw className="h-3.5 w-3.5 shrink-0" />,
    },
  ] as const;

  const templatePrompts = new Set<string>(
    quickActions.flatMap((q) => [q.promptEn, q.promptAm]),
  );

  const handleSelectQuickTopic = (action: (typeof quickActions)[number]) => {
    const label = language === 'en' ? action.topicEn : action.topicAm;
    const starter = language === 'en' ? action.promptEn : action.promptAm;
    onSetTopic(label);
    if (!supportBody.trim() || templatePrompts.has(supportBody)) {
      onSetBody(starter);
    }
    window.setTimeout(() => {
      messageInputRef.current?.focus();
    }, 10);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto border border-[#E5E7EB] bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between">
          <div>
            <h3 className="font-display text-xl font-bold text-[#111111]">
              {language === 'en' ? 'Belika Customer Support' : 'የበሊካ የደንበኛ ድጋፍ'}
            </h3>
            <p className="text-xs text-[#52525B]">
              {language === 'en'
                ? 'In-app online help for payments, orders & size exchanges'
                : 'ስለ ክፍያ፣ ትዕዛዝ ወይም መጠን መቀየር ቀጥታ እርዳታ'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close support"
            className="flex h-9 w-9 items-center justify-center border border-[#E5E7EB] bg-white text-[#111111] hover:border-[#111111]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#52525B]">
            {language === 'en' ? 'Quick Help Options' : 'ፈጣን የድጋፍ አማራጮች'}
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {quickActions.map((action) => {
              const label = language === 'en' ? action.topicEn : action.topicAm;
              const isSelected = supportTopic === action.topicEn || supportTopic === action.topicAm;
              return (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => handleSelectQuickTopic(action)}
                  className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 border px-2.5 py-2 text-xs font-semibold transition-colors ${
                    isSelected
                      ? 'border-[#111111] bg-[#111111] text-white'
                      : 'border-[#E5E7EB] bg-[#FAFAFA] text-[#111111] hover:border-[#F97316] hover:bg-[#FFF7ED]'
                  }`}
                >
                  {action.icon}
                  <span className="whitespace-nowrap">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={onSubmit} className="mt-4 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <select
              value={supportDepartment}
              onChange={(e) => onSetDepartment(e.target.value as Department)}
              className="min-h-[38px] border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs font-semibold text-[#111111]"
            >
              <option value="Women">Belika Women</option>
              <option value="Men">Belika Man</option>
              <option value="Kids">Belika Kids</option>
            </select>
            <input
              value={supportContact}
              onChange={(e) => onSetContact(e.target.value)}
              placeholder={language === 'en' ? 'Your phone / Telegram @' : 'ስልክ ወይም ቴሌግራም @'}
              className="min-h-[38px] border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs text-[#111111]"
            />
          </div>
          <input
            value={supportTopic}
            onChange={(e) => onSetTopic(e.target.value)}
            placeholder={language === 'en' ? 'Topic' : 'ርዕስ'}
            className="min-h-[38px] w-full border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs font-semibold text-[#111111]"
          />
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
              {language === 'en' ? 'Message or Other Inquiries' : 'መልእክት ወይም ሌሎች ጥያቄዎች'}
            </label>
            <textarea
              ref={messageInputRef}
              rows={3}
              value={supportBody}
              onChange={(e) => onSetBody(e.target.value)}
              placeholder={
                language === 'en'
                  ? 'Write your message, Order ID, payment reference, or any other inquiry…'
                  : 'መልእክትዎን፣ የትዕዛዝ ቁጥር፣ የክፍያ ማረጋገጫ ወይም ሌላ ጥያቄ ይጻፉ…'
              }
              className="w-full border border-[#E5E7EB] bg-[#FAFAFA] p-3 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={supportSending}
            className="min-h-[42px] w-full bg-[#F97316] text-xs font-semibold text-white transition-colors hover:bg-[#EA580C] disabled:opacity-60"
          >
            {supportSending
              ? language === 'en'
                ? 'Sending…'
                : 'በመላክ ላይ…'
              : language === 'en'
                ? 'Send Message to Belika'
                : 'መልእክት ላክ'}
          </button>
        </form>

        {(activeBranchInfo.telegramSupport || activeBranchInfo.telegramChannel) && (
          <div className="mt-3 flex items-center justify-between border-t border-[#E5E7EB] pt-3 text-[11px] text-[#52525B]">
            <span>{language === 'en' ? 'Prefer Telegram?' : 'በቴሌግራም ይፈልጋሉ?'}</span>
            <a
              href={activeBranchInfo.telegramSupport || activeBranchInfo.telegramChannel}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-[#0088cc] hover:underline"
            >
              <TelegramIcon className="h-3.5 w-3.5" />
              <span>{language === 'en' ? 'Open Branch Telegram' : 'የቅርንጫፍ ቴሌግራም'}</span>
            </a>
          </div>
        )}

        {supportMessages.length > 0 && (
          <div className="mt-5 border-t border-[#E5E7EB] pt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#52525B]">
              {language === 'en' ? 'Recent Support Tickets' : 'የቅርብ መልእክቶች'}
            </p>
            <div className="space-y-2">
              {supportMessages.slice(0, 3).map((msg) => (
                <div key={msg.id} className="border border-[#E5E7EB] bg-[#FAFAFA] p-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#111111]">{msg.topic}</span>
                    <span className="text-[10px] font-semibold uppercase text-[#52525B]">
                      {msg.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[#52525B]">{msg.message}</p>
                  {msg.reply && (
                    <p className="mt-1.5 border-t border-[#E5E7EB] pt-1.5 font-medium text-[#166534]">
                      Belika Reply: {msg.reply}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface ExpoExportModalProps {
  open: boolean;
  isOwner?: boolean;
  downloadTab: 'expo' | 'handoff';
  downloadingZip: string | null;
  downloadError?: string | null;
  expoAppSource: string;
  handoffGuideSource: string;
  onClose: () => void;
  onOpenOwnerAuth?: () => void;
  onSetDownloadTab: (tab: 'expo' | 'handoff') => void;
  onDownloadZip: (endpoint: string, filename: string) => void;
  onToast: (msg: string) => void;
}

export function ExpoExportModal({
  open,
  isOwner = false,
  downloadTab,
  downloadingZip,
  downloadError = null,
  expoAppSource,
  handoffGuideSource,
  onClose,
  onOpenOwnerAuth,
  onSetDownloadTab,
  onDownloadZip,
  onToast,
}: ExpoExportModalProps) {
  if (!open) return null;

  const termuxZipCommand = [
    'ZIP_FILE=$(ls -t /storage/emulated/0/Download/belika-expo-bundle*.zip 2>/dev/null | head -n 1)',
    'echo "Extracting: $ZIP_FILE"',
    'rm -rf ~/belika && mkdir -p ~/belika/expo && cd ~/belika/expo',
    'unzip -o "$ZIP_FILE"',
    'npm install --no-audit --no-fund --loglevel=http && npx expo start -c --offline',
  ].join('\n');

  const termuxQuickUpdateCommand = [
    'APP_SRC=$(ls -t /storage/emulated/0/Download/App*.tsx* 2>/dev/null | head -n 1)',
    'echo "Updating Expo App.tsx from: $APP_SRC"',
    'cp -f "$APP_SRC" ~/belika/expo/App.tsx',
    'cd ~/belika/expo && npx expo start -c --offline',
  ].join('\n');

  const copyCommand = async (cmd: string, label: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      onToast(`Copied ${label}`);
    } catch {
      onToast('Copy failed — select from code box');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto border border-[#E5E7EB] bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-xl font-bold text-[#111111]">
              {downloadTab === 'expo'
                ? 'Expo Bundle & Android Termux Setup'
                : 'Account Migration & Full Setup Guide'}
            </h3>
            <p className="text-xs text-[#52525B]">
              {downloadTab === 'expo'
                ? 'Download once via ZIP, then sync future updates with App.tsx only.'
                : 'GitHub refresh steps, Termux setup, API setup, and full project backup.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#E5E7EB] bg-white text-[#111111] hover:border-[#111111]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-3 flex gap-1.5 border border-[#E5E7EB] bg-[#FAFAFA] p-1">
          <button
            type="button"
            onClick={() => onSetDownloadTab('expo')}
            className={`flex-1 whitespace-nowrap px-3 py-2 text-xs font-semibold transition-colors ${
              downloadTab === 'expo'
                ? 'bg-[#111111] text-white'
                : 'text-[#52525B] hover:text-[#111111]'
            }`}
          >
            Expo App &amp; Termux
          </button>
          <button
            type="button"
            onClick={() => onSetDownloadTab('handoff')}
            className={`flex-1 whitespace-nowrap px-3 py-2 text-xs font-semibold transition-colors ${
              downloadTab === 'handoff'
                ? 'bg-[#111111] text-white'
                : 'text-[#52525B] hover:text-[#111111]'
            }`}
          >
            GitHub &amp; Handoff (.md)
          </button>
        </div>

        <div className="mb-3 border border-[#E5E7EB] bg-[#FAFAFA] p-3 text-[11px] leading-relaxed text-[#52525B]">
          {downloadTab === 'expo' ? (
            <>
              Tap <strong>Download Expo Bundle (.zip)</strong> for first-time setup with all local{' '}
              <code>assets/</code> photos. Later, when only screen code changes, tap{' '}
              <strong>Download App.tsx only</strong> instead of re-downloading the ZIP.
            </>
          ) : (
            <>
              To start a fresh lag-free AI Studio thread, use <strong>Save to GitHub</strong> in the
              top menu and <strong>Import from GitHub</strong> (AI Studio chat does not accept{' '}
              <code>.zip</code> uploads).
            </>
          )}
        </div>

        {!isOwner && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
            <span>
              <strong>Owner sign-in required</strong> to download ZIP backups with source &amp; photos.
            </span>
            {onOpenOwnerAuth && (
              <button
                type="button"
                onClick={onOpenOwnerAuth}
                className="min-h-[40px] whitespace-nowrap bg-[#111111] px-3 py-1.5 text-[11px] font-bold text-white"
              >
                Sign In as Owner
              </button>
            )}
          </div>
        )}

        {downloadError && (
          <div className="mb-3 border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
            <strong>Download failed:</strong> {downloadError}
          </div>
        )}

        <div className="mb-4 flex flex-wrap gap-2">
          {downloadTab === 'expo' && (
            <button
              type="button"
              disabled={downloadingZip !== null || !isOwner}
              onClick={() => onDownloadZip('/api/export-expo.zip', 'belika-expo-bundle.zip')}
              className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap bg-[#F97316] px-4 py-2 text-xs font-bold text-white hover:bg-[#EA580C] disabled:opacity-50"
            >
              <Download className="h-4 w-4 shrink-0" />
              {downloadingZip === 'belika-expo-bundle.zip'
                ? 'Preparing Expo Bundle...'
                : 'Download Expo Bundle (.zip)'}
            </button>
          )}
          <button
            type="button"
            disabled={downloadingZip !== null || !isOwner}
            onClick={() =>
              onDownloadZip('/api/export-project.zip', 'belika-online-store-full-project.zip')
            }
            className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap border border-[#111111] bg-white px-4 py-2 text-xs font-bold text-[#111111] hover:bg-[#FAFAFA] disabled:opacity-50"
          >
            <Download className="h-4 w-4 shrink-0" />
            {downloadingZip === 'belika-online-store-full-project.zip'
              ? 'Preparing Full Project...'
              : 'Download Full Project (.zip)'}
          </button>
          {isOwner && (
            <>
              <button
                type="button"
                disabled={downloadingZip !== null}
                onClick={() =>
                  onDownloadZip(
                    '/api/admin/audit-report.md',
                    'belika-project-audit-upgrade-report.md',
                  )
                }
                className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap border border-[#FED7AA] bg-[#FFF7ED] px-4 py-2 text-xs font-bold text-[#C2410C] hover:border-[#F97316] disabled:opacity-50"
              >
                <Download className="h-4 w-4 shrink-0" />
                {downloadingZip === 'belika-project-audit-upgrade-report.md'
                  ? 'Preparing Audit .md...'
                  : 'Download Audit (.md)'}
              </button>
              <button
                type="button"
                disabled={downloadingZip !== null}
                onClick={() =>
                  onDownloadZip(
                    '/api/admin/audit-report.pdf',
                    'belika-project-audit-upgrade-report.pdf',
                  )
                }
                className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap bg-[#111111] px-4 py-2 text-xs font-bold text-white hover:bg-[#EA580C] disabled:opacity-50"
              >
                <Download className="h-4 w-4 shrink-0" />
                {downloadingZip === 'belika-project-audit-upgrade-report.pdf'
                  ? 'Building Audit .pdf...'
                  : 'Download Audit (.pdf)'}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              const content = downloadTab === 'expo' ? expoAppSource : handoffGuideSource;
              const filename = downloadTab === 'expo' ? 'App.tsx' : 'HANDOFF_SETUP.md';
              const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
              const url = URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = url;
              link.download = filename;
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              URL.revokeObjectURL(url);
              onToast(`Downloaded ${filename}`);
            }}
            className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#EA580C]"
          >
            <Download className="h-4 w-4 shrink-0" />
            {downloadTab === 'expo' ? 'Download App.tsx only' : 'Download HANDOFF_SETUP.md'}
          </button>
          <button
            type="button"
            onClick={async () => {
              const content = downloadTab === 'expo' ? expoAppSource : handoffGuideSource;
              try {
                await navigator.clipboard.writeText(content);
                onToast(
                  downloadTab === 'expo'
                    ? 'Copied Expo App.tsx to clipboard'
                    : 'Copied Handoff Guide to clipboard',
                );
              } catch {
                onToast('Select and copy from the box below');
              }
            }}
            className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-semibold text-[#111111]"
          >
            <Copy className="h-4 w-4 shrink-0" />
            {downloadTab === 'expo' ? 'Copy Full Code' : 'Copy Handoff Guide'}
          </button>
        </div>

        {downloadTab === 'expo' && (
          <div className="mb-4 space-y-3 border-t border-[#E5E7EB] pt-3">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#111111]">
                  01. First-Time Termux ZIP Setup · Android Downloads Path
                </span>
                <button
                  type="button"
                  onClick={() => copyCommand(termuxZipCommand, 'Termux setup command')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-1 text-[11px] font-semibold text-[#111111] hover:bg-[#F4F4F5]"
                >
                  <Copy className="h-3.5 w-3.5 shrink-0" />
                  Copy Setup Command
                </button>
              </div>
              <pre className="overflow-x-auto border border-[#E5E7EB] bg-[#FAFAFA] p-2.5 font-mono text-[10px] leading-relaxed text-[#111111]">
                {termuxZipCommand}
              </pre>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#111111]">
                  02. Fast App.tsx Update · Skip Re-Downloading ZIP
                </span>
                <button
                  type="button"
                  onClick={() => copyCommand(termuxQuickUpdateCommand, 'Termux update command')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-1 text-[11px] font-semibold text-[#111111] hover:bg-[#F4F4F5]"
                >
                  <Copy className="h-3.5 w-3.5 shrink-0" />
                  Copy Update Command
                </button>
              </div>
              <pre className="overflow-x-auto border border-[#E5E7EB] bg-[#FAFAFA] p-2.5 font-mono text-[10px] leading-relaxed text-[#111111]">
                {termuxQuickUpdateCommand}
              </pre>
              <p className="mt-1 text-[10px] text-[#52525B]">
                Automatically picks the newest <code>belika-expo-bundle*.zip</code> or <code>App*.tsx*</code> in Downloads (even if Android renamed it <code>(1)</code>), and connects to{' '}
                <code>https://belikaonlinestore.ai.studio</code> by default.
              </p>
            </div>
          </div>
        )}

        <textarea
          readOnly
          value={downloadTab === 'expo' ? expoAppSource : handoffGuideSource}
          onFocus={(e) => e.currentTarget.select()}
          className="h-40 w-full border border-[#E5E7EB] bg-[#FAFAFA] p-3 font-mono text-[11px] text-[#111111] focus:outline-none"
        />
      </div>
    </div>
  );
}

interface TrackOrderLookupModalProps {
  open: boolean;
  language: Language;
  products?: Product[];
  localOrders: StoreOrder[];
  initialOrderId?: string;
  telegramUrl?: string;
  onClose: () => void;
  onMessageSupport: (orderId: string) => void;
  onToast: (msg: string) => void;
  orderStatusLabel: (status: OrderStatus) => string;
  renderOrderStepper: (status: OrderStatus) => React.ReactNode;
  onCancelOrder?: (orderId: string, reason?: string) => Promise<{ ok: boolean }> | void;
}

export function TrackOrderLookupModal({
  open,
  language,
  products = [],
  localOrders,
  initialOrderId,
  telegramUrl,
  onClose,
  onMessageSupport,
  onToast,
  orderStatusLabel,
  renderOrderStepper,
  onCancelOrder,
}: TrackOrderLookupModalProps) {
  const [orderIdInput, setOrderIdInput] = useState(initialOrderId || '');
  const [phoneInput, setPhoneInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [matchedOrder, setMatchedOrder] = useState<StoreOrder | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);

  useEffect(() => {
    if (open && initialOrderId) {
      setOrderIdInput(initialOrderId);
    }
    if (!open) {
      setErrorMsg(null);
    }
  }, [open, initialOrderId]);

  if (!open) return null;
  const t = COPY[language];

  const normalizeDigits = (val: string) => {
    const digits = val.replace(/\D/g, '');
    return digits.length >= 9 ? digits.slice(-9) : digits;
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanId = orderIdInput.trim().toUpperCase();
    const phoneDigits = normalizeDigits(phoneInput);
    if (!cleanId || phoneDigits.length < 7) {
      setErrorMsg(
        language === 'en'
          ? 'Enter your Order ID (e.g. BL-123456) and phone number.'
          : 'የትዕዛዝ ቁጥር (BL-...) እና ስልክ ቁጥር ያስገቡ።',
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(
        `/api/orders/track?orderId=${encodeURIComponent(cleanId)}&phone=${encodeURIComponent(phoneInput.trim())}`,
      );
      if (res.ok) {
        const data = await res.json();
        if (data?.order) {
          setMatchedOrder(data.order as StoreOrder);
          return;
        }
      }

      const localMatch = localOrders.find(
        (o) =>
          o.id.toUpperCase() === cleanId &&
          normalizeDigits(o.customerPhone) === phoneDigits,
      );
      if (localMatch) {
        setMatchedOrder(localMatch);
        return;
      }

      const errData = await res.json().catch(() => ({}));
      setMatchedOrder(null);
      setErrorMsg(
        errData?.error ||
          (language === 'en'
            ? 'No order found matching that Order ID and phone number.'
            : 'በዚህ የትዕዛዝ ቁጥር እና ስልክ የተመዘገበ ትዕዛዝ አልተገኘም።'),
      );
    } catch {
      const localMatch = localOrders.find(
        (o) =>
          o.id.toUpperCase() === cleanId &&
          normalizeDigits(o.customerPhone) === phoneDigits,
      );
      if (localMatch) {
        setMatchedOrder(localMatch);
      } else {
        setErrorMsg(
          language === 'en'
            ? 'Could not look up order right now. Please try again.'
            : 'ትዕዛዙን ማግኘት አልተቻለም። እባክዎ እንደገና ይሞክሩ።',
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCopyReceipt = async () => {
    if (!matchedOrder) return;
    try {
      await navigator.clipboard.writeText(formatOrderReceiptText(matchedOrder, products));
      onToast(
        language === 'en'
          ? 'Receipt copied! Paste it into Belika Telegram.'
          : 'ደረሰኙ ተቀድቷል! በበሊካ ቴሌግራም ላይ ይለጥፉት።',
      );
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-md overflow-y-auto border border-[#E5E7EB] bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center bg-[#111111] text-white">
              <PackageSearch className="h-5 w-5 text-[#F97316]" />
            </div>
            <div>
              <h3 className="font-display text-xl font-bold text-[#111111]">
                {language === 'en' ? 'Track Your Order' : 'ትዕዛዝዎን ይከታተሉ'}
              </h3>
              <p className="text-xs text-[#52525B]">
                {language === 'en'
                  ? 'Live delivery status with Order ID & Phone'
                  : 'በትዕዛዝ ቁጥር እና ስልክ የማድረስ ሁኔታ ይመልከቱ'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order tracker"
            className="flex h-9 w-9 items-center justify-center border border-[#E5E7EB] bg-white text-[#111111] hover:border-[#111111]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleLookup} className="mt-4 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <input
              value={orderIdInput}
              onChange={(e) => setOrderIdInput(e.target.value.toUpperCase())}
              placeholder="BL-123456"
              className="min-h-[42px] border border-[#E5E7EB] bg-[#FAFAFA] px-3 font-mono text-xs font-bold uppercase text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
            />
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="09..."
              className="min-h-[42px] border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs font-semibold text-[#111111] tabular-nums focus:border-[#111111] focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 bg-[#111111] text-xs font-semibold text-white transition hover:bg-[#EA580C] disabled:opacity-60"
          >
            <Search className="h-3.5 w-3.5" />
            <span>
              {loading
                ? language === 'en'
                  ? 'Checking status…'
                  : 'በመፈለግ ላይ…'
                : language === 'en'
                  ? 'Check Order Status'
                  : 'ሁኔታውን አሳይ'}
            </span>
          </button>
        </form>

        {localOrders.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
              {language === 'en' ? 'Recent:' : 'የቅርብ:'}
            </span>
            {localOrders.slice(0, 3).map((ord) => (
              <button
                key={`quick-track-${ord.id}`}
                type="button"
                onClick={() => {
                  setOrderIdInput(ord.id);
                  setPhoneInput(ord.customerPhone);
                  setMatchedOrder(ord);
                  setErrorMsg(null);
                }}
                className="border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-1 font-mono text-[10px] font-bold text-[#111111] hover:border-[#111111]"
              >
                {ord.id}
              </button>
            ))}
          </div>
        )}

        {errorMsg && (
          <p className="mt-3 border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#DC2626]">
            {errorMsg}
          </p>
        )}

        {matchedOrder && (
          <div className="mt-4 border border-[#E5E7EB] bg-[#FAFAFA] p-4">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
              <span className="font-mono text-sm font-bold text-[#111111] tabular-nums">
                {matchedOrder.id}
              </span>
              <span className="bg-[#111111] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                {orderStatusLabel(matchedOrder.status)}
              </span>
            </div>

            {renderOrderStepper(matchedOrder.status)}

            {/* Assigned Delivery Driver */}
            {matchedOrder.deliveryRiderName && (
              <div className="mt-2.5 flex items-center justify-between border border-[#166534]/30 bg-[#DCFCE7] p-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center bg-[#166534] text-white">
                    <Truck className="h-4 w-4" />
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[#166534]">
                      {language === 'en' ? 'Assigned Delivery Driver' : 'የተመደበ የማድረስ ሰራተኛ'}
                    </span>
                    <span className="block font-bold text-[#111111]">
                      {matchedOrder.deliveryRiderName}
                    </span>
                  </div>
                </div>
                {matchedOrder.deliveryRiderPhone && (
                  <a
                    href={`tel:${matchedOrder.deliveryRiderPhone}`}
                    className="inline-flex items-center gap-1.5 bg-[#166534] px-2.5 py-1 text-xs font-bold text-white transition hover:bg-[#111111]"
                  >
                    <Phone className="h-3 w-3" />
                    <span>{matchedOrder.deliveryRiderPhone}</span>
                  </a>
                )}
              </div>
            )}

            {/* Product Confirmation Items */}
            <div className="mt-3 border border-[#E5E7EB]">
              <div className="bg-[#FAFAFA] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                {language === 'en'
                  ? `Confirmed Products (${matchedOrder.items.length})`
                  : `የተረጋገጡ እቃዎች (${matchedOrder.items.length})`}
              </div>
              <div className="divide-y divide-[#E5E7EB] bg-white">
                {matchedOrder.items.map((item: CartItem) => {
                  const prod = products.find((p) => p.id === item.productId);
                  const img = prod?.images?.[0];
                  return (
                    <div key={item.id} className="flex items-center gap-2.5 p-2 text-xs">
                      {img ? (
                        <img
                          src={img}
                          alt={prod?.name || item.productId}
                          className="h-10 w-10 border border-[#E5E7EB] object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center bg-[#FAFAFA] text-[10px] text-[#71717A]">
                          IMG
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold leading-snug text-[#111111]">
                          {prod?.name || item.productId}
                        </p>
                        <p className="text-[11px] text-[#52525B]">
                          Size: <strong className="text-[#111111]">{item.size}</strong> · Color:{' '}
                          <strong className="text-[#111111]">{item.color}</strong>
                        </p>
                      </div>
                      <div className="text-right tabular-nums">
                        <span className="font-bold text-[#111111]">× {item.quantity}</span>
                        {prod?.price ? (
                          <p className="text-[10px] text-[#52525B]">
                            ETB {(prod.price * item.quantity).toLocaleString('en-US')}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-2.5 space-y-1 bg-[#FAFAFA] p-2.5 text-xs text-[#52525B]">
              <p className="font-semibold text-[#111111]">
                {matchedOrder.customerName} · {matchedOrder.customerPhone}
              </p>
              <p>
                {matchedOrder.fulfillment === 'pickup'
                  ? t.pickup
                  : `${matchedOrder.deliveryCity ? `${matchedOrder.deliveryCity} · ` : ''}${matchedOrder.deliveryAddress || ''}`}
              </p>
              {matchedOrder.paymentMethod && (
                <p className="text-[11px]">
                  {language === 'en' ? 'Payment: ' : 'ክፍያ: '}
                  <span className="font-medium text-[#111111]">
                    {formatPaymentMethodLabel(matchedOrder.paymentMethod, language)}
                  </span>
                  {matchedOrder.paymentReference && ` (Ref: ${matchedOrder.paymentReference})`}
                </p>
              )}
              <div className="flex justify-between border-t border-[#E5E7EB] pt-2 text-sm font-bold text-[#111111] tabular-nums">
                <span>{t.total}</span>
                <span>ETB {matchedOrder.total.toLocaleString('en-US')}</span>
              </div>
            </div>

            {/* Cancel Order Section */}
            {matchedOrder.status === 'cancelled' ? (
              <div className="mt-2.5 border border-[#DC2626]/30 bg-[#FEF2F2] p-2 text-xs text-[#DC2626]">
                <span className="font-bold">
                  {language === 'en' ? 'Order Cancelled: ' : 'ትዕዛዝ ተሰርዟል: '}
                </span>
                <span>{matchedOrder.cancellationReason || 'Customer requested'}</span>
              </div>
            ) : matchedOrder.status === 'requested' ||
              (matchedOrder.status === 'confirmed' && matchedOrder.paymentMethod === 'cod') ? (
              <div className="mt-2.5 border border-[#E5E7EB] bg-white p-2 text-xs">
                {confirmCancel ? (
                  <div className="space-y-2">
                    <p className="font-bold text-[#DC2626]">
                      {language === 'en'
                        ? 'Cancel this order?'
                        : 'ይህን ትዕዛዝ በእርግጥ መሰረዝ ይፈልጋሉ?'}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={cancelLoading}
                        onClick={async () => {
                          if (!onCancelOrder) return;
                          setCancelLoading(true);
                          try {
                            await onCancelOrder(matchedOrder.id, 'Customer cancelled via tracker');
                            setMatchedOrder((prev) =>
                              prev ? { ...prev, status: 'cancelled' } : null,
                            );
                            setConfirmCancel(false);
                          } finally {
                            setCancelLoading(false);
                          }
                        }}
                        className="bg-[#DC2626] px-3 py-1 font-bold text-white hover:bg-[#B91C1C] disabled:opacity-60"
                      >
                        {cancelLoading ? 'Cancelling…' : 'Yes, Cancel'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmCancel(false)}
                        className="border border-[#E5E7EB] bg-white px-3 py-1 font-semibold text-[#111111]"
                      >
                        Keep Order
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#52525B]">
                      {matchedOrder.paymentMethod === 'cod'
                        ? 'Cash on Delivery — free cancellation.'
                        : 'Pending confirmation — free cancellation.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(true)}
                      className="shrink-0 border border-[#DC2626]/40 bg-white px-2 py-0.5 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
                    >
                      Cancel Order
                    </button>
                  </div>
                )}
              </div>
            ) : null}

            <div className="mt-3 flex gap-2">
              <a
                href={telegramUrl || 'https://t.me/belikawomen'}
                target="_blank"
                rel="noreferrer"
                onClick={() => void handleCopyReceipt()}
                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 bg-[#111111] px-3 text-xs font-semibold text-white hover:bg-[#EA580C]"
              >
                <TelegramIcon className="h-3.5 w-3.5 text-[#38bdf8]" />
                <span>{language === 'en' ? 'Send on Telegram' : 'በቴሌግራም ላክ'}</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onMessageSupport(matchedOrder.id);
                }}
                className="min-h-[38px] flex-1 border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#111111] hover:border-[#111111]"
              >
                {language === 'en' ? 'Need Help?' : 'እርዳታ ጠይቅ'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
