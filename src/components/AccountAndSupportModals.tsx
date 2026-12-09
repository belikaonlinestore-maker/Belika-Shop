import React, { lazy, Suspense, useState, useEffect, useRef } from 'react';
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
  MapPin,
  PackageSearch,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
  Truck,
  User,
  X,
} from 'lucide-react';
import {
  AppNotification,
  AuthUser,
  BranchDepartment,
  BranchInfo,
  CartItem,
  COPY,
  CustomerAddress,
  Department,
  getProductThumbnail,
  formatPaymentMethodLabel,
  Language,
  OrderStatus,
  PaymentMethod,
  Product,
  StoreOrder,
  SupportMessage,
} from '../data/belikaCatalog';
import { TelegramIcon } from './BrandIcons';
import { PaymentLogoBadge } from './PaymentLogoBadge';
const CustomerProfileHub = lazy(() =>
  import('./CustomerProfileHub').then((m) => ({ default: m.CustomerProfileHub })),
);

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
  paymentLogos?: Partial<Record<PaymentMethod, string>>;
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
  paymentLogos,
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
            <div className="flex h-10 w-10 items-center justify-center bg-[#DCFCE7] text-success">
              <Check className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-mono text-lg font-bold text-charcoal tabular-nums">
                {order.id}
              </h3>
              <p className="text-xs text-[#52525B]">{orderStatusLabel(order.status)}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="flex h-9 w-9 items-center justify-center border border-[#E5E7EB] bg-white text-charcoal hover:border-charcoal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {renderOrderStepper(order.status)}

        {/* Assigned Delivery Driver Banner */}
        {order.deliveryRiderName && (
          <div className="mt-3 flex items-center justify-between border border-success/30 bg-[#DCFCE7] p-3 text-xs">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center bg-success text-white">
                <Truck className="h-4 w-4" />
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-success">
                  Assigned Delivery Rider
                </span>
                <span className="block font-bold text-charcoal">{order.deliveryRiderName}</span>
              </div>
            </div>
            {order.deliveryRiderPhone && (
              <a
                href={`tel:${order.deliveryRiderPhone}`}
                className="inline-flex items-center gap-1.5 bg-success px-2.5 py-1 text-xs font-bold text-white transition hover:bg-charcoal"
              >
                <Phone className="h-3 w-3" /> Call Rider
              </a>
            )}
          </div>
        )}

        {/* Product Confirmation List */}
        <div className="mt-4 border border-[#E5E7EB]">
          <div className="bg-background px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
            Confirmed Items ({order.items.length})
          </div>
          <div className="divide-y divide-[#E5E7EB] bg-white">
            {order.items.map((item) => {
              const prod = products.find((p) => p.id === item.productId);
              const img = getProductThumbnail(prod, 0);
              return (
                <div key={item.id} className="flex items-center gap-2.5 p-2.5 text-xs">
                  {img ? (
                    <img
                      src={img}
                      alt={prod?.name || item.productId}
                      width={40}
                      height={40}
                      loading="lazy"
                      decoding="async"
                      className="h-10 w-10 border border-[#E5E7EB] object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center bg-background text-[10px] text-[#71717A]">
                      IMG
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug text-charcoal">
                      {prod?.name || item.productId}
                    </p>
                    <p className="text-[11px] text-[#52525B]">
                      Size: <strong className="text-charcoal">{item.size}</strong> · Color:{' '}
                      <strong className="text-charcoal">{item.color}</strong>
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="font-bold text-charcoal">× {item.quantity}</span>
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

        <div className="mt-3 space-y-2 border border-[#E5E7EB] bg-background p-3 text-xs">
          <p className="font-semibold text-charcoal">
            {order.customerName} · {order.customerPhone}
          </p>
          <p className="text-[#52525B]">
            {order.fulfillment === 'pickup'
              ? t.pickup
              : `${order.deliveryProvider ? `${order.deliveryProvider.toUpperCase()} · ` : ''}${order.deliveryCity ? `${order.deliveryCity}${order.deliverySubcity ? ` (${order.deliverySubcity})` : ''} · ` : ''}${order.deliveryAddress}`}
          </p>
          {order.paymentMethod && (
            <div className="flex flex-wrap items-center gap-2 text-charcoal">
              <span className="text-[#52525B]">{language === 'en' ? 'Payment:' : 'ክፍያ:'}</span>
              <PaymentLogoBadge
                method={order.paymentMethod}
                customLogoUrl={paymentLogos?.[order.paymentMethod as PaymentMethod]}
                variant="chip"
                size="xs"
                className="h-7 min-w-[52px] max-w-[84px] rounded-[5px] px-2 py-0.5"
                imgClassName="max-h-[18px]"
              />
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
                width={160}
                height={96}
                loading="lazy"
                decoding="async"
                className="h-24 w-auto border border-[#E5E7EB] object-contain"
              />
            </div>
          )}
          <div className="flex justify-between border-t border-[#E5E7EB] pt-2 text-sm font-bold text-charcoal tabular-nums">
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
                    className="border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-charcoal"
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
            href={telegramUrl || 'https://t.me/Belikastore_bot?start=support'}
            target="_blank"
            rel="noreferrer"
            onClick={() => {
              void handleCopyReceipt(true);
            }}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 bg-charcoal px-3 text-xs font-semibold text-white transition hover:bg-accent-strong"
          >
            <TelegramIcon className="h-3.5 w-3.5 text-[#38bdf8]" />
            <span>
              {language === 'en' ? 'Send Receipt on Telegram' : 'ደረሰኝ በቴሌግራም ላክ'}
            </span>
          </a>
          <button
            type="button"
            onClick={() => void handleCopyReceipt(false)}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-charcoal hover:border-charcoal"
          >
            {copiedReceipt ? (
              <Check className="h-3.5 w-3.5 text-success" />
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
            className="min-h-[40px] flex-1 border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-charcoal hover:border-charcoal"
          >
            {language === 'en' ? 'Message Support' : 'ድጋፍ ጠይቅ'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] flex-1 border border-charcoal bg-white text-xs font-semibold text-charcoal hover:bg-background"
          >
            {language === 'en' ? 'Done' : 'ጨርስ'}
          </button>
        </div>
      </div>
    </div>
  );
}


export interface TelegramAuthChallenge {
  challengeId: string;
  purpose: 'register' | 'reset-password';
  botUsername: string;
  botUrl: string;
  botStarted?: boolean;
  telegramUsername?: string;
  hasPhone?: boolean;
  directSent?: boolean;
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
  authUsername?: string;
  authIdentifier: string;
  authPassword: string;
  authConfirmPassword?: string;
  authPasscode: string;
  rememberMe?: boolean;
  authLoading: boolean;
  authError: string | null;
  signupMethod?: 'telegram' | 'email';
  telegramChallenge?: TelegramAuthChallenge | null;
  telegramOtpCode?: string;
  showOtpStep?: boolean;
  otpCode?: string;
  pendingOtpEmail?: string;
  devOtpHint?: string | null;
  resetStep?: 'request' | 'verify' | 'passcode' | null;
  resetIdentifier?: string;
  resetEmail?: string;
  resetDeliveryMethod?: 'email' | 'telegram';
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
  onSetSignupMethod?: (method: 'telegram' | 'email') => void;
  onSetAuthName: (val: string) => void;
  onSetAuthUsername?: (val: string) => void;
  onSetAuthIdentifier: (val: string) => void;
  onSetAuthPassword: (val: string) => void;
  onSetAuthConfirmPassword?: (val: string) => void;
  onSetAuthPasscode: (val: string) => void;
  onSetRememberMe?: (val: boolean) => void;
  onSetTelegramOtpCode?: (code: string) => void;
  onVerifyTelegramChallenge?: (e: React.FormEvent) => void;
  onCancelTelegramChallenge?: () => void;
  onStartTelegramReset?: () => void;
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
  // Phase 2 — Customer Profile Hub props
  savedAddresses?: CustomerAddress[];
  onSaveAddress?: (
    input: {
      id?: string;
      label: string;
      recipientName?: string;
      recipientPhone?: string;
      city: string;
      subcity?: string;
      address: string;
      landmark?: string;
      coords?: { lat: number; lng: number } | null;
      isDefault?: boolean;
    },
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteAddress?: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onSetDefaultAddress?: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onUseAddressInCheckout?: (addr: CustomerAddress) => void;
  favoriteProductIds?: string[];
  onToggleFavorite?: (productId: string) => void;
  authToken?: string | null;
  onUpdateProfile?: (
    updated: Partial<AuthUser> & { currentPassword?: string; newPassword?: string },
  ) => Promise<{ ok: boolean; message?: string }>;
  onUserUpdated?: (user: AuthUser) => void;
  onNavigateHome?: () => void;
  onOpenCategories?: () => void;
  onOpenSearch?: () => void;
  onOpenVisualSearch?: () => void;
  paymentLogos?: Partial<Record<PaymentMethod, string>>;
  onAddAllWishlistToBag?: (productIds: string[]) => { added: number; skipped: number };
  onAddSingleToBag?: (product: Product) => boolean;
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
  authUsername = '',
  authIdentifier,
  authPassword,
  authConfirmPassword,
  authPasscode,
  rememberMe = true,
  authLoading,
  authError,
  signupMethod = 'telegram',
  telegramChallenge = null,
  telegramOtpCode = '',
  showOtpStep = false,
  otpCode = '',
  pendingOtpEmail = '',
  devOtpHint = null,
  resetStep = null,
  resetIdentifier = '',
  resetEmail = '',
  resetDeliveryMethod = 'email',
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
  onSetSignupMethod,
  onSetAuthName,
  onSetAuthUsername,
  onSetAuthIdentifier,
  onSetAuthPassword,
  onSetAuthConfirmPassword,
  onSetAuthPasscode,
  onSetRememberMe,
  onSetTelegramOtpCode,
  onVerifyTelegramChallenge,
  onCancelTelegramChallenge,
  onStartTelegramReset,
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
  savedAddresses = [],
  onSaveAddress,
  onDeleteAddress,
  onSetDefaultAddress,
  onUseAddressInCheckout,
  favoriteProductIds = [],
  onToggleFavorite,
  authToken,
  onUpdateProfile,
  onUserUpdated,
  onNavigateHome,
  onOpenCategories,
  onOpenSearch,
  onOpenVisualSearch,
  paymentLogos,
  onAddAllWishlistToBag,
  onAddSingleToBag,
}: AuthAccountModalProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showOwnerResetPasscode, setShowOwnerResetPasscode] = useState(false);

  if (!open) return null;

  if (currentUser) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs sm:p-4"
        onClick={onClose}
      >
        <Suspense
          fallback={
            <div className="flex h-64 w-full max-w-md items-center justify-center rounded-xl bg-[#FAF8F5] text-sm font-medium text-[#24242C] shadow-xl">
              {language === 'en' ? 'Loading account…' : 'መለያ በመጫን ላይ…'}
            </div>
          }
        >
        <CustomerProfileHub
          language={language}
          currentUser={currentUser}
          isStaffUser={isStaffUser}
          notifications={notifications}
          unreadNotificationCount={unreadNotificationCount}
          orders={orders}
          products={products}
          savedAddresses={savedAddresses}
          favoriteProductIds={favoriteProductIds}
          orderStatusLabel={orderStatusLabel}
          renderOrderStepper={renderOrderStepper}
          onClose={onClose}
          onSignOut={onSignOut}
          onGoToStaff={onGoToStaff}
          onOpenTrackOrder={onOpenTrackOrder}
          onOpenOrderById={onOpenOrderById}
          onOpenProductById={onOpenProductById}
          onCancelOrder={onCancelOrder}
          onMessageSupport={onMessageSupport}
          onMarkNotificationsRead={onMarkNotificationsRead}
          onOpenDownloads={onOpenDownloads}
          onNavigateHome={onNavigateHome}
          onOpenCategories={onOpenCategories}
          onOpenSearch={onOpenSearch}
          onOpenVisualSearch={onOpenVisualSearch}
          paymentLogos={paymentLogos}
          onAddAllWishlistToBag={onAddAllWishlistToBag}
          onAddSingleToBag={onAddSingleToBag}
          onSaveAddress={onSaveAddress}
          onDeleteAddress={onDeleteAddress}
          onSetDefaultAddress={onSetDefaultAddress}
          onUseAddressInCheckout={onUseAddressInCheckout}
          onToggleFavorite={onToggleFavorite}
          authToken={authToken}
          onUpdateProfile={onUpdateProfile}
          onUserUpdated={onUserUpdated}
        />
        </Suspense>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-md overflow-y-auto border border-[#E5E7EB] bg-white p-5 md:p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between">
          <div className="flex flex-col gap-2">
            <div className="inline-flex items-center gap-2">
              <img src={logoSrc} alt="BELIKA" className="h-7 w-auto shrink-0 object-contain" />
              <span aria-hidden="true" className="h-4 w-px bg-[#D6CFC7]" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#52525B]">
                Online Store
              </span>
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-charcoal">
                {telegramChallenge
                  ? telegramChallenge.purpose === 'reset-password'
                    ? language === 'en'
                      ? 'Reset Password via Telegram'
                      : 'በቴሌግራም የይለፍ ቃል ቀይር'
                    : language === 'en'
                      ? 'Verify with @Belikastore_bot'
                      : 'በ@Belikastore_bot ያረጋግጡ'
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
                {telegramChallenge
                  ? language === 'en'
                    ? `Free 6-digit OTP verification via @${telegramChallenge.botUsername}`
                    : `ነፃ የ6 አሃዝ ኮድ በ@${telegramChallenge.botUsername}`
                  : resetStep === 'passcode'
                    ? language === 'en'
                      ? 'Reset your Store Owner password using your Admin Setup Passcode'
                      : 'የባለቤት የይለፍ ቃልዎን በአስተዳዳሪ ሚስጥር ቃል ይቀይሩ'
                    : resetStep === 'verify'
                      ? resetDeliveryMethod === 'telegram'
                        ? language === 'en'
                          ? 'Verify with the 6-digit code sent by @Belikastore_bot'
                          : 'በ@Belikastore_bot የተላከውን የ6 አሃዝ ኮድ ያስገቡ'
                        : language === 'en'
                          ? 'Verify with the 6-digit code sent to your email'
                          : 'በኢሜይል የተላከውን የ6 አሃዝ ኮድ ያስገቡ'
                      : resetStep
                        ? language === 'en'
                          ? 'Get a free 6-digit code via Email or @Belikastore_bot'
                          : 'በኢሜይል ወይም በ@Belikastore_bot ነፃ ኮድ ያግኙ'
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
            className="flex h-9 w-9 items-center justify-center border border-[#E5E7EB] bg-white text-charcoal hover:border-charcoal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {telegramChallenge ? (
          <form
            autoComplete="on"
            onSubmit={(e) => {
              e.preventDefault();
              onVerifyTelegramChallenge?.(e);
            }}
            className="mt-4 space-y-3.5"
          >
            <div className="space-y-2.5 border border-[#BAE6FD] bg-[#F0F9FF] p-3.5 text-xs text-charcoal">
              <div className="flex items-center gap-2 font-bold text-[#0369A1]">
                <TelegramIcon className="h-4 w-4 text-[#0088cc]" />
                <span>
                  {telegramChallenge.directSent
                    ? language === 'en'
                      ? `Code sent to your Telegram via @${telegramChallenge.botUsername}`
                      : `ኮድ በ@${telegramChallenge.botUsername} ወደ ቴሌግራምዎ ተልኳል`
                    : language === 'en'
                      ? `Step 1: Start @${telegramChallenge.botUsername} on Telegram`
                      : `ደረጃ 1፡ @${telegramChallenge.botUsername} በቴሌግራም ይክፈቱ`}
                </span>
              </div>

              {!telegramChallenge.directSent && (
                <>
                  <p className="leading-relaxed text-[#334155]">
                    {language === 'en'
                      ? 'Tap the button below, press Start in Telegram, and copy the 6-digit code sent back to you (100% free — you can also share your Telegram phone number).'
                      : 'ከታች ያለውን ቁልፍ ነክተው በቴሌግራም Start ይበሉና የተላከልዎትን የ6 አሃዝ ኮድ እዚህ ያስገቡ (ሙሉ በሙሉ ነፃ)።'}
                  </p>
                  <a
                    href={telegramChallenge.botUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 bg-[#0088cc] px-4 text-xs font-bold text-white transition hover:bg-[#0369A1]"
                  >
                    <TelegramIcon className="h-4 w-4 text-white" />
                    <span>
                      {language === 'en'
                        ? `Open @${telegramChallenge.botUsername} in Telegram`
                        : `@${telegramChallenge.botUsername} በቴሌግራም ክፈት`}
                    </span>
                  </a>
                </>
              )}

              <div className="flex items-center gap-2 border-t border-[#BAE6FD] pt-2 text-[11px]">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    telegramChallenge.botStarted ? 'bg-success' : 'animate-pulse bg-[#0088cc]'
                  }`}
                />
                <span className="font-medium text-[#0F172A]">
                  {telegramChallenge.botStarted
                    ? language === 'en'
                      ? `Connected${telegramChallenge.telegramUsername ? ` (@${telegramChallenge.telegramUsername})` : ''}${telegramChallenge.hasPhone ? ' · Phone verified' : ''} — enter your 6-digit code below.`
                      : `ተገናኝቷል${telegramChallenge.telegramUsername ? ` (@${telegramChallenge.telegramUsername})` : ''} — የ6 አሃዝ ኮዱን ያስገቡ።`
                    : language === 'en'
                      ? `Waiting for you to tap Start in @${telegramChallenge.botUsername}…`
                      : `በ@${telegramChallenge.botUsername} Start እስኪነኩ በመጠበቅ ላይ…`}
                </span>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-charcoal">
                {language === 'en' ? 'Step 2: 6-Digit Telegram Code' : 'ደረጃ 2፡ የ6 አሃዝ የቴሌግራም ኮድ'}
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={telegramOtpCode}
                onChange={(e) => onSetTelegramOtpCode?.(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                maxLength={6}
                autoFocus
                className="min-h-[44px] w-full border border-[#E5E7EB] bg-background px-3.5 text-center text-xl font-bold tracking-[6px] text-charcoal focus:border-charcoal focus:bg-white focus:outline-none"
              />
            </div>

            {telegramChallenge.purpose === 'reset-password' && (
              <div className="relative">
                <input
                  name="password"
                  type={showResetPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={resetNewPassword}
                  onChange={(e) => onSetResetNewPassword?.(e.target.value)}
                  placeholder={language === 'en' ? 'New Password (10+ chars)' : 'አዲስ የይለፍ ቃል (10+)'}
                  className="min-h-[42px] w-full border border-[#E5E7EB] bg-background pl-3.5 pr-10 text-sm focus:border-charcoal focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowResetPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#52525B] hover:text-charcoal"
                  aria-label={showResetPassword ? 'Hide password' : 'Show password'}
                >
                  {showResetPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            )}

            {authError && (
              <p className="border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="min-h-[44px] w-full bg-charcoal text-sm font-semibold text-white transition hover:bg-accent-strong disabled:opacity-60"
            >
              {authLoading
                ? (language === 'en' ? 'Verifying…' : 'እያረጋገጠ ነው…')
                : telegramChallenge.purpose === 'reset-password'
                  ? (language === 'en' ? 'Verify Code & Reset Password' : 'አረጋግጥና የይለፍ ቃል ቀይር')
                  : (language === 'en' ? 'Verify & Complete Account' : 'ኮዱን አረጋግጥና መለያ ፍጠር')}
            </button>

            <button
              type="button"
              onClick={onCancelTelegramChallenge}
              className="flex w-full items-center justify-center gap-1.5 py-1 text-xs text-[#52525B] underline hover:text-charcoal"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{language === 'en' ? 'Back' : 'ተመለስ'}</span>
            </button>
          </form>
        ) : resetStep === 'request' ? (
          <form autoComplete="on" onSubmit={onRequestResetOtp} className="mt-4 space-y-3">
            <p className="text-xs text-[#52525B]">
              {language === 'en'
                ? 'Enter your username, @telegram, +251 / 09... phone number, or email. Linked Telegram accounts receive the reset code directly for free!'
                : 'የተጠቃሚ ስም፣ @telegram፣ +251 / 09... ስልክ ወይም ኢሜይል ያስገቡ። ቴሌግራም ያገናኙ መለያዎች ኮዱን በቀጥታ በ@Belikastore_bot ያገኛሉ።'}
            </p>
            <input
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={resetIdentifier}
              onChange={(e) => onSetResetIdentifier?.(e.target.value)}
              placeholder={
                language === 'en'
                  ? 'Username, @telegram, +251 / 09... or Email'
                  : 'የተጠቃሚ ስም፣ @telegram፣ +251 / 09... ወይም ኢሜይል'
              }
              autoFocus
              className="min-h-[42px] w-full border border-[#E5E7EB] bg-background px-3.5 text-sm focus:border-charcoal focus:bg-white focus:outline-none"
            />
            {authError && (
              <p className="border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {authError}
              </p>
            )}
            <button
              type="submit"
              disabled={authLoading}
              className="min-h-[44px] w-full bg-charcoal text-sm font-semibold text-white transition-colors hover:bg-accent-strong disabled:opacity-60"
            >
              {authLoading
                ? (language === 'en' ? 'Sending code…' : 'እየላከ ነው…')
                : (language === 'en' ? 'Send Reset Code' : 'የመቀየሪያ ኮድ ላክ')}
            </button>
            {onStartTelegramReset && (
              <button
                type="button"
                disabled={authLoading}
                onClick={onStartTelegramReset}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 border border-[#BAE6FD] bg-[#F0F9FF] px-3 text-xs font-semibold text-[#0369A1] transition hover:border-[#0088cc]"
              >
                <TelegramIcon className="h-3.5 w-3.5 text-[#0088cc]" />
                <span>
                  {language === 'en'
                    ? 'Verify & Reset via @Belikastore_bot (Free)'
                    : 'በ@Belikastore_bot አረጋግጥና ቀይር (ነፃ)'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onCancelReset}
              className="flex w-full items-center justify-center gap-1.5 py-1 text-xs text-[#52525B] underline hover:text-charcoal"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{language === 'en' ? 'Back to Sign In' : 'ወደ መግቢያ ተመለስ'}</span>
            </button>
            {authStatus.hasOwner && authStatus.passcodeRequired && onCompleteOwnerPasscodeReset && onSetResetStep && (
              <div className="border-t border-[#E5E7EB] pt-3">
                <button
                  type="button"
                  onClick={() => onSetResetStep('passcode')}
                  className="min-h-[40px] w-full border border-accent-border bg-accent-soft px-3 text-xs font-semibold text-accent-strong transition hover:border-accent-strong hover:bg-accent-border"
                >
                  {language === 'en'
                    ? 'Store Owner? Reset instantly with Admin Passcode'
                    : 'የመደብሩ ባለቤት ነዎት? በአስተዳዳሪ ሚስጥር ቃል ይቀይሩ'}
                </button>
              </div>
            )}
          </form>
        ) : resetStep === 'passcode' ? (
          <form autoComplete="on" onSubmit={onCompleteOwnerPasscodeReset} className="mt-4 space-y-3">
            <div className="border border-accent-border bg-accent-soft p-3 text-xs text-[#7C2D12]">
              {language === 'en'
                ? 'Enter your Owner login email, your Admin Setup Passcode, and a new password to sign in immediately.'
                : 'የባለቤት ኢሜይልዎን፣ የአስተዳዳሪ ሚስጥር ቃልን እና አዲስ የይለፍ ቃል ያስገቡ።'}
            </div>
            <input
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              value={resetIdentifier}
              onChange={(e) => onSetResetIdentifier?.(e.target.value)}
              placeholder={authStatus.ownerIdentifier || (language === 'en' ? 'Owner email' : 'የባለቤት ኢሜይል')}
              className="min-h-[42px] w-full border border-[#E5E7EB] bg-background px-3.5 text-sm focus:border-charcoal focus:bg-white focus:outline-none"
            />
            <div className="relative">
              <input
                type={showOwnerResetPasscode ? 'text' : 'password'}
                autoComplete="off"
                value={resetOwnerPasscode}
                onChange={(e) => onSetResetOwnerPasscode?.(e.target.value)}
                placeholder={language === 'en' ? 'Admin Setup Passcode' : 'የአስተዳዳሪ ሚስጥር ቃል'}
                autoFocus
                className="min-h-[42px] w-full border border-[#E5E7EB] bg-background pl-3.5 pr-10 text-sm focus:border-charcoal focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowOwnerResetPasscode((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#52525B] hover:text-charcoal"
                aria-label={showOwnerResetPasscode ? 'Hide passcode' : 'Show passcode'}
              >
                {showOwnerResetPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div className="relative">
              <input
                name="password"
                type={showResetPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={resetNewPassword}
                onChange={(e) => onSetResetNewPassword?.(e.target.value)}
                placeholder={language === 'en' ? 'New Owner Password (10+ chars)' : 'አዲስ የይለፍ ቃል (10+)'}
                className="min-h-[42px] w-full border border-[#E5E7EB] bg-background pl-3.5 pr-10 text-sm focus:border-charcoal focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowResetPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#52525B] hover:text-charcoal"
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
              className="min-h-[44px] w-full bg-charcoal text-sm font-semibold text-white transition-colors hover:bg-accent-strong disabled:opacity-60"
            >
              {authLoading
                ? (language === 'en' ? 'Updating password…' : 'እየቀየረ ነው…')
                : (language === 'en' ? 'Reset Owner Password & Sign In' : 'የባለቤት የይለፍ ቃል ቀይርና ግባ')}
            </button>
            <button
              type="button"
              onClick={() => onSetResetStep?.('request')}
              className="flex w-full items-center justify-center gap-1.5 py-1 text-xs text-[#52525B] underline hover:text-charcoal"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{language === 'en' ? 'Use Email Reset Code instead' : 'በኢሜይል ኮድ ተጠቀም'}</span>
            </button>
          </form>
        ) : resetStep === 'verify' ? (
          <form autoComplete="on" onSubmit={onCompleteResetPassword} className="mt-4 space-y-3">
            <div className="border border-[#E5E7EB] bg-background p-3 text-xs text-[#52525B]">
              <div className="flex items-center gap-2 font-semibold text-charcoal">
                {resetDeliveryMethod === 'telegram' ? (
                  <TelegramIcon className="h-4 w-4 text-[#0088cc]" />
                ) : (
                  <Mail className="h-4 w-4 text-accent-strong" />
                )}
                <span>
                  {resetDeliveryMethod === 'telegram'
                    ? language === 'en'
                      ? 'Reset code sent to your Telegram via @Belikastore_bot'
                      : 'የመቀየሪያ ኮድ በ@Belikastore_bot ወደ ቴሌግራምዎ ተልኳል'
                    : language === 'en'
                      ? `Reset code sent to ${resetEmail}`
                      : `ኮድ ወደ ${resetEmail} ተልኳል`}
                </span>
              </div>
              {devResetHint && (
                <p className="mt-1.5 font-bold text-accent-strong">
                  {language === 'en' ? `[Dev/Demo Code]: ${devResetHint}` : `[የሙከራ ኮድ]: ${devResetHint}`}
                </p>
              )}
            </div>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={resetCode}
              onChange={(e) => onSetResetCode?.(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              maxLength={6}
              autoFocus
              className="min-h-[44px] w-full border border-[#E5E7EB] bg-background px-3.5 text-center text-xl font-bold tracking-[6px] text-charcoal focus:border-charcoal focus:bg-white focus:outline-none"
            />
            <div className="relative">
              <input
                name="password"
                type={showResetPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={resetNewPassword}
                onChange={(e) => onSetResetNewPassword?.(e.target.value)}
                placeholder={language === 'en' ? 'New Password (10+ chars)' : 'አዲስ የይለፍ ቃል (10+)'}
                className="min-h-[42px] w-full border border-[#E5E7EB] bg-background pl-3.5 pr-10 text-sm focus:border-charcoal focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowResetPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#52525B] hover:text-charcoal"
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
              className="min-h-[44px] w-full bg-charcoal text-sm font-semibold text-white transition-colors hover:bg-accent-strong disabled:opacity-60"
            >
              {authLoading
                ? (language === 'en' ? 'Updating password…' : 'እየቀየረ ነው…')
                : (language === 'en' ? 'Update Password & Sign In' : 'የይለፍ ቃል ቀይርና ግባ')}
            </button>
            <button
              type="button"
              onClick={onCancelReset}
              className="flex w-full items-center justify-center gap-1.5 py-1 text-xs text-[#52525B] underline hover:text-charcoal"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{language === 'en' ? 'Cancel' : 'ሰርዝ'}</span>
            </button>
          </form>
        ) : showOtpStep ? (
          <form
            autoComplete="on"
            onSubmit={(e) => {
              e.preventDefault();
              onVerifyOtp?.(e);
            }}
            className="mt-4 space-y-4"
          >
            <div className="border border-[#E5E7EB] bg-background p-3 text-xs text-[#52525B]">
              <div className="flex items-center gap-2 font-semibold text-charcoal">
                <Mail className="h-4 w-4 text-accent-strong" />
                <span>{language === 'en' ? 'Check your email' : 'ኢሜይልዎን ይፈትሹ'}</span>
              </div>
              <p className="mt-1">
                {language === 'en'
                  ? `We sent a 6-digit verification code to ${pendingOtpEmail}.`
                  : `የ6 አሃዝ ማረጋገጫ ኮድ ወደ ${pendingOtpEmail} ልከናል።`}
              </p>
              {devOtpHint && (
                <p className="mt-1.5 font-bold text-accent-strong">
                  {language === 'en' ? `[Dev/Demo Code]: ${devOtpHint}` : `[የሙከራ ኮድ]: ${devOtpHint}`}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-charcoal">
                {language === 'en' ? '6-Digit Verification Code' : 'የ6 አሃዝ ማረጋገጫ ኮድ'}
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={otpCode}
                onChange={(e) => onSetOtpCode?.(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                maxLength={6}
                autoFocus
                className="min-h-[44px] w-full border border-[#E5E7EB] bg-background px-3.5 text-center text-xl font-bold tracking-[6px] text-charcoal focus:border-charcoal focus:bg-white focus:outline-none"
              />
            </div>

            {authError && (
              <p className="border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="min-h-[44px] w-full bg-charcoal text-sm font-semibold text-white transition hover:bg-accent-strong disabled:opacity-60"
            >
              {authLoading
                ? (language === 'en' ? 'Verifying…' : 'እያረጋገጠ ነው…')
                : (language === 'en' ? 'Verify & Complete Account' : 'ኮዱን አረጋግጥና መለያ ፍጠር')}
            </button>

            <button
              type="button"
              onClick={onCancelOtp}
              className="flex w-full items-center justify-center gap-1.5 py-1 text-xs text-[#52525B] underline hover:text-charcoal"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{language === 'en' ? 'Back to registration details' : 'ወደ መለያ መሙያ ተመለስ'}</span>
            </button>
          </form>
        ) : (
          <form autoComplete="on" onSubmit={onSubmit} className="mt-4 space-y-3">
            <div className="flex border border-[#E5E7EB] bg-background p-1">
              <button
                type="button"
                onClick={() => onSetAuthMode('signin')}
                className={`flex-1 py-1.5 text-xs font-semibold ${
                  authMode === 'signin' ? 'bg-charcoal text-white' : 'text-[#52525B]'
                }`}
              >
                {language === 'en' ? 'Sign In' : 'ግባ'}
              </button>
              <button
                type="button"
                onClick={() => onSetAuthMode('signup')}
                className={`flex-1 py-1.5 text-xs font-semibold ${
                  authMode === 'signup' ? 'bg-charcoal text-white' : 'text-[#52525B]'
                }`}
              >
                {language === 'en' ? 'Sign Up' : 'ተመዝገብ'}
              </button>
              {!authStatus.hasOwner && (
                <button
                  type="button"
                  onClick={() => onSetAuthMode('claim-owner')}
                  className={`flex-1 py-1.5 text-xs font-semibold ${
                    authMode === 'claim-owner' ? 'bg-charcoal text-white' : 'text-accent-strong'
                  }`}
                >
                  Owner Setup
                </button>
              )}
            </div>

            {authStatus.hasOwner && authMode === 'signin' && (
              <div className="border border-[#E5E7EB] bg-background px-3 py-2 text-[11px] text-[#52525B]">
                <p>
                  {language === 'en'
                    ? 'Owner Admin is active on this store.'
                    : 'የባለቤት መለያ ቀድሞውኑ ነቅቷል።'}
                </p>
                {authStatus.ownerIdentifier && (
                  <p className="mt-0.5 font-bold text-charcoal">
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

            {authMode === 'signup' && (
              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold text-[#52525B]">
                  {language === 'en' ? 'Free Verification Method (No Paid SMS)' : 'ነፃ የማረጋገጫ ዘዴ'}
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSetSignupMethod?.('telegram')}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 border px-2 text-xs font-semibold transition ${
                      signupMethod === 'telegram'
                        ? 'border-[#0088cc] bg-[#F0F9FF] text-[#0369A1]'
                        : 'border-[#E5E7EB] bg-background text-[#52525B]'
                    }`}
                  >
                    <TelegramIcon className="h-3.5 w-3.5 text-[#0088cc]" />
                    <span>{language === 'en' ? 'Telegram OTP (Free)' : 'ቴሌግራም OTP (ነፃ)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetSignupMethod?.('email')}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 border px-2 text-xs font-semibold transition ${
                      signupMethod === 'email'
                        ? 'border-charcoal bg-charcoal text-white'
                        : 'border-[#E5E7EB] bg-background text-[#52525B]'
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>{language === 'en' ? 'Email OTP (Free)' : 'ኢሜይል OTP (ነፃ)'}</span>
                  </button>
                </div>
              </div>
            )}

            {(authMode === 'signup' || authMode === 'claim-owner') && (
              <div>
                <label
                  htmlFor="belika-auth-name"
                  className="mb-1 block text-[11px] font-semibold text-[#52525B]"
                >
                  {language === 'en' ? 'Full Name' : 'ሙሉ ስም'}
                </label>
                <input
                  id="belika-auth-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  value={authName}
                  onChange={(e) => onSetAuthName(e.target.value)}
                  placeholder={language === 'en' ? 'Full Name' : 'ሙሉ ስም'}
                  className="min-h-[42px] w-full border border-[#E5E7EB] bg-background px-3.5 text-sm focus:border-charcoal focus:bg-white focus:outline-none"
                />
              </div>
            )}
            {authMode === 'signup' && (
              <div>
                <label
                  htmlFor="belika-signup-username"
                  className="mb-1 block text-[11px] font-semibold text-[#52525B]"
                >
                  {language === 'en'
                    ? 'Username (optional — defaults to your Telegram @username)'
                    : 'የተጠቃሚ ስም (አማራጭ — ካልገባ የቴሌግራም ስምዎን ይወስዳል)'}
                </label>
                <input
                  id="belika-signup-username"
                  name="nickname"
                  type="text"
                  autoComplete="nickname"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={authUsername}
                  onChange={(e) => onSetAuthUsername?.(e.target.value)}
                  placeholder={language === 'en' ? 'e.g. selamstyle' : 'ምሳሌ፡ selamstyle'}
                  className="min-h-[42px] w-full border border-[#E5E7EB] bg-background px-3.5 text-sm focus:border-charcoal focus:bg-white focus:outline-none"
                />
              </div>
            )}
            <div>
              <label
                htmlFor="belika-auth-username"
                className="mb-1 block text-[11px] font-semibold text-[#52525B]"
              >
                {authMode === 'signin'
                  ? language === 'en'
                    ? 'Username, +251 Phone, or Email'
                    : 'የተጠቃሚ ስም፣ +251 ስልክ ቁጥር ወይም ኢሜይል'
                  : authMode === 'signup' && signupMethod === 'telegram'
                    ? language === 'en'
                      ? 'Phone Number (+251 / 09) or Email (optional — can share via Telegram)'
                      : 'ስልክ ቁጥር (+251 / 09) ወይም ኢሜይል (አማራጭ — በቴሌግራም ማጋራት ይችላሉ)'
                    : authMode === 'signup' && signupMethod === 'email'
                      ? language === 'en'
                        ? 'Email Address (receives 6-digit OTP)'
                        : 'ኢሜይል አድራሻ (የ6 አሃዝ ኮድ ይቀበላል)'
                      : language === 'en'
                        ? 'Owner Email or Phone (+251 / 09)'
                        : 'የባለቤት ኢሜይል ወይም ስልክ'}
              </label>
              <input
                id="belika-auth-username"
                name="username"
                type={authMode === 'signup' && signupMethod === 'email' ? 'email' : 'text'}
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required={!(authMode === 'signup' && signupMethod === 'telegram')}
                value={authIdentifier}
                onChange={(e) => onSetAuthIdentifier(e.target.value)}
                placeholder={
                  authMode === 'signin'
                    ? language === 'en'
                      ? 'Username, +251 / 09... / 07... or Email'
                      : 'የተጠቃሚ ስም፣ +251 / 09... / 07... ወይም ኢሜይል'
                    : authMode === 'signup' && signupMethod === 'email'
                      ? 'you@example.com'
                      : language === 'en'
                        ? 'Optional: +251 9... / 09... or Email'
                        : 'አማራጭ፡ +251 9... / 09... ወይም ኢሜይል'
                }
                className="min-h-[42px] w-full border border-[#E5E7EB] bg-background px-3.5 text-sm focus:border-charcoal focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="belika-auth-password"
                className="mb-1 block text-[11px] font-semibold text-[#52525B]"
              >
                {authMode === 'signin'
                  ? language === 'en'
                    ? 'Password / Merchant PIN'
                    : 'የይለፍ ቃል / ፒን'
                  : language === 'en'
                    ? 'Password (10+ characters)'
                    : 'የይለፍ ቃል (10+ ቁምፊ)'}
              </label>
              <div className="relative">
                <input
                  id="belika-auth-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'}
                  required
                  value={authPassword}
                  onChange={(e) => onSetAuthPassword(e.target.value)}
                  placeholder={
                    authMode === 'signin'
                      ? language === 'en'
                        ? 'Password / Merchant PIN'
                        : 'የይለፍ ቃል / ፒን'
                      : language === 'en'
                        ? 'Password (10+ characters)'
                        : 'የይለፍ ቃል (10+ ቁምፊ)'
                  }
                  className="min-h-[42px] w-full border border-[#E5E7EB] bg-background pl-3.5 pr-10 text-sm focus:border-charcoal focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#52525B] hover:text-charcoal"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            {authMode === 'signup' && (
              <div>
                <label
                  htmlFor="belika-auth-confirm-password"
                  className="mb-1 block text-[11px] font-semibold text-[#52525B]"
                >
                  {language === 'en' ? 'Confirm Password' : 'የይለፍ ቃል ያረጋግጡ'}
                </label>
                <div className="relative">
                  <input
                    id="belika-auth-confirm-password"
                    name="confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={authConfirmPassword}
                    onChange={(e) => onSetAuthConfirmPassword?.(e.target.value)}
                    placeholder={language === 'en' ? 'Confirm Password' : 'የይለፍ ቃል ያረጋግጡ'}
                    className="min-h-[42px] w-full border border-[#E5E7EB] bg-background pl-3.5 pr-10 text-sm focus:border-charcoal focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#52525B] hover:text-charcoal"
                    aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}
            {authMode === 'claim-owner' && authStatus.passcodeRequired && (
              <input
                type="password"
                autoComplete="off"
                value={authPasscode}
                onChange={(e) => onSetAuthPasscode(e.target.value)}
                placeholder="Admin setup passcode"
                className="min-h-[42px] w-full border border-[#E5E7EB] bg-background px-3.5 text-sm"
              />
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#52525B] select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => onSetRememberMe?.(e.target.checked)}
                  className="h-4 w-4 accent-charcoal"
                />
                <span>
                  {language === 'en'
                    ? 'Keep me signed in (30 days)'
                    : 'ለ30 ቀናት እንደገባሁ አቆየኝ'}
                </span>
              </label>
              {authMode === 'signin' && onStartForgotPassword && (
                <button
                  type="button"
                  onClick={onStartForgotPassword}
                  className="text-xs font-semibold text-[#52525B] underline hover:text-accent-strong-hover"
                >
                  {language === 'en' ? 'Forgot password?' : 'የይለፍ ቃል ረሱ?'}
                </button>
              )}
            </div>
            {authError && (
              <p className="border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {authError}
              </p>
            )}
            <button
              type="submit"
              disabled={authLoading}
              className="min-h-[44px] w-full bg-charcoal text-sm font-semibold text-white transition-colors hover:bg-accent-strong disabled:opacity-60"
            >
              {authLoading
                ? 'Please wait…'
                : authMode === 'signup'
                  ? signupMethod === 'telegram'
                    ? language === 'en'
                      ? 'Verify with @Belikastore_bot (Free)'
                      : 'በ@Belikastore_bot አረጋግጥ (ነፃ)'
                    : language === 'en'
                      ? 'Send Email OTP'
                      : 'የኢሜይል ኮድ ላክ'
                  : authMode === 'claim-owner'
                    ? 'Activate Owner Admin'
                    : language === 'en'
                      ? 'Sign In'
                      : 'ግባ'}
            </button>
          </form>
        )}

        {!currentUser && !telegramChallenge && !resetStep && !showOtpStep && onOpenTrackOrder && (
          <div className="mt-4 border-t border-[#E5E7EB] pt-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTrackOrder();
              }}
              className="inline-flex w-full items-center justify-center gap-1.5 border border-[#E5E7EB] bg-background py-2.5 text-xs font-semibold text-charcoal transition hover:border-charcoal"
            >
              <PackageSearch className="h-3.5 w-3.5 text-accent-strong" />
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
  branches?: Record<BranchDepartment, BranchInfo>;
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
  branches,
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

  const activeSupportDept: BranchDepartment =
    supportDepartment === 'Men' || supportDepartment === 'Kids' ? supportDepartment : 'Women';
  const selectedBranchInfo = branches?.[activeSupportDept] ?? activeBranchInfo;
  const selectedTelegramUrl =
    selectedBranchInfo.telegramSupport || selectedBranchInfo.telegramChannel;
  const shopChips: ReadonlyArray<{ id: BranchDepartment; labelEn: string; labelAm: string }> = [
    { id: 'Women', labelEn: 'Women', labelAm: 'ሴቶች' },
    { id: 'Men', labelEn: 'Men', labelAm: 'ወንዶች' },
    { id: 'Kids', labelEn: 'Kids', labelAm: 'ልጆች' },
  ];
  const telegramLabel =
    language === 'en'
      ? `Open ${activeSupportDept} Telegram`
      : activeSupportDept === 'Women'
        ? 'የሴቶች ቴሌግራም ክፈት'
        : activeSupportDept === 'Men'
          ? 'የወንዶች ቴሌግራም ክፈት'
          : 'የልጆች ቴሌግራም ክፈት';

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
            <h3 className="font-display text-xl font-bold text-charcoal">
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
            className="flex h-9 w-9 items-center justify-center border border-[#E5E7EB] bg-white text-charcoal hover:border-charcoal"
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
                      ? 'border-charcoal bg-charcoal text-white'
                      : 'border-[#E5E7EB] bg-background text-charcoal hover:border-accent-strong hover:bg-accent-soft'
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
          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
              {language === 'en' ? 'Shop' : 'ሱቅ'}
            </span>
            <div role="radiogroup" aria-label={language === 'en' ? 'Select shop' : 'ሱቅ ይምረጡ'} className="grid grid-cols-3 gap-2">
              {shopChips.map((chip) => {
                const isSelected = activeSupportDept === chip.id;
                return (
                  <button
                    key={`support-chip-${chip.id}`}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => onSetDepartment(chip.id)}
                    className={`inline-flex min-h-[44px] items-center justify-center rounded-[6px] border px-3 text-xs font-semibold transition active:scale-[0.98] ${
                      isSelected
                        ? 'border-charcoal bg-charcoal text-white'
                        : 'border-[#E5E7EB] bg-background text-charcoal hover:border-accent-strong hover:bg-accent-soft'
                    }`}
                  >
                    {language === 'en' ? chip.labelEn : chip.labelAm}
                  </button>
                );
              })}
            </div>
          </div>
          <input
            value={supportContact}
            onChange={(e) => onSetContact(e.target.value)}
            placeholder={language === 'en' ? 'Your phone / Telegram @' : 'ስልክ ወይም ቴሌግራም @'}
            className="min-h-[40px] w-full border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal"
          />
          <input
            value={supportTopic}
            onChange={(e) => onSetTopic(e.target.value)}
            placeholder={language === 'en' ? 'Topic' : 'ርዕስ'}
            className="min-h-[38px] w-full border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal"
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
              className="w-full border border-[#E5E7EB] bg-background p-3 text-xs text-charcoal focus:border-charcoal focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={supportSending}
            className="min-h-[42px] w-full bg-charcoal text-xs font-semibold text-white transition-colors hover:bg-accent-strong disabled:opacity-60"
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

        {selectedTelegramUrl && (
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 text-[11px] text-[#52525B]">
            <span>{language === 'en' ? 'Prefer Telegram?' : 'በቴሌግራም ይፈልጋሉ?'}</span>
            <a
              href={selectedTelegramUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[36px] items-center gap-1.5 font-semibold text-[#0088cc] hover:underline active:opacity-75"
            >
              <TelegramIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{telegramLabel}</span>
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
                <div key={msg.id} className="border border-[#E5E7EB] bg-background p-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-charcoal">{msg.topic}</span>
                    <span className="text-[10px] font-semibold uppercase text-[#52525B]">
                      {msg.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[#52525B]">{msg.message}</p>
                  {msg.reply && (
                    <p className="mt-1.5 border-t border-[#E5E7EB] pt-1.5 font-medium text-success">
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
            <h3 className="font-display text-xl font-bold text-charcoal">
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
            className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#E5E7EB] bg-white text-charcoal hover:border-charcoal"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-3 flex gap-1.5 border border-[#E5E7EB] bg-background p-1">
          <button
            type="button"
            onClick={() => onSetDownloadTab('expo')}
            className={`flex-1 whitespace-nowrap px-3 py-2 text-xs font-semibold transition-colors ${
              downloadTab === 'expo'
                ? 'bg-charcoal text-white'
                : 'text-[#52525B] hover:text-charcoal'
            }`}
          >
            Expo App &amp; Termux
          </button>
          <button
            type="button"
            onClick={() => onSetDownloadTab('handoff')}
            className={`flex-1 whitespace-nowrap px-3 py-2 text-xs font-semibold transition-colors ${
              downloadTab === 'handoff'
                ? 'bg-charcoal text-white'
                : 'text-[#52525B] hover:text-charcoal'
            }`}
          >
            GitHub &amp; Handoff (.md)
          </button>
        </div>

        <div className="mb-3 border border-[#E5E7EB] bg-background p-3 text-[11px] leading-relaxed text-[#52525B]">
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
                className="min-h-[40px] whitespace-nowrap bg-charcoal px-3 py-1.5 text-[11px] font-bold text-white"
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
              className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap bg-charcoal px-4 py-2 text-xs font-bold text-white hover:bg-accent-strong disabled:opacity-50"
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
            className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap border border-charcoal bg-white px-4 py-2 text-xs font-bold text-charcoal hover:bg-background disabled:opacity-50"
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
                className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap border border-accent-border bg-accent-soft px-4 py-2 text-xs font-bold text-accent-strong hover:border-accent-strong disabled:opacity-50"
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
                className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap bg-charcoal px-4 py-2 text-xs font-bold text-white hover:bg-accent-strong disabled:opacity-50"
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
            className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap bg-charcoal px-4 py-2 text-xs font-semibold text-white hover:bg-accent-strong"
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
            className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-semibold text-charcoal"
          >
            <Copy className="h-4 w-4 shrink-0" />
            {downloadTab === 'expo' ? 'Copy Full Code' : 'Copy Handoff Guide'}
          </button>
        </div>

        {downloadTab === 'expo' && (
          <div className="mb-4 space-y-3 border-t border-[#E5E7EB] pt-3">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-charcoal">
                  01. First-Time Termux ZIP Setup · Android Downloads Path
                </span>
                <button
                  type="button"
                  onClick={() => copyCommand(termuxZipCommand, 'Termux setup command')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap border border-[#E5E7EB] bg-background px-3 py-1 text-[11px] font-semibold text-charcoal hover:bg-[#F4F4F5]"
                >
                  <Copy className="h-3.5 w-3.5 shrink-0" />
                  Copy Setup Command
                </button>
              </div>
              <pre className="overflow-x-auto border border-[#E5E7EB] bg-background p-2.5 font-mono text-[10px] leading-relaxed text-charcoal">
                {termuxZipCommand}
              </pre>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-charcoal">
                  02. Fast App.tsx Update · Skip Re-Downloading ZIP
                </span>
                <button
                  type="button"
                  onClick={() => copyCommand(termuxQuickUpdateCommand, 'Termux update command')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap border border-[#E5E7EB] bg-background px-3 py-1 text-[11px] font-semibold text-charcoal hover:bg-[#F4F4F5]"
                >
                  <Copy className="h-3.5 w-3.5 shrink-0" />
                  Copy Update Command
                </button>
              </div>
              <pre className="overflow-x-auto border border-[#E5E7EB] bg-background p-2.5 font-mono text-[10px] leading-relaxed text-charcoal">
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
          className="h-40 w-full border border-[#E5E7EB] bg-background p-3 font-mono text-[11px] text-charcoal focus:outline-none"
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
  paymentLogos?: Partial<Record<PaymentMethod, string>>;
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
  paymentLogos,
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
      const res = await fetch('/api/orders/track', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          orderId: cleanId,
          phone: phoneInput.trim(),
        }),
      });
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
            <div className="flex h-10 w-10 items-center justify-center bg-charcoal text-white">
              <PackageSearch className="h-5 w-5 text-white" />
            </div>
            <div>
              <h3 className="font-display text-xl font-bold text-charcoal">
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
            className="flex h-9 w-9 items-center justify-center border border-[#E5E7EB] bg-white text-charcoal hover:border-charcoal"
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
              className="min-h-[42px] border border-[#E5E7EB] bg-background px-3 font-mono text-xs font-bold uppercase text-charcoal focus:border-charcoal focus:bg-white focus:outline-none"
            />
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="09..."
              className="min-h-[42px] border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal tabular-nums focus:border-charcoal focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 bg-charcoal text-xs font-semibold text-white transition hover:bg-accent-strong disabled:opacity-60"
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
                className="border border-[#E5E7EB] bg-background px-2 py-1 font-mono text-[10px] font-bold text-charcoal hover:border-charcoal"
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
          <div className="mt-4 border border-[#E5E7EB] bg-background p-4">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
              <span className="font-mono text-sm font-bold text-charcoal tabular-nums">
                {matchedOrder.id}
              </span>
              <span className="bg-charcoal px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                {orderStatusLabel(matchedOrder.status)}
              </span>
            </div>

            {renderOrderStepper(matchedOrder.status)}

            {/* Assigned Delivery Driver */}
            {matchedOrder.deliveryRiderName && (
              <div className="mt-2.5 flex items-center justify-between border border-success/30 bg-[#DCFCE7] p-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center bg-success text-white">
                    <Truck className="h-4 w-4" />
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-success">
                      {language === 'en' ? 'Assigned Delivery Driver' : 'የተመደበ የማድረስ ሰራተኛ'}
                    </span>
                    <span className="block font-bold text-charcoal">
                      {matchedOrder.deliveryRiderName}
                    </span>
                  </div>
                </div>
                {matchedOrder.deliveryRiderPhone && (
                  <a
                    href={`tel:${matchedOrder.deliveryRiderPhone}`}
                    className="inline-flex items-center gap-1.5 bg-success px-2.5 py-1 text-xs font-bold text-white transition hover:bg-charcoal"
                  >
                    <Phone className="h-3 w-3" />
                    <span>{matchedOrder.deliveryRiderPhone}</span>
                  </a>
                )}
              </div>
            )}

            {/* Product Confirmation Items */}
            <div className="mt-3 border border-[#E5E7EB]">
              <div className="bg-background px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                {language === 'en'
                  ? `Confirmed Products (${matchedOrder.items.length})`
                  : `የተረጋገጡ እቃዎች (${matchedOrder.items.length})`}
              </div>
              <div className="divide-y divide-[#E5E7EB] bg-white">
                {matchedOrder.items.map((item: CartItem) => {
                  const prod = products.find((p) => p.id === item.productId);
                  const img = getProductThumbnail(prod, 0);
                  return (
                    <div key={item.id} className="flex items-center gap-2.5 p-2 text-xs">
                      {img ? (
                        <img
                          src={img}
                          alt={prod?.name || item.productId}
                          width={40}
                          height={40}
                          loading="lazy"
                          decoding="async"
                          className="h-10 w-10 border border-[#E5E7EB] object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center bg-background text-[10px] text-[#71717A]">
                          IMG
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold leading-snug text-charcoal">
                          {prod?.name || item.productId}
                        </p>
                        <p className="text-[11px] text-[#52525B]">
                          Size: <strong className="text-charcoal">{item.size}</strong> · Color:{' '}
                          <strong className="text-charcoal">{item.color}</strong>
                        </p>
                      </div>
                      <div className="text-right tabular-nums">
                        <span className="font-bold text-charcoal">× {item.quantity}</span>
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

            <div className="mt-2.5 space-y-1 bg-background p-2.5 text-xs text-[#52525B]">
              <p className="font-semibold text-charcoal">
                {matchedOrder.customerName} · {matchedOrder.customerPhone}
              </p>
              <p>
                {matchedOrder.fulfillment === 'pickup'
                  ? t.pickup
                  : `${matchedOrder.deliveryCity ? `${matchedOrder.deliveryCity} · ` : ''}${matchedOrder.deliveryAddress || ''}`}
              </p>
              {matchedOrder.paymentMethod && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span>{language === 'en' ? 'Payment:' : 'ክፍያ:'}</span>
                  <PaymentLogoBadge
                    method={matchedOrder.paymentMethod}
                    customLogoUrl={paymentLogos?.[matchedOrder.paymentMethod as PaymentMethod]}
                    variant="chip"
                    size="xs"
                    className="h-6 min-w-[46px] max-w-[76px] rounded-[5px] px-1.5 py-0.5"
                    imgClassName="max-h-[16px]"
                  />
                  <span className="font-medium text-charcoal">
                    {formatPaymentMethodLabel(matchedOrder.paymentMethod, language)}
                  </span>
                  {matchedOrder.paymentReference && (
                    <span>(Ref: {matchedOrder.paymentReference})</span>
                  )}
                </div>
              )}
              <div className="flex justify-between border-t border-[#E5E7EB] pt-2 text-sm font-bold text-charcoal tabular-nums">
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
                        className="border border-[#E5E7EB] bg-white px-3 py-1 font-semibold text-charcoal"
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
                href={telegramUrl || 'https://t.me/Belikastore_bot?start=support'}
                target="_blank"
                rel="noreferrer"
                onClick={() => void handleCopyReceipt()}
                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 bg-charcoal px-3 text-xs font-semibold text-white hover:bg-accent-strong"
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
                className="min-h-[38px] flex-1 border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-charcoal hover:border-charcoal"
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
