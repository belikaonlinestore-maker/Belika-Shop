import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Database,
  Download,
  EyeOff,
  ImagePlus,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Tag,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  AuthUser,
  BranchDeliveryPricing,
  BranchDepartment,
  BranchInfo,
  createDefaultBankAccounts,
  DEFAULT_DELIVERY_PRICING,
  DEFAULT_MEGENAGNA_STORE_LOCATION,
  EthiopianBankId,
  formatFooterBranchLines,
  getPaymentAccountName,
  getPaymentAccountNumber,
  isMockupProduct,
  isPaymentMethodActive,
  isProductPubliclyApproved,
  isPromoExpired,
  Language,
  normalizeStoreLocations,
  PAYMENT_CATALOG,
  PaymentMethod,
  Product,
  PromoCode,
  StoreBranchLocation,
} from '../../data/belikaCatalog';
import {
  DEFAULT_HERO_PROMO_CARDS,
  DEFAULT_STOREFRONT_ANNOUNCEMENT,
  isWithinScheduleWindow,
  StorefrontAnnouncementConfig,
  StorefrontPromoCardConfig,
} from '../../../shared/belikaDomain';
const DeliveryAddressMap = lazy(async () => {
  try {
    const m = await import('../DeliveryAddressMap');
    return { default: m.DeliveryAddressMap || m.default };
  } catch (err) {
    console.warn('Failed to load DeliveryAddressMap in StoreSettingsModule:', err);
    return { default: (() => <></>) as typeof import('../DeliveryAddressMap').DeliveryAddressMap };
  }
});
import { PaymentLogoBadge } from '../PaymentLogoBadge';
import { GoogleMapsIcon, TelegramIcon, TikTokIcon } from '../BrandIcons';
import { fileToOptimizedDataUrl, safeReadJsonResponse } from '../../utils/imageHelper';

export type StoreControlSubTab = 'location' | 'delivery' | 'payments' | 'social' | 'hero' | 'promos' | 'system';

export interface StoreSettingsModuleProps {
  language: Language;
  currentUser: AuthUser;
  authToken: string | null;
  branches: Record<BranchDepartment, BranchInfo>;
  products?: Product[];
  onRefreshCatalog?: () => Promise<Product[] | null>;
  onSaveBranches: (next: Record<BranchDepartment, BranchInfo>) => Promise<{ ok: boolean; error?: string }>;
  promos: PromoCode[];
  setPromos: React.Dispatch<React.SetStateAction<PromoCode[]>>;
  initialSubTab?: StoreControlSubTab;
  onDownloadCsvReport: (reportType: 'sales' | 'inventory') => Promise<void>;
  exportingCsvType: 'sales' | 'inventory' | null;
  onOpenDownloads?: () => void;
  onOpenAuditCenter?: () => void;
  onToast: (type: 'info' | 'error', text: string) => void;
}

type SystemCapacityPayload = {
  sqliteBytes: number;
  accountsCount: number;
  ordersCount: number;
  productsCount: number;
  notificationsCount: number;
  supportCount: number;
  waitlistCount: number;
  counts?: { shopSales?: number };
  freeResources?: { database?: string; emailConfigured?: boolean; pushNotifications?: string };
};

type BackupEntrySummary = {
  fileName: string;
  backupId: string;
  createdAt: string;
  sizeBytes: number;
  keyFingerprint: string | null;
  reason: string;
  counts: { accounts: number; orders: number; products: number } | null;
};

type BackupListPayload = {
  keyConfigured: boolean;
  keyFingerprint: string | null;
  backups: BackupEntrySummary[];
};

type TelegramOpsStatus = {
  botConfigured: boolean;
  botUsername: string;
  staffGroupConfigured: boolean;
  staffChatId?: string;
  updateOffset?: number;
  webhookActive: boolean;
  webhookUrl?: string;
  pendingUpdates: number;
  lastErrorMessage?: string;
  lastErrorDate?: string;
  channels?: Record<string, { url: string; channelId: string; supportUrl: string }>;
};

export function StoreSettingsModule({
  language,
  currentUser,
  authToken,
  branches,
  products = [],
  onRefreshCatalog,
  onSaveBranches,
  promos,
  setPromos,
  initialSubTab = 'location',
  onDownloadCsvReport,
  exportingCsvType,
  onOpenDownloads,
  onOpenAuditCenter,
  onToast,
}: StoreSettingsModuleProps) {
  const isOwner = currentUser.role === 'owner';
  const isEn = language === 'en';

  const [subTab, setSubTab] = useState<StoreControlSubTab>(initialSubTab);
  const [editingBranchTab, setEditingBranchTab] = useState<BranchDepartment>('Women');
  const [branchDrafts, setBranchDrafts] = useState<Record<BranchDepartment, BranchInfo>>(branches);
  const [savingBranches, setSavingBranches] = useState(false);
  const [expandedBranchIdx, setExpandedBranchIdx] = useState<number | null>(null);
  const [activatedMapDraft, setActivatedMapDraft] = useState<StoreBranchLocation | null>(null);
  const [showLegacyDeptDetails, setShowLegacyDeptDetails] = useState(false);
  const [expandedPaymentId, setExpandedPaymentId] = useState<PaymentMethod | null>(null);

  // Promo form
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoType, setPromoType] = useState<'percent' | 'fixed'>('percent');
  const [promoValue, setPromoValue] = useState('10');
  const [promoMinSubtotal, setPromoMinSubtotal] = useState('1500');
  const [promoExpiresAt, setPromoExpiresAt] = useState('');
  const [promoMaxUses, setPromoMaxUses] = useState('');
  const [promoPerCustomerLimit, setPromoPerCustomerLimit] = useState('');
  const [promoLabel, setPromoLabel] = useState('');

  // System capacity & encrypted backups
  const [systemCapacity, setSystemCapacity] = useState<SystemCapacityPayload | null>(null);
  const [backupState, setBackupState] = useState<BackupListPayload | null>(null);
  const [backupBusy, setBackupBusy] = useState<'create' | 'refresh' | string | null>(null);
  const [verifiedBackupFile, setVerifiedBackupFile] = useState<string | null>(null);

  // Telegram Live Ops
  const [tgOps, setTgOps] = useState<TelegramOpsStatus | null>(null);
  const [tgOpsLoading, setTgOpsLoading] = useState(false);
  const [tgOpsBusy, setTgOpsBusy] = useState<'test' | 'sync' | 'webhook' | null>(null);

  const loadBackupList = async () => {
    try {
      const res = await fetch('/api/admin/backups', {
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      const parsed = await safeReadJsonResponse<BackupListPayload>(res);
      if (parsed.ok && parsed.data) {
        setBackupState(parsed.data);
      }
    } catch {
      // ignore network errors
    }
  };

  const handleCreateEncryptedBackup = async () => {
    setBackupBusy('create');
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/admin/backups/create', {
        method: 'POST',
        credentials: 'include',
        headers,
      });
      const parsed = await safeReadJsonResponse<{
        ok?: boolean;
        backup?: { fileName: string; sizeBytes: number; verified: boolean };
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.backup) {
        onToast(
          'error',
          parsed.data?.error ||
            parsed.errorText ||
            (isEn ? 'Could not create encrypted backup.' : 'የተመሰጠረ ምትኬ መፍጠር አልተቻለም።'),
        );
        return;
      }
      setVerifiedBackupFile(parsed.data.backup.fileName);
      onToast(
        'info',
        isEn
          ? `Encrypted backup created & verified (${Math.max(1, Math.round(parsed.data.backup.sizeBytes / 1024))} KB).`
          : `የተመሰጠረ ምትኬ ተፈጥሮ ተረጋግጧል (${Math.max(1, Math.round(parsed.data.backup.sizeBytes / 1024))} KB)።`,
      );
      await loadBackupList();
    } catch {
      onToast('error', isEn ? 'Network error creating backup.' : 'የኔትወርክ ችግር።');
    } finally {
      setBackupBusy(null);
    }
  };

  const handleVerifyBackupFile = async (fileName: string) => {
    setBackupBusy(`verify:${fileName}`);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/admin/backups/verify', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ fileName }),
      });
      const parsed = await safeReadJsonResponse<{ ok?: boolean; valid?: boolean; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.valid) {
        onToast(
          'error',
          parsed.data?.error ||
            parsed.errorText ||
            (isEn ? 'Backup verification failed.' : 'የምትኬ ማረጋገጫ አልተሳካም።'),
        );
        return;
      }
      setVerifiedBackupFile(fileName);
      onToast(
        'info',
        isEn ? `Verified AES-256 snapshot integrity: ${fileName}` : `የምትኬ ትክክለኛነት ተረጋግጧል፦ ${fileName}`,
      );
    } catch {
      onToast('error', isEn ? 'Network error verifying backup.' : 'የኔትወርክ ችግር።');
    } finally {
      setBackupBusy(null);
    }
  };

  const handleDownloadBackupFile = async (fileName: string) => {
    setBackupBusy(`dl:${fileName}`);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const ticketRes = await fetch('/api/export/ticket', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ kind: 'db-backup' }),
      });
      const parsed = await safeReadJsonResponse<{ ticket?: string; error?: string }>(ticketRes);
      if (!parsed.ok || !parsed.data?.ticket) {
        onToast(
          'error',
          parsed.data?.error ||
            parsed.errorText ||
            (isEn ? 'Could not authorize backup download.' : 'የምትኬ ማውረጃ ፈቃድ አልተገኘም።'),
        );
        return;
      }
      const url = `/api/admin/backups/download/${encodeURIComponent(fileName)}?ticket=${encodeURIComponent(parsed.data.ticket)}`;
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      onToast(
        'info',
        isEn ? `Downloading encrypted snapshot ${fileName}…` : `የተመሰጠረ ምትኬ በማውረድ ላይ ${fileName}…`,
      );
    } catch {
      onToast('error', isEn ? 'Network error downloading backup.' : 'የኔትወርክ ችግር።');
    } finally {
      setBackupBusy(null);
    }
  };

  const loadTgOpsStatus = async () => {
    if (!isOwner) return;
    setTgOpsLoading(true);
    try {
      const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/admin/telegram/status?live=1', {
        credentials: 'include',
        headers,
      });
      const parsed = await safeReadJsonResponse<TelegramOpsStatus>(res);
      if (parsed.ok && parsed.data) {
        setTgOps(parsed.data);
      }
    } catch {
      // ignore
    } finally {
      setTgOpsLoading(false);
    }
  };

  const handleSendTgTest = async () => {
    setTgOpsBusy('test');
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/admin/telegram/test', {
        method: 'POST',
        credentials: 'include',
        headers,
      });
      const parsed = await safeReadJsonResponse<{ ok?: boolean; messageId?: number; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.ok) {
        onToast('error', parsed.data?.error || 'Failed to send test alert to Staff Ops.');
        return;
      }
      onToast('info', `✅ Test alert dispatched to Staff Ops group (Msg #${parsed.data.messageId}).`);
    } catch {
      onToast('error', 'Network error sending test alert.');
    } finally {
      setTgOpsBusy(null);
    }
  };

  const handleSyncTgNow = async () => {
    setTgOpsBusy('sync');
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/admin/telegram/sync-now', {
        method: 'POST',
        credentials: 'include',
        headers,
      });
      const parsed = await safeReadJsonResponse<{ ok?: boolean; processed?: number; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.ok) {
        onToast('error', parsed.data?.error || 'Telegram sync failed.');
        return;
      }
      onToast(
        'info',
        `Telegram sync complete: ${parsed.data.processed ?? 0} update(s) processed.`,
      );
      await Promise.all([loadTgOpsStatus(), onRefreshCatalog?.()]);
    } catch {
      onToast('error', 'Network error during Telegram sync.');
    } finally {
      setTgOpsBusy(null);
    }
  };

  const handleToggleTgWebhook = async () => {
    setTgOpsBusy('webhook');
    try {
      const nextMode = tgOps?.webhookActive ? 'polling' : 'webhook';
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/admin/telegram/setup-webhook', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ mode: nextMode }),
      });
      const parsed = await safeReadJsonResponse<{ ok?: boolean; mode?: string; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.ok) {
        onToast('error', parsed.data?.error || 'Could not update Telegram webhook configuration.');
        return;
      }
      onToast('info', `Switched Telegram updates to: ${parsed.data.mode || nextMode}`);
      await loadTgOpsStatus();
    } catch {
      onToast('error', 'Network error updating Telegram webhook mode.');
    } finally {
      setTgOpsBusy(null);
    }
  };

  useEffect(() => {
    if (subTab === 'social' || subTab === 'system') {
      void loadTgOpsStatus();
    }
  }, [subTab, isOwner, authToken]);

  useEffect(() => {
    setBranchDrafts(branches);
  }, [branches]);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (!isOwner || subTab !== 'system') return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/admin/system-capacity', {
          credentials: 'include',
          headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
        });
        const parsed = await safeReadJsonResponse<SystemCapacityPayload>(res);
        if (!cancelled && parsed.ok && parsed.data) {
          setSystemCapacity(parsed.data);
        }
      } catch {
        // ignore network errors
      }
      if (!cancelled) {
        await loadBackupList();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOwner, subTab, authToken]);

  const b = branchDrafts[editingBranchTab] ?? branchDrafts.Women;

  const patchBranch = (patch: Partial<BranchInfo>) => {
    setBranchDrafts((prev) => ({
      ...prev,
      [editingBranchTab]: { ...prev[editingBranchTab], ...patch },
    }));
  };

  const patchAllBranches = (patch: Partial<BranchInfo>) => {
    setBranchDrafts((prev) => ({
      Women: { ...prev.Women, ...patch },
      Men: { ...prev.Men, ...patch },
      Kids: { ...prev.Kids, ...patch },
    }));
  };

  // Delivery pricing state & helpers
  const [newAreaName, setNewAreaName] = useState('');
  const [newAreaRate, setNewAreaRate] = useState('');

  const currentDeliveryPricing: BranchDeliveryPricing = b.deliveryPricing ?? {
    ...DEFAULT_DELIVERY_PRICING,
  };

  const patchDeliveryPricing = (patch: Partial<BranchDeliveryPricing>) => {
    const nextPricing: BranchDeliveryPricing = {
      ...currentDeliveryPricing,
      ...patch,
      areaRates: { ...(currentDeliveryPricing.areaRates ?? {}), ...(patch.areaRates ?? {}) },
    };
    patchBranch({ deliveryPricing: nextPricing });
  };

  const updateAreaRate = (area: string, rate: number) => {
    const areaRates = { ...(currentDeliveryPricing.areaRates ?? {}) };
    const key = area.toLowerCase().trim();
    // Clean up any existing case variants of the same key
    for (const k of Object.keys(areaRates)) {
      if (k.toLowerCase().trim() === key) {
        delete areaRates[k];
      }
    }
    areaRates[key] = rate;
    const nextPricing: BranchDeliveryPricing = {
      ...currentDeliveryPricing,
      areaRates,
    };
    patchBranch({ deliveryPricing: nextPricing });
  };

  const removeAreaRate = (area: string) => {
    const areaRates = { ...(currentDeliveryPricing.areaRates ?? {}) };
    const key = area.toLowerCase().trim();
    for (const k of Object.keys(areaRates)) {
      if (k.toLowerCase().trim() === key) {
        delete areaRates[k];
      }
    }
    const nextPricing: BranchDeliveryPricing = {
      ...currentDeliveryPricing,
      areaRates,
    };
    patchBranch({ deliveryPricing: nextPricing });
  };

  const handleAddAreaRate = () => {
    const name = newAreaName.trim().toLowerCase();
    const rate = Number(newAreaRate);
    if (!name) {
      onToast('error', 'Please enter an area or condominium name.');
      return;
    }
    if (isNaN(rate) || rate < 0) {
      onToast('error', 'Please enter a valid rate in ETB.');
      return;
    }
    updateAreaRate(name, rate);
    setNewAreaName('');
    setNewAreaRate('');
    onToast('info', `Added exact delivery rate for "${name}": ETB ${rate}.`);
  };

  // Payment Active & Account helpers
  const getMethodActive = (m: PaymentMethod): boolean => {
    return isPaymentMethodActive(b, m);
  };

  const toggleMethodActive = (m: PaymentMethod) => {
    const current = isPaymentMethodActive(b, m);
    if (!current && m !== 'cod' && !getMethodAccount(m).trim()) {
      return;
    }
    const nextActiveMap = { ...(b.paymentActive ?? {}), [m]: !current };
    patchBranch({ paymentActive: nextActiveMap });
  };

  const getMethodAccount = (m: PaymentMethod): string => {
    return getPaymentAccountNumber(b, m);
  };

  const setMethodAccount = (m: PaymentMethod, val: string) => {
    const nextAccounts = { ...(b.paymentAccounts ?? {}), [m]: val };
    const patch: Partial<BranchInfo> = { paymentAccounts: nextAccounts };
    if (m !== 'cod') {
      const hasValue = Boolean(val.trim());
      if (!hasValue) {
        patch.paymentActive = { ...(b.paymentActive ?? {}), [m]: false };
      } else if (b.paymentActive?.[m] === undefined) {
        patch.paymentActive = { ...(b.paymentActive ?? {}), [m]: false };
      }
    }
    if (m === 'telebirr') {
      patch.telebirrAccount = val;
    } else if (m === 'cbe') {
      patch.cbeAccount = val;
      patch.bankAccounts = {
        ...(b.bankAccounts ?? createDefaultBankAccounts()),
        cbe: val,
      };
    } else if (m in (b.bankAccounts ?? createDefaultBankAccounts())) {
      patch.bankAccounts = {
        ...(b.bankAccounts ?? createDefaultBankAccounts()),
        [m as EthiopianBankId]: val,
      };
    }
    patchBranch(patch);
  };

  const getMethodAccountName = (m: PaymentMethod): string => {
    return getPaymentAccountName(b, m);
  };

  const setMethodAccountName = (m: PaymentMethod, val: string) => {
    const nextNames = { ...(b.paymentAccountNames ?? {}), [m]: val };
    patchBranch({ paymentAccountNames: nextNames });
  };

  const handleUploadPaymentLogo = async (
    method: PaymentMethod,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await fileToOptimizedDataUrl(file, 256, 0.85);
      setBranchDrafts((prev) => {
        const current = prev[editingBranchTab];
        return {
          ...prev,
          [editingBranchTab]: {
            ...current,
            paymentLogos: {
              ...(current.paymentLogos ?? {}),
              [method]: dataUrl,
            },
          },
        };
      });
      onToast('info', `Updated ${method.toUpperCase()} logo preview. Save Store Settings to publish.`);
    } catch {
      onToast('error', 'Could not read logo image file.');
    }
  };

  const handleResetPaymentLogo = (method: PaymentMethod) => {
    setBranchDrafts((prev) => {
      const current = prev[editingBranchTab];
      const nextLogos = { ...(current.paymentLogos ?? {}) };
      delete nextLogos[method];
      return {
        ...prev,
        [editingBranchTab]: {
          ...current,
          paymentLogos: nextLogos,
        },
      };
    });
    onToast('info', `Reset ${method.toUpperCase()} logo to default emblem.`);
  };

  const handleApplySharedToAll = (scope: 'location' | 'delivery' | 'payments' | 'contacts') => {
    const src = branchDrafts[editingBranchTab];
    setBranchDrafts((prev) => {
      const next = { ...prev };
      (['Women', 'Men', 'Kids'] as const).forEach((dep) => {
        if (scope === 'location') {
          next[dep] = {
            ...next[dep],
            address: src.address,
            addressAm: src.addressAm,
            landmark: src.landmark,
            landmarkAm: src.landmarkAm,
            hours: src.hours,
            hoursAm: src.hoursAm,
            coords: src.coords,
            mapsUrl: src.mapsUrl,
          };
        } else if (scope === 'delivery') {
          next[dep] = {
            ...next[dep],
            deliveryPricing: src.deliveryPricing
              ? {
                  ...src.deliveryPricing,
                  areaRates: { ...(src.deliveryPricing.areaRates ?? {}) },
                }
              : undefined,
          };
        } else if (scope === 'payments') {
          next[dep] = {
            ...next[dep],
            telebirrAccount: src.telebirrAccount,
            cbeAccount: src.cbeAccount,
            bankAccounts: { ...(src.bankAccounts ?? createDefaultBankAccounts()) },
            paymentLogos: { ...(src.paymentLogos ?? {}) },
            paymentActive: { ...(src.paymentActive ?? {}) },
            paymentAccounts: { ...(src.paymentAccounts ?? {}) },
            paymentAccountNames: { ...(src.paymentAccountNames ?? {}) },
          };
        } else {
          next[dep] = {
            ...next[dep],
            salesPhone: src.salesPhone,
            supportPhone: '',
          };
        }
      });
      return next;
    });
    onToast(
      'info',
      scope === 'location'
        ? `Applied ${editingBranchTab} location & hours to all 3 branches. Save to publish.`
        : scope === 'delivery'
          ? `Copied ${editingBranchTab} delivery pricing & area rates to all 3 branches. Save to publish.`
          : scope === 'payments'
            ? `Copied ${editingBranchTab} active payment methods, accounts & logos to all 3 branches. Save to publish.`
            : `Copied ${editingBranchTab} store call number to all 3 branches. Save to publish.`,
    );
  };

  const toggleHeroProductList = (
    field: 'heroTrendingIds' | 'heroPairingIds',
    productId: string,
    maxItems = 3,
  ) => {
    const current = Array.isArray(b[field]) ? b[field]! : [];
    if (current.includes(productId)) {
      patchBranch({ [field]: current.filter((id) => id !== productId) });
      return;
    }
    if (current.length >= maxItems) {
      patchBranch({ [field]: [...current.slice(1), productId] });
      onToast('info', `Updated selection (kept latest ${maxItems} items). Save Store Settings to publish.`);
      return;
    }
    patchBranch({ [field]: [...current, productId] });
  };

  const storeLocationsDraft: StoreBranchLocation[] = (() => {
    const raw = branchDrafts.Women?.storeLocations ?? b.storeLocations;
    if (Array.isArray(raw)) return raw;
    return normalizeStoreLocations(undefined, b);
  })();

  const updateStoreLocations = (nextLocations: StoreBranchLocation[]) => {
    setBranchDrafts((prev) => {
      const next = { ...prev };
      (['Women', 'Men', 'Kids'] as const).forEach((dep) => {
        next[dep] = {
          ...next[dep],
          storeLocations: nextLocations,
        };
      });
      return next;
    });
  };

  const addStoreBranchLocation = () => {
    const nextIdx = storeLocationsDraft.length;
    updateStoreLocations([
      ...storeLocationsDraft,
      {
        id: `branch-${Date.now()}-${nextIdx + 1}`,
        name: '',
        buildingFloor: '',
        shopNumber: '',
        cityArea: '',
        mapsUrl: '',
        phone: '',
      },
    ]);
    setExpandedBranchIdx(nextIdx);
  };

  const patchStoreBranchLocation = (idx: number, patch: Partial<StoreBranchLocation>) => {
    const next = storeLocationsDraft.map((loc, i) => (i === idx ? { ...loc, ...patch } : loc));
    updateStoreLocations(next);
  };

  const removeStoreBranchLocation = (idx: number) => {
    if (storeLocationsDraft.length <= 1) return;
    updateStoreLocations(storeLocationsDraft.filter((_, i) => i !== idx));
    setExpandedBranchIdx((prev) => {
      if (prev === null) return null;
      if (prev === idx) return null;
      return prev > idx ? prev - 1 : prev;
    });
  };

  const buildBranchDraftFromMapActivation = (loc: {
    address: string;
    coords: { lat: number; lng: number };
    mapsUrl: string;
    zone?: string;
  }): StoreBranchLocation => {
    const parts = loc.address
      .split(/[,·]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const nonCountryParts = parts.filter(
      (part) => !/^(?:ethiopia|addis ababa|አዲስ አበባ)$/i.test(part),
    );
    const cleanZone = (loc.zone ?? '').trim();
    const meaningfulZone =
      cleanZone && !/^(?:addis ababa|ethiopia)$/i.test(cleanZone) ? cleanZone : '';
    const rawNameSource = meaningfulZone || nonCountryParts[0] || 'New';
    const suggestedName = /branch|ቅርንጫፍ/i.test(rawNameSource)
      ? rawNameSource
      : `${rawNameSource} Branch`;
    const buildingFloor =
      nonCountryParts.length > 0 ? nonCountryParts.slice(0, 2).join(', ') : loc.address.trim();
    const cityArea =
      parts.find((part) => /addis ababa|አዲስ አበባ/i.test(part)) ||
      (nonCountryParts.length > 1 ? 'Addis Ababa' : 'Addis Ababa');

    return {
      id: `branch-${Date.now()}`,
      name: suggestedName,
      buildingFloor,
      shopNumber: '',
      cityArea,
      mapsUrl: loc.mapsUrl,
      phone: '',
      coords: loc.coords,
    };
  };

  const handleCommitBranches = async (
    e?: React.FormEvent,
    overrideLocations?: StoreBranchLocation[],
  ) => {
    e?.preventDefault();
    setSavingBranches(true);
    try {
      const cleanedLocations = normalizeStoreLocations(overrideLocations ?? storeLocationsDraft);
      const sanitizedDrafts = { ...branchDrafts };
      (['Women', 'Men', 'Kids'] as BranchDepartment[]).forEach((dep) => {
        sanitizedDrafts[dep] = {
          ...sanitizedDrafts[dep],
          supportPhone: '',
          storeLocations: cleanedLocations,
        };
      });
      const res = await onSaveBranches(sanitizedDrafts);
      if (res.ok) {
        onToast('info', 'Store locations, bank accounts, channels & hero pairings synced live.');
      } else {
        onToast('error', res.error || 'Could not save store settings.');
      }
    } finally {
      setSavingBranches(false);
    }
  };

  const handleToggleHideDemoProducts = async (nextHide: boolean) => {
    setSavingBranches(true);
    try {
      const cleanedLocations = normalizeStoreLocations(storeLocationsDraft);
      const nextDrafts = { ...branchDrafts };
      (['Women', 'Men', 'Kids'] as BranchDepartment[]).forEach((dep) => {
        const currentAnn: StorefrontAnnouncementConfig = {
          ...DEFAULT_STOREFRONT_ANNOUNCEMENT,
          ...(nextDrafts[dep]?.storefrontAnnouncement ?? {}),
        };
        nextDrafts[dep] = {
          ...nextDrafts[dep],
          supportPhone: '',
          storeLocations: cleanedLocations,
          storefrontAnnouncement: {
            ...currentAnn,
            hideDemoProducts: nextHide,
          },
        };
      });
      setBranchDrafts(nextDrafts);
      const res = await onSaveBranches(nextDrafts);
      if (res.ok) {
        onToast(
          'info',
          nextHide
            ? isEn
              ? 'Demo products hidden from storefront. Only real uploaded products are visible.'
              : 'የሙከራ ናሙና እቃዎች ተደብቀዋል። የተጫኑ እውነተኛ እቃዎች ብቻ ይታያሉ።'
            : isEn
              ? 'Demo products shown on storefront again.'
              : 'የሙከራ ናሙና እቃዎች በመደብሩ ላይ እንደገና ይታያሉ።',
        );
      } else {
        onToast('error', res.error || (isEn ? 'Could not update catalog visibility.' : 'ማስተካከል አልተቻለም።'));
      }
    } finally {
      setSavingBranches(false);
    }
  };

  const handleSaveActivatedMapBranch = async (targetMode: 'add' | 'update') => {
    if (!activatedMapDraft) return;
    let nextLocations: StoreBranchLocation[];
    if (targetMode === 'update' && expandedBranchIdx !== null && storeLocationsDraft[expandedBranchIdx]) {
      const existing = storeLocationsDraft[expandedBranchIdx];
      nextLocations = storeLocationsDraft.map((item, i) =>
        i === expandedBranchIdx
          ? {
              ...existing,
              name: activatedMapDraft.name || existing.name,
              buildingFloor: activatedMapDraft.buildingFloor,
              cityArea: activatedMapDraft.cityArea,
              mapsUrl: activatedMapDraft.mapsUrl,
              coords: activatedMapDraft.coords,
              shopNumber: activatedMapDraft.shopNumber || existing.shopNumber,
              phone: activatedMapDraft.phone || existing.phone,
              departments: activatedMapDraft.departments ?? existing.departments,
            }
          : item,
      );
    } else {
      nextLocations = [...storeLocationsDraft, activatedMapDraft];
      setExpandedBranchIdx(null);
    }
    updateStoreLocations(nextLocations);
    setActivatedMapDraft(null);
    await handleCommitBranches(undefined, nextLocations);
  };

  const handleCreatePromo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePromos) {
      onToast('error', isEn ? 'You do not have permission to create promos.' : 'ቅናሾችን የመፍጠር ፈቃድ የለዎትም።');
      return;
    }
    const code = promoCodeInput.trim().toUpperCase().replace(/\s+/g, '');
    if (!code) {
      onToast('error', isEn ? 'Enter a promo code (e.g. BELIKA15).' : 'የቅናሽ ኮድ ያስገቡ (ለምሳሌ BELIKA15)።');
      return;
    }
    const rawVal = Math.max(1, Number.parseFloat(promoValue) || 10);
    const val = promoType === 'percent' ? Math.min(100, rawVal) : rawVal;
    const minSub = Math.max(0, Number.parseFloat(promoMinSubtotal) || 0);
    const parsedMax = Number.parseInt(promoMaxUses, 10);
    const parsedPerCustomer = Number.parseInt(promoPerCustomerLimit, 10);
    const cleanExpiry = promoExpiresAt.trim();
    const created: PromoCode = {
      code,
      type: promoType,
      value: val,
      minSubtotal: minSub > 0 ? minSub : undefined,
      expiresAt: cleanExpiry || undefined,
      maxUses: Number.isFinite(parsedMax) && parsedMax >= 1 ? parsedMax : undefined,
      perCustomerLimit:
        Number.isFinite(parsedPerCustomer) && parsedPerCustomer >= 1
          ? parsedPerCustomer
          : undefined,
      label: promoLabel.trim() || (promoType === 'percent' ? `${val}% Off` : `ETB ${val} Off`),
      labelAm: promoLabel.trim() || (promoType === 'percent' ? `${val}% ቅናሽ` : `${val} ብር ቅናሽ`),
      active: true,
    };
    setPromos((prev) => [created, ...prev.filter((p) => p.code !== code)]);
    setPromoCodeInput('');
    setPromoLabel('');
    setPromoExpiresAt('');
    setPromoMaxUses('');
    setPromoPerCustomerLimit('');
    onToast(
      'info',
      isEn ? `Promo "${code}" saved and synced.` : `የቅናሽ ኮድ "${code}" ተቀምጧል።`,
    );
  };

  const canManagePromos = isOwner || Boolean(currentUser.permissions?.manage_promos);

  const handleTogglePromo = (code: string) => {
    if (!canManagePromos) { onToast("error", isEn ? "You do not have permission to manage promos." : "ቅናሾችን የማስተዳደር ፈቃድ የለዎትም።"); return; }
    setPromos((prev) =>
      prev.map((p) => (p.code === code ? { ...p, active: !p.active } : p)),
    );
  };

  const handleDeletePromo = (code: string) => {
    if (!canManagePromos) { onToast("error", isEn ? "You do not have permission to manage promos." : "ቅናሾችን የማስተዳደር ፈቃድ የለዎትም።"); return; }
    setPromos((prev) => prev.filter((p) => p.code !== code));
    onToast('info', `Promo "${code}" deleted.`);
  };

  const subTabs: Array<{ id: StoreControlSubTab; label: string; icon: React.ReactNode }> = [
    ...(isOwner
      ? [
          {
            id: 'location' as const,
            label: isEn ? 'Locations & Map' : 'ቦታ እና ካርታ',
            icon: <GoogleMapsIcon className="h-3.5 w-3.5 text-[#EA4335]" />,
          },
          {
            id: 'delivery' as const,
            label: isEn ? 'Delivery Pricing' : 'የማድረሻ ዋጋ',
            icon: <Truck className="h-3.5 w-3.5 text-success" />,
          },
          {
            id: 'payments' as const,
            label: isEn ? 'Banks & Payments' : 'ባንክ እና ክፍያ',
            icon: <CreditCard className="h-3.5 w-3.5 text-[#2563EB]" />,
          },
          {
            id: 'social' as const,
            label: isEn ? 'Call & Channels' : 'ስልክ እና ቻናል',
            icon: <TelegramIcon className="h-3.5 w-3.5 text-[#0088cc]" />,
          },
          {
            id: 'hero' as const,
            label: isEn ? 'Hero & Pairings' : 'ፊት ገጽ እና ጥምረት',
            icon: <Sparkles className="h-3.5 w-3.5 text-accent-strong" />,
          },
        ]
      : []),
    {
      id: 'promos',
      label: isEn ? `Promos (${promos.length})` : `ቅናሾች (${promos.length})`,
      icon: <Tag className="h-3.5 w-3.5" />,
    },
    ...(isOwner
      ? [
          {
            id: 'system' as const,
            label: isEn ? 'System & Exports' : 'ሲስተም እና ሪፖርት',
            icon: <Database className="h-3.5 w-3.5" />,
          },
        ]
      : []),
  ];

  const isBranchEditorTab =
    subTab === 'location' || subTab === 'delivery' || subTab === 'payments' || subTab === 'social' || subTab === 'hero';

  return (
    <div className="min-h-screen overflow-x-hidden bg-background pb-24 text-charcoal">
      <header className="border-b border-border bg-[#FFFFFF] px-4 py-3 sm:px-6">
        <div className="mx-auto max-w-6xl space-y-3">
          <div className="flex items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <span className="block truncate text-[11px] font-bold uppercase tracking-[0.1em] text-accent-strong">
                {isEn ? 'Store & Promotions' : 'መደብር እና ቅናሾች'}
              </span>
              <h1 className="truncate text-base font-bold tracking-tight text-charcoal sm:text-xl">
                {isEn ? 'Store Control & Branches' : 'የመደብር እና ቅርንጫፍ መቆጣጠሪያ'}
              </h1>
            </div>

            {isOwner && isBranchEditorTab && (
              <button
                type="button"
                disabled={savingBranches}
                onClick={() => void handleCommitBranches()}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-charcoal px-3.5 text-xs font-semibold text-white transition-colors hover:bg-accent-strong disabled:opacity-50"
              >
                <Shield className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span>
                  {savingBranches
                    ? isEn
                      ? 'Saving…'
                      : 'በማስቀመጥ ላይ…'
                    : isEn
                      ? 'Save Settings'
                      : 'ቅንብር አስቀምጥ'}
                </span>
              </button>
            )}
          </div>

          <div className="scrollbar-none -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:px-0">
            {subTabs.map((item) => {
              const active = subTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSubTab(item.id)}
                  className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-charcoal text-white'
                      : 'border border-border bg-background text-[#52525B] hover:text-charcoal'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-4 px-4 pt-4 sm:px-6">
        {isOwner && isBranchEditorTab && (
          <div className="flex flex-col gap-2 rounded-2xl border border-border bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs font-semibold text-[#52525B]">
              {isEn ? 'Editing Branch' : 'የሚስተካከለው ቅርንጫፍ'}
            </span>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-background p-1 sm:inline-flex">
              {(['Women', 'Men', 'Kids'] as BranchDepartment[]).map((dep) => {
                const labelAm = dep === 'Women' ? 'ሴት' : dep === 'Men' ? 'ወንድ' : 'ልጆች';
                return (
                  <button
                    key={dep}
                    type="button"
                    onClick={() => setEditingBranchTab(dep)}
                    className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-2.5 text-xs font-bold transition-colors sm:px-3.5 ${
                      editingBranchTab === dep
                        ? 'bg-charcoal text-white'
                        : 'text-[#52525B] hover:text-charcoal'
                    }`}
                  >
                    <span className="sm:hidden">{isEn ? dep : labelAm}</span>
                    <span className="hidden sm:inline">{isEn ? `Belika ${dep}` : `ቤሊካ ${labelAm}`}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 1: Locations & Map (Map-First Branch Setup + Compact Collapsed Saved Branches) */}
        {isOwner && subTab === 'location' && (
          <div className="space-y-4">
            {/* 1. TOP: Google Map Search & Location Activation */}
            <section className="space-y-4 rounded-2xl border border-border bg-white p-4 sm:p-5">
              <div className="border-b border-border pb-3">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <h2 className="text-sm font-bold text-charcoal">
                    {isEn ? '1. Search & Activate Location' : '1. ቦታ ፈልግ እና አግብር'}
                  </h2>
                  <span className="text-[11px] font-semibold text-accent-strong">
                    · {isEn ? 'Map-First Setup' : 'ካርታ-መጀመሪያ'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#71717A]">
                  {isEn
                    ? 'Search or tap a pin on the map, then tap Activate to fill branch address & map link.'
                    : 'በካርታው ላይ ቦታ ይፈልጉ ወይም ይንኩ፣ ከዚያ አግብር የሚለውን ይጫኑ።'}
                </p>
              </div>

              <Suspense
                fallback={
                  <div className="flex h-64 items-center justify-center rounded-lg border border-[#ECE8E2] bg-[#FAF8F5] text-xs font-medium text-[#24242C]">
                    {isEn ? 'Loading map…' : 'ካርታ በመጫን ላይ…'}
                  </div>
                }
              >
                <DeliveryAddressMap
                  language={language}
                  mode="branch"
                  address={b.address}
                  focusCoords={b.coords}
                  onLocationChange={(loc) => {
                    patchBranch({
                      coords: loc.coords,
                      mapsUrl: `https://www.google.com/maps/search/?api=1&query=${loc.coords.lat.toFixed(6)},${loc.coords.lng.toFixed(6)}`,
                    });
                  }}
                  onActivateBranchLocation={(loc) => {
                    patchBranch({
                      address: loc.address,
                      coords: loc.coords,
                      mapsUrl: loc.mapsUrl,
                    });
                    const draft = buildBranchDraftFromMapActivation(loc);
                    setActivatedMapDraft(draft);
                    onToast('info', 'Location activated — add optional shop # or phone and save.');
                  }}
                />
              </Suspense>

              {/* Post-Activation Step: Minimal Optional Shop Number & Phone Number */}
              {activatedMapDraft && (
                <div className="space-y-3 rounded-xl border border-accent-border bg-accent-soft/70 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-accent-strong">
                        Location Ready · {activatedMapDraft.name || 'New Branch'}
                      </p>
                      <p className="mt-0.5 text-xs text-[#52525B]">
                        {[activatedMapDraft.buildingFloor, activatedMapDraft.cityArea]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActivatedMapDraft(null)}
                      className="text-xs font-semibold text-[#71717A] hover:text-charcoal"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                        Branch Name
                      </label>
                      <input
                        value={activatedMapDraft.name}
                        onChange={(e) =>
                          setActivatedMapDraft((prev) =>
                            prev ? { ...prev, name: e.target.value } : prev,
                          )
                        }
                        placeholder="e.g. Jemo Branch"
                        className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                        Shop Number (Optional)
                      </label>
                      <input
                        value={activatedMapDraft.shopNumber}
                        onChange={(e) =>
                          setActivatedMapDraft((prev) =>
                            prev ? { ...prev, shopNumber: e.target.value } : prev,
                          )
                        }
                        placeholder="Leave blank if none"
                        className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                        Phone Number (Optional)
                      </label>
                      <input
                        value={activatedMapDraft.phone}
                        onChange={(e) =>
                          setActivatedMapDraft((prev) =>
                            prev ? { ...prev, phone: e.target.value } : prev,
                          )
                        }
                        placeholder="e.g. 0917229698"
                        className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-[#52525B]">
                        Departments:
                      </span>
                      {(['Women', 'Men', 'Kids'] as BranchDepartment[]).map((dep) => {
                        const selected = (activatedMapDraft.departments ?? []).includes(dep);
                        return (
                          <button
                            key={`act-dep-${dep}`}
                            type="button"
                            onClick={() =>
                              setActivatedMapDraft((prev) => {
                                if (!prev) return prev;
                                const current = prev.departments ?? [];
                                const next = current.includes(dep)
                                  ? current.filter((d) => d !== dep)
                                  : [...current, dep];
                                return {
                                  ...prev,
                                  departments: next.length > 0 && next.length < 3 ? next : undefined,
                                };
                              })
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                              selected
                                ? 'border-charcoal bg-charcoal text-white'
                                : 'border-[#E5E7EB] bg-white text-[#52525B] hover:border-charcoal'
                            }`}
                          >
                            {dep}
                          </button>
                        );
                      })}
                      <span className="text-[10px] text-[#71717A]">
                        (Optional — none selected = All Shops)
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {expandedBranchIdx !== null && storeLocationsDraft[expandedBranchIdx] && (
                        <button
                          type="button"
                          disabled={savingBranches}
                          onClick={() => void handleSaveActivatedMapBranch('update')}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-charcoal bg-white px-3.5 text-xs font-semibold text-charcoal transition hover:bg-background disabled:opacity-50"
                        >
                          <span>
                            Update {storeLocationsDraft[expandedBranchIdx].name || 'Selected Branch'}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={savingBranches}
                        onClick={() => void handleSaveActivatedMapBranch('add')}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-charcoal px-4 text-xs font-semibold text-white transition hover:bg-accent-strong disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{savingBranches ? 'Saving…' : 'Add & Sync Branch'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* 2. SAVED BRANCHES LIST: Compact Collapsed Rows (Click to Expand & Edit) */}
            <section className="space-y-3 rounded-2xl border border-border bg-white p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2.5 border-b border-border pb-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <h2 className="text-sm font-bold text-charcoal">
                      {isEn ? '2. Saved Store Branches' : '2. የተመዘገቡ ቅርንጫፎች'}
                    </h2>
                    <span className="text-[11px] font-semibold text-accent-strong tabular-nums">
                      · {storeLocationsDraft.length === 1
                        ? isEn
                          ? '1 active'
                          : '1 ንቁ'
                        : isEn
                          ? `${storeLocationsDraft.length} active`
                          : `${storeLocationsDraft.length} ንቁ`}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#71717A]">
                    {isEn
                      ? 'Tap a branch row to inspect or edit full details.'
                      : 'ዝርዝሮችን ለማስተካከል የቅርንጫፉን ረድፍ ይንኩ።'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={addStoreBranchLocation}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-border bg-background px-3 text-xs font-semibold text-charcoal transition hover:border-accent-strong"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isEn ? 'Add Branch' : 'ቅርንጫፍ ጨምር'}</span>
                </button>
              </div>

              <div className="divide-y divide-[#E5E7EB] overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
                {storeLocationsDraft.map((loc, idx) => {
                  const preview = formatFooterBranchLines(loc, language);
                  const isExpanded = expandedBranchIdx === idx;
                  const branchTitle = preview.branchName || `Branch ${idx + 1}`;
                  return (
                    <div key={loc.id || `branch-edit-${idx}`} className="bg-white">
                      {/* Compact Collapsed Header Row */}
                      <div className="flex items-center justify-between gap-2 px-3.5 py-3 transition hover:bg-background">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => setExpandedBranchIdx(isExpanded ? null : idx)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        >
                          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-charcoal text-[11px] font-bold text-white">
                            {idx + 1}
                          </span>
                          <span className="truncate text-xs font-bold text-charcoal sm:text-sm">
                            {branchTitle}
                          </span>
                          {loc.departments && loc.departments.length > 0 && loc.departments.length < 3 && (
                            <span className="hidden shrink-0 rounded-md bg-[#F4F4F5] px-2 py-0.5 text-[10px] font-semibold text-[#52525B] sm:inline-block">
                              {loc.departments.join(' · ')}
                            </span>
                          )}
                          {isExpanded ? (
                            <ChevronUp className="ml-auto h-4 w-4 shrink-0 text-[#52525B]" />
                          ) : (
                            <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-[#52525B]" />
                          )}
                        </button>

                        {storeLocationsDraft.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeStoreBranchLocation(idx)}
                            aria-label={`Remove ${branchTitle}`}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#FECACA] bg-white text-[#B91C1C] transition hover:bg-[#FEF2F2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Expanded Full Editor Panel */}
                      {isExpanded && (
                        <div className="space-y-3 border-t border-[#E5E7EB] bg-background p-4">
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                                Branch Name
                              </label>
                              <input
                                value={loc.name}
                                onChange={(e) =>
                                  patchStoreBranchLocation(idx, { name: e.target.value })
                                }
                                placeholder="e.g. Megenagna Branch"
                                className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                                Building / Floor
                              </label>
                              <input
                                value={loc.buildingFloor}
                                onChange={(e) =>
                                  patchStoreBranchLocation(idx, { buildingFloor: e.target.value })
                                }
                                placeholder="e.g. Genet Commercial Ctr, 2F"
                                className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                                Shop Number (Optional)
                              </label>
                              <input
                                value={loc.shopNumber}
                                onChange={(e) =>
                                  patchStoreBranchLocation(idx, { shopNumber: e.target.value })
                                }
                                placeholder="Leave blank if none"
                                className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                                City / Area
                              </label>
                              <input
                                value={loc.cityArea}
                                onChange={(e) =>
                                  patchStoreBranchLocation(idx, { cityArea: e.target.value })
                                }
                                placeholder="e.g. Addis Ababa"
                                className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                                Map / Location Link
                              </label>
                              <input
                                value={loc.mapsUrl}
                                onChange={(e) =>
                                  patchStoreBranchLocation(idx, { mapsUrl: e.target.value })
                                }
                                placeholder="https://www.google.com/maps/..."
                                className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                                Store Call Number
                              </label>
                              <input
                                value={loc.phone}
                                onChange={(e) =>
                                  patchStoreBranchLocation(idx, { phone: e.target.value })
                                }
                                placeholder="e.g. 0917229698"
                                className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] font-semibold text-[#52525B]">
                                Departments:
                              </span>
                              {(['Women', 'Men', 'Kids'] as BranchDepartment[]).map((dep) => {
                                const selected = (loc.departments ?? []).includes(dep);
                                return (
                                  <button
                                    key={`loc-${idx}-dep-${dep}`}
                                    type="button"
                                    onClick={() => {
                                      const current = loc.departments ?? [];
                                      const next = current.includes(dep)
                                        ? current.filter((d) => d !== dep)
                                        : [...current, dep];
                                      patchStoreBranchLocation(idx, {
                                        departments:
                                          next.length > 0 && next.length < 3 ? next : undefined,
                                      });
                                    }}
                                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                                      selected
                                        ? 'border-charcoal bg-charcoal text-white'
                                        : 'border-[#E5E7EB] bg-white text-[#52525B] hover:border-charcoal'
                                    }`}
                                  >
                                    {dep}
                                  </button>
                                );
                              })}
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  patchStoreBranchLocation(idx, {
                                    coords: b.coords,
                                    mapsUrl: b.mapsUrl || DEFAULT_MEGENAGNA_STORE_LOCATION.mapsUrl,
                                  });
                                  onToast('info', 'Copied active map pin link to this branch.');
                                }}
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[11px] font-semibold text-charcoal hover:border-accent-strong"
                              >
                                <MapPin className="h-3 w-3 text-accent-strong" />
                                <span>Copy Active Map Pin</span>
                              </button>
                            </div>
                          </div>

                          <div className="rounded-lg border border-[#E5E7EB] bg-charcoal px-3.5 py-2.5 text-white">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0 space-y-0.5 text-[11px]">
                                <p className="font-bold text-accent-strong">
                                  Footer Card Preview{preview.branchName ? ` · ${preview.branchName}` : ''}
                                </p>
                                {preview.buildingLine && (
                                  <p className="font-semibold text-white">{preview.buildingLine}</p>
                                )}
                                {preview.secondaryLine && (
                                  <p className="text-[#A1A1AA]">{preview.secondaryLine}</p>
                                )}
                                {!preview.buildingLine && !preview.secondaryLine && (
                                  <p className="text-[#71717A]">
                                    Add building/floor or city/area above to show address lines.
                                  </p>
                                )}
                              </div>
                              {preview.mapsUrl && (
                                <span className="shrink-0 rounded-md bg-charcoal px-2.5 py-1 text-[10px] font-bold text-white">
                                  Location
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 3. Department Hours & Pickup Settings (Collapsible below Saved Branches) */}
            <section className="overflow-hidden rounded-2xl border border-border bg-white">
              <button
                type="button"
                onClick={() => setShowLegacyDeptDetails((prev) => !prev)}
                className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-background sm:px-5"
              >
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold text-charcoal">
                    {editingBranchTab} · {isEn ? 'Hours & Pickup Settings' : 'የስራ ሰዓት እና መውሰጃ ቅንብር'}
                  </h2>
                  <p className="truncate text-xs text-[#71717A]">
                    {isEn ? 'Hours' : 'ሰዓት'}: {b.hours || 'Mon–Sun · 9 AM–9 PM'}
                  </p>
                </div>
                {showLegacyDeptDetails ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-[#52525B]" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-[#52525B]" />
                )}
              </button>

              {showLegacyDeptDetails && (
                <div className="space-y-4 border-t border-border p-5">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleApplySharedToAll('location')}
                      className="min-h-[36px] rounded-xl border border-border bg-background px-3 text-xs font-semibold text-charcoal hover:border-accent-strong"
                    >
                      Apply to All 3 Branches
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#52525B]">Branch Title</label>
                      <input
                        value={b.title}
                        onChange={(e) => patchBranch({ title: e.target.value })}
                        className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#52525B]">Street Address</label>
                      <input
                        value={b.address}
                        onChange={(e) => patchBranch({ address: e.target.value })}
                        className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#52525B]">Landmark Note</label>
                      <input
                        value={b.landmark}
                        onChange={(e) => patchBranch({ landmark: e.target.value })}
                        className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#52525B]">Opening Hours</label>
                      <input
                        value={b.hours}
                        onChange={(e) => patchBranch({ hours: e.target.value })}
                        className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: Delivery Pricing & Area Rates */}
        {isOwner && subTab === 'delivery' && (
          <div className="space-y-4">
            <section className="rounded-2xl border border-border bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DCFCE7] text-success">
                    <Truck className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <h2 className="text-sm font-bold text-charcoal sm:text-base">
                        Belika {editingBranchTab} · {isEn ? 'Delivery Pricing' : 'የማድረሻ ዋጋ'}
                      </h2>
                      <span className="text-[11px] font-semibold text-success">
                        · {isEn ? 'Exact Fee Pricing' : 'ትክክለኛ ዋጋ'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#71717A]">
                      {isEn
                        ? 'Configure Addis Ababa area rates for exact checkout fees.'
                        : 'ለአዲስ አበባ አካባቢዎች ትክክለኛ የማድረሻ ዋጋ ያስተካክሉ።'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleApplySharedToAll('delivery')}
                  className="min-h-[38px] whitespace-nowrap rounded-xl border border-border bg-background px-3 text-xs font-semibold text-charcoal hover:border-success"
                >
                  {isEn ? 'Copy to All 3 Branches' : 'ለ3ቱም ቅርንጫፎች ቅዳ'}
                </button>
              </div>

              {/* Primary Flat Rate & Free Delivery Threshold */}
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E5E7EB] bg-background p-4">
                  <label className="mb-1 block text-xs font-bold text-charcoal">
                    Default Addis Ababa Flat Rate (ETB)
                  </label>
                  <p className="mb-2.5 text-[11px] text-[#71717A]">
                    Standard delivery fee applied to addresses without a specific area rate.
                  </p>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-[#71717A]">
                      ETB
                    </span>
                    <input
                      type="number"
                      value={currentDeliveryPricing.flatRate ?? 150}
                      onChange={(e) =>
                        patchDeliveryPricing({ flatRate: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="min-h-[42px] w-full rounded-xl border border-[#E5E7EB] bg-white pl-12 pr-3 font-mono text-xs font-bold text-charcoal focus:border-success focus:outline-none"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-background p-4">
                  <label className="mb-1 block text-xs font-bold text-charcoal">
                    Free Addis Delivery Threshold (ETB)
                  </label>
                  <p className="mb-2.5 text-[11px] text-[#71717A]">
                    Orders meeting or exceeding this subtotal receive free delivery in Addis Ababa.
                  </p>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-[#71717A]">
                      ETB
                    </span>
                    <input
                      type="number"
                      value={currentDeliveryPricing.freeThreshold ?? 5000}
                      onChange={(e) =>
                        patchDeliveryPricing({ freeThreshold: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="min-h-[42px] w-full rounded-xl border border-[#E5E7EB] bg-white pl-12 pr-3 font-mono text-xs font-bold text-charcoal focus:border-success focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Area & Condominium Preset Rates */}
              <div className="mt-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-charcoal">
                      Exact Area &amp; Condominium Rates
                    </h3>
                    <p className="text-[11px] text-[#71717A]">
                      When customers choose these presets or search matching locations, checkout displays the exact fee with no &ldquo;Est.&rdquo; prefix.
                    </p>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-[#52525B] tabular-nums">
                    {Object.keys(currentDeliveryPricing.areaRates ?? {}).length} {isEn ? 'areas' : 'አካባቢዎች'}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {Object.entries(currentDeliveryPricing.areaRates ?? {}).map(([area, rate]) => (
                    <div
                      key={area}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-background p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold capitalize text-charcoal truncate">{area}</p>
                        <p className="font-mono text-[11px] text-success font-bold">
                          ETB {rate.toLocaleString('en-US')}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          value={rate}
                          onChange={(e) => updateAreaRate(area, Math.max(0, Number(e.target.value) || 0))}
                          className="h-8 w-20 rounded-lg border border-[#E5E7EB] bg-white px-2 font-mono text-xs text-charcoal text-right focus:border-success focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => removeAreaRate(area)}
                          aria-label={`Remove ${area}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#FECACA] bg-white text-[#B91C1C] hover:bg-[#FEF2F2]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add New Area Rate Form */}
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-background p-3">
                  <input
                    value={newAreaName}
                    onChange={(e) => setNewAreaName(e.target.value)}
                    placeholder="Area / Condominium (e.g. Bole Atlas, Summit, Goro)"
                    className="min-h-[38px] flex-1 min-w-[180px] rounded-lg border border-border bg-white px-3 text-xs text-charcoal focus:border-success focus:outline-none"
                  />
                  <div className="relative w-28">
                    <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-[11px] text-[#71717A]">
                      ETB
                    </span>
                    <input
                      type="number"
                      value={newAreaRate}
                      onChange={(e) => setNewAreaRate(e.target.value)}
                      placeholder="180"
                      className="min-h-[38px] w-full rounded-lg border border-border bg-white pl-9 pr-2 font-mono text-xs font-bold text-charcoal focus:border-success focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddAreaRate}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-charcoal px-3.5 text-xs font-semibold text-white transition hover:bg-success"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Area Rate</span>
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: Banks & Payments (Compact 1-Line Accordion Rows for All 8 Approved Methods) */}
        {isOwner && subTab === 'payments' && (() => {
          const activeCount = PAYMENT_CATALOG.filter((p) => getMethodActive(p.id)).length;

          return (
            <section className="space-y-4">
              <div className="overflow-hidden rounded-2xl border border-border bg-white">
                <div className="flex w-full flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-background text-charcoal">
                      <CreditCard className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h2 className="text-sm font-bold text-charcoal sm:text-base">
                          {isEn ? 'Banks & Payment Accounts' : 'ባንኮች እና የክፍያ መለያዎች'}
                        </h2>
                        <span className="font-mono text-[11px] font-bold text-success tabular-nums">
                          · {activeCount} {isEn ? 'Active' : 'ንቁ'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#71717A]">
                        Belika {editingBranchTab} · {isEn ? 'Tap any method to edit account # or logo.' : 'ቁጥር ወይም ሎጎ ለማስተካከል ይንኩ።'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleApplySharedToAll('payments')}
                    className="min-h-[38px] whitespace-nowrap rounded-xl border border-border bg-background px-3 text-xs font-semibold text-charcoal hover:border-accent-strong"
                  >
                    {isEn ? 'Copy to All 3 Branches' : 'ለ3ቱም ቅርንጫፎች ቅዳ'}
                  </button>
                </div>

                <div className="divide-y divide-border border-t border-border">
                  {PAYMENT_CATALOG.map((entry) => {
                    const id = entry.id;
                    const account = getMethodAccount(id);
                    const accountName = getMethodAccountName(id);
                    const customLogo = b.paymentLogos?.[id];
                    const isCod = id === 'cod';
                    const isChapa = id === 'chapa';
                    const needsAccount = !isCod && !account.trim();
                    const active = !needsAccount && getMethodActive(id);
                    const isExpanded = expandedPaymentId === id;

                    return (
                      <div key={id} className="bg-white">
                        {/* Compact 1-Line Accordion Row */}
                        <div className="flex items-center justify-between gap-2.5 px-4 py-3 transition-colors hover:bg-background/60 sm:px-5">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() => setExpandedPaymentId(isExpanded ? null : id)}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                          >
                            <PaymentLogoBadge
                              method={id}
                              customLogoUrl={customLogo}
                              variant="chip"
                              size="sm"
                              className="h-9 w-14 shrink-0 rounded-lg px-2 py-1"
                              imgClassName="max-h-[22px]"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-charcoal sm:text-sm">
                                {entry.name}
                              </p>
                              <p
                                className={`truncate text-[11px] ${
                                  needsAccount
                                    ? 'font-semibold text-accent-strong'
                                    : 'font-mono text-[#71717A]'
                                }`}
                              >
                                {isCod
                                  ? 'Pay on delivery / pickup'
                                  : account.trim()
                                    ? account
                                    : 'Tap to add account #'}
                              </p>
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              disabled={needsAccount}
                              onClick={() => toggleMethodActive(id)}
                              aria-disabled={needsAccount}
                              className={`min-h-[30px] rounded-lg px-2.5 text-[11px] font-bold transition ${
                                needsAccount
                                  ? 'cursor-not-allowed border border-border bg-background text-[#A1A1AA]'
                                  : active
                                    ? 'bg-success text-white hover:bg-[#15803D]'
                                    : 'border border-border bg-white text-[#52525B] hover:border-charcoal'
                              }`}
                            >
                              {active ? 'Active' : 'Inactive'}
                            </button>

                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              aria-label={isExpanded ? `Collapse ${entry.name}` : `Expand ${entry.name}`}
                              onClick={() => setExpandedPaymentId(isExpanded ? null : id)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#52525B] hover:bg-background hover:text-charcoal"
                            >
                              {isExpanded ? (
                                <ChevronUp className="h-4 w-4" />
                              ) : (
                                <ChevronDown className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Expanded Account & Logo Editor */}
                        {isExpanded && (
                          <div className="space-y-3 border-t border-border bg-background p-4 sm:px-5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span className="text-[#71717A]">{entry.nameAm}</span>
                              <span
                                className={`font-semibold ${
                                  active
                                    ? 'text-success'
                                    : needsAccount
                                      ? 'text-accent-strong'
                                      : 'text-[#71717A]'
                                }`}
                              >
                                {active
                                  ? 'Active in Checkout'
                                  : needsAccount
                                    ? 'Add an account number to activate'
                                    : 'Hidden at Checkout'}
                              </span>
                            </div>

                            {!isCod ? (
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                  <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                                    Account / Merchant Number
                                  </label>
                                  <input
                                    value={account}
                                    onChange={(e) => setMethodAccount(id, e.target.value)}
                                    placeholder={
                                      id === 'telebirr'
                                        ? '+251 9... / Telebirr account'
                                        : id === 'cbe'
                                          ? '1000... CBE account'
                                          : isChapa
                                            ? 'Chapa merchant / account number'
                                            : `${entry.shortName} account number`
                                    }
                                    className="min-h-[38px] w-full rounded-xl border border-border bg-white px-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                                  />
                                </div>

                                <div>
                                  <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                                    Account Holder / Business Name
                                  </label>
                                  <input
                                    value={accountName}
                                    onChange={(e) => setMethodAccountName(id, e.target.value)}
                                    placeholder="Belika Online Store PLC"
                                    className="min-h-[38px] w-full rounded-xl border border-border bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                                  />
                                </div>
                              </div>
                            ) : (
                              <p className="rounded-xl border border-border bg-white p-3 text-xs text-[#52525B]">
                                Cash on Delivery is available directly for Addis Ababa couriers &amp; store pickup when toggled Active.
                              </p>
                            )}

                            {/* Optional Custom Logo Upload Override */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              {customLogo ? (
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-success">
                                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-success" />
                                  Custom logo active
                                </span>
                              ) : (
                                <span className="text-[11px] text-[#71717A]">Official logo active</span>
                              )}

                              <div className="flex items-center gap-1.5">
                                <label className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-white px-3 text-[11px] font-semibold text-charcoal hover:border-accent-strong">
                                  <ImagePlus className="h-3.5 w-3.5 text-accent-strong" />
                                  <span>{customLogo ? 'Change Custom Logo' : 'Upload Custom Logo'}</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => void handleUploadPaymentLogo(id, e)}
                                    className="sr-only"
                                  />
                                </label>

                                {customLogo && (
                                  <button
                                    type="button"
                                    onClick={() => handleResetPaymentLogo(id)}
                                    className="inline-flex min-h-[32px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#FECACA] bg-white px-2.5 text-[11px] font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
                                    title="Revert to official logo"
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                    <span>Use Official Logo</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })()}

        {/* TAB 3: Channels & Store Call Number */}
        {isOwner && subTab === 'social' && (
          <section className="space-y-4 rounded-2xl border border-border bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3.5">
              <div>
                <h2 className="text-sm font-bold text-charcoal">
                  {editingBranchTab} · Store Call Number, Telegram & TikTok
                </h2>
                <p className="text-xs text-[#71717A]">
                  Customer Support runs in-app. Empty TikTok URLs are hidden from storefront links.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleApplySharedToAll('contacts')}
                className="min-h-[36px] rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal hover:border-accent-strong"
              >
                Copy Store Call Number to All 3 Branches
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#52525B]">
                  <Phone className="h-3.5 w-3.5" />
                  <span>Store Call Number (Sales & Branch Desk)</span>
                </label>
                <input
                  value={b.salesPhone}
                  onChange={(e) => patchBranch({ salesPhone: e.target.value })}
                  placeholder="0917229698"
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#52525B]">
                  <TelegramIcon className="h-4 w-4 text-[#0088cc]" />
                  <span>{editingBranchTab} Telegram Broadcast Channel URL</span>
                </label>
                <div className="relative">
                  <input
                    value={b.telegramChannel}
                    onChange={(e) => patchBranch({ telegramChannel: e.target.value })}
                    placeholder={`https://t.me/Belika${editingBranchTab.toLowerCase()}`}
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-background pr-20 pl-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                  {b.telegramChannel && (
                    <a
                      href={b.telegramChannel}
                      target="_blank"
                      rel="noreferrer"
                      className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg bg-[#0088cc]/10 px-2 py-1 text-[11px] font-bold text-[#0088cc] hover:bg-[#0088cc]/20"
                    >
                      Open
                    </a>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-[#71717A]">
                  Public broadcast channel where approved {editingBranchTab} drops are published.
                </p>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#52525B]">
                  <TelegramIcon className="h-4 w-4 text-[#0088cc]" />
                  <span>{editingBranchTab} Channel ID (Numeric)</span>
                </label>
                <input
                  value={b.telegramChannelId || ''}
                  onChange={(e) => patchBranch({ telegramChannelId: e.target.value })}
                  placeholder="-100..."
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-[#71717A]">
                  Telegram channel ID used by the bot for auto AI sync and 1-tap product publishing.
                </p>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#52525B]">
                  <TelegramIcon className="h-4 w-4 text-[#0088cc]" />
                  <span>{editingBranchTab} Customer Support Bot Link</span>
                </label>
                <div className="relative">
                  <input
                    value={b.telegramSupport || ''}
                    onChange={(e) => patchBranch({ telegramSupport: e.target.value })}
                    placeholder={`https://t.me/Belikastore_bot?start=support_${editingBranchTab.toLowerCase()}`}
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-background pr-20 pl-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                  {b.telegramSupport && (
                    <a
                      href={b.telegramSupport}
                      target="_blank"
                      rel="noreferrer"
                      className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg bg-[#0088cc]/10 px-2 py-1 text-[11px] font-bold text-[#0088cc] hover:bg-[#0088cc]/20"
                    >
                      Test
                    </a>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-[#71717A]">
                  Opens 2-way bot chat directly routed to this department.
                </p>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#52525B]">
                  <TikTokIcon className="h-4 w-4 text-charcoal" />
                  <span>TikTok Account URL</span>
                </label>
                <div className="relative">
                  <input
                    value={b.tiktokUrl}
                    onChange={(e) => patchBranch({ tiktokUrl: e.target.value })}
                    placeholder="https://www.tiktok.com/@belika"
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-background pr-20 pl-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                  {b.tiktokUrl && (
                    <a
                      href={b.tiktokUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg bg-charcoal/10 px-2 py-1 text-[11px] font-bold text-charcoal hover:bg-charcoal/20"
                    >
                      Test
                    </a>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-[#71717A]">
                  Optional TikTok video link for brand highlights.
                </p>
              </div>
            </div>

            {/* Owner Live Telegram Operations Card */}
            {isOwner && (
              <div className="mt-4 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-4 text-xs text-charcoal">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BAE6FD] pb-3">
                  <div className="flex items-center gap-2">
                    <TelegramIcon className="h-4.5 w-4.5 text-[#0088cc]" />
                    <span className="font-bold text-[#0369A1]">
                      Telegram Ops Center (@{tgOps?.botUsername || 'Belikastore_bot'})
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={tgOpsBusy !== null}
                      onClick={() => void handleSendTgTest()}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#0088cc] bg-white px-2.5 font-bold text-[#0088cc] hover:bg-[#0088cc]/10 disabled:opacity-50"
                    >
                      <span>{tgOpsBusy === 'test' ? 'Sending…' : 'Test Staff Ops'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={tgOpsBusy !== null}
                      onClick={() => void handleSyncTgNow()}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#0088cc] px-2.5 font-bold text-white hover:bg-[#0369A1] disabled:opacity-50"
                    >
                      <span>{tgOpsBusy === 'sync' ? 'Syncing…' : 'Sync Channels Now'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={tgOpsBusy !== null}
                      onClick={() => void handleToggleTgWebhook()}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#BAE6FD] bg-white px-2.5 font-semibold text-[#334155] hover:bg-background disabled:opacity-50"
                    >
                      <span>
                        {tgOpsBusy === 'webhook'
                          ? 'Updating…'
                          : tgOps?.webhookActive
                            ? 'Switch to Polling'
                            : 'Register Webhook'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div className="rounded-lg bg-white p-2.5 border border-[#BAE6FD]">
                    <span className="block text-[10px] font-semibold uppercase text-[#71717A]">
                      Bot Status
                    </span>
                    <span className="font-bold text-charcoal">
                      {tgOps?.botConfigured ? '✅ Active & Configured' : '⚠️ Missing Secrets'}
                    </span>
                  </div>
                  <div className="rounded-lg bg-white p-2.5 border border-[#BAE6FD]">
                    <span className="block text-[10px] font-semibold uppercase text-[#71717A]">
                      Staff Ops Chat
                    </span>
                    <span className="font-mono font-bold text-charcoal">
                      {tgOps?.staffChatId || '-5534286790'}
                    </span>
                  </div>
                  <div className="rounded-lg bg-white p-2.5 border border-[#BAE6FD]">
                    <span className="block text-[10px] font-semibold uppercase text-[#71717A]">
                      Sync Mode
                    </span>
                    <span className="font-semibold text-charcoal">
                      {tgOps?.webhookActive ? 'Webhook (Live push)' : 'Long-Polling (Active in dev)'}
                    </span>
                    {(tgOps?.pendingUpdates ?? 0) > 0 && (
                      <span className="mt-0.5 block text-[10px] font-semibold text-[#B45309]">
                        {tgOps?.pendingUpdates} pending update(s)
                      </span>
                    )}
                  </div>
                </div>
                {tgOps?.lastErrorMessage && (
                  <p className="mt-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1.5 text-[11px] font-medium text-[#991B1B]">
                    Webhook error: {tgOps.lastErrorMessage} — switch to Polling in dev preview to receive posts immediately.
                  </p>
                )}
              </div>
            )}
          </section>
        )}

        {/* TAB 3B: Hero Banner, Trending & Outfit Pairings */}
        {isOwner && subTab === 'hero' && (() => {
          const deptProducts = products.filter(
            (p) =>
              p.department === editingBranchTab &&
              p.status !== 'draft' &&
              isProductPubliclyApproved(p),
          );
          const selectedTrending = Array.isArray(b.heroTrendingIds) ? b.heroTrendingIds : [];
          const selectedPairings = Array.isArray(b.heroPairingIds) ? b.heroPairingIds : [];

          const announcementDraft: StorefrontAnnouncementConfig = {
            ...DEFAULT_STOREFRONT_ANNOUNCEMENT,
            ...(branchDrafts.Women?.storefrontAnnouncement ?? {}),
          };
          const rawPromoCards = Array.isArray(branchDrafts.Women?.heroPromoCards)
            ? branchDrafts.Women.heroPromoCards
            : [];
          const promoCardsDraft: StorefrontPromoCardConfig[] = DEFAULT_HERO_PROMO_CARDS.map((def) => {
            const found = rawPromoCards.find((c) => c && c.id === def.id);
            return found ? { ...def, ...found } : { ...def };
          });

          const updateAnnouncement = (patch: Partial<StorefrontAnnouncementConfig>) => {
            patchAllBranches({
              storefrontAnnouncement: { ...announcementDraft, ...patch },
            });
          };

          const updatePromoCard = (
            cardId: StorefrontPromoCardConfig['id'],
            patch: Partial<StorefrontPromoCardConfig>,
          ) => {
            patchAllBranches({
              heroPromoCards: promoCardsDraft.map((card) =>
                card.id === cardId ? { ...card, ...patch } : card,
              ),
            });
          };

          const getScheduleBadge = (enabled: boolean, startDate?: string, endDate?: string) => {
            if (!enabled) {
              return { label: 'Hidden', cls: 'bg-[#F4F4F5] text-[#71717A]' };
            }
            if (isWithinScheduleWindow(startDate, endDate)) {
              return {
                label: startDate || endDate ? 'Live (Scheduled)' : 'Live',
                cls: 'bg-[#DCFCE7] text-success',
              };
            }
            return { label: 'Scheduled / Ended', cls: 'bg-[#FEF3C7] text-[#92400E]' };
          };

          const annBadge = getScheduleBadge(
            announcementDraft.enabled,
            announcementDraft.startDate,
            announcementDraft.endDate,
          );

          const realUploadedCount = products.filter((p) => !isMockupProduct(p.id)).length;
          const demoMockupCount = products.filter((p) => isMockupProduct(p.id)).length;
          const hideDemoActive = Boolean(announcementDraft.hideDemoProducts);

          return (
            <div className="space-y-5">
            {/* Storefront Catalog Visibility: Hide Demo Products */}
            <section className="rounded-2xl border border-border bg-white p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-accent-soft text-accent-strong">
                      <EyeOff className="h-4 w-4" />
                    </span>
                    <h2 className="text-sm font-bold text-charcoal">
                      {isEn ? 'Storefront Catalog Mode' : 'የመደብር እቃዎች ማሳያ ሁኔታ'}
                    </h2>
                    <span
                      className={`text-[11px] font-bold ${
                        hideDemoActive ? 'text-success' : 'text-accent-strong'
                      }`}
                    >
                      · {hideDemoActive
                        ? isEn
                          ? 'Real Products Only'
                          : 'እውነተኛ እቃዎች ብቻ'
                        : isEn
                          ? 'Showing Demo + Real'
                          : 'ናሙና እና እውነተኛ እየታዩ ነው'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#52525B]">
                    {demoMockupCount === 0
                      ? isEn
                        ? `All ${realUploadedCount} catalog products are live, editable, and removable from Inventory.`
                        : `ሁሉም ${realUploadedCount} የመደብር እቃዎች ቀጥታ፣ ሊታረሙ እና ሊሰረዙ የሚችሉ ናቸው።`
                      : isEn
                        ? `Hide all ${demoMockupCount} built-in demo items so shoppers only see your ${realUploadedCount} real uploaded products.`
                        : `ደንበኞች የእርስዎን ${realUploadedCount} እውነተኛ እቃዎች ብቻ እንዲያዩ ${demoMockupCount} የሙከራ ናሙና እቃዎችን ይደብቁ።`}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={savingBranches}
                  onClick={() => void handleToggleHideDemoProducts(!hideDemoActive)}
                  className={`inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-xs font-bold transition-colors disabled:opacity-50 ${
                    hideDemoActive
                      ? 'border border-success/30 bg-[#ECFDF5] text-success hover:bg-[#D1FAE5]'
                      : 'bg-accent-strong text-white hover:bg-accent-strong-hover'
                  }`}
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>
                    {hideDemoActive
                      ? isEn
                        ? 'Demo Hidden (Tap to Show)'
                        : 'ናሙና ተደብቋል (ለማሳየት ይንኩ)'
                      : isEn
                        ? 'Hide Demo Products'
                        : 'የሙከራ እቃዎችን ደብቅ'}
                  </span>
                </button>
              </div>
            </section>

            {/* Top Announcement Bar & Mini Promo Cards Editor (Global Storefront) */}
            <section className="space-y-5 rounded-2xl border border-border bg-white p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3.5">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-charcoal">
                    Top Announcement Bar &amp; Promo Cards
                  </h2>
                  <p className="text-xs text-[#71717A]">
                    Edit the storefront top strip and the 3 small promo cards (Sale, Free delivery, BELIKA10) with optional start and end dates. Tap “Save Store Settings” below to publish.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    patchAllBranches({
                      storefrontAnnouncement: { ...DEFAULT_STOREFRONT_ANNOUNCEMENT },
                      heroPromoCards: DEFAULT_HERO_PROMO_CARDS.map((card) => ({ ...card })),
                    })
                  }
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal hover:border-accent-strong"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Defaults</span>
                </button>
              </div>

              {/* A. Top Announcement Bar */}
              <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-background p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xs font-bold text-charcoal">Top Announcement Bar</h3>
                    <span
                      className={`text-[11px] font-bold ${
                        !announcementDraft.enabled
                          ? 'text-[#71717A]'
                          : isWithinScheduleWindow(announcementDraft.startDate, announcementDraft.endDate)
                            ? 'text-success'
                            : 'text-accent-strong'
                      }`}
                    >
                      · {annBadge.label}
                    </span>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-charcoal">
                    <input
                      type="checkbox"
                      checked={announcementDraft.enabled}
                      onChange={(e) => updateAnnouncement({ enabled: e.target.checked })}
                      className="h-4 w-4 rounded border-[#D4D4D8] accent-charcoal"
                    />
                    <span>Show bar</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      Desktop Text (English)
                    </label>
                    <input
                      type="text"
                      value={announcementDraft.textEn}
                      onChange={(e) => updateAnnouncement({ textEn: e.target.value })}
                      placeholder={DEFAULT_STOREFRONT_ANNOUNCEMENT.textEn}
                      className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      Desktop Text (Amharic)
                    </label>
                    <input
                      type="text"
                      value={announcementDraft.textAm}
                      onChange={(e) => updateAnnouncement({ textAm: e.target.value })}
                      placeholder={DEFAULT_STOREFRONT_ANNOUNCEMENT.textAm}
                      className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      Mobile Short Text (English)
                    </label>
                    <input
                      type="text"
                      value={announcementDraft.mobileTextEn ?? ''}
                      onChange={(e) => updateAnnouncement({ mobileTextEn: e.target.value })}
                      placeholder={DEFAULT_STOREFRONT_ANNOUNCEMENT.mobileTextEn}
                      className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      Mobile Short Text (Amharic)
                    </label>
                    <input
                      type="text"
                      value={announcementDraft.mobileTextAm ?? ''}
                      onChange={(e) => updateAnnouncement({ mobileTextAm: e.target.value })}
                      placeholder={DEFAULT_STOREFRONT_ANNOUNCEMENT.mobileTextAm}
                      className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      Promo Code Button (optional)
                    </label>
                    <input
                      type="text"
                      value={announcementDraft.promoCode ?? ''}
                      onChange={(e) =>
                        updateAnnouncement({ promoCode: e.target.value.toUpperCase() })
                      }
                      placeholder="BELIKA10 (leave blank to hide)"
                      className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 font-mono text-xs font-semibold uppercase text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      Start Date (optional)
                    </label>
                    <input
                      type="date"
                      value={announcementDraft.startDate ?? ''}
                      onChange={(e) => updateAnnouncement({ startDate: e.target.value })}
                      className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#52525B]">
                      End Date (optional)
                    </label>
                    <input
                      type="date"
                      value={announcementDraft.endDate ?? ''}
                      onChange={(e) => updateAnnouncement({ endDate: e.target.value })}
                      className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* B. Three Editable Hero Mini Promo Cards */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-charcoal">
                  Small Promo Cards (under Hero)
                </h3>
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                  {promoCardsDraft.map((card) => {
                    const cardMeta =
                      card.id === 'sale'
                        ? { slot: 'Card 1 · Orange', swatch: 'bg-accent text-charcoal' }
                        : card.id === 'free-delivery'
                          ? { slot: 'Card 2 · Neutral', swatch: 'bg-border text-charcoal' }
                          : { slot: 'Card 3 · Charcoal Code', swatch: 'bg-charcoal text-white' };
                    const cardBadge = getScheduleBadge(
                      card.enabled,
                      card.startDate,
                      card.endDate,
                    );
                    const defCard =
                      DEFAULT_HERO_PROMO_CARDS.find((d) => d.id === card.id) ??
                      DEFAULT_HERO_PROMO_CARDS[0];
                    return (
                      <div
                        key={`promo-card-edit-${card.id}`}
                        className="space-y-2.5 rounded-xl border border-[#E5E7EB] bg-background p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${cardMeta.swatch}`}
                            >
                              {cardMeta.slot}
                            </span>
                            <span
                              className={`text-[11px] font-bold ${
                                !card.enabled
                                  ? 'text-[#71717A]'
                                  : isWithinScheduleWindow(card.startDate, card.endDate)
                                    ? 'text-success'
                                    : 'text-accent-strong'
                              }`}
                            >
                              · {cardBadge.label}
                            </span>
                          </div>
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-charcoal">
                            <input
                              type="checkbox"
                              checked={card.enabled}
                              onChange={(e) =>
                                updatePromoCard(card.id, { enabled: e.target.checked })
                              }
                              className="h-3.5 w-3.5 rounded border-[#D4D4D8] accent-charcoal"
                            />
                            <span>Show</span>
                          </label>
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                          <div>
                            <label className="mb-0.5 block text-[10.5px] font-semibold text-[#52525B]">
                              Title (English)
                            </label>
                            <input
                              type="text"
                              value={card.titleEn}
                              onChange={(e) =>
                                updatePromoCard(card.id, { titleEn: e.target.value })
                              }
                              placeholder={defCard.titleEn}
                              className="min-h-[38px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-0.5 block text-[10.5px] font-semibold text-[#52525B]">
                              Title (Amharic)
                            </label>
                            <input
                              type="text"
                              value={card.titleAm}
                              onChange={(e) =>
                                updatePromoCard(card.id, { titleAm: e.target.value })
                              }
                              placeholder={defCard.titleAm}
                              className="min-h-[38px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-0.5 block text-[10.5px] font-semibold text-[#52525B]">
                              Subtitle (English)
                            </label>
                            <input
                              type="text"
                              value={card.subtitleEn}
                              onChange={(e) =>
                                updatePromoCard(card.id, { subtitleEn: e.target.value })
                              }
                              placeholder={defCard.subtitleEn}
                              className="min-h-[38px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-0.5 block text-[10.5px] font-semibold text-[#52525B]">
                              Subtitle (Amharic)
                            </label>
                            <input
                              type="text"
                              value={card.subtitleAm}
                              onChange={(e) =>
                                updatePromoCard(card.id, { subtitleAm: e.target.value })
                              }
                              placeholder={defCard.subtitleAm}
                              className="min-h-[38px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs text-charcoal focus:border-accent-strong focus:outline-none"
                            />
                          </div>
                        </div>

                        {card.id === 'promo-code' && (
                          <div>
                            <label className="mb-0.5 block text-[10.5px] font-semibold text-[#52525B]">
                              Voucher Code to Apply
                            </label>
                            <input
                              type="text"
                              value={card.promoCode ?? ''}
                              onChange={(e) =>
                                updatePromoCard(card.id, {
                                  promoCode: e.target.value.toUpperCase(),
                                })
                              }
                              placeholder="BELIKA10"
                              className="min-h-[38px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 font-mono text-xs font-semibold uppercase text-charcoal focus:border-accent-strong focus:outline-none"
                            />
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="mb-0.5 block text-[10.5px] font-semibold text-[#52525B]">
                              Start Date
                            </label>
                            <input
                              type="date"
                              value={card.startDate ?? ''}
                              onChange={(e) =>
                                updatePromoCard(card.id, { startDate: e.target.value })
                              }
                              className="min-h-[36px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2 text-[11px] text-charcoal focus:border-accent-strong focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-0.5 block text-[10.5px] font-semibold text-[#52525B]">
                              End Date
                            </label>
                            <input
                              type="date"
                              value={card.endDate ?? ''}
                              onChange={(e) =>
                                updatePromoCard(card.id, { endDate: e.target.value })
                              }
                              className="min-h-[36px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2 text-[11px] text-charcoal focus:border-accent-strong focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            <section className="space-y-5 rounded-2xl border border-border bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3.5">
                <div>
                  <h2 className="text-sm font-bold text-charcoal">
                    Belika {editingBranchTab} · Hero Banner, Trending & “Pair This With”
                  </h2>
                  <p className="text-xs text-[#71717A]">
                    Select the featured hero look, up to 3 trending picks, and up to 3 interactive outfit pairings synced live to the storefront.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    patchBranch({
                      heroFeaturedProductId: '',
                      heroTrendingIds: [],
                      heroPairingIds: [],
                    })
                  }
                  className="min-h-[36px] rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal hover:border-accent-strong"
                >
                  Reset {editingBranchTab} to Auto
                </button>
              </div>

              {deptProducts.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#E5E7EB] bg-background py-8 text-center text-xs text-[#71717A]">
                  No published products found in Belika {editingBranchTab} yet.
                </p>
              ) : (
                <>
                  {/* Hero Featured Product Picker */}
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-charcoal">
                      Hero Featured Garment
                    </label>
                    <select
                      value={b.heroFeaturedProductId ?? ''}
                      onChange={(e) => patchBranch({ heroFeaturedProductId: e.target.value })}
                      className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                    >
                      <option value="">Auto (Newest Drop in {editingBranchTab})</option>
                      {deptProducts.map((p) => (
                        <option key={`hero-feat-${p.id}`} value={p.id}>
                          {p.name} — ETB {p.price.toLocaleString('en-US')}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Trending Items Multi-Select (up to 3) */}
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold text-charcoal">
                        Trending Items in {editingBranchTab} (max 3)
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-accent-strong tabular-nums">
                        {selectedTrending.length}/3 selected
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {deptProducts.map((prod) => {
                        const idx = selectedTrending.indexOf(prod.id);
                        const active = idx !== -1;
                        return (
                          <button
                            key={`trend-pick-${prod.id}`}
                            type="button"
                            onClick={() => toggleHeroProductList('heroTrendingIds', prod.id, 3)}
                            className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                              active
                                ? 'border-charcoal bg-charcoal text-white'
                                : 'border-[#E5E7EB] bg-background text-charcoal hover:border-accent-strong'
                            }`}
                          >
                            <div className="h-11 w-9 shrink-0 overflow-hidden rounded-lg bg-white">
                              {prod.images?.[0] && (
                                <img
                                  src={prod.images[0]}
                                  alt={prod.name}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold">{prod.name}</p>
                              <p
                                className={`text-[11px] font-mono tabular-nums ${
                                  active ? 'text-accent-border' : 'text-[#52525B]'
                                }`}
                              >
                                ETB {prod.price.toLocaleString('en-US')}
                              </p>
                            </div>
                            {active && (
                              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-charcoal font-mono text-[10px] font-bold text-white tabular-nums">
                                {idx + 1}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Pair This With Outfit Suggestions (up to 3) */}
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold text-charcoal">
                        “Pair This With” Outfit Suggestions (max 3)
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-accent-strong tabular-nums">
                        {selectedPairings.length}/3 selected
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {deptProducts.map((prod) => {
                        const idx = selectedPairings.indexOf(prod.id);
                        const active = idx !== -1;
                        return (
                          <button
                            key={`pair-pick-${prod.id}`}
                            type="button"
                            onClick={() => toggleHeroProductList('heroPairingIds', prod.id, 3)}
                            className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                              active
                                ? 'border-accent-strong bg-accent-soft text-charcoal'
                                : 'border-[#E5E7EB] bg-background text-charcoal hover:border-charcoal'
                            }`}
                          >
                            <div className="h-11 w-9 shrink-0 overflow-hidden rounded-lg bg-white">
                              {prod.images?.[0] && (
                                <img
                                  src={prod.images[0]}
                                  alt={prod.name}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold">{prod.name}</p>
                              <p className="font-mono text-[11px] text-[#52525B] tabular-nums">
                                ETB {prod.price.toLocaleString('en-US')}
                              </p>
                            </div>
                            {active && (
                              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-charcoal font-mono text-[10px] font-bold text-white tabular-nums">
                                {idx + 1}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </section>
          </div>
        );
      })()}

        {/* TAB 4: Promos & Vouchers */}
        {subTab === 'promos' && (
          <section className="space-y-4 rounded-2xl border border-border bg-white p-5 sm:p-6">
            <div className="border-b border-border pb-3.5">
              <h2 className="text-sm font-bold text-charcoal">Promo & Voucher Code Manager</h2>
              <p className="text-xs text-[#71717A]">
                Create percentage or ETB checkout vouchers synced live to storefront & mobile app.
              </p>
            </div>

            <form onSubmit={handleCreatePromo} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <input
                  value={promoCodeInput}
                  onChange={(e) => setPromoCodeInput(e.target.value)}
                  placeholder={isEn ? 'CODE (BELIKA15)' : 'ኮድ (BELIKA15)'}
                  required
                  className="min-h-[44px] w-full min-w-0 rounded-xl border border-[#E5E7EB] bg-background px-3 font-mono text-xs font-bold uppercase text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                />
                <select
                  value={promoType}
                  onChange={(e) => setPromoType(e.target.value as 'percent' | 'fixed')}
                  className="min-h-[44px] w-full min-w-0 rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs font-semibold text-charcoal focus:border-accent-strong focus:outline-none"
                >
                  <option value="percent">{isEn ? '% Discount' : '% ቅናሽ'}</option>
                  <option value="fixed">{isEn ? 'ETB Fixed Off' : 'ETB ቋሚ ቅናሽ'}</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={promoType === 'percent' ? 100 : undefined}
                  value={promoValue}
                  onChange={(e) => setPromoValue(e.target.value)}
                  placeholder={isEn ? 'Value' : 'መጠን'}
                  required
                  className="min-h-[44px] w-full min-w-0 rounded-xl border border-[#E5E7EB] bg-background px-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                />
                <input
                  value={promoLabel}
                  onChange={(e) => setPromoLabel(e.target.value)}
                  placeholder={isEn ? 'Display Label (Optional)' : 'መግለጫ (አማራጭ)'}
                  className="min-h-[44px] w-full min-w-0 rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                <div className="min-w-0">
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#71717A]">
                    {isEn ? 'Min Order (ETB)' : 'ዝቅተኛ ትዕዛዝ (ETB)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={promoMinSubtotal}
                    onChange={(e) => setPromoMinSubtotal(e.target.value)}
                    placeholder="0"
                    className="min-h-[42px] w-full min-w-0 rounded-xl border border-[#E5E7EB] bg-background px-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#71717A]">
                    {isEn ? 'Expiry Date' : 'የሚያበቃበት ቀን'}
                  </label>
                  <input
                    type="date"
                    value={promoExpiresAt}
                    onChange={(e) => setPromoExpiresAt(e.target.value)}
                    className="min-h-[42px] w-full min-w-0 rounded-xl border border-[#E5E7EB] bg-background px-3 text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#71717A]">
                    {isEn ? 'Max Total Uses' : 'ጠቅላላ የአጠቃቀም ገደብ'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={promoMaxUses}
                    onChange={(e) => setPromoMaxUses(e.target.value)}
                    placeholder={isEn ? 'Unlimited' : 'ያልተገደበ'}
                    className="min-h-[42px] w-full min-w-0 rounded-xl border border-[#E5E7EB] bg-background px-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#71717A]">
                    {isEn ? 'Per Customer' : 'ለአንድ ደንበኛ'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={promoPerCustomerLimit}
                    onChange={(e) => setPromoPerCustomerLimit(e.target.value)}
                    placeholder={isEn ? 'Unlimited' : 'ያልተገደበ'}
                    className="min-h-[42px] w-full min-w-0 rounded-xl border border-[#E5E7EB] bg-background px-3 font-mono text-xs text-charcoal focus:border-accent-strong focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={!canManagePromos}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-charcoal px-4 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{isEn ? 'Add Promo' : 'ኮድ ጨምር'}</span>
                  </button>
                </div>
              </div>
            </form>

            <div className="divide-y divide-[#E5E7EB] overflow-hidden rounded-xl border border-[#E5E7EB]">
              {promos.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#71717A]">
                  {isEn ? 'No promo codes configured.' : 'ምንም የቅናሽ ኮድ አልተመዘገበም።'}
                </p>
              ) : (
                promos.map((p) => {
                  const expired = isPromoExpired(p);
                  const used = p.usedCount ?? 0;
                  const exhausted = Boolean(p.maxUses && used >= p.maxUses);
                  return (
                    <div
                      key={p.code}
                      className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-background"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-mono text-xs font-bold text-charcoal">{p.code}</span>
                          <span className="text-[11px] font-bold text-accent-strong tabular-nums">
                            · {p.type === 'percent' ? `${p.value}% Off` : `ETB ${p.value} Off`}
                          </span>
                          <span
                            className={`text-[11px] font-bold ${
                              expired || exhausted
                                ? 'text-[#B91C1C]'
                                : p.active
                                  ? 'text-success'
                                  : 'text-[#71717A]'
                            }`}
                          >
                            ·{' '}
                            {expired
                              ? isEn
                                ? 'Expired'
                                : 'ጊዜው አልፏል'
                              : exhausted
                                ? isEn
                                  ? 'Limit Reached'
                                  : 'ገደቡ ሞልቷል'
                                : p.active
                                  ? isEn
                                    ? 'Active'
                                    : 'ንቁ'
                                  : isEn
                                    ? 'Paused'
                                    : 'ቆሟል'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#71717A]">
                          {isEn ? p.label : p.labelAm || p.label}
                          {p.minSubtotal ? ` · Min ETB ${p.minSubtotal.toLocaleString()}` : ''}
                          {p.expiresAt ? ` · ${isEn ? 'Ends' : 'መጨረሻ'} ${p.expiresAt.slice(0, 10)}` : ''}
                          {p.maxUses
                            ? ` · ${used}/${p.maxUses} ${isEn ? 'used' : 'ጥቅም'}`
                            : used > 0
                              ? ` · ${used} ${isEn ? 'used' : 'ጥቅም'}`
                              : ''}
                          {p.perCustomerLimit
                            ? ` · ${p.perCustomerLimit}/${isEn ? 'customer' : 'ደንበኛ'}`
                            : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleTogglePromo(p.code)}
                          className="min-h-[34px] rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-charcoal hover:border-accent-strong"
                        >
                          {p.active ? (isEn ? 'Pause' : 'አቁም') : isEn ? 'Enable' : 'አንቃ'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePromo(p.code)}
                          aria-label={`Delete ${p.code}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* TAB 5: System Capacity & Downloads */}
        {isOwner && subTab === 'system' && (
          <section className="space-y-4">
            <div className="rounded-2xl border border-border bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div>
                  <h2 className="text-sm font-bold text-charcoal">Reports & Mobile Export</h2>
                  <p className="text-xs text-[#71717A]">
                    Download Google-Sheets-ready CSV spreadsheets or mobile Expo project source.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={exportingCsvType !== null}
                    onClick={() => void onDownloadCsvReport('sales')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-background px-3.5 text-xs font-semibold text-charcoal hover:border-accent-strong disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{exportingCsvType === 'sales' ? 'Exporting…' : 'Sales CSV'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingCsvType !== null}
                    onClick={() => void onDownloadCsvReport('inventory')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-background px-3.5 text-xs font-semibold text-charcoal hover:border-accent-strong disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{exportingCsvType === 'inventory' ? 'Exporting…' : 'Inventory CSV'}</span>
                  </button>
                  {onOpenDownloads && (
                    <button
                      type="button"
                      onClick={onOpenDownloads}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-charcoal px-4 text-xs font-semibold text-white hover:bg-accent-strong"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Expo / Project ZIP</span>
                    </button>
                  )}
                  {onOpenAuditCenter && (
                    <button
                      type="button"
                      onClick={onOpenAuditCenter}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-accent-border bg-accent-soft px-4 text-xs font-bold text-accent-strong hover:border-accent-strong"
                    >
                      <Shield className="h-3.5 w-3.5" />
                      <span>Project Audit &amp; Upgrade Center</span>
                    </button>
                  )}
                </div>
              </div>

              {systemCapacity && (
                <div className="mt-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#71717A]">
                      {systemCapacity.freeResources?.database || 'SQLite Persistent Store'}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-success tabular-nums">
                      {Math.max(1, Math.round(systemCapacity.sqliteBytes / 1024))} KB {isEn ? 'used' : 'ጥቅም ላይ የዋለ'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
                    {[
                      { label: 'Accounts', value: systemCapacity.accountsCount },
                      { label: 'Orders', value: systemCapacity.ordersCount },
                      { label: 'Shop Sales', value: systemCapacity.counts?.shopSales ?? 0 },
                      { label: 'Products', value: systemCapacity.productsCount },
                      { label: 'Notifications', value: systemCapacity.notificationsCount },
                      { label: 'Support', value: systemCapacity.supportCount },
                      { label: 'Waitlist', value: systemCapacity.waitlistCount },
                    ].map((stat) => (
                      <div key={stat.label} className="rounded-xl border border-[#E5E7EB] bg-background p-3">
                        <p className="text-[11px] text-[#71717A]">{stat.label}</p>
                        <p className="mt-0.5 font-mono text-base font-bold text-charcoal tabular-nums">
                          {stat.value}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Owner-Only Encrypted SQLite Backups (AES-256-GCM) */}
            <div className="rounded-2xl border border-border bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Database className="h-4 w-4 shrink-0 text-accent-strong" />
                    <h2 className="text-sm font-bold text-charcoal">
                      {isEn ? 'Encrypted Database Backups' : 'የተመሰጠሩ የዳታቤዝ ምትኬዎች'}
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-[#71717A]">
                    {isEn
                      ? 'Create, verify, and download AES-256 encrypted SQLite snapshots of orders, products, staff, and settings.'
                      : 'የትዕዛዞች፣ ምርቶች፣ ሰራተኞች እና ቅንብሮች በAES-256 የተመሰጠረ ምትኬ ይፍጠሩ፣ ያረጋግጡ እና ያውርዱ።'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={backupBusy !== null || !backupState?.keyConfigured}
                    onClick={() => void handleCreateEncryptedBackup()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-charcoal px-4 text-xs font-semibold text-white hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Database className="h-3.5 w-3.5" />
                    <span>
                      {backupBusy === 'create'
                        ? isEn
                          ? 'Creating…'
                          : 'በመፍጠር ላይ…'
                        : isEn
                          ? 'Create & Verify Backup'
                          : 'ምትኬ ፍጠር እና አረጋግጥ'}
                    </span>
                  </button>
                </div>
              </div>

              {backupState && !backupState.keyConfigured && (
                <div className="mt-4 rounded-xl border border-border bg-background p-3.5 text-xs text-[#52525B]">
                  {isEn
                    ? 'Set BELIKA_BACKUP_KEY (64-character hex) in server environment secrets—or run npm run backup:init-key on the server—to enable one-tap encrypted snapshots.'
                    : 'የተመሰጠረ ምትኬን ለማንቃት በሰርቨር ሚስጥራዊ ቅንብር ውስጥ BELIKA_BACKUP_KEY (64 ቁምፊ hex) ያስገቡ ወይም npm run backup:init-key ያስኪዱ።'}
                </div>
              )}

              {backupState && backupState.backups.length > 0 && (
                <div className="mt-4 space-y-2">
                  {backupState.backups.slice(0, 6).map((bk) => {
                    const sizeKb = Math.max(1, Math.round(bk.sizeBytes / 1024));
                    const isVerifiedNow = verifiedBackupFile === bk.fileName;
                    return (
                      <div
                        key={bk.fileName}
                        className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-border bg-background p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-mono text-xs font-semibold text-charcoal">
                            {bk.fileName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#71717A]">
                            {sizeKb} KB · {new Date(bk.createdAt).toLocaleString()}
                            {bk.counts
                              ? ` · ${bk.counts.products} ${isEn ? 'items' : 'ምርቶች'} / ${bk.counts.orders} ${isEn ? 'orders' : 'ትዕዛዞች'}`
                              : ''}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={backupBusy !== null || !backupState.keyConfigured}
                            onClick={() => void handleVerifyBackupFile(bk.fileName)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-border bg-white px-2.5 text-[11px] font-semibold text-charcoal hover:border-accent-strong disabled:opacity-50"
                          >
                            {isVerifiedNow ? (
                              <Check className="h-3.5 w-3.5 text-success" />
                            ) : (
                              <Shield className="h-3.5 w-3.5 text-accent-strong" />
                            )}
                            <span>
                              {backupBusy === `verify:${bk.fileName}`
                                ? isEn
                                  ? 'Checking…'
                                  : 'በማረጋገጥ ላይ…'
                                : isVerifiedNow
                                  ? isEn
                                    ? 'Verified'
                                    : 'ተረጋግጧል'
                                  : isEn
                                    ? 'Verify'
                                    : 'አረጋግጥ'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={backupBusy !== null}
                            onClick={() => void handleDownloadBackupFile(bk.fileName)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-charcoal px-2.5 text-[11px] font-semibold text-white hover:bg-accent-strong disabled:opacity-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>
                              {backupBusy === `dl:${bk.fileName}`
                                ? isEn
                                  ? 'Preparing…'
                                  : 'በማዘጋጀት ላይ…'
                                : isEn
                                  ? 'Download'
                                  : 'አውርድ'}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {backupState && backupState.keyConfigured && backupState.backups.length === 0 && (
                <p className="mt-4 text-xs text-[#71717A]">
                  {isEn
                    ? 'No encrypted snapshots saved yet. Tap "Create & Verify Backup" to save your first backup.'
                    : 'እስካሁን የተቀመጠ ምትኬ የለም። የመጀመሪያውን ለማስቀመጥ "ምትኬ ፍጠር እና አረጋግጥ" ይንኩ።'}
                </p>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
