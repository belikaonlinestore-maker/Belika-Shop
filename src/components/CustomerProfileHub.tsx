import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Bell,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Heart,
  Home,
  LayoutGrid,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Package,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Trash2,
  Truck,
  User,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  ActiveSessionInfo,
  AppNotification,
  AuthUser,
  CustomerAddress,
  formatPaymentMethodLabel,
  getProductThumbnail,
  Language,
  OrderStatus,
  PaymentMethod,
  Product,
  ReturnRequest,
  StoreOrder,
  UserPreferences,
} from '../data/belikaCatalog';
import { fileToOptimizedDataUrl } from '../utils/imageHelper';
import { PaymentLogoBadge } from './PaymentLogoBadge';
import { TelegramIcon } from './BrandIcons';
import { MobileBottomNav } from './MobileBottomNav';
import { CustomerLoyaltyPanel, OrderTimelineWidget } from './CustomerLoyaltyPanel';
import { ProfileSettingsModule } from './admin/ProfileSettingsModule';
import belikaLogoWhiteText from '../assets/belika_logo_white_text.png';
import belikaHeroEditorial from '../assets/images/belika_hero_editorial_1795607166084.webp';

export type HubSection =
  | 'overview'
  | 'orders'
  | 'rewards'
  | 'addresses'
  | 'wishlist'
  | 'security'
  | 'notifications'
  | 'profile';

export interface CustomerProfileHubProps {
  language: Language;
  currentUser: AuthUser;
  isStaffUser: boolean;
  notifications: AppNotification[];
  unreadNotificationCount: number;
  orders: StoreOrder[];
  products: Product[];
  savedAddresses: CustomerAddress[];
  favoriteProductIds: string[];
  orderStatusLabel: (status: OrderStatus) => string;
  renderOrderStepper?: (status: OrderStatus) => React.ReactNode;
  onClose: () => void;
  onSignOut: () => void;
  onGoToStaff: () => void;
  onOpenTrackOrder?: () => void;
  onOpenOrderById?: (orderId: string) => void;
  onOpenProductById?: (productId: string, color?: string, size?: string) => void;
  onCancelOrder?: (orderId: string, reason?: string) => Promise<{ ok: boolean }> | void;
  onMessageSupport?: (orderId?: string) => void;
  onMarkNotificationsRead?: (id?: string) => void;
  onOpenDownloads?: () => void;
  onNavigateHome?: () => void;
  onOpenCategories?: () => void;
  onOpenSearch?: () => void;
  onOpenVisualSearch?: () => void;
  paymentLogos?: Partial<Record<PaymentMethod, string>>;
  onAddAllWishlistToBag?: (productIds: string[]) => { added: number; skipped: number };
  onAddSingleToBag?: (product: Product) => boolean;
  onSaveAddress?: (input: {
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
  }) => Promise<{ ok: boolean; error?: string }>;
  onDeleteAddress?: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onSetDefaultAddress?: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onUseAddressInCheckout?: (addr: CustomerAddress) => void;
  onToggleFavorite?: (productId: string) => void;
  authToken?: string | null;
  onUpdateProfile?: (
    updated: Partial<AuthUser> & { currentPassword?: string; newPassword?: string },
  ) => Promise<{ ok: boolean; message?: string }>;
  onUserUpdated?: (user: AuthUser) => void;
}



function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'B';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatShortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const datePart = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const timePart = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${datePart} · ${timePart}`;
}

function formatAddressHeadline(addr: CustomerAddress): string {
  if (addr.subcity && addr.subcity.trim()) {
    const cleanSub = addr.subcity.trim().replace(/\s*subcity$/i, '');
    return `${addr.city}, ${cleanSub}`;
  }
  if (addr.label && addr.label.trim().toLowerCase() !== addr.city.trim().toLowerCase()) {
    return `${addr.city}, ${addr.label}`;
  }
  return addr.city;
}

async function resizeImageToAvatarDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.fillStyle = '#FAF8F5';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const webp = canvas.toDataURL('image/webp', 0.84);
        const mime = webp.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
        const dataUrl = mime === 'image/webp' ? webp : canvas.toDataURL('image/jpeg', 0.84);
        resolve(dataUrl.length > 420_000 ? canvas.toDataURL(mime, 0.65) : dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-strong';
const INPUT_CLASS =
  'w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2.5 text-[13px] text-charcoal placeholder:text-[#71717A] transition-colors focus:border-charcoal focus:outline-none';

export function CustomerProfileHub({
  language,
  currentUser,
  isStaffUser,
  notifications,
  unreadNotificationCount,
  orders,
  products,
  savedAddresses,
  favoriteProductIds,
  orderStatusLabel,
  renderOrderStepper,
  onClose,
  onSignOut,
  onGoToStaff,
  onOpenTrackOrder,
  onOpenOrderById,
  onOpenProductById,
  onCancelOrder,
  onMessageSupport,
  onMarkNotificationsRead,
  onOpenDownloads,
  onNavigateHome,
  onOpenCategories,
  onOpenSearch,
  onOpenVisualSearch,
  paymentLogos,
  onAddAllWishlistToBag,
  onAddSingleToBag,
  onSaveAddress,
  onDeleteAddress,
  onSetDefaultAddress,
  onUseAddressInCheckout,
  onToggleFavorite,
  authToken,
  onUpdateProfile,
  onUserUpdated,
}: CustomerProfileHubProps) {
  const [section, setSection] = useState<HubSection>('overview');
  const [profileViewMode, setProfileViewMode] = useState<'executive' | 'personal'>(() =>
    isStaffUser ? 'executive' : 'personal',
  );
  const [execToast, setExecToast] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isStaffUser) {
      setProfileViewMode('personal');
    }
  }, [isStaffUser]);

  // Track broken media URLs so every image slot renders a clean fallback
  const [brokenImages, setBrokenImages] = useState<Set<string>>(() => new Set());
  const markImageBroken = (url?: string) => {
    if (!url) return;
    setBrokenImages((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  };
  const canRenderImg = (url?: string): url is string => Boolean(url && !brokenImages.has(url));

  // Order cancellation state
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('Changed my mind');
  const [isCancelling, setIsCancelling] = useState(false);

  // Wishlist action feedback
  const [wishlistNotice, setWishlistNotice] = useState<string | null>(null);
  const [sharingWishlist, setSharingWishlist] = useState(false);
  const showWishlistNotice = (msg: string, durationMs = 3200) => {
    setWishlistNotice(msg);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setWishlistNotice(null), durationMs);
  };

  const handleShareWishlist = async () => {
    if (sharingWishlist || wishlistProducts.length === 0) return;
    setSharingWishlist(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/customer/wishlist/share', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.sharePath) {
        showWishlistNotice(
          data?.error || (isEn ? 'Could not create share link.' : 'የማጋሪያ አገናኝ መፍጠር አልተቻለም።'),
        );
        return;
      }
      const shareUrl = `${window.location.origin}${data.sharePath}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        showWishlistNotice(
          isEn
            ? 'Shareable wishlist link copied to clipboard.'
            : 'የምርጫ ዝርዝር ማጋሪያ አገናኝ ተቀድቷል።',
          3800,
        );
      } catch {
        showWishlistNotice(
          isEn ? `Share link ready: ${shareUrl}` : `ማጋሪያ አገናኝ፦ ${shareUrl}`,
          5000,
        );
      }
    } catch {
      showWishlistNotice(isEn ? 'Unable to reach wishlist share service.' : 'ከሰርቨር ጋር መገናኘት አልተቻለም።');
    } finally {
      setSharingWishlist(false);
    }
  };

  // Address CRUD state
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [deletingAddressId, setDeletingAddressId] = useState<string | null>(null);
  const [settingDefaultId, setSettingDefaultId] = useState<string | null>(null);
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrRecipientName, setAddrRecipientName] = useState('');
  const [addrRecipientPhone, setAddrRecipientPhone] = useState('');
  const [addrCity, setAddrCity] = useState('Addis Ababa');
  const [addrSubcity, setAddrSubcity] = useState('');
  const [addrLine, setAddrLine] = useState('');
  const [addrLandmark, setAddrLandmark] = useState('');
  const [addrShowCoords, setAddrShowCoords] = useState(false);
  const [addrLat, setAddrLat] = useState('');
  const [addrLng, setAddrLng] = useState('');
  const [addrIsDefault, setAddrIsDefault] = useState(false);
  const [addrBusy, setAddrBusy] = useState(false);
  const [addrFeedback, setAddrFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Profile & avatar state
  const [profName, setProfName] = useState(currentUser.name || '');
  const [profUsername, setProfUsername] = useState(currentUser.username || '');
  const [profEmail, setProfEmail] = useState(currentUser.email || '');
  const [profPhone, setProfPhone] = useState(currentUser.phone || '');
  const [profBusy, setProfBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [profFeedback, setProfFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Security / password state
  const [currPw, setCurrPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Telegram link state
  const [tgLinkBusy, setTgLinkBusy] = useState(false);
  const [tgChallenge, setTgChallenge] = useState<{
    challengeId: string;
    botUrl: string;
    botUsername: string;
    botStarted?: boolean;
    telegramUsername?: string;
  } | null>(null);
  const [tgOtpCode, setTgOtpCode] = useState('');
  const [tgFeedback, setTgFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Synced preferences state
  const [prefLang, setPrefLang] = useState<Language>(currentUser.preferences?.language ?? language);
  const [prefOrderAlerts, setPrefOrderAlerts] = useState(
    currentUser.preferences?.orderAlerts ?? true,
  );
  const [prefRestockAlerts, setPrefRestockAlerts] = useState(
    currentUser.preferences?.restockAlerts ?? true,
  );
  const [prefPromoAlerts, setPrefPromoAlerts] = useState(
    currentUser.preferences?.promoAlerts ?? true,
  );
  const [prefBusy, setPrefBusy] = useState(false);
  const [prefFeedback, setPrefFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Active sessions state
  const [activeSessions, setActiveSessions] = useState<ActiveSessionInfo[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionBusyId, setSessionBusyId] = useState<string | null>(null);
  const [sessionFeedback, setSessionFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  // Customer returns & size exchanges state
  const [myReturns, setMyReturns] = useState<ReturnRequest[]>([]);
  const [returnOrderId, setReturnOrderId] = useState<string | null>(null);
  const [returnType, setReturnType] = useState<'exchange' | 'return'>('exchange');
  const [returnItemKey, setReturnItemKey] = useState('');
  const [returnQty, setReturnQty] = useState(1);
  const [returnRequestedSize, setReturnRequestedSize] = useState('');
  const [returnReason, setReturnReason] = useState('Wrong size / fit');
  const [returnNote, setReturnNote] = useState('');
  const [returnProof, setReturnProof] = useState<string>('');
  const [returnBusy, setReturnBusy] = useState(false);
  const [returnFeedback, setReturnFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  const authHeaders = (withJson = false): Record<string, string> => ({
    ...(withJson ? { 'Content-Type': 'application/json' } : {}),
    'X-Requested-With': 'XMLHttpRequest',
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
  });

  const loadMyReturns = async () => {
    try {
      const res = await fetch('/api/returns', {
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data?.returns)) {
        setMyReturns(data.returns as ReturnRequest[]);
      }
    } catch {
      // ignore transient error
    }
  };

  const loadActiveSessions = async () => {
    setSessionsLoading(true);
    try {
      const res = await fetch('/api/auth/sessions', {
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data?.sessions)) {
        setActiveSessions(data.sessions as ActiveSessionInfo[]);
      }
    } catch {
      // ignore transient error
    } finally {
      setSessionsLoading(false);
    }
  };

  useEffect(() => {
    setProfName(currentUser.name || '');
    setProfUsername(currentUser.username || '');
    setProfEmail(currentUser.email || '');
    setProfPhone(currentUser.phone || '');
    setPrefLang(currentUser.preferences?.language ?? language);
    setPrefOrderAlerts(currentUser.preferences?.orderAlerts ?? true);
    setPrefRestockAlerts(currentUser.preferences?.restockAlerts ?? true);
    setPrefPromoAlerts(currentUser.preferences?.promoAlerts ?? true);
  }, [
    currentUser.id,
    currentUser.name,
    currentUser.username,
    currentUser.email,
    currentUser.phone,
    currentUser.preferences,
    language,
  ]);

  useEffect(() => {
    if (section === 'orders') {
      void loadMyReturns();
    } else if (section === 'security') {
      void loadActiveSessions();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, currentUser.id, authToken]);

  useEffect(() => {
    if (!tgChallenge) return;
    let cancelled = false;
    const pollTgStatus = async () => {
      try {
        const res = await fetch(
          `/api/auth/telegram/status/${encodeURIComponent(tgChallenge.challengeId)}`,
          { credentials: 'include' },
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { botStarted?: boolean; telegramUsername?: string };
        if (cancelled) return;
        setTgChallenge((prev) =>
          prev && prev.challengeId === tgChallenge.challengeId
            ? {
                ...prev,
                botStarted: Boolean(data.botStarted),
                telegramUsername: data.telegramUsername || prev.telegramUsername,
              }
            : prev,
        );
      } catch {
        // ignore
      }
    };
    const timer = window.setInterval(() => {
      void pollTgStatus();
    }, 2500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [tgChallenge?.challengeId]);

  const handleStartTgLink = async () => {
    setTgFeedback(null);
    setTgLinkBusy(true);
    try {
      const res = await fetch('/api/auth/telegram/start', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(true),
        body: JSON.stringify({ purpose: 'link' }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, any>;
      if (!res.ok || !data?.challengeId) {
        throw new Error(data?.error || 'Could not start Telegram linking.');
      }
      setTgOtpCode('');
      setTgChallenge({
        challengeId: String(data.challengeId),
        botUrl: String(data.botUrl),
        botUsername: String(data.botUsername || 'Belikastore_bot'),
        botStarted: false,
      });
    } catch (err) {
      setTgFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to start Telegram linking.',
      });
    } finally {
      setTgLinkBusy(false);
    }
  };

  const handleVerifyTgLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tgChallenge) return;
    const clean = tgOtpCode.trim();
    if (clean.length !== 6) {
      setTgFeedback({
        type: 'err',
        text: isEn
          ? 'Enter the 6-digit code sent by @Belikastore_bot.'
          : 'በ@Belikastore_bot የተላከውን የ6 አሃዝ ኮድ ያስገቡ።',
      });
      return;
    }
    setTgLinkBusy(true);
    try {
      const res = await fetch('/api/auth/telegram/verify', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(true),
        body: JSON.stringify({
          challengeId: tgChallenge.challengeId,
          code: clean,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { user?: AuthUser; error?: string };
      if (!res.ok || !data?.user) {
        throw new Error(data?.error || 'Telegram verification failed.');
      }
      onUserUpdated?.(data.user);
      setTgChallenge(null);
      setTgOtpCode('');
      setTgFeedback({
        type: 'ok',
        text: isEn
          ? `Connected to Telegram${data.user.telegramUsername ? ` (@${data.user.telegramUsername})` : ''}!`
          : 'ቴሌግራም በተሳካ ሁኔታ ተገናኝቷል!',
      });
    } catch (err) {
      setTgFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not link Telegram account.',
      });
    } finally {
      setTgLinkBusy(false);
    }
  };

  const handleSavePreferences = async () => {
    if (!onUpdateProfile) return;
    setPrefBusy(true);
    setPrefFeedback(null);
    const nextPrefs: UserPreferences = {
      language: prefLang,
      orderAlerts: prefOrderAlerts,
      restockAlerts: prefRestockAlerts,
      promoAlerts: prefPromoAlerts,
    };
    try {
      const res = await onUpdateProfile({ preferences: nextPrefs });
      setPrefFeedback({
        type: res.ok ? 'ok' : 'err',
        text: res.ok
          ? isEn
            ? 'Preferences saved across your devices.'
            : 'ምርጫዎችዎ በሁሉም መሳሪያዎችዎ ተቀምጠዋል።'
          : res.message || (isEn ? 'Could not save preferences.' : 'ምርጫዎችን ማስቀመጥ አልተቻለም።'),
      });
    } finally {
      setPrefBusy(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setSessionBusyId(sessionId);
    setSessionFeedback(null);
    try {
      const res = await fetch(`/api/auth/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: authHeaders(false),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSessionFeedback({
          type: 'err',
          text: data?.error || (isEn ? 'Could not sign out device.' : 'መሳሪያውን ማውጣት አልተቻለም።'),
        });
        return;
      }
      if (data?.revokedCurrent) {
        onSignOut();
        return;
      }
      if (Array.isArray(data?.sessions)) {
        setActiveSessions(data.sessions as ActiveSessionInfo[]);
      } else {
        setActiveSessions((prev) => prev.filter((s) => s.id !== sessionId));
      }
      setSessionFeedback({
        type: 'ok',
        text: isEn ? 'Device signed out.' : 'መሳሪያው ከመለያ ወጥቷል።',
      });
    } finally {
      setSessionBusyId(null);
    }
  };

  const handleRevokeOtherSessions = async () => {
    setSessionBusyId('__others__');
    setSessionFeedback(null);
    try {
      const res = await fetch('/api/auth/sessions/revoke-others', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(true),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSessionFeedback({
          type: 'err',
          text: data?.error || (isEn ? 'Could not sign out other devices.' : 'ሌሎች መሳሪያዎችን ማውጣት አልተቻለም።'),
        });
        return;
      }
      if (Array.isArray(data?.sessions)) {
        setActiveSessions(data.sessions as ActiveSessionInfo[]);
      }
      const count = Number(data?.revokedCount ?? 0);
      setSessionFeedback({
        type: 'ok',
        text:
          count > 0
            ? isEn
              ? `Signed out ${count} other device${count === 1 ? '' : 's'}.`
              : `${count} ሌሎች መሳሪያዎች ከመለያ ወጥተዋል።`
            : isEn
              ? 'No other active sessions found.'
              : 'ሌላ ንቁ መሳሪያ አልተገኘም።',
      });
    } finally {
      setSessionBusyId(null);
    }
  };

  const openReturnFormForOrder = (ord: StoreOrder) => {
    const first = ord.items[0];
    setReturnOrderId(ord.id);
    setReturnType('exchange');
    setReturnItemKey(first ? `${first.productId}::${first.variantId}` : '');
    setReturnQty(1);
    setReturnRequestedSize('');
    setReturnReason('Wrong size / fit');
    setReturnNote('');
    setReturnProof('');
    setReturnFeedback(null);
  };

  const handleReturnProofSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await fileToOptimizedDataUrl(file, 720, 0.72);
      if (dataUrl.length > 440_000) {
        setReturnFeedback({
          type: 'err',
          text: isEn ? 'Photo is too large. Pick a smaller image.' : 'ፎቶው በጣም ትልቅ ነው፤ አነስ ያለ ይምረጡ።',
        });
        return;
      }
      setReturnProof(dataUrl);
      setReturnFeedback(null);
    } catch {
      setReturnFeedback({
        type: 'err',
        text: isEn ? 'Could not read image file.' : 'ፎቶውን ማንበብ አልተቻለም።',
      });
    }
  };

  const handleSubmitReturn = async (ord: StoreOrder) => {
    const matched = ord.items.find((it) => `${it.productId}::${it.variantId}` === returnItemKey) ?? ord.items[0];
    if (!matched) return;
    setReturnBusy(true);
    setReturnFeedback(null);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(ord.id)}/returns`, {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(true),
        body: JSON.stringify({
          type: returnType,
          reason: returnReason,
          note: returnNote.trim() || undefined,
          proofImage: returnProof || undefined,
          items: [
            {
              productId: matched.productId,
              variantId: matched.variantId,
              quantity: Math.max(1, Math.min(matched.quantity, returnQty)),
              requestedSize:
                returnType === 'exchange' ? returnRequestedSize.trim() || undefined : undefined,
            },
          ],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.returnRequest) {
        setReturnFeedback({
          type: 'err',
          text:
            data?.error ||
            (isEn ? 'Could not submit request.' : 'ጥያቄውን መላክ አልተቻለም።'),
        });
        return;
      }
      setMyReturns((prev) => [data.returnRequest as ReturnRequest, ...prev]);
      setReturnOrderId(null);
      setReturnProof('');
      setReturnNote('');
    } catch {
      setReturnFeedback({
        type: 'err',
        text: isEn ? 'Network error submitting request.' : 'የኔትወርክ ስህተት ተፈጥሯል።',
      });
    } finally {
      setReturnBusy(false);
    }
  };

  useEffect(() => {
    scrollBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [section]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, [onClose]);

  // Real strictly-scoped customer orders (staff sees server-scoped branch orders)
  const displayOrders = useMemo(() => {
    const filtered = isStaffUser
      ? orders
      : orders.filter((o) => {
          if (o.userId && o.userId === currentUser.id) return true;
          const userDigits = (currentUser.phone || currentUser.identifier)
            .replace(/\D/g, '')
            .slice(-9);
          const ordDigits = (o.customerPhone || '').replace(/\D/g, '').slice(-9);
          return userDigits.length >= 9 && ordDigits.length >= 9 && userDigits === ordDigits;
        });
    return [...filtered].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [orders, isStaffUser, currentUser.id, currentUser.phone, currentUser.identifier]);

  const sortedAddresses = useMemo(
    () =>
      [...savedAddresses].sort((a, b) => {
        if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
        return (
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime()
        );
      }),
    [savedAddresses],
  );

  const wishlistProducts = useMemo(() => {
    const idSet = new Set(favoriteProductIds);
    return products.filter((p) => idSet.has(p.id));
  }, [products, favoriteProductIds]);

  const latestOrder = displayOrders[0] ?? null;
  const isEn = language === 'en';

  const openNewAddress = () => {
    setEditingAddressId(null);
    setAddrLabel('Home');
    setAddrRecipientName(currentUser.name || '');
    setAddrRecipientPhone(currentUser.phone || '');
    setAddrCity('Addis Ababa');
    setAddrSubcity('');
    setAddrLine('');
    setAddrLandmark('');
    setAddrShowCoords(false);
    setAddrLat('');
    setAddrLng('');
    setAddrIsDefault(savedAddresses.length === 0);
    setAddrFeedback(null);
    setShowAddressForm(true);
    setSection('addresses');
  };

  const openEditAddress = (addr: CustomerAddress) => {
    setEditingAddressId(addr.id);
    setAddrLabel(addr.label || 'Home');
    setAddrRecipientName(addr.recipientName || '');
    setAddrRecipientPhone(addr.recipientPhone || '');
    setAddrCity(addr.city || 'Addis Ababa');
    setAddrSubcity(addr.subcity || '');
    setAddrLine(addr.address || '');
    setAddrLandmark(addr.landmark || '');
    setAddrShowCoords(Boolean(addr.coords));
    setAddrLat(addr.coords ? String(addr.coords.lat) : '');
    setAddrLng(addr.coords ? String(addr.coords.lng) : '');
    setAddrIsDefault(addr.isDefault);
    setAddrFeedback(null);
    setShowAddressForm(true);
    setSection('addresses');
  };

  const handleDeleteAddressClick = async (addrId: string) => {
    if (!onDeleteAddress) return;
    setDeletingAddressId(addrId);
    setAddrFeedback(null);
    try {
      const res = await onDeleteAddress(addrId);
      if (!res.ok) {
        setAddrFeedback({
          type: 'err',
          text: res.error || (isEn ? 'Could not delete address.' : 'አድራሻ ማጥፋት አልተቻለም።'),
        });
      } else if (editingAddressId === addrId) {
        setShowAddressForm(false);
        setEditingAddressId(null);
      }
    } finally {
      setDeletingAddressId(null);
    }
  };

  const handleSetDefaultClick = async (addrId: string) => {
    if (!onSetDefaultAddress) return;
    setSettingDefaultId(addrId);
    setAddrFeedback(null);
    try {
      const res = await onSetDefaultAddress(addrId);
      if (!res.ok) {
        setAddrFeedback({
          type: 'err',
          text: res.error || (isEn ? 'Could not update default address.' : 'ዋና አድራሻ መቀየር አልተቻለም።'),
        });
      }
    } finally {
      setSettingDefaultId(null);
    }
  };

  const handleAddressFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveAddress) return;
    setAddrFeedback(null);

    if (!addrLabel.trim() || !addrCity.trim() || addrLine.trim().length < 3) {
      setAddrFeedback({
        type: 'err',
        text: isEn
          ? 'Label, city, and delivery address (3+ characters) are required.'
          : 'ስያሜ፣ ከተማ እና ዝርዝር አድራሻ ያስፈልጋሉ።',
      });
      return;
    }

    const hasLat = addrLat.trim().length > 0;
    const hasLng = addrLng.trim().length > 0;
    let coordsPayload: { lat: number; lng: number } | null | undefined = undefined;
    if (hasLat || hasLng) {
      if (!hasLat || !hasLng) {
        setAddrFeedback({
          type: 'err',
          text: isEn
            ? 'Enter both latitude and longitude, or leave GPS blank.'
            : 'ሁለቱንም ላቲቲዩድ እና ሎንጊቲዩድ ያስገቡ ወይም ባዶ ይተዉት።',
        });
        return;
      }
      const latNum = Number(addrLat);
      const lngNum = Number(addrLng);
      if (
        !Number.isFinite(latNum) ||
        !Number.isFinite(lngNum) ||
        latNum < -90 ||
        latNum > 90 ||
        lngNum < -180 ||
        lngNum > 180
      ) {
        setAddrFeedback({
          type: 'err',
          text: isEn
            ? 'Optional GPS requires valid latitude (-90 to 90) and longitude (-180 to 180).'
            : 'ትክክለኛ የGPS ኮኦርዲኔት ያስገቡ።',
        });
        return;
      }
      coordsPayload = { lat: latNum, lng: lngNum };
    } else if (editingAddressId) {
      coordsPayload = null;
    }

    setAddrBusy(true);
    try {
      const res = await onSaveAddress({
        id: editingAddressId ?? undefined,
        label: addrLabel.trim(),
        recipientName: addrRecipientName.trim() || undefined,
        recipientPhone: addrRecipientPhone.trim() || undefined,
        city: addrCity.trim(),
        subcity: addrSubcity.trim() || undefined,
        address: addrLine.trim(),
        landmark: addrLandmark.trim() || undefined,
        coords: coordsPayload,
        isDefault: addrIsDefault,
      });
      if (!res.ok) {
        setAddrFeedback({
          type: 'err',
          text: res.error || (isEn ? 'Could not save address.' : 'አድራሻ ማስቀመጥ አልተቻለም።'),
        });
        return;
      }
      setShowAddressForm(false);
      setEditingAddressId(null);
      setAddrFeedback({
        type: 'ok',
        text: isEn ? 'Address saved to your account.' : 'አድራሻዎ ተቀምጧል።',
      });
    } finally {
      setAddrBusy(false);
    }
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUpdateProfile) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setProfFeedback({
        type: 'err',
        text: isEn ? 'Please select a PNG, JPG, or WebP image.' : 'PNG፣ JPG ወይም WebP ምስል ይምረጡ።',
      });
      return;
    }
    setAvatarBusy(true);
    setProfFeedback(null);
    try {
      const dataUrl = await resizeImageToAvatarDataUrl(file);
      const res = await onUpdateProfile({ avatarUrl: dataUrl });
      if (!res.ok) {
        setProfFeedback({
          type: 'err',
          text: res.message || (isEn ? 'Failed to upload profile photo.' : 'ፎቶ መስቀል አልተቻለም።'),
        });
      } else {
        setProfFeedback({
          type: 'ok',
          text: isEn ? 'Profile photo updated.' : 'የመገለጫ ፎቶ ተዘምኗል።',
        });
      }
    } catch (err) {
      setProfFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not process image.',
      });
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!onUpdateProfile) return;
    setAvatarBusy(true);
    try {
      await onUpdateProfile({ avatarUrl: '' });
      setProfFeedback({
        type: 'ok',
        text: isEn ? 'Profile photo removed.' : 'የመገለጫ ፎቶ ተወግዷል።',
      });
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateProfile) return;
    if (!profName.trim()) {
      setProfFeedback({
        type: 'err',
        text: isEn ? 'Full name is required.' : 'ሙሉ ስም ያስፈልጋል።',
      });
      return;
    }
    setProfBusy(true);
    setProfFeedback(null);
    try {
      const res = await onUpdateProfile({
        name: profName.trim(),
        username: profUsername.trim().replace(/^@+/, ''),
        email: profEmail.trim(),
        phone: profPhone.trim(),
      });
      setProfFeedback({
        type: res.ok ? 'ok' : 'err',
        text:
          res.message ||
          (res.ok
            ? isEn
              ? 'Profile details updated.'
              : 'የመገለጫ መረጃ ተቀምጧል።'
            : isEn
              ? 'Could not update profile.'
              : 'መረጃ ማዘመን አልተቻለም።'),
      });
    } finally {
      setProfBusy(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateProfile) return;
    const minLen = currentUser.role === 'merchant' ? 6 : 10;
    if (!currPw || newPw.length < minLen) {
      setPwFeedback({
        type: 'err',
        text: isEn
          ? `Enter your current password and a new password (${minLen}+ characters).`
          : `የአሁኑን እና አዲሱን የይለፍ ቃል (${minLen}+ ፊደላት) ያስገቡ።`,
      });
      return;
    }
    if (newPw !== confirmPw) {
      setPwFeedback({
        type: 'err',
        text: isEn ? 'New passwords do not match.' : 'አዲሱ የይለፍ ቃል አይመሳሰልም።',
      });
      return;
    }
    setPwBusy(true);
    setPwFeedback(null);
    try {
      const res = await onUpdateProfile({
        currentPassword: currPw,
        newPassword: newPw,
      });
      if (res.ok) {
        setCurrPw('');
        setNewPw('');
        setConfirmPw('');
      }
      setPwFeedback({
        type: res.ok ? 'ok' : 'err',
        text: res.ok
          ? isEn
            ? 'Password updated securely.'
            : 'የይለፍ ቃል በተሳካ ሁኔታ ተቀይሯል።'
          : res.message || (isEn ? 'Password update failed.' : 'የይለፍ ቃል መቀየር አልተቻለም።'),
      });
    } finally {
      setPwBusy(false);
    }
  };

  const handleAddAllToBag = () => {
    if (!onAddAllWishlistToBag || wishlistProducts.length === 0) return;
    const { added, skipped } = onAddAllWishlistToBag(wishlistProducts.map((p) => p.id));
    if (added > 0 && skipped === 0) {
      showWishlistNotice(
        isEn
          ? `Added ${added} item${added > 1 ? 's' : ''} to your bag.`
          : `${added} ዕቃ(ዎች) ወደ ቦርሳዎ ገብተዋል።`,
      );
    } else if (added > 0 && skipped > 0) {
      showWishlistNotice(
        isEn
          ? `Added ${added} item${added > 1 ? 's' : ''}; ${skipped} currently unavailable.`
          : `${added} ገብተዋል፤ ${skipped} አልተገኙም።`,
      );
    } else {
      showWishlistNotice(
        isEn ? 'Saved items are currently out of stock.' : 'የተቀመጡት ዕቃዎች ከክምችት አልቀዋል።',
      );
    }
  };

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

  const renderOrderStatusBadge = (status: OrderStatus) => {
    if (status === 'completed') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" strokeWidth={2.2} />
          <span>{isEn ? 'Delivered' : orderStatusLabel(status)}</span>
        </span>
      );
    }
    if (status === 'cancelled') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#B91C1C]">
          <XCircle className="h-4 w-4 shrink-0" strokeWidth={2.2} />
          <span>{orderStatusLabel(status)}</span>
        </span>
      );
    }
    if (status === 'out-for-delivery') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#B45309]">
          <Truck className="h-4 w-4 shrink-0" strokeWidth={2.2} />
          <span>{orderStatusLabel(status)}</span>
        </span>
      );
    }
    if (status === 'confirmed') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={2.2} />
          <span>{orderStatusLabel(status)}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#B45309]">
        <Clock className="h-4 w-4 shrink-0" strokeWidth={2.2} />
        <span>{orderStatusLabel(status)}</span>
      </span>
    );
  };

  // Real security subtitle — strictly derived from actual server timestamps, never fabricated
  const securitySubtitle = currentUser.lastLoginAt
    ? `${isEn ? 'Last login' : 'የመጨረሻ ግቢ'}: ${formatDateTime(currentUser.lastLoginAt)}`
    : currentUser.lastSeenAt
      ? `${isEn ? 'Last active' : 'የመጨረሻ እንቅስቃሴ'}: ${formatDateTime(currentUser.lastSeenAt)}`
      : currentUser.createdAt
        ? `${isEn ? 'Member since' : 'አባል ከ'}: ${formatShortDate(currentUser.createdAt)}`
        : isEn
          ? 'Manage password and account access'
          : 'የይለፍ ቃል እና የመለያ ደህንነት ያስተዳድሩ';

  const sectionTitleMap: Record<HubSection, string> = {
    overview: 'BELIKA',
    orders: isEn ? 'Order History' : 'የትዕዛዝ ታሪክ',
    rewards: isEn ? 'Belika Rewards' : 'የበሊካ ሽልማት ነጥቦች',
    addresses: isEn ? 'Saved Addresses' : 'የተቀመጡ አድራሻዎች',
    wishlist: isEn ? 'My Wishlist' : 'ምወዳቸው ዕቃዎች',
    security: isEn ? 'Account Security' : 'የመለያ ደህንነት',
    notifications: isEn ? 'Notifications' : 'ማሳወቂያዎች',
    profile: isEn ? 'Edit Profile' : 'መገለጫ አርትዕ',
  };

  const quickAccessRows: Array<{
    id: HubSection;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    badge?: number;
    countLabel?: string;
  }> = [
    {
      id: 'orders',
      title: isEn ? 'Order History & Tracking' : 'የትዕዛዝ ታሪክ እና ክትትል',
      subtitle: isEn ? 'View your past and current orders' : 'ያለፉ እና የአሁን ትዕዛዞችዎን ይመልከቱ',
      icon: <Package className="h-[18px] w-[18px]" strokeWidth={1.85} />,
      countLabel: displayOrders.length > 0 ? String(displayOrders.length) : undefined,
    },
    {
      id: 'rewards',
      title: isEn ? 'Belika Rewards & Vouchers' : 'የበሊካ ሽልማት እና ቫውቸሮች',
      subtitle: isEn ? 'Points, tier progress & referral bonus' : 'ነጥቦች፣ ደረጃ እና የማስተዋወቂያ ጉርሻ',
      icon: <Award className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    },
    {
      id: 'addresses',
      title: isEn ? 'Saved Addresses' : 'የተቀመጡ አድራሻዎች',
      subtitle: isEn ? 'Manage your delivery addresses' : 'የማድረስ አድራሻዎችዎን ያስተዳድሩ',
      icon: <MapPin className="h-[18px] w-[18px]" strokeWidth={1.85} />,
      countLabel: sortedAddresses.length > 0 ? String(sortedAddresses.length) : undefined,
    },
    {
      id: 'wishlist',
      title: isEn ? 'My Wishlist' : 'ምወዳቸው ዕቃዎች',
      subtitle: isEn ? 'Your favorite products' : 'የወደዷቸው ምርቶች',
      icon: <Heart className="h-[18px] w-[18px]" strokeWidth={1.85} />,
      countLabel: wishlistProducts.length > 0 ? String(wishlistProducts.length) : undefined,
    },
    {
      id: 'security',
      title: isEn ? 'Account Security' : 'የመለያ ደህንነት',
      subtitle: isEn ? 'Change password and settings' : 'የይለፍ ቃል እና ቅንብሮችን ይቀይሩ',
      icon: <Lock className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    },
    {
      id: 'notifications',
      title: isEn ? 'Notifications' : 'ማሳወቂያዎች',
      subtitle:
        unreadNotificationCount > 0
          ? isEn
            ? `${unreadNotificationCount} unread notification${unreadNotificationCount > 1 ? 's' : ''}`
            : `${unreadNotificationCount} ያልተነበቡ ማሳወቂያዎች`
          : isEn
            ? 'View your notifications'
            : 'ማሳወቂያዎችዎን ይመልከቱ',
      icon: <Bell className="h-[18px] w-[18px]" strokeWidth={1.85} />,
      badge: unreadNotificationCount > 0 ? unreadNotificationCount : undefined,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="BELIKA Customer Profile Hub"
      onClick={(e) => e.stopPropagation()}
      className="flex h-[100dvh] w-full flex-col overflow-hidden bg-background text-charcoal shadow-2xl sm:h-auto sm:max-h-[94vh] sm:max-w-[540px] sm:rounded-2xl sm:border sm:border-[#E5E7EB] lg:max-w-[980px]"
    >
      {/* Hidden file input for real avatar upload */}
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleAvatarSelected}
      />

      {/* Charcoal Brand Header with Soft Orange Accent Hairline */}
      <header className="shrink-0 border-b-2 border-accent bg-charcoal px-4 py-3 text-white sm:px-6 sm:py-3.5">
        <div className="flex items-center justify-between gap-3">
          {section === 'overview' ? (
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex items-center gap-2">
                <img
                  src={belikaLogoWhiteText}
                  alt="BELIKA"
                  className="h-6 w-auto shrink-0 object-contain sm:h-7"
                  draggable={false}
                />
                <span aria-hidden="true" className="h-3.5 w-px shrink-0 bg-white/25" />
                <span className="whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.14em] text-white/80">
                  {isEn ? 'Online Store' : 'ኦንላይን መደብር'}
                </span>
              </div>
              <span className="text-[10.5px] font-medium tracking-wide text-white/65">
                {isEn ? 'Fashion for Everyone' : 'ፋሽን ለሁሉም'}
              </span>
            </div>
          ) : (
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSection('overview');
                  setShowAddressForm(false);
                }}
                aria-label="Back to Profile Hub"
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white transition-colors duration-150 hover:bg-white/20 ${FOCUS_RING}`}
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h2 className="truncate text-[16px] font-bold leading-tight text-white">
                  {sectionTitleMap[section]}
                </h2>
                <p className="truncate text-[11px] text-white/70">{currentUser.name}</p>
              </div>
            </div>
          )}

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setSection('notifications')}
              aria-label="Notifications"
              className={`relative flex h-10 w-10 items-center justify-center rounded-lg transition-colors duration-150 ${
                section === 'notifications' ? 'bg-white/20 text-accent' : 'text-white hover:bg-white/10'
              } ${FOCUS_RING}`}
            >
              <Bell className="h-[20px] w-[20px]" strokeWidth={1.85} />
              {unreadNotificationCount > 0 && (
                <span className="absolute top-1.5 right-1.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[9.5px] font-bold text-white ring-1 ring-accent-strong tabular-nums">
                  {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSection('profile')}
              aria-label="Account Settings"
              className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors duration-150 ${
                section === 'profile' ? 'bg-white/20 text-accent' : 'text-white hover:bg-white/10'
              } ${FOCUS_RING}`}
            >
              <Settings className="h-[20px] w-[20px]" strokeWidth={1.85} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile hub"
              className={`flex h-10 w-10 items-center justify-center rounded-lg text-white/80 transition-colors duration-150 hover:bg-white/15 hover:text-white ${FOCUS_RING}`}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Unified Executive | Personal Mode Bar (Owner & Branch Merchants only; standard customers unchanged) */}
      {isStaffUser && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-accent-border bg-[#FFFFFF] px-4 py-2 sm:px-6">
          <div
            role="tablist"
            aria-label={isEn ? 'Profile mode' : 'የመገለጫ ሁኔታ'}
            className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-background p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={profileViewMode === 'executive'}
              onClick={() => {
                setProfileViewMode('executive');
                setSection('overview');
              }}
              className={`min-h-[34px] whitespace-nowrap rounded-md px-3 text-xs font-semibold transition-colors ${FOCUS_RING} ${
                profileViewMode === 'executive'
                  ? 'bg-charcoal text-white'
                  : 'text-[#52525B] hover:text-charcoal'
              }`}
            >
              {isEn ? 'Executive' : 'አስተዳዳሪ'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={profileViewMode === 'personal'}
              onClick={() => {
                setProfileViewMode('personal');
                setSection('overview');
              }}
              className={`min-h-[34px] whitespace-nowrap rounded-md px-3 text-xs font-semibold transition-colors ${FOCUS_RING} ${
                profileViewMode === 'personal'
                  ? 'bg-charcoal text-white'
                  : 'text-[#52525B] hover:text-charcoal'
              }`}
            >
              {isEn ? 'Personal' : 'የግል ግዢ'}
            </button>
          </div>

          <button
            type="button"
            onClick={onGoToStaff}
            className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-charcoal px-3 text-xs font-semibold text-white transition-colors duration-150 hover:bg-charcoal ${FOCUS_RING}`}
          >
            <span>{isEn ? 'Admin Studio' : 'ስቱዲዮ ክፈት'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Scrollable Hub Body */}
      <div
        ref={scrollBodyRef}
        className="flex-1 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5"
      >
        {execToast && isStaffUser && profileViewMode === 'executive' && (
          <div
            className={`mb-3 flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
              execToast.type === 'error'
                ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                : 'border-[#BBF7D0] bg-[#F0FDF4] text-success'
            }`}
          >
            <span>{execToast.text}</span>
            <button
              type="button"
              onClick={() => setExecToast(null)}
              className="shrink-0 whitespace-nowrap font-semibold underline"
            >
              {isEn ? 'Dismiss' : 'ዝጋ'}
            </button>
          </div>
        )}

        {isStaffUser && profileViewMode === 'executive' && section !== 'notifications' ? (
          <ProfileSettingsModule
            embedded
            language={language}
            currentUser={currentUser}
            authToken={authToken}
            onUpdateProfile={
              onUpdateProfile ??
              (async () => ({
                ok: false,
                message: isEn ? 'Profile update unavailable.' : 'መገለጫ ማዘመን አልተቻለም።',
              }))
            }
            onUserUpdated={onUserUpdated}
            onGoToStaff={onGoToStaff}
            onSignOut={onSignOut}
            onToast={(type, text) => {
              setExecToast({ type, text });
              window.setTimeout(() => setExecToast(null), 4000);
            }}
          />
        ) : (
        <>
        {section === 'overview' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start lg:gap-5">
            {/* LEFT COLUMN: Identity, Grouped Account Menu, Editorial Card */}
            <div className="space-y-4">
              {/* Customer Identity Card — Clean Single-Elevation White Sheet */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => setSection('profile')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSection('profile');
                  }
                }}
                className={`group flex cursor-pointer items-center gap-3.5 rounded-xl border border-border bg-[#FFFFFF] p-4 transition-colors duration-150 hover:border-accent-strong sm:p-5 ${FOCUS_RING}`}
              >
                <div className="relative h-[68px] w-[68px] shrink-0 sm:h-[76px] sm:w-[76px]">
                  {canRenderImg(currentUser.avatarUrl) ? (
                    <img
                      src={currentUser.avatarUrl}
                      alt={currentUser.name}
                      referrerPolicy="no-referrer"
                      onError={() => markImageBroken(currentUser.avatarUrl)}
                      className="h-full w-full rounded-full object-cover ring-1 ring-border"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center rounded-full bg-charcoal font-display text-[24px] font-bold text-white sm:text-[28px]">
                      {getInitials(currentUser.name)}
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={avatarBusy || !onUpdateProfile}
                    onClick={(e) => {
                      e.stopPropagation();
                      avatarInputRef.current?.click();
                    }}
                    aria-label={isEn ? 'Update profile photo' : 'የመገለጫ ፎቶ ቀይር'}
                    className={`absolute -right-0.5 -bottom-0.5 flex h-7 w-7 items-center justify-center rounded-full border border-border bg-white text-charcoal shadow-xs transition-colors duration-150 hover:border-charcoal hover:bg-charcoal hover:text-white disabled:opacity-55 ${FOCUS_RING}`}
                  >
                    <Camera className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-display text-[21px] font-bold leading-tight text-charcoal sm:text-[24px]">
                    {currentUser.name}
                  </h3>

                  {/* Real Verification / Role Status */}
                  <div className="mt-1 flex items-center gap-1.5 text-[12px] font-semibold">
                    {currentUser.emailVerified ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" strokeWidth={2.2} />
                        <span className="text-success">
                          {isEn ? 'Verified Customer' : 'የተረጋገጠ ደንበኛ'}
                        </span>
                      </>
                    ) : isStaffUser ? (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-accent-strong" strokeWidth={2.1} />
                        <span className="text-accent-strong">
                          {currentUser.role === 'owner'
                            ? isEn
                              ? 'Store Owner'
                              : 'የሱቅ ባለቤት'
                            : isEn
                              ? 'Branch Merchant'
                              : 'የቅርንጫፍ ነጋዴ'}
                        </span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#52525B]" strokeWidth={2} />
                        <span className="truncate text-[#52525B]">
                          {currentUser.email
                            ? isEn
                              ? 'Customer · Email unverified'
                              : 'ደንበኛ · ኢሜይል አልተረጋገጠም'
                            : isEn
                              ? 'Customer Account'
                              : 'የደንበኛ መለያ'}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="mt-1.5 space-y-0.5 text-[12px] text-[#52525B]">
                    <p className="flex items-center gap-2 truncate">
                      <User className="h-3.5 w-3.5 shrink-0 text-[#71717A]" strokeWidth={1.85} />
                      <span className={currentUser.username ? 'font-medium text-charcoal' : 'text-[#71717A]'}>
                        {currentUser.username
                          ? `@${currentUser.username}`
                          : isEn
                            ? 'Set a username in Profile Settings'
                            : 'በመገለጫ ቅንብሮች የተጠቃሚ ስም ያዘጋጁ'}
                      </span>
                    </p>
                    <p className="flex items-center gap-2 truncate tabular-nums">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-[#71717A]" strokeWidth={1.85} />
                      <span className={currentUser.phone ? 'text-charcoal' : 'text-[#71717A]'}>
                        {currentUser.phone || (isEn ? 'Add phone number' : 'ስልክ ቁጥር ያክሉ')}
                      </span>
                    </p>
                    <p className="flex items-center gap-2 truncate">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-[#71717A]" strokeWidth={1.85} />
                      <span className={currentUser.email ? 'text-charcoal' : 'text-[#71717A]'}>
                        {currentUser.email || (isEn ? 'Add email address' : 'ኢሜይል ያክሉ')}
                      </span>
                    </p>
                  </div>
                </div>

                <ChevronRight className="h-4.5 w-4.5 shrink-0 text-[#71717A] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-charcoal" />
              </div>

              {profFeedback && (
                <div
                  className={`rounded-lg border px-3.5 py-2 text-xs font-medium ${
                    profFeedback.type === 'ok'
                      ? 'border-[#BBF7D0] bg-[#ECFDF5] text-success'
                      : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                  }`}
                >
                  {profFeedback.text}
                </div>
              )}

              {/* Grouped Account Menu Card — Clean Hairline Rows */}
              <section className="overflow-hidden rounded-xl border border-border bg-[#FFFFFF]">
                <div className="divide-y divide-border">
                  {quickAccessRows.map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => setSection(row.id)}
                      className={`group flex min-h-[56px] w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-background ${FOCUS_RING}`}
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-background text-charcoal transition-colors duration-150 group-hover:bg-accent-soft group-hover:text-accent-strong">
                        {row.icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-semibold text-charcoal">
                          {row.title}
                        </p>
                        <p className="truncate text-[12px] text-[#71717A]">{row.subtitle}</p>
                      </div>
                      {row.badge !== undefined ? (
                        <span className="mr-0.5 font-mono text-[11px] font-bold text-accent-strong tabular-nums">
                          {row.badge > 99 ? '99+' : row.badge}
                        </span>
                      ) : row.countLabel ? (
                        <span className="mr-0.5 font-mono text-[11px] font-semibold text-[#71717A] tabular-nums">
                          {row.countLabel}
                        </span>
                      ) : null}
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#A1A1AA] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-charcoal" />
                    </button>
                  ))}
                </div>
              </section>

              {/* Editorial Promo Banner Card ("Shop Smart with BELIKA") */}
              <div className="relative flex min-h-[132px] items-center overflow-hidden rounded-xl border border-border bg-charcoal text-white">
                {canRenderImg(belikaHeroEditorial) && (
                  <img
                    src={belikaHeroEditorial}
                    alt="BELIKA fashion editorial"
                    referrerPolicy="no-referrer"
                    onError={() => markImageBroken(belikaHeroEditorial)}
                    className="pointer-events-none absolute inset-y-0 right-0 h-full w-[58%] object-cover object-top opacity-80"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-charcoal via-charcoal/92 to-charcoal/30"
                />
                <div className="relative z-10 max-w-[70%] p-5">
                  <span
                    aria-hidden="true"
                    className="mb-2 block h-0.5 w-8 bg-accent"
                  />
                  <h4 className="font-display text-[22px] font-bold leading-[1.08] tracking-tight text-white sm:text-[24px]">
                    {isEn ? (
                      <>
                        Shop Smart
                        <br />
                        with BELIKA
                      </>
                    ) : (
                      'በበሊካ በብልሃት ይግዙ'
                    )}
                  </h4>
                  <p className="mt-1.5 text-[11.5px] font-medium text-white/85">
                    {isEn ? 'Fashion · Quality · Better Life' : 'ፋሽን · ጥራት · የተሻለ ሕይወት'}
                  </p>
                  <button
                    type="button"
                    onClick={() => (onNavigateHome ? onNavigateHome() : onClose())}
                    className={`mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-[12px] font-bold text-charcoal whitespace-nowrap transition-colors duration-150 hover:bg-accent-soft ${FOCUS_RING}`}
                  >
                    <span>{isEn ? 'Browse Store' : 'ሱቁን ይጎብኙ'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Order History, Saved Addresses, My Wishlist, Security Panel */}
            <div className="space-y-4">
              {/* Order History Preview Card */}
              <section className="rounded-xl border border-border bg-white p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShoppingBag className="h-[18px] w-[18px] text-accent-strong" strokeWidth={2} />
                    <h4 className="text-[15px] font-bold tracking-tight text-charcoal">
                      {isEn ? 'Order History' : 'የትዕዛዝ ታሪክ'}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('orders')}
                    className={`inline-flex items-center gap-1 text-[12.5px] font-semibold text-accent-strong whitespace-nowrap transition-colors duration-150 hover:text-charcoal ${FOCUS_RING}`}
                  >
                    <span>{isEn ? 'View All' : 'ሁሉንም ይዩ'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {latestOrder ? (
                  (() => {
                    const firstItem = latestOrder.items[0];
                    const matchedProd = firstItem
                      ? products.find((p) => p.id === firstItem.productId)
                      : undefined;
                    const thumb = getProductThumbnail(matchedProd, 0);
                    return (
                      <div className="mt-3.5 flex items-center gap-3.5 sm:gap-4">
                        <div className="h-[96px] w-[78px] shrink-0 overflow-hidden rounded-lg border border-border bg-background">
                          {canRenderImg(thumb) ? (
                            <img
                              src={thumb}
                              alt={matchedProd?.name || latestOrder.id}
                              width={56}
                              height={56}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              onError={() => markImageBroken(thumb)}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[#A1A1AA]">
                              <ShoppingBag className="h-6 w-6" strokeWidth={1.6} />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-bold text-charcoal tabular-nums">
                            {isEn ? 'Order' : 'ትዕዛዝ'} #{latestOrder.id}
                          </p>
                          <div className="mt-1">{renderOrderStatusBadge(latestOrder.status)}</div>
                          <p className="mt-1 text-[12.5px] text-[#52525B] tabular-nums">
                            {formatShortDate(latestOrder.createdAt)} · ETB{' '}
                            {latestOrder.total.toLocaleString('en-US', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              if (onOpenOrderById) {
                                onOpenOrderById(latestOrder.id);
                              } else {
                                setSection('orders');
                              }
                            }}
                            className={`mt-2.5 inline-flex min-h-[36px] items-center justify-center rounded-lg border border-border bg-background px-3.5 py-1.5 text-[12px] font-semibold text-charcoal whitespace-nowrap transition-colors duration-150 hover:border-charcoal ${FOCUS_RING}`}
                          >
                            {isEn ? 'Track Order' : 'ትዕዛዝ ተከታተል'}
                          </button>
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div className="mt-3.5 rounded-lg bg-background p-4 text-center">
                    <p className="text-[13px] font-semibold text-charcoal">
                      {isEn
                        ? 'You have not placed any orders yet.'
                        : 'እስካሁን ምንም ትዕዛዝ አላደረጉም።'}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-[#71717A]">
                      {isEn
                        ? 'Your order history and live delivery status will appear here.'
                        : 'ትዕዛዝ ሲያደርጉ ሁኔታው እና ክትትሉ እዚህ ይታያል።'}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => (onNavigateHome ? onNavigateHome() : onClose())}
                        className={`rounded-lg bg-charcoal px-4 py-2 text-[12px] font-semibold text-white whitespace-nowrap transition-colors duration-150 hover:bg-accent-strong ${FOCUS_RING}`}
                      >
                        {isEn ? 'Browse Store' : 'ሱቁን ይጎብኙ'}
                      </button>
                      {onOpenTrackOrder && (
                        <button
                          type="button"
                          onClick={onOpenTrackOrder}
                          className={`rounded-lg border border-border bg-white px-3.5 py-2 text-[12px] font-semibold text-charcoal whitespace-nowrap transition-colors duration-150 hover:border-charcoal ${FOCUS_RING}`}
                        >
                          {isEn ? 'Track by ID' : 'በመለያ ፈልግ'}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </section>

              {/* Saved Addresses Preview Card */}
              <section className="rounded-xl border border-border bg-white p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-[18px] w-[18px] text-accent-strong" strokeWidth={2} />
                    <h4 className="text-[15px] font-bold tracking-tight text-charcoal">
                      {isEn ? 'Saved Addresses' : 'የተቀመጡ አድራሻዎች'}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('addresses')}
                    className={`inline-flex items-center gap-1 text-[12.5px] font-semibold text-accent-strong whitespace-nowrap transition-colors duration-150 hover:text-charcoal ${FOCUS_RING}`}
                  >
                    <span>{isEn ? 'View All' : 'ሁሉንም ይዩ'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {sortedAddresses.length > 0 ? (
                  <div className="mt-3 divide-y divide-border border-t border-border">
                    {sortedAddresses.slice(0, 2).map((addr) => (
                      <div key={addr.id} className="flex items-start justify-between gap-3 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13.5px] font-semibold text-charcoal">
                            {addr.isDefault && (
                              <span className="mr-1.5 text-[11px] font-semibold text-accent-strong">
                                {isEn ? 'Default ·' : 'ዋና ·'}
                              </span>
                            )}
                            {formatAddressHeadline(addr)}
                          </p>
                          <p className="mt-0.5 truncate text-[12.5px] text-[#52525B]">
                            {addr.address}
                            {addr.landmark ? `, ${addr.landmark}` : ''}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 text-[11.5px] text-[#71717A]">
                            <span>{addr.city}</span>
                            {addr.coords && <span>· GPS pinned</span>}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => openEditAddress(addr)}
                            aria-label={`Edit ${addr.label}`}
                            className={`flex h-9 w-9 items-center justify-center rounded-lg text-[#52525B] transition-colors duration-150 hover:bg-accent-soft hover:text-accent-strong ${FOCUS_RING}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingAddressId === addr.id}
                            onClick={() => void handleDeleteAddressClick(addr.id)}
                            aria-label={`Delete ${addr.label}`}
                            className={`flex h-9 w-9 items-center justify-center rounded-lg text-[#52525B] transition-colors duration-150 hover:bg-[#FEF2F2] hover:text-[#DC2626] disabled:opacity-45 ${FOCUS_RING}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-3.5 rounded-lg bg-background p-4 text-center">
                    <p className="text-[12.5px] text-[#52525B]">
                      {isEn
                        ? 'No saved addresses yet. Add your home or office address for faster checkout (GPS is optional).'
                        : 'ምንም የተቀመጠ አድራሻ የለም። ለፈጣን ግዢ አድራሻዎን ያስቀምጡ።'}
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={openNewAddress}
                  className={`mt-3.5 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-charcoal px-4 py-2.5 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-accent-strong ${FOCUS_RING}`}
                >
                  <Plus className="h-4 w-4 text-white" strokeWidth={2.4} />
                  <span>{isEn ? 'Add New Address' : 'አዲስ አድራሻ ጨምር'}</span>
                </button>
              </section>

              {/* My Wishlist Product Grid Card */}
              <section className="rounded-xl border border-border bg-white p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Heart className="h-[18px] w-[18px] text-accent-strong" strokeWidth={2} />
                    <h4 className="text-[15px] font-bold tracking-tight text-charcoal">
                      {isEn ? 'My Wishlist' : 'ምወዳቸው ዕቃዎች'}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('wishlist')}
                    className={`inline-flex items-center gap-1 text-[12.5px] font-semibold text-accent-strong whitespace-nowrap transition-colors duration-150 hover:text-charcoal ${FOCUS_RING}`}
                  >
                    <span>{isEn ? 'View All' : 'ሁሉንም ይዩ'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {wishlistNotice && (
                  <div className="mt-2.5 rounded-lg border border-accent-border bg-accent-soft px-3 py-1.5 text-center text-[11.5px] font-semibold text-accent-strong">
                    {wishlistNotice}
                  </div>
                )}

                {wishlistProducts.length > 0 ? (
                  <>
                    <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {wishlistProducts.slice(0, 4).map((prod) => {
                        const thumb = getProductThumbnail(prod, 0);
                        return (
                          <div key={prod.id} className="flex flex-col items-center">
                            <div className="group relative aspect-[3/4] w-full overflow-hidden rounded-lg border border-border bg-background">
                              <button
                                type="button"
                                onClick={() => onOpenProductById?.(prod.id)}
                                className={`h-full w-full ${FOCUS_RING}`}
                                aria-label={prod.name}
                              >
                                {canRenderImg(thumb) ? (
                                  <img
                                    src={thumb}
                                    alt={prod.name}
                                    width={200}
                                    height={267}
                                    loading="lazy"
                                    decoding="async"
                                    referrerPolicy="no-referrer"
                                    onError={() => markImageBroken(thumb)}
                                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center text-[#A1A1AA]">
                                    <ShoppingBag className="h-5 w-5" strokeWidth={1.6} />
                                  </div>
                                )}
                              </button>
                              {onToggleFavorite && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleFavorite(prod.id);
                                  }}
                                  aria-label={`Remove ${prod.name} from wishlist`}
                                  className={`absolute top-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-accent-strong shadow-xs ring-1 ring-black/5 transition-transform duration-150 hover:scale-105 ${FOCUS_RING}`}
                                >
                                  <Heart className="h-3.5 w-3.5 fill-accent-strong" />
                                </button>
                              )}
                            </div>
                            <p className="mt-1.5 w-full truncate text-center text-[11.5px] font-bold text-charcoal tabular-nums">
                              ETB {prod.price.toLocaleString('en-US')}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    {onAddAllWishlistToBag && (
                      <button
                        type="button"
                        onClick={handleAddAllToBag}
                        className={`mt-3.5 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-[12.5px] font-semibold text-charcoal transition-colors duration-150 hover:border-charcoal hover:bg-charcoal hover:text-white ${FOCUS_RING}`}
                      >
                        <ShoppingBag className="h-4 w-4" strokeWidth={2} />
                        <span>{isEn ? 'Add All to Bag' : 'ሁሉንም ወደ ቦርሳ ጨምር'}</span>
                      </button>
                    )}
                  </>
                ) : (
                  <div className="mt-3.5 rounded-lg bg-background p-4 text-center">
                    <p className="text-[12.5px] text-[#52525B]">
                      {isEn
                        ? 'Your wishlist is empty. Save products from the store to sync them across Web and mobile.'
                        : 'የተቀመጠ ዕቃ የለም። ምርቶችን በልብ ምልክት ያስቀምጡ።'}
                    </p>
                  </div>
                )}
              </section>

              {/* Calm Security Status Row — Single-Elevation White Hairline Card */}
              <button
                type="button"
                onClick={() => setSection('security')}
                className={`group flex w-full items-center gap-3.5 rounded-xl border border-border bg-[#FFFFFF] p-4 text-left transition-colors duration-150 hover:border-accent-strong ${FOCUS_RING}`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#ECFDF5] text-success">
                  <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-bold text-charcoal">
                    {currentUser.emailVerified
                      ? isEn
                        ? 'Your account is secure'
                        : 'መለያዎ ደህንነቱ የተጠበቀ ነው'
                      : isEn
                        ? 'Account security active'
                        : 'የመለያ ደህንነት'}
                  </p>
                  <p className="mt-0.5 truncate text-[12px] font-medium text-success tabular-nums">
                    {securitySubtitle}
                  </p>
                </div>
                <ChevronRight className="h-4.5 w-4.5 shrink-0 text-[#A1A1AA] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-charcoal" />
              </button>
            </div>
          </div>
        )}

        {/* SUB-VIEW: ORDER HISTORY */}
        {section === 'orders' && (
          <div className="mx-auto max-w-3xl space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 py-3">
              <span className="text-[13.5px] font-bold text-charcoal tabular-nums">
                {isEn
                  ? `${displayOrders.length} Order${displayOrders.length === 1 ? '' : 's'}`
                  : `${displayOrders.length} ትዕዛዞች`}
              </span>
              {onOpenTrackOrder && (
                <button
                  type="button"
                  onClick={onOpenTrackOrder}
                  className={`rounded-lg border border-accent-strong px-3.5 py-1.5 text-[12px] font-semibold text-accent-strong whitespace-nowrap transition-colors duration-150 hover:bg-charcoal hover:text-white ${FOCUS_RING}`}
                >
                  {isEn ? 'Track by Order ID + Phone' : 'በመለያ ቁጥር ተከታተል'}
                </button>
              )}
            </div>

            {displayOrders.length === 0 ? (
              <div className="rounded-xl border border-[#E5E7EB] bg-white p-8 text-center">
                <ShoppingBag className="mx-auto h-9 w-9 text-[#A1A1AA]" strokeWidth={1.6} />
                <h4 className="mt-3 text-[15px] font-bold text-charcoal">
                  {isEn ? 'No orders yet' : 'ምንም ትዕዛዝ የለም'}
                </h4>
                <p className="mt-1 text-[12.5px] text-[#71717A]">
                  {isEn
                    ? 'Orders placed while signed in or with your phone number appear here automatically.'
                    : 'በመለያዎ ወይም በስልክ ቁጥርዎ ያደረጓቸው ትዕዛዞች እዚህ ይታያሉ።'}
                </p>
                <button
                  type="button"
                  onClick={() => (onNavigateHome ? onNavigateHome() : onClose())}
                  className={`mt-4 rounded-lg bg-charcoal px-5 py-2.5 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-accent-strong ${FOCUS_RING}`}
                >
                  {isEn ? 'Browse Store' : 'ሱቁን ይጎብኙ'}
                </button>
              </div>
            ) : (
              displayOrders.map((ord) => {
                const isCancelable =
                  ord.status === 'requested' ||
                  (ord.status === 'confirmed' && ord.paymentMethod === 'cod');
                return (
                  <div
                    key={ord.id}
                    className="rounded-xl border border-[#E5E7EB] bg-white p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F4F4F5] pb-3">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="font-mono text-[13.5px] font-bold text-charcoal tabular-nums">
                          Order #{ord.id}
                        </span>
                        <span className="text-[11.5px] text-[#71717A]">
                          · {formatShortDate(ord.createdAt)}
                        </span>
                      </div>
                      {renderOrderStatusBadge(ord.status)}
                    </div>

                    {renderOrderStepper && <div className="mt-3">{renderOrderStepper(ord.status)}</div>}

                    {ord.deliveryRiderName && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#BBF7D0] bg-[#ECFDF5] p-3 text-xs">
                        <div className="flex items-center gap-2">
                          <Truck className="h-4 w-4 text-success" />
                          <div>
                            <p className="text-[10.5px] font-semibold text-success">
                              {isEn ? 'Assigned Rider' : 'የተመደበ አድራሽ'}
                            </p>
                            <p className="font-bold text-charcoal">{ord.deliveryRiderName}</p>
                          </div>
                        </div>
                        {ord.deliveryRiderPhone && (
                          <a
                            href={`tel:${ord.deliveryRiderPhone}`}
                            className="inline-flex items-center gap-1 rounded-md bg-success px-3 py-1.5 text-[11px] font-semibold text-white tabular-nums"
                          >
                            <Phone className="h-3 w-3" />
                            <span>{ord.deliveryRiderPhone}</span>
                          </a>
                        )}
                      </div>
                    )}

                    <div className="mt-3 divide-y divide-[#F4F4F5] border-y border-[#E5E7EB]">
                      {ord.items.map((item) => {
                        const prod = products.find((p) => p.id === item.productId);
                        const img = getProductThumbnail(prod, 0);
                        return (
                          <div key={item.id} className="flex items-center gap-3 py-2.5 text-xs">
                            <div className="h-12 w-10 shrink-0 overflow-hidden rounded-md bg-[#F4F4F5]">
                              {canRenderImg(img) ? (
                                <img
                                  src={img}
                                  alt={prod?.name || item.productId}
                                  width={48}
                                  height={48}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  onError={() => markImageBroken(img)}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-[#A1A1AA]">
                                  <ShoppingBag className="h-4 w-4" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-semibold text-charcoal">
                                {prod?.name || item.productId}
                              </p>
                              <p className="text-[11px] text-[#71717A]">
                                {item.size} · {item.color}
                              </p>
                            </div>
                            <div className="text-right tabular-nums">
                              <p className="font-bold text-charcoal">× {item.quantity}</p>
                              {prod?.price ? (
                                <p className="text-[10.5px] text-[#71717A]">
                                  ETB {(prod.price * item.quantity).toLocaleString('en-US')}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-background px-3 py-2.5 text-xs">
                      <div className="space-y-0.5 text-[#52525B]">
                        <p className="font-medium text-charcoal">
                          {ord.fulfillment === 'pickup'
                            ? isEn
                              ? 'Store Pickup'
                              : 'ከሱቅ መውሰድ'
                            : `${ord.deliveryCity || 'Addis Ababa'}${
                                ord.deliverySubcity ? ` · ${ord.deliverySubcity}` : ''
                              }${ord.deliveryAddress ? ` — ${ord.deliveryAddress}` : ''}`}
                        </p>
                        {ord.paymentMethod && (
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <PaymentLogoBadge
                              method={ord.paymentMethod}
                              customLogoUrl={paymentLogos?.[ord.paymentMethod as PaymentMethod]}
                              variant="chip"
                              size="xs"
                              className="h-6 min-w-[44px] max-w-[74px] rounded-[5px] px-1.5 py-0.5"
                              imgClassName="max-h-[16px]"
                            />
                            <span>{formatPaymentMethodLabel(ord.paymentMethod, language)}</span>
                            {ord.paymentStatus && (
                              <span className="text-[#71717A]">
                                · {ord.paymentStatus.replace(/_/g, ' ')}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <span className="text-[14px] font-bold text-charcoal tabular-nums">
                        ETB{' '}
                        {ord.total.toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>

                    {ord.status === 'out-for-delivery' &&
                      ord.deliveryPinRequired &&
                      ord.deliveryPin && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent-strong/30 bg-[#FAF8F5] px-3 py-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold text-accent-strong">
                              {isEn ? 'Delivery Confirmation PIN' : 'የርክክብ ማረጋገጫ ፒን'}
                            </p>
                            <p className="text-[11px] text-[#52525B]">
                              {isEn
                                ? 'Share this 4-digit code with the rider when handing over your package.'
                                : 'ዕቃዎን ሲረከቡ ይህን ባለ 4 አሃዝ ኮድ ለአድራሹ ይስጡ።'}
                            </p>
                          </div>
                          <span className="rounded-lg bg-charcoal px-3 py-1 font-mono text-base font-bold tracking-[0.2em] text-white tabular-nums">
                            {ord.deliveryPin}
                          </span>
                        </div>
                      )}

                    {myReturns
                      .filter((r) => r.orderId === ord.id)
                      .map((ret) => (
                        <div
                          key={ret.id}
                          className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-[11px]"
                        >
                          <span className="font-medium text-charcoal">
                            <strong className="font-mono">{ret.id}</strong> ·{' '}
                            {ret.type === 'exchange'
                              ? isEn
                                ? 'Size Exchange'
                                : 'የመጠን መቀየር'
                              : isEn
                                ? 'Return'
                                : 'መመለስ'}{' '}
                            ({ret.reason})
                            {ret.resolutionNote ? ` — ${ret.resolutionNote}` : ''}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              ret.status === 'completed'
                                ? 'bg-[#ECFDF5] text-success'
                                : ret.status === 'approved'
                                  ? 'bg-[#FEF3C7] text-accent-strong'
                                  : ret.status === 'rejected'
                                    ? 'bg-[#FEF2F2] text-[#B91C1C]'
                                    : 'bg-white text-charcoal border border-[#E5E7EB]'
                            }`}
                          >
                            {ret.status}
                          </span>
                        </div>
                      ))}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {onOpenOrderById && (
                        <button
                          type="button"
                          onClick={() => onOpenOrderById(ord.id)}
                          className={`rounded-lg border border-accent-strong px-3.5 py-1.5 text-[12px] font-semibold text-accent-strong whitespace-nowrap transition-colors duration-150 hover:bg-charcoal hover:text-white ${FOCUS_RING}`}
                        >
                          {isEn ? 'Track Order & Receipt' : 'ደረሰኝ እና ክትትል'}
                        </button>
                      )}
                      {onMessageSupport && (
                        <button
                          type="button"
                          onClick={() => onMessageSupport(ord.id)}
                          className={`rounded-lg border border-[#E5E7EB] px-3.5 py-1.5 text-[12px] font-semibold text-charcoal whitespace-nowrap transition-colors duration-150 hover:border-charcoal ${FOCUS_RING}`}
                        >
                          {isEn ? 'Need Help?' : 'ድጋፍ ጠይቅ'}
                        </button>
                      )}
                      {ord.status === 'completed' && returnOrderId !== ord.id && (
                        <button
                          type="button"
                          onClick={() => openReturnFormForOrder(ord)}
                          className={`inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-1.5 text-[12px] font-semibold text-charcoal whitespace-nowrap transition-colors duration-150 hover:border-accent-strong hover:text-accent-strong ${FOCUS_RING}`}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>{isEn ? 'Return / Exchange' : 'መመለስ / መቀየር'}</span>
                        </button>
                      )}
                      {isCancelable && onCancelOrder && cancellingOrderId !== ord.id && (
                        <button
                          type="button"
                          onClick={() => setCancellingOrderId(ord.id)}
                          className={`ml-auto rounded-lg border border-[#FECACA] px-3 py-1.5 text-[12px] font-semibold text-[#B91C1C] whitespace-nowrap transition-colors duration-150 hover:bg-[#FEF2F2] ${FOCUS_RING}`}
                        >
                          {isEn ? 'Cancel Order' : 'ትዕዛዝ ሰርዝ'}
                        </button>
                      )}
                    </div>

                    <OrderTimelineWidget
                      orderId={ord.id}
                      language={language}
                      authToken={authToken}
                      onMessageSupport={onMessageSupport}
                    />

                    {returnOrderId === ord.id && (
                      <div className="mt-3 space-y-2.5 rounded-xl border border-[#ECE8E2] bg-[#FAF8F5] p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-bold text-charcoal">
                            {isEn ? 'Request Return or Size Exchange' : 'የመመለስ ወይም የመጠን መቀየር ጥያቄ'}
                          </p>
                          <button
                            type="button"
                            onClick={() => setReturnOrderId(null)}
                            className="text-[11px] font-semibold text-[#71717A] hover:text-charcoal"
                          >
                            {isEn ? 'Close' : 'ዝጋ'}
                          </button>
                        </div>

                        {returnFeedback && (
                          <p
                            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                              returnFeedback.type === 'ok'
                                ? 'border-[#BBF7D0] bg-[#ECFDF5] text-success'
                                : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                            }`}
                          >
                            {returnFeedback.text}
                          </p>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setReturnType('exchange')}
                            className={`min-h-[36px] rounded-lg border px-2.5 text-xs font-semibold ${
                              returnType === 'exchange'
                                ? 'border-charcoal bg-charcoal text-white'
                                : 'border-[#E5E7EB] bg-white text-charcoal'
                            }`}
                          >
                            {isEn ? 'Size Exchange' : 'መጠን ቀይር'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setReturnType('return')}
                            className={`min-h-[36px] rounded-lg border px-2.5 text-xs font-semibold ${
                              returnType === 'return'
                                ? 'border-charcoal bg-charcoal text-white'
                                : 'border-[#E5E7EB] bg-white text-charcoal'
                            }`}
                          >
                            {isEn ? 'Return & Refund' : 'መልስ / ገንዘብ ተመላሽ'}
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <select
                            value={returnItemKey}
                            onChange={(e) => {
                              setReturnItemKey(e.target.value);
                              setReturnQty(1);
                            }}
                            className="min-h-[38px] w-full min-w-0 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs text-charcoal sm:col-span-2"
                          >
                            {ord.items.map((it) => (
                              <option
                                key={`${it.productId}::${it.variantId}`}
                                value={`${it.productId}::${it.variantId}`}
                              >
                                {products.find((p) => p.id === it.productId)?.name || it.productId} ({it.size} / {it.color}) × {it.quantity}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min={1}
                            max={
                              ord.items.find(
                                (it) => `${it.productId}::${it.variantId}` === returnItemKey,
                              )?.quantity ?? 1
                            }
                            value={returnQty}
                            onChange={(e) =>
                              setReturnQty(Math.max(1, Number.parseInt(e.target.value, 10) || 1))
                            }
                            aria-label={isEn ? 'Quantity' : 'ብዛት'}
                            className="min-h-[38px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 font-mono text-xs text-charcoal"
                          />
                        </div>

                        {returnType === 'exchange' && (
                          <input
                            type="text"
                            value={returnRequestedSize}
                            onChange={(e) => setReturnRequestedSize(e.target.value)}
                            placeholder={
                              isEn ? 'Desired size (e.g. L, 42, Age 7-8)' : 'የሚፈልጉት መጠን (ለምሳሌ L, 42)'
                            }
                            className="min-h-[38px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs text-charcoal"
                          />
                        )}

                        <select
                          value={returnReason}
                          onChange={(e) => setReturnReason(e.target.value)}
                          className="min-h-[38px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs text-charcoal"
                        >
                          <option value="Wrong size / fit">
                            {isEn ? 'Wrong size / fit' : 'መጠኑ አልተስማማም'}
                          </option>
                          <option value="Wrong item delivered">
                            {isEn ? 'Wrong item delivered' : 'የተሳሳተ ዕቃ ደርሷል'}
                          </option>
                          <option value="Damaged or defect">
                            {isEn ? 'Damaged or defect' : 'ጉዳት ወይም እንከን አለው'}
                          </option>
                          <option value="Changed my mind">
                            {isEn ? 'Changed my mind' : 'ሀሳቤን ቀይሬያለሁ'}
                          </option>
                        </select>

                        <input
                          type="text"
                          value={returnNote}
                          onChange={(e) => setReturnNote(e.target.value)}
                          placeholder={isEn ? 'Extra details (optional)' : 'ተጨማሪ ማብራሪያ (አማራጭ)'}
                          className="min-h-[38px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs text-charcoal"
                        />

                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 text-[11px] font-semibold text-charcoal hover:border-accent-strong">
                            <Camera className="h-3.5 w-3.5 text-accent-strong" />
                            <span>
                              {returnProof
                                ? isEn
                                  ? 'Change Photo'
                                  : 'ፎቶ ቀይር'
                                : isEn
                                  ? 'Add Photo Proof (Optional)'
                                  : 'ፎቶ አያይዝ (አማራጭ)'}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={(e) => void handleReturnProofSelected(e)}
                              className="sr-only"
                            />
                          </label>
                          {returnProof && (
                            <img
                              src={returnProof}
                              alt="Proof preview"
                              className="h-9 w-9 rounded-md border border-[#E5E7EB] object-cover"
                            />
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            disabled={returnBusy}
                            onClick={() => void handleSubmitReturn(ord)}
                            className="min-h-[38px] rounded-lg bg-charcoal px-4 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-55"
                          >
                            {returnBusy
                              ? isEn
                                ? 'Submitting…'
                                : 'በመላክ ላይ…'
                              : isEn
                                ? 'Submit Request'
                                : 'ጥያቄ ላክ'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setReturnOrderId(null)}
                            className="min-h-[38px] rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-charcoal"
                          >
                            {isEn ? 'Cancel' : 'ተው'}
                          </button>
                        </div>
                      </div>
                    )}

                    {cancellingOrderId === ord.id && (
                      <div className="mt-3 space-y-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs">
                        <p className="font-semibold text-[#B91C1C]">
                          {isEn ? 'Confirm order cancellation' : 'ትዕዛዝ መሰረዝን ያረጋግጡ'}
                        </p>
                        <input
                          type="text"
                          value={cancelReason}
                          onChange={(e) => setCancelReason(e.target.value)}
                          placeholder={isEn ? 'Reason (optional)' : 'ምክንያት (አማራጭ)'}
                          className="w-full rounded-md border border-[#FECACA] bg-white px-3 py-1.5 text-xs text-charcoal focus:border-[#B91C1C] focus:outline-none"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={isCancelling}
                            onClick={() => void handleExecuteCancel(ord.id)}
                            className="rounded-md bg-[#B91C1C] px-3.5 py-1.5 font-semibold text-white transition-opacity disabled:opacity-55"
                          >
                            {isCancelling
                              ? isEn
                                ? 'Cancelling…'
                                : 'በመሰረዝ ላይ…'
                              : isEn
                                ? 'Yes, Cancel'
                                : 'አዎ፣ ሰርዝ'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setCancellingOrderId(null)}
                            className="rounded-md border border-[#E5E7EB] bg-white px-3.5 py-1.5 font-semibold text-charcoal"
                          >
                            {isEn ? 'Keep Order' : 'ተው'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* SUB-VIEW: SAVED ADDRESSES */}
        {section === 'addresses' && (
          <div className="mx-auto max-w-2xl space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-[#52525B] tabular-nums">
                {sortedAddresses.length} {isEn ? 'saved address(es)' : 'የተቀመጡ አድራሻዎች'}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (showAddressForm) {
                    setShowAddressForm(false);
                    setEditingAddressId(null);
                  } else {
                    openNewAddress();
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg bg-charcoal px-4 py-2 text-[12.5px] font-semibold text-white whitespace-nowrap transition-colors duration-150 hover:bg-accent-strong ${FOCUS_RING}`}
              >
                {showAddressForm ? (
                  <X className="h-4 w-4" />
                ) : (
                  <Plus className="h-4 w-4 text-white" strokeWidth={2.4} />
                )}
                <span>
                  {showAddressForm
                    ? isEn
                      ? 'Close Form'
                      : 'ዝጋ'
                    : isEn
                      ? 'Add New Address'
                      : 'አዲስ አድራሻ ጨምር'}
                </span>
              </button>
            </div>

            {addrFeedback && (
              <div
                className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
                  addrFeedback.type === 'ok'
                    ? 'border-[#BBF7D0] bg-[#ECFDF5] text-success'
                    : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                }`}
              >
                {addrFeedback.text}
              </div>
            )}

            {showAddressForm && (
              <form
                onSubmit={handleAddressFormSubmit}
                className="space-y-3 rounded-xl border border-accent-border bg-white p-4 sm:p-5"
              >
                <h4 className="text-[15px] font-bold text-charcoal">
                  {editingAddressId
                    ? isEn
                      ? 'Edit Delivery Address'
                      : 'አድራሻ አርትዕ'
                    : isEn
                      ? 'New Delivery Address'
                      : 'አዲስ የማድረስ አድራሻ'}
                </h4>

                <div className="inline-flex items-center gap-1 rounded-lg bg-[#F4F4F5] p-1">
                  {(['Home', 'Office', 'Other'] as const).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAddrLabel(preset)}
                      className={`rounded-md px-3.5 py-1 text-xs font-semibold transition-colors duration-150 ${
                        addrLabel === preset
                          ? 'bg-charcoal text-white'
                          : 'text-[#52525B] hover:text-charcoal'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11.5px] font-semibold text-[#52525B]">
                      {isEn ? 'Address Label *' : 'ስያሜ *'}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={50}
                      value={addrLabel}
                      onChange={(e) => setAddrLabel(e.target.value)}
                      placeholder="Home, Office…"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11.5px] font-semibold text-[#52525B]">
                      {isEn ? 'City *' : 'ከተማ *'}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={addrCity}
                      onChange={(e) => setAddrCity(e.target.value)}
                      placeholder="Addis Ababa, Hawassa, Mekelle…"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11.5px] font-semibold text-[#52525B]">
                      {isEn ? 'Recipient Name (optional)' : 'የተቀባይ ስም (አማራጭ)'}
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={addrRecipientName}
                      onChange={(e) => setAddrRecipientName(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11.5px] font-semibold text-[#52525B]">
                      {isEn ? 'Recipient Phone (optional)' : 'የተቀባይ ስልክ (አማራጭ)'}
                    </label>
                    <input
                      type="tel"
                      maxLength={32}
                      value={addrRecipientPhone}
                      onChange={(e) => setAddrRecipientPhone(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11.5px] font-semibold text-[#52525B]">
                      {isEn ? 'Subcity / Area (optional)' : 'ክፍለ ከተማ (አማራጭ)'}
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={addrSubcity}
                      onChange={(e) => setAddrSubcity(e.target.value)}
                      placeholder="Bole Subcity"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11.5px] font-semibold text-[#52525B]">
                      {isEn ? 'Nearby Landmark (optional)' : 'መለያ ምልክት (አማራጭ)'}
                    </label>
                    <input
                      type="text"
                      maxLength={180}
                      value={addrLandmark}
                      onChange={(e) => setAddrLandmark(e.target.value)}
                      placeholder="Near Friendship Bldg."
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11.5px] font-semibold text-[#52525B]">
                    {isEn ? 'Street / Building / Neighborhood *' : 'ዝርዝር አድራሻ *'}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={220}
                    value={addrLine}
                    onChange={(e) => setAddrLine(e.target.value)}
                    placeholder="Bole Subcity, near Friendship Bldg."
                    className={INPUT_CLASS}
                  />
                </div>

                {/* Optional GPS Coordinates */}
                <div className="rounded-lg bg-background p-3">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setAddrShowCoords((v) => !v)}
                      className="text-[12px] font-semibold text-accent-strong hover:underline"
                    >
                      {addrShowCoords
                        ? isEn
                          ? '− Hide optional GPS coordinates'
                          : '− የGPS ኮኦርዲኔት ደብቅ'
                        : isEn
                          ? '+ Add optional GPS coordinates'
                          : '+ የGPS ኮኦርዲኔት ጨምር (አማራጭ)'}
                    </button>
                    {(addrLat || addrLng) && (
                      <button
                        type="button"
                        onClick={() => {
                          setAddrLat('');
                          setAddrLng('');
                        }}
                        className="text-[11px] font-medium text-[#71717A] hover:text-[#DC2626]"
                      >
                        {isEn ? 'Clear GPS' : 'አጽዳ'}
                      </button>
                    )}
                  </div>
                  {addrShowCoords && (
                    <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={addrLat}
                        onChange={(e) => setAddrLat(e.target.value)}
                        placeholder="Latitude (e.g. 9.0054)"
                        className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-charcoal focus:border-charcoal focus:outline-none"
                      />
                      <input
                        type="text"
                        inputMode="decimal"
                        value={addrLng}
                        onChange={(e) => setAddrLng(e.target.value)}
                        placeholder="Longitude (e.g. 38.7636)"
                        className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-charcoal focus:border-charcoal focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-[12.5px] font-medium text-charcoal">
                  <input
                    type="checkbox"
                    checked={addrIsDefault}
                    onChange={(e) => setAddrIsDefault(e.target.checked)}
                    className="h-4 w-4 accent-accent-strong"
                  />
                  <span>{isEn ? 'Set as default delivery address' : 'ዋና የማድረስ አድራሻ አድርግ'}</span>
                </label>

                <div className="flex gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={addrBusy}
                    className={`flex-1 rounded-lg bg-charcoal py-2.5 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-accent-strong disabled:opacity-55 ${FOCUS_RING}`}
                  >
                    {addrBusy
                      ? isEn
                        ? 'Saving…'
                        : 'በማስቀመጥ ላይ…'
                      : isEn
                        ? 'Save Address'
                        : 'አድራሻ አስቀምጥ'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddressForm(false);
                      setEditingAddressId(null);
                    }}
                    className={`rounded-lg border border-[#E5E7EB] px-4 py-2.5 text-[13px] font-semibold text-charcoal transition-colors duration-150 hover:border-charcoal ${FOCUS_RING}`}
                  >
                    {isEn ? 'Cancel' : 'ሰርዝ'}
                  </button>
                </div>
              </form>
            )}

            {sortedAddresses.length === 0 && !showAddressForm ? (
              <div className="rounded-xl border border-[#E5E7EB] bg-white p-8 text-center">
                <MapPin className="mx-auto h-9 w-9 text-[#A1A1AA]" strokeWidth={1.6} />
                <h4 className="mt-3 text-[15px] font-bold text-charcoal">
                  {isEn ? 'No saved addresses' : 'ምንም የተቀመጠ አድራሻ የለም'}
                </h4>
                <p className="mt-1 text-[12.5px] text-[#71717A]">
                  {isEn
                    ? 'Save up to 15 delivery addresses. Coordinates are optional.'
                    : 'እስከ 15 የማድረስ አድራሻዎችን ያስቀምጡ።'}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {sortedAddresses.map((addr) => (
                  <div
                    key={addr.id}
                    className={`rounded-xl border bg-white p-4 ${
                      addr.isDefault ? 'border-charcoal' : 'border-[#E5E7EB]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {addr.isDefault && (
                            <span className="rounded-[4px] bg-charcoal px-2 py-0.5 text-[10px] font-bold tracking-wide text-white">
                              {isEn ? 'Default' : 'ዋና'}
                            </span>
                          )}
                          <span className="text-[14px] font-bold text-charcoal">
                            {formatAddressHeadline(addr)}
                          </span>
                          <span className="text-[11.5px] text-[#71717A]">· {addr.label}</span>
                        </div>
                        {(addr.recipientName || addr.recipientPhone) && (
                          <p className="mt-1 text-[12px] font-medium text-[#52525B] tabular-nums">
                            {[addr.recipientName, addr.recipientPhone].filter(Boolean).join(' · ')}
                          </p>
                        )}
                        <p className="mt-1 text-[13px] text-charcoal">
                          {addr.address}
                          {addr.landmark ? `, ${addr.landmark}` : ''}
                        </p>
                        <p className="mt-1 text-[12px] text-[#71717A] tabular-nums">
                          {addr.city}
                          {addr.coords
                            ? ` · GPS ${addr.coords.lat.toFixed(4)}, ${addr.coords.lng.toFixed(4)}`
                            : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => openEditAddress(addr)}
                          aria-label={`Edit ${addr.label}`}
                          className={`flex h-9 w-9 items-center justify-center rounded-lg text-[#52525B] transition-colors hover:bg-accent-soft hover:text-accent-strong-hover ${FOCUS_RING}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingAddressId === addr.id}
                          onClick={() => void handleDeleteAddressClick(addr.id)}
                          aria-label={`Delete ${addr.label}`}
                          className={`flex h-9 w-9 items-center justify-center rounded-lg text-[#52525B] transition-colors hover:bg-[#FEF2F2] hover:text-[#DC2626] disabled:opacity-45 ${FOCUS_RING}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {onUseAddressInCheckout && (
                        <button
                          type="button"
                          onClick={() => onUseAddressInCheckout(addr)}
                          className={`rounded-lg bg-charcoal px-3.5 py-1.5 text-[12px] font-semibold text-white whitespace-nowrap transition-colors duration-150 hover:bg-accent-strong ${FOCUS_RING}`}
                        >
                          {isEn ? 'Use for Delivery' : 'ለማድረስ ተጠቀም'}
                        </button>
                      )}
                      {!addr.isDefault && onSetDefaultAddress && (
                        <button
                          type="button"
                          disabled={settingDefaultId === addr.id}
                          onClick={() => void handleSetDefaultClick(addr.id)}
                          className={`rounded-lg border border-[#E5E7EB] px-3.5 py-1.5 text-[12px] font-semibold text-charcoal whitespace-nowrap transition-colors duration-150 hover:border-charcoal disabled:opacity-55 ${FOCUS_RING}`}
                        >
                          {settingDefaultId === addr.id
                            ? isEn
                              ? 'Updating…'
                              : 'በማዘመን ላይ…'
                            : isEn
                              ? 'Set Default'
                              : 'ዋና አድርግ'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SUB-VIEW: FULL WISHLIST GRID */}
        {section === 'wishlist' && (
          <div className="mx-auto max-w-4xl space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 py-3">
              <span className="text-[13.5px] font-bold text-charcoal tabular-nums">
                {wishlistProducts.length}{' '}
                {isEn
                  ? `Saved Item${wishlistProducts.length === 1 ? '' : 's'}`
                  : 'የተቀመጡ ምርቶች'}
              </span>
              {wishlistProducts.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={sharingWishlist}
                    onClick={handleShareWishlist}
                    className={`inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-1.5 text-[12px] font-semibold text-charcoal whitespace-nowrap transition-colors duration-150 hover:border-charcoal disabled:opacity-50 ${FOCUS_RING}`}
                  >
                    <Share2 className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>
                      {sharingWishlist
                        ? isEn
                          ? 'Sharing…'
                          : 'በማጋራት ላይ…'
                        : isEn
                          ? 'Share Link'
                          : 'ዝርዝር አጋራ'}
                    </span>
                  </button>
                  {onAddAllWishlistToBag && (
                    <button
                      type="button"
                      onClick={handleAddAllToBag}
                      className={`inline-flex items-center gap-1.5 rounded-lg border border-accent-strong bg-white px-4 py-1.5 text-[12.5px] font-semibold text-accent-strong whitespace-nowrap transition-colors duration-150 hover:bg-charcoal hover:text-white ${FOCUS_RING}`}
                    >
                      <ShoppingBag className="h-4 w-4" strokeWidth={2} />
                      <span>{isEn ? 'Add All to Bag' : 'ሁሉንም ወደ ቦርሳ ጨምር'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {wishlistNotice && (
              <div className="rounded-lg border border-accent-border bg-accent-soft px-4 py-2 text-center text-xs font-semibold text-accent-strong">
                {wishlistNotice}
              </div>
            )}

            {wishlistProducts.length === 0 ? (
              <div className="rounded-xl border border-[#E5E7EB] bg-white p-8 text-center">
                <Heart className="mx-auto h-9 w-9 text-[#A1A1AA]" strokeWidth={1.6} />
                <h4 className="mt-3 text-[15px] font-bold text-charcoal">
                  {isEn ? 'Your wishlist is empty' : 'የተቀመጠ ምርት የለም'}
                </h4>
                <p className="mt-1 text-[12.5px] text-[#71717A]">
                  {isEn
                    ? 'Tap the heart on any item to save it across Web and Expo.'
                    : 'በማንኛውም ምርት ላይ ልብን በመንካት እዚህ ያስቀምጡ።'}
                </p>
                <button
                  type="button"
                  onClick={() => (onNavigateHome ? onNavigateHome() : onClose())}
                  className={`mt-4 rounded-lg bg-charcoal px-5 py-2.5 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-accent-strong ${FOCUS_RING}`}
                >
                  {isEn ? 'Explore Collection' : 'ምርቶችን ይመልከቱ'}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {wishlistProducts.map((prod) => {
                  const thumb = getProductThumbnail(prod, 0);
                  return (
                    <div
                      key={prod.id}
                      className="flex flex-col overflow-hidden rounded-xl border border-[#E5E7EB] bg-white p-2.5"
                    >
                      <div className="group relative aspect-[3/4] overflow-hidden rounded-lg bg-[#F4F4F5]">
                        <button
                          type="button"
                          onClick={() => onOpenProductById?.(prod.id)}
                          className={`h-full w-full ${FOCUS_RING}`}
                          aria-label={prod.name}
                        >
                          {canRenderImg(thumb) ? (
                            <img
                              src={thumb}
                              alt={prod.name}
                              width={240}
                              height={320}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              onError={() => markImageBroken(thumb)}
                              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[#A1A1AA]">
                              <ShoppingBag className="h-6 w-6" strokeWidth={1.6} />
                            </div>
                          )}
                        </button>
                        {onToggleFavorite && (
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(prod.id)}
                            aria-label={`Remove ${prod.name}`}
                            className={`absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-accent-strong shadow-xs ring-1 ring-black/5 transition-transform duration-150 hover:scale-105 ${FOCUS_RING}`}
                          >
                            <Heart className="h-3.5 w-3.5 fill-accent-strong" />
                          </button>
                        )}
                      </div>
                      <p className="mt-2 truncate text-[12.5px] font-semibold text-charcoal">
                        {isEn ? prod.name : prod.nameAm || prod.name}
                      </p>
                      <p className="text-[12.5px] font-bold text-accent-strong tabular-nums">
                        ETB {prod.price.toLocaleString('en-US')}
                      </p>
                      <div className="mt-2 flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenProductById?.(prod.id)}
                          className={`flex-1 rounded-md border border-[#E5E7EB] py-1.5 text-[11px] font-semibold text-charcoal transition-colors hover:border-charcoal ${FOCUS_RING}`}
                        >
                          {isEn ? 'View' : 'ይዩ'}
                        </button>
                        {onAddSingleToBag && (
                          <button
                            type="button"
                            onClick={() => {
                              const ok = onAddSingleToBag(prod);
                              showWishlistNotice(
                                ok
                                  ? isEn
                                    ? `Added ${prod.name} to bag.`
                                    : `${prod.name} ወደ ቦርሳ ገብቷል።`
                                  : isEn
                                    ? `${prod.name} is out of stock.`
                                    : `${prod.name} ከክምችት አልቋል።`,
                                2500,
                              );
                            }}
                            className={`flex-1 rounded-md bg-charcoal py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-accent-strong ${FOCUS_RING}`}
                          >
                            {isEn ? 'Add' : 'ጨምር'}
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

        {/* SUB-VIEW: BELIKA REWARDS & LOYALTY */}
        {section === 'rewards' && (
          <div className="mx-auto max-w-2xl">
            <CustomerLoyaltyPanel language={language} authToken={authToken} />
          </div>
        )}

        {/* SUB-VIEW: NOTIFICATIONS */}
        {section === 'notifications' && (
          <div className="mx-auto max-w-2xl space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-4 py-3">
              <span className="text-[13.5px] font-bold text-charcoal tabular-nums">
                {isEn ? 'Inbox & Alerts' : 'ማሳወቂያዎች'}
                {unreadNotificationCount > 0 ? ` (${unreadNotificationCount})` : ''}
              </span>
              {unreadNotificationCount > 0 && onMarkNotificationsRead && (
                <button
                  type="button"
                  onClick={() => onMarkNotificationsRead()}
                  className={`text-[12px] font-semibold text-accent-strong hover:underline ${FOCUS_RING}`}
                >
                  {isEn ? 'Mark all read' : 'ሁሉንም አንብብ'}
                </button>
              )}
            </div>

            {notifications.length === 0 ? (
              <div className="rounded-xl border border-[#E5E7EB] bg-white p-8 text-center">
                <Bell className="mx-auto h-9 w-9 text-[#A1A1AA]" strokeWidth={1.6} />
                <p className="mt-3 text-[13px] font-medium text-[#52525B]">
                  {isEn
                    ? 'No notifications yet. Order updates, support replies, and restock alerts appear here.'
                    : 'ምንም ማሳወቂያ የለም። የትዕዛዝ እና የድጋፍ መልሶች እዚህ ይታያሉ።'}
                </p>
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    if (!n.isRead) onMarkNotificationsRead?.(n.id);
                    if (n.orderId) onOpenOrderById?.(n.orderId);
                    else if (n.productId) onOpenProductById?.(n.productId);
                  }}
                  className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors duration-150 ${
                    n.isRead
                      ? 'border-[#E5E7EB] bg-white hover:bg-background'
                      : 'border-accent-border bg-accent-soft hover:bg-accent-border/70'
                  } ${FOCUS_RING}`}
                >
                  {canRenderImg(n.itemSummary?.thumbnail) ? (
                    <img
                      src={n.itemSummary?.thumbnail}
                      alt={n.itemSummary?.productName || 'Order item'}
                      width={48}
                      height={48}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => markImageBroken(n.itemSummary?.thumbnail)}
                      className="h-12 w-12 shrink-0 rounded-lg object-cover"
                    />
                  ) : (
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                        n.isRead
                          ? 'bg-[#F4F4F5] text-[#52525B]'
                          : 'bg-accent-border text-accent-strong'
                      }`}
                    >
                      <Bell className="h-4.5 w-4.5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold text-charcoal">
                      {isEn ? n.title : n.titleAm || n.title}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#52525B]">
                      {isEn ? n.body : n.bodyAm || n.body}
                    </p>
                    <p className="mt-1 text-[10.5px] text-[#71717A] tabular-nums">
                      {formatDateTime(n.createdAt)}
                    </p>
                  </div>
                  {(n.orderId || n.productId) && (
                    <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-accent-strong" />
                  )}
                </button>
              ))
            )}
          </div>
        )}

        {/* SUB-VIEW: ACCOUNT SECURITY */}
        {section === 'security' && (
          <div className="mx-auto max-w-xl space-y-3.5">
            <div className="rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#DCFCE7] text-success">
                  <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
                </span>
                <div className="space-y-1 text-xs">
                  <p className="text-[14px] font-bold text-charcoal">
                    {currentUser.emailVerified
                      ? isEn
                        ? 'Your account is secure'
                        : 'መለያዎ ደህንነቱ የተጠበቀ ነው'
                      : isEn
                        ? 'Session & Account Status'
                        : 'የመለያ ሁኔታ'}
                  </p>
                  <p className="font-medium text-success tabular-nums">{securitySubtitle}</p>
                  <p className="text-success/90">
                    {isEn ? 'Email verification: ' : 'የኢሜይል ማረጋገጫ: '}
                    <strong>
                      {currentUser.emailVerified
                        ? isEn
                          ? 'Verified'
                          : 'ተረጋግጧል'
                        : currentUser.email
                          ? isEn
                            ? 'Not yet verified'
                            : 'አልተረጋገጠም'
                          : isEn
                            ? 'No email added'
                            : 'ኢሜይል አልተጨመረም'}
                    </strong>
                  </p>
                  {currentUser.createdAt && (
                    <p className="text-success/85 tabular-nums">
                      {isEn ? 'Account created: ' : 'መለያ የተፈጠረበት: '}
                      {formatShortDate(currentUser.createdAt)}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Telegram 2-Way Bot Linking Card */}
            <div className="space-y-3 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TelegramIcon className="h-4.5 w-4.5 text-[#0088cc]" />
                  <h4 className="text-[15px] font-bold text-charcoal">
                    {isEn ? 'Telegram @Belikastore_bot (Free)' : 'ቴሌግራም @Belikastore_bot (ነፃ)'}
                  </h4>
                </div>
                {currentUser.telegramChatId ? (
                  <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-bold text-success border border-[#BBF7D0]">
                    {currentUser.telegramUsername ? `@${currentUser.telegramUsername}` : (isEn ? 'Connected' : 'ተገናኝቷል')}
                  </span>
                ) : (
                  <span className="rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#0369A1]">
                    {isEn ? 'Not Connected' : 'አልተገናኘም'}
                  </span>
                )}
              </div>

              <p className="text-xs leading-relaxed text-[#334155]">
                {currentUser.telegramChatId
                  ? isEn
                    ? 'Your Telegram is linked! You receive real-time 2-way customer support, order updates, and free password resets in @Belikastore_bot.'
                    : 'ቴሌግራምዎ ተገናኝቷል! ቀጥታ የደንበኛ ድጋፍ፣ የትዕዛዝ መረጃ እና ነፃ የይለፍ ቃል መቀየሪያ በ@Belikastore_bot ያገኛሉ።'
                  : isEn
                    ? 'Connect @Belikastore_bot for free 2-way customer support in Telegram, order tracking, and instant free password resets without paid SMS.'
                    : 'ያለ ክፍያ በቴሌግራም ቀጥታ የደንበኛ ድጋፍ፣ የትዕዛዝ መረጃ እና ነፃ የይለፍ ቃል መቀየሪያ ለማግኘት @Belikastore_bot ያገናኙ።'}
              </p>

              {tgFeedback && (
                <div
                  className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                    tgFeedback.type === 'ok'
                      ? 'border-[#BBF7D0] bg-[#ECFDF5] text-success'
                      : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                  }`}
                >
                  {tgFeedback.text}
                </div>
              )}

              {!currentUser.telegramChatId && (
                <div>
                  {!tgChallenge ? (
                    <button
                      type="button"
                      disabled={tgLinkBusy}
                      onClick={() => void handleStartTgLink()}
                      className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-[#0088cc] px-4 text-xs font-bold text-white transition hover:bg-[#0369A1] disabled:opacity-50"
                    >
                      <TelegramIcon className="h-4 w-4 text-white" />
                      <span>
                        {tgLinkBusy
                          ? (isEn ? 'Connecting…' : 'በማገናኘት ላይ…')
                          : (isEn ? 'Connect Telegram Bot (Free)' : 'ቴሌግራም ቦት አገናኝ (ነፃ)')}
                      </span>
                    </button>
                  ) : (
                    <form onSubmit={handleVerifyTgLink} className="space-y-3 pt-1">
                      <div className="space-y-2 rounded-lg border border-[#BAE6FD] bg-white p-3 text-xs text-charcoal">
                        <p className="font-semibold text-[#0369A1]">
                          {isEn ? 'Step 1: Open @Belikastore_bot and press Start' : 'ደረጃ 1፡ @Belikastore_bot ከፍተው Start ይበሉ'}
                        </p>
                        <a
                          href={tgChallenge.botUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg bg-[#0088cc] px-3 text-xs font-bold text-white transition hover:bg-[#0369A1]"
                        >
                          <TelegramIcon className="h-4 w-4 text-white" />
                          <span>
                            {isEn
                              ? `Open @${tgChallenge.botUsername} in Telegram`
                              : `@${tgChallenge.botUsername} በቴሌግራም ክፈት`}
                          </span>
                        </a>
                        <div className="flex items-center gap-1.5 text-[11px] text-[#52525B]">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              tgChallenge.botStarted ? 'bg-success' : 'animate-pulse bg-[#0088cc]'
                            }`}
                          />
                          <span>
                            {tgChallenge.botStarted
                              ? isEn
                                ? `Bot connected${tgChallenge.telegramUsername ? ` (@${tgChallenge.telegramUsername})` : ''} — enter your 6-digit code below.`
                                : `ተገናኝቷል — የ6 አሃዝ ኮድ ያስገቡ።`
                              : isEn
                                ? 'Waiting for Start in Telegram…'
                                : 'በቴሌግራም Start እስኪነኩ በመጠበቅ ላይ…'}
                          </span>
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={tgOtpCode}
                          onChange={(e) => setTgOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="123456"
                          maxLength={6}
                          className="min-h-[42px] flex-1 rounded-xl border border-[#E5E7EB] bg-white px-3 text-center font-mono text-base font-bold tracking-widest text-charcoal focus:border-charcoal focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={tgLinkBusy}
                          className="min-h-[42px] rounded-xl bg-charcoal px-4 text-xs font-bold text-white hover:bg-accent-strong disabled:opacity-50"
                        >
                          {tgLinkBusy ? (isEn ? 'Verifying…' : 'በማረጋገጥ ላይ…') : (isEn ? 'Verify' : 'አረጋግጥ')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTgChallenge(null);
                            setTgOtpCode('');
                          }}
                          className="min-h-[42px] rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#52525B]"
                        >
                          {isEn ? 'Cancel' : 'ተው'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>

            <form
              autoComplete="on"
              onSubmit={handlePasswordChange}
              className="space-y-3 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-5"
            >
              <div className="flex items-center gap-2">
                <Lock className="h-4.5 w-4.5 text-accent-strong" />
                <h4 className="text-[15px] font-bold text-charcoal">
                  {isEn ? 'Change Password' : 'የይለፍ ቃል ቀይር'}
                </h4>
              </div>
              {pwFeedback && (
                <div
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                    pwFeedback.type === 'ok'
                      ? 'border-[#BBF7D0] bg-[#ECFDF5] text-success'
                      : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                  }`}
                >
                  {pwFeedback.type === 'ok' ? (
                    <Check className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  )}
                  <span>{pwFeedback.text}</span>
                </div>
              )}
              <input
                type="text"
                name="username"
                autoComplete="username"
                value={currentUser.username || currentUser.identifier || ''}
                readOnly
                tabIndex={-1}
                aria-hidden="true"
                className="sr-only"
              />
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-[#52525B]">
                  {isEn ? 'Current Password' : 'የአሁኑ የይለፍ ቃል'}
                </label>
                <input
                  type="password"
                  name="current-password"
                  autoComplete="current-password"
                  value={currPw}
                  onChange={(e) => setCurrPw(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-[#52525B]">
                  {currentUser.role !== 'merchant'
                    ? isEn
                      ? 'New Password (10+ characters)'
                      : 'አዲስ የይለፍ ቃል (10+ ፊደላት)'
                    : isEn
                      ? 'New Password / PIN (6+ characters)'
                      : 'አዲስ የይለፍ ቃል (6+ ፊደላት)'}
                </label>
                <input
                  type="password"
                  name="new-password"
                  autoComplete="new-password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-[#52525B]">
                  {isEn ? 'Confirm New Password' : 'አዲሱን የይለፍ ቃል ያረጋግጡ'}
                </label>
                <input
                  type="password"
                  name="confirm-password"
                  autoComplete="new-password"
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <button
                type="submit"
                disabled={pwBusy}
                className={`w-full rounded-lg bg-charcoal py-2.5 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-accent-strong disabled:opacity-55 ${FOCUS_RING}`}
              >
                {pwBusy
                  ? isEn
                    ? 'Updating…'
                    : 'በማዘመን ላይ…'
                  : isEn
                    ? 'Update Password'
                    : 'የይለፍ ቃል አዘምን'}
              </button>
            </form>

            {/* Synced Language & Alert Preferences */}
            {onUpdateProfile && (
              <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-5">
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-accent-strong" />
                  <h4 className="text-[15px] font-bold text-charcoal">
                    {isEn ? 'Language & Alert Preferences' : 'የቋንቋ እና የማሳወቂያ ምርጫዎች'}
                  </h4>
                </div>
                {prefFeedback && (
                  <p
                    className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                      prefFeedback.type === 'ok'
                        ? 'border-[#BBF7D0] bg-[#ECFDF5] text-success'
                        : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                    }`}
                  >
                    {prefFeedback.text}
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPrefLang('en')}
                    className={`min-h-[38px] rounded-lg border text-xs font-semibold ${
                      prefLang === 'en'
                        ? 'border-charcoal bg-charcoal text-white'
                        : 'border-[#E5E7EB] bg-[#FAF8F5] text-charcoal'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrefLang('am')}
                    className={`min-h-[38px] rounded-lg border text-xs font-semibold ${
                      prefLang === 'am'
                        ? 'border-charcoal bg-charcoal text-white'
                        : 'border-[#E5E7EB] bg-[#FAF8F5] text-charcoal'
                    }`}
                  >
                    አማርኛ (Amharic)
                  </button>
                </div>
                <div className="space-y-2 text-xs text-charcoal">
                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg bg-[#FAF8F5] px-3 py-2.5">
                    <span>{isEn ? 'Order & delivery updates' : 'የትዕዛዝ እና የማድረስ መረጃዎች'}</span>
                    <input
                      type="checkbox"
                      checked={prefOrderAlerts}
                      onChange={(e) => setPrefOrderAlerts(e.target.checked)}
                      className="h-4 w-4 accent-[#D9741F]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg bg-[#FAF8F5] px-3 py-2.5">
                    <span>{isEn ? 'Back-in-stock waitlist alerts' : 'ዕቃ ሲገባ ማሳወቂያ'}</span>
                    <input
                      type="checkbox"
                      checked={prefRestockAlerts}
                      onChange={(e) => setPrefRestockAlerts(e.target.checked)}
                      className="h-4 w-4 accent-[#D9741F]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg bg-[#FAF8F5] px-3 py-2.5">
                    <span>{isEn ? 'Promo codes & seasonal drops' : 'የቅናሽ ኮዶች እና አዲስ ዕቃዎች'}</span>
                    <input
                      type="checkbox"
                      checked={prefPromoAlerts}
                      onChange={(e) => setPrefPromoAlerts(e.target.checked)}
                      className="h-4 w-4 accent-[#D9741F]"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  disabled={prefBusy}
                  onClick={() => void handleSavePreferences()}
                  className={`min-h-[42px] w-full rounded-lg bg-charcoal py-2 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-accent-strong disabled:opacity-55 ${FOCUS_RING}`}
                >
                  {prefBusy
                    ? isEn
                      ? 'Saving…'
                      : 'በማስቀመጥ ላይ…'
                    : isEn
                      ? 'Save Preferences'
                      : 'ምርጫዎችን አስቀምጥ'}
                </button>
              </div>
            )}

            {/* Active Sessions & Remote Sign-Out */}
            <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-accent-strong" />
                  <h4 className="text-[15px] font-bold text-charcoal">
                    {isEn ? 'Active Sessions' : 'ንቁ መሳሪያዎች'}
                  </h4>
                </div>
                {activeSessions.some((s) => !s.isCurrent) && (
                  <button
                    type="button"
                    disabled={sessionBusyId === '__others__'}
                    onClick={() => void handleRevokeOtherSessions()}
                    className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] disabled:opacity-50"
                  >
                    {isEn ? 'Sign Out Other Devices' : 'ሌሎችን አውጣ'}
                  </button>
                )}
              </div>

              {sessionFeedback && (
                <p
                  className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                    sessionFeedback.type === 'ok'
                      ? 'border-[#BBF7D0] bg-[#ECFDF5] text-success'
                      : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                  }`}
                >
                  {sessionFeedback.text}
                </p>
              )}

              {sessionsLoading && activeSessions.length === 0 ? (
                <p className="py-3 text-center text-xs text-[#71717A]">
                  {isEn ? 'Loading signed-in devices…' : 'መሳሪያዎች በመጫን ላይ…'}
                </p>
              ) : activeSessions.length === 0 ? (
                <p className="py-3 text-center text-xs text-[#71717A]">
                  {isEn ? 'Only this current session is active.' : 'ይህ መሳሪያ ብቻ ንቁ ነው።'}
                </p>
              ) : (
                <div className="divide-y divide-[#ECE8E2] rounded-lg border border-[#ECE8E2]">
                  {activeSessions.map((sess) => (
                    <div
                      key={sess.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-charcoal">{sess.deviceLabel}</span>
                          {sess.isCurrent && (
                            <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-success">
                              {isEn ? 'This device' : 'ይህ መሳሪያ'}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#71717A]">
                          {isEn ? 'Last active' : 'መጨረሻ የታየበት'} {formatShortDate(sess.lastSeenAt || sess.createdAt)}
                        </p>
                      </div>
                      {!sess.isCurrent && (
                        <button
                          type="button"
                          disabled={sessionBusyId === sess.id}
                          onClick={() => void handleRevokeSession(sess.id)}
                          className="min-h-[32px] rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[11px] font-semibold text-[#B91C1C] hover:border-[#FECACA] hover:bg-[#FEF2F2] disabled:opacity-50"
                        >
                          {isEn ? 'Sign Out' : 'አውጣ'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onSignOut}
              className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#FECACA] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#B91C1C] transition-colors duration-150 hover:bg-[#FEF2F2] ${FOCUS_RING}`}
            >
              <LogOut className="h-4 w-4" />
              <span>{isEn ? 'Sign Out of This Device' : 'ከመለያ ውጣ'}</span>
            </button>
          </div>
        )}

        {/* SUB-VIEW: EDIT PROFILE */}
        {section === 'profile' && (
          <div className="mx-auto max-w-xl space-y-3.5">
            <div className="flex items-center gap-4 rounded-xl border border-accent-border bg-accent-soft p-4">
              <div className="relative h-20 w-20 shrink-0">
                {canRenderImg(currentUser.avatarUrl) ? (
                  <img
                    src={currentUser.avatarUrl}
                    alt={currentUser.name}
                    width={64}
                    height={64}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => markImageBroken(currentUser.avatarUrl)}
                    className="h-full w-full rounded-full object-cover ring-2 ring-white"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center rounded-full bg-charcoal font-display text-2xl font-bold text-white ring-2 ring-white">
                    {getInitials(currentUser.name)}
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-[14px] font-bold text-charcoal">
                  {isEn ? 'Profile Photo' : 'የመገለጫ ፎቶ'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={avatarBusy || !onUpdateProfile}
                    onClick={() => avatarInputRef.current?.click()}
                    className={`inline-flex items-center gap-1.5 rounded-lg bg-charcoal px-3 py-1.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-accent-strong disabled:opacity-55 ${FOCUS_RING}`}
                  >
                    <Camera className="h-3.5 w-3.5 text-white" />
                    <span>
                      {avatarBusy
                        ? isEn
                          ? 'Uploading…'
                          : 'በመጫን ላይ…'
                        : isEn
                          ? 'Upload Photo'
                          : 'ፎቶ ጫን'}
                    </span>
                  </button>
                  {currentUser.avatarUrl && (
                    <button
                      type="button"
                      disabled={avatarBusy}
                      onClick={() => void handleRemoveAvatar()}
                      className={`rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[11.5px] font-semibold text-charcoal transition-colors hover:border-[#DC2626] hover:text-[#DC2626] ${FOCUS_RING}`}
                    >
                      {isEn ? 'Remove' : 'አስወግድ'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <form
              autoComplete="on"
              onSubmit={handleProfileSave}
              className="space-y-3 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-5"
            >
              <h4 className="text-[15px] font-bold text-charcoal">
                {isEn ? 'Personal Information' : 'የግል መረጃ'}
              </h4>
              {profFeedback && (
                <div
                  className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                    profFeedback.type === 'ok'
                      ? 'border-[#BBF7D0] bg-[#ECFDF5] text-success'
                      : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                  }`}
                >
                  {profFeedback.text}
                </div>
              )}
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-[#52525B]">
                  {isEn ? 'Full Name' : 'ሙሉ ስም'}
                </label>
                <input
                  type="text"
                  name="name"
                  autoComplete="name"
                  required
                  value={profName}
                  onChange={(e) => setProfName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-[#52525B]">
                  {isEn ? 'Username (optional — for fast sign-in)' : 'የተጠቃሚ ስም (አማራጭ — ለፈጣን መግቢያ)'}
                </label>
                <input
                  type="text"
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={profUsername}
                  onChange={(e) => setProfUsername(e.target.value)}
                  placeholder={isEn ? 'e.g. selamstyle' : 'ምሳሌ፡ selamstyle'}
                  className={INPUT_CLASS}
                />
                <p className="mt-1 text-[11px] text-[#71717A]">
                  {isEn
                    ? 'Sign in anytime with your username, +251 / 09 / 07 phone, or email.'
                    : 'በማንኛውም ጊዜ በተጠቃሚ ስም፣ በ+251 / 09 / 07 ስልክ ወይም በኢሜይል መግባት ይችላሉ።'}
                </p>
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-[#52525B]">
                  {isEn ? 'Phone Number' : 'ስልክ ቁጥር'}
                </label>
                <input
                  type="tel"
                  name="tel"
                  autoComplete="tel"
                  value={profPhone}
                  onChange={(e) => setProfPhone(e.target.value)}
                  placeholder="+251 9... / 09... / 07..."
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-[#52525B]">
                  {isEn ? 'Email Address' : 'ኢሜይል አድራሻ'}
                </label>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  value={profEmail}
                  onChange={(e) => setProfEmail(e.target.value)}
                  placeholder="name@example.com"
                  className={INPUT_CLASS}
                />
              </div>
              <button
                type="submit"
                disabled={profBusy}
                className={`w-full rounded-lg bg-charcoal py-2.5 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-accent-strong disabled:opacity-55 ${FOCUS_RING}`}
              >
                {profBusy
                  ? isEn
                    ? 'Saving…'
                    : 'በማስቀመጥ ላይ…'
                  : isEn
                    ? 'Save Changes'
                    : 'ለውጦችን አስቀምጥ'}
              </button>
            </form>

            <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-white p-4 text-xs text-[#52525B]">
              <p className="text-[13px] font-bold text-charcoal">
                {isEn ? 'Store & Delivery Information' : 'የማድረስ መረጃ'}
              </p>
              <p>
                · <strong className="text-charcoal">Addis Ababa:</strong>{' '}
                {isEn
                  ? 'Branch-calculated store delivery directly to your home or office.'
                  : 'ከቅርንጫፍ ርቀት ጋር የተሰላ ቀጥታ የቤት ወይም ቢሮ አቅርቦት።'}
              </p>
              <p>
                · <strong className="text-charcoal">Regional Cities:</strong>{' '}
                {isEn
                  ? 'Dispatched safely via regional bus or cargo service with tracking.'
                  : 'በክልል አውቶቡስ ወይም ካርጎ በደህንነት ይላካል።'}
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                {onMessageSupport && (
                  <button
                    type="button"
                    onClick={() => onMessageSupport()}
                    className={`rounded-lg border border-[#E5E7EB] px-3.5 py-2 text-[12px] font-semibold text-charcoal transition-colors hover:border-charcoal ${FOCUS_RING}`}
                  >
                    {isEn ? 'Contact Support' : 'ድጋፍ ጠይቅ'}
                  </button>
                )}
                {onOpenDownloads && (
                  <button
                    type="button"
                    onClick={onOpenDownloads}
                    className={`inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-3.5 py-2 text-[12px] font-semibold text-charcoal transition-colors hover:border-charcoal ${FOCUS_RING}`}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{isEn ? 'Mobile App' : 'ሞባይል መተግበሪያ'}</span>
                  </button>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#FECACA] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#B91C1C] transition-colors duration-150 hover:bg-[#FEF2F2] ${FOCUS_RING}`}
            >
              <LogOut className="h-4 w-4" />
              <span>{isEn ? 'Sign Out' : 'ውጣ'}</span>
            </button>
          </div>
        )}
        </>
        )}
      </div>

      {/* Shared Customer Bottom Navigation Bar (Shop · Categories · Visual · Wishlist · Account) */}
      <MobileBottomNav
        language={language}
        activeTab={section === 'wishlist' ? 'wishlist' : 'account'}
        wishlistCount={wishlistProducts.length}
        unreadNotificationCount={unreadNotificationCount}
        userName={currentUser.name}
        position="static"
        ariaLabel="Profile hub navigation"
        onSelectShop={() => (onNavigateHome ? onNavigateHome() : onClose())}
        onSelectCategories={() => (onOpenCategories ? onOpenCategories() : onClose())}
        onSelectVisual={() =>
          onOpenVisualSearch
            ? onOpenVisualSearch()
            : onOpenSearch
              ? onOpenSearch()
              : onClose()
        }
        onSelectWishlist={() => setSection('wishlist')}
        onSelectAccount={() => setSection('overview')}
      />
    </div>
  );
}
