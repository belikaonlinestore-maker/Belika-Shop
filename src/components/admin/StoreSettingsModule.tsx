import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  CreditCard,
  Database,
  Download,
  FolderClosed,
  FolderOpen,
  ImagePlus,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  Send,
  Shield,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  AuthUser,
  BranchDepartment,
  BranchInfo,
  createDefaultBankAccounts,
  DEFAULT_MEGENAGNA_STORE_LOCATION,
  ETHIOPIAN_BANKS,
  EthiopianBankId,
  formatFooterBranchLines,
  isProductPubliclyApproved,
  Language,
  normalizeStoreLocations,
  PAYMENT_CATALOG,
  PaymentMethod,
  Product,
  PromoCode,
  StoreBranchLocation,
} from '../../data/belikaCatalog';
import { DeliveryAddressMap } from '../DeliveryAddressMap';
import { PaymentLogoBadge } from '../PaymentLogoBadge';
import { GoogleMapsIcon, TelegramIcon, TikTokIcon } from '../BrandIcons';
import { fileToOptimizedDataUrl, safeReadJsonResponse } from '../../utils/imageHelper';

export type StoreControlSubTab = 'location' | 'payments' | 'social' | 'hero' | 'promos' | 'system';

export interface StoreSettingsModuleProps {
  language: Language;
  currentUser: AuthUser;
  authToken: string | null;
  branches: Record<BranchDepartment, BranchInfo>;
  products?: Product[];
  onSaveBranches: (next: Record<BranchDepartment, BranchInfo>) => Promise<{ ok: boolean; error?: string }>;
  promos: PromoCode[];
  setPromos: React.Dispatch<React.SetStateAction<PromoCode[]>>;
  initialSubTab?: StoreControlSubTab;
  onDownloadCsvReport: (reportType: 'sales' | 'inventory') => Promise<void>;
  exportingCsvType: 'sales' | 'inventory' | null;
  onOpenDownloads?: () => void;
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

export function StoreSettingsModule({
  language,
  currentUser,
  authToken,
  branches,
  products = [],
  onSaveBranches,
  promos,
  setPromos,
  initialSubTab = 'location',
  onDownloadCsvReport,
  exportingCsvType,
  onOpenDownloads,
  onToast,
}: StoreSettingsModuleProps) {
  const isOwner = currentUser.role === 'owner';

  const [subTab, setSubTab] = useState<StoreControlSubTab>(initialSubTab);
  const [editingBranchTab, setEditingBranchTab] = useState<BranchDepartment>('Women');
  const [branchDrafts, setBranchDrafts] = useState<Record<BranchDepartment, BranchInfo>>(branches);
  const [savingBranches, setSavingBranches] = useState(false);
  const [banksFolderOpen, setBanksFolderOpen] = useState(false);
  const [expandedBranchIdx, setExpandedBranchIdx] = useState<number | null>(null);
  const [activatedMapDraft, setActivatedMapDraft] = useState<StoreBranchLocation | null>(null);
  const [showLegacyDeptDetails, setShowLegacyDeptDetails] = useState(false);

  // Promo form
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoType, setPromoType] = useState<'percent' | 'fixed'>('percent');
  const [promoValue, setPromoValue] = useState('10');
  const [promoMinSubtotal, setPromoMinSubtotal] = useState('1500');
  const [promoLabel, setPromoLabel] = useState('');

  // System capacity
  const [systemCapacity, setSystemCapacity] = useState<SystemCapacityPayload | null>(null);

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

  const setBankAccount = (bankId: EthiopianBankId, value: string) => {
    setBranchDrafts((prev) => {
      const current = prev[editingBranchTab];
      const nextBanks = {
        ...createDefaultBankAccounts(),
        ...(current.bankAccounts ?? {}),
        [bankId]: value,
      };
      return {
        ...prev,
        [editingBranchTab]: {
          ...current,
          bankAccounts: nextBanks,
          cbeAccount: bankId === 'cbe' ? value : nextBanks.cbe ?? '',
        },
      };
    });
  };

  const getBankVal = (bankId: EthiopianBankId): string => {
    const val = b.bankAccounts?.[bankId];
    if (val !== undefined) return val;
    if (bankId === 'cbe') return b.cbeAccount ?? '';
    return '';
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

  const handleApplySharedToAll = (scope: 'location' | 'payments' | 'contacts') => {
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
        } else if (scope === 'payments') {
          next[dep] = {
            ...next[dep],
            telebirrAccount: src.telebirrAccount,
            cbeAccount: src.cbeAccount,
            bankAccounts: { ...(src.bankAccounts ?? createDefaultBankAccounts()) },
            paymentLogos: { ...(src.paymentLogos ?? {}) },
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
        : scope === 'payments'
          ? `Copied ${editingBranchTab} banks, Telebirr & logos to all 3 branches. Save to publish.`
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
    const code = promoCodeInput.trim().toUpperCase().replace(/\s+/g, '');
    if (!code) {
      onToast('error', 'Enter a promo code (e.g. BELIKA15).');
      return;
    }
    const val = Math.max(1, Number.parseFloat(promoValue) || 10);
    const minSub = Math.max(0, Number.parseFloat(promoMinSubtotal) || 0);
    const created: PromoCode = {
      code,
      type: promoType,
      value: val,
      minSubtotal: minSub > 0 ? minSub : undefined,
      label: promoLabel.trim() || (promoType === 'percent' ? `${val}% Off` : `ETB ${val} Off`),
      labelAm: promoLabel.trim() || (promoType === 'percent' ? `${val}% ቅናሽ` : `${val} ብር ቅናሽ`),
      active: true,
    };
    setPromos((prev) => [created, ...prev.filter((p) => p.code !== code)]);
    setPromoCodeInput('');
    setPromoLabel('');
    onToast('info', `Promo "${code}" saved and synced.`);
  };

  const handleTogglePromo = (code: string) => {
    setPromos((prev) =>
      prev.map((p) => (p.code === code ? { ...p, active: !p.active } : p)),
    );
  };

  const handleDeletePromo = (code: string) => {
    setPromos((prev) => prev.filter((p) => p.code !== code));
    onToast('info', `Promo "${code}" deleted.`);
  };

  const subTabs: Array<{ id: StoreControlSubTab; label: string; icon: React.ReactNode }> = [
    ...(isOwner
      ? [
          { id: 'location' as const, label: 'Locations & Map', icon: <GoogleMapsIcon className="h-3.5 w-3.5 text-[#EA4335]" /> },
          { id: 'payments' as const, label: 'Banks & Telebirr', icon: <CreditCard className="h-3.5 w-3.5" /> },
          { id: 'social' as const, label: 'Call & Channels', icon: <TelegramIcon className="h-3.5 w-3.5 text-[#0088cc]" /> },
          { id: 'hero' as const, label: 'Hero & Pairings', icon: <Sparkles className="h-3.5 w-3.5 text-[#F97316]" /> },
        ]
      : []),
    { id: 'promos', label: `Promos (${promos.length})`, icon: <Tag className="h-3.5 w-3.5" /> },
    ...(isOwner ? [{ id: 'system' as const, label: 'System & Exports', icon: <Database className="h-3.5 w-3.5" /> }] : []),
  ];

  const isBranchEditorTab =
    subTab === 'location' || subTab === 'payments' || subTab === 'social' || subTab === 'hero';

  return (
    <div className="min-h-screen bg-[#FAFAFA] pb-24 text-[#111111]">
      <header className="sticky top-0 z-20 border-b border-[#E5E7EB] bg-[#FFFFFF]/95 px-4 py-3 backdrop-blur sm:px-6">
        <div className="mx-auto max-w-6xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2 w-2 rounded-full bg-[#F97316]" />
                <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#C2410C]">
                  {language === 'en' ? 'Store & Promotions' : 'መደብር እና ቅናሾች'}
                </span>
              </div>
              <h1 className="text-lg font-bold tracking-tight text-[#111111] sm:text-xl">
                {language === 'en' ? 'Store Control, Banks & Vouchers' : 'የመደብር፣ ባንክ እና ቅናሽ መቆጣጠሪያ'}
              </h1>
            </div>

            {isOwner && isBranchEditorTab && (
              <button
                type="button"
                disabled={savingBranches}
                onClick={() => void handleCommitBranches()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#111111] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#EA580C] disabled:opacity-50"
              >
                <Shield className="h-3.5 w-3.5" />
                <span>{savingBranches ? 'Saving…' : 'Save Store Settings'}</span>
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
                  className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#111111] text-white'
                      : 'border border-[#E5E7EB] bg-[#FAFAFA] text-[#52525B] hover:text-[#111111]'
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

      <div className="mx-auto max-w-6xl space-y-5 px-4 pt-4 sm:px-6">
        {isOwner && isBranchEditorTab && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 shadow-[0_1px_2px_rgba(17,17,17,0.04)]">
            <span className="text-xs font-semibold text-[#52525B]">Editing Branch:</span>
            <div className="scrollbar-none flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-1">
              {(['Women', 'Men', 'Kids'] as BranchDepartment[]).map((dep) => (
                <button
                  key={dep}
                  type="button"
                  onClick={() => setEditingBranchTab(dep)}
                  className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-3.5 text-xs font-bold transition-colors ${
                    editingBranchTab === dep
                      ? 'bg-[#111111] text-white'
                      : 'text-[#52525B] hover:text-[#111111]'
                  }`}
                >
                  Belika {dep}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* TAB 1: Locations & Map (Map-First Branch Setup + Compact Collapsed Saved Branches) */}
        {isOwner && subTab === 'location' && (
          <div className="space-y-5">
            {/* 1. TOP: Google Map Search & Location Activation */}
            <section className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(17,17,17,0.04)] sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-[#111111]">
                      1. Search &amp; Activate Store Location on Map
                    </h2>
                    <span className="rounded-full bg-[#FFF7ED] px-2.5 py-0.5 text-[10px] font-bold text-[#C2410C]">
                      Map-First Setup
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#71717A]">
                    Search or tap any pin on the map, then click &ldquo;Activate this location&rdquo; to auto-fill branch address and map link.
                  </p>
                </div>
              </div>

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

              {/* Post-Activation Step: Minimal Optional Shop Number & Phone Number */}
              {activatedMapDraft && (
                <div className="space-y-3 rounded-xl border border-[#FED7AA] bg-[#FFF7ED]/70 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#C2410C]">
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
                      className="text-xs font-semibold text-[#71717A] hover:text-[#111111]"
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
                        className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-[#111111] focus:border-[#F97316] focus:outline-none"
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
                        className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-[#111111] focus:border-[#F97316] focus:outline-none"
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
                        className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 font-mono text-xs text-[#111111] focus:border-[#F97316] focus:outline-none"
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
                                ? 'border-[#F97316] bg-[#F97316] text-white'
                                : 'border-[#E5E7EB] bg-white text-[#52525B] hover:border-[#111111]'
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
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#111111] bg-white px-3.5 text-xs font-semibold text-[#111111] transition hover:bg-[#FAFAFA] disabled:opacity-50"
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
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#111111] px-4 text-xs font-semibold text-white transition hover:bg-[#F97316] disabled:opacity-50"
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
            <section className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(17,17,17,0.04)] sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-[#111111]">
                      2. Saved Store Branches
                    </h2>
                    <span className="rounded-full bg-[#FFF7ED] px-2.5 py-0.5 text-[11px] font-bold text-[#C2410C]">
                      {storeLocationsDraft.length === 1
                        ? '1 Branch Active'
                        : `${storeLocationsDraft.length} Branches Active`}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#71717A]">
                    Tap any branch row to inspect or edit full details. Empty optional fields are never shown on the storefront.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={addStoreBranchLocation}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs font-semibold text-[#111111] transition hover:border-[#F97316]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Blank Branch</span>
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
                      <div className="flex items-center justify-between gap-2 px-3.5 py-3 transition hover:bg-[#FAFAFA]">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => setExpandedBranchIdx(isExpanded ? null : idx)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        >
                          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#111111] text-[11px] font-bold text-white">
                            {idx + 1}
                          </span>
                          <span className="truncate text-xs font-bold text-[#111111] sm:text-sm">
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
                        <div className="space-y-3 border-t border-[#E5E7EB] bg-[#FAFAFA] p-4">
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
                                className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-[#111111] focus:border-[#F97316] focus:outline-none"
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
                                className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-[#111111] focus:border-[#F97316] focus:outline-none"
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
                                className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-[#111111] focus:border-[#F97316] focus:outline-none"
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
                                className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-[#111111] focus:border-[#F97316] focus:outline-none"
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
                                className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs text-[#111111] focus:border-[#F97316] focus:outline-none"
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
                                className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 font-mono text-xs text-[#111111] focus:border-[#F97316] focus:outline-none"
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
                                        ? 'border-[#F97316] bg-[#F97316] text-white'
                                        : 'border-[#E5E7EB] bg-white text-[#52525B] hover:border-[#111111]'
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
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[11px] font-semibold text-[#111111] hover:border-[#F97316]"
                              >
                                <MapPin className="h-3 w-3 text-[#F97316]" />
                                <span>Copy Active Map Pin</span>
                              </button>

                              <button
                                type="button"
                                disabled={savingBranches}
                                onClick={() => void handleCommitBranches()}
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#111111] px-3 text-[11px] font-semibold text-white transition hover:bg-[#F97316] disabled:opacity-50"
                              >
                                <span>{savingBranches ? 'Saving…' : 'Save Changes'}</span>
                              </button>
                            </div>
                          </div>

                          <div className="rounded-lg border border-[#E5E7EB] bg-[#111111] px-3.5 py-2.5 text-white">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0 space-y-0.5 text-[11px]">
                                <p className="font-bold text-[#F97316]">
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
                                <span className="shrink-0 rounded-md bg-[#F97316] px-2.5 py-1 text-[10px] font-bold text-white">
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
            <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_1px_2px_rgba(17,17,17,0.04)]">
              <button
                type="button"
                onClick={() => setShowLegacyDeptDetails((prev) => !prev)}
                className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-[#FAFAFA]"
              >
                <div>
                  <h2 className="text-sm font-bold text-[#111111]">
                    {editingBranchTab} · Opening Hours &amp; Pickup Header Settings
                  </h2>
                  <p className="text-xs text-[#71717A]">
                    Hours: {b.hours || 'Mon–Sun · 9 AM–9 PM'}
                  </p>
                </div>
                {showLegacyDeptDetails ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-[#52525B]" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-[#52525B]" />
                )}
              </button>

              {showLegacyDeptDetails && (
                <div className="space-y-4 border-t border-[#E5E7EB] p-5">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleApplySharedToAll('location')}
                      className="min-h-[36px] rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs font-semibold text-[#111111] hover:border-[#F97316]"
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
                        className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs text-[#111111] focus:border-[#F97316] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#52525B]">Street Address</label>
                      <input
                        value={b.address}
                        onChange={(e) => patchBranch({ address: e.target.value })}
                        className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs text-[#111111] focus:border-[#F97316] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#52525B]">Landmark Note</label>
                      <input
                        value={b.landmark}
                        onChange={(e) => patchBranch({ landmark: e.target.value })}
                        className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs text-[#111111] focus:border-[#F97316] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#52525B]">Opening Hours</label>
                      <input
                        value={b.hours}
                        onChange={(e) => patchBranch({ hours: e.target.value })}
                        className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs text-[#111111] focus:border-[#F97316] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: Folded Banks & Payment Accounts Folder */}
        {isOwner && subTab === 'payments' && (() => {
          const activeBanksList = ETHIOPIAN_BANKS.filter((bank) => Boolean(getBankVal(bank.id).trim()));
          const previewMethods: PaymentMethod[] = PAYMENT_CATALOG.map((p) => p.id);

          return (
            <section className="space-y-4">
              {/* Collapsible Folder Header Card */}
              <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_1px_2px_rgba(17,17,17,0.04)]">
                <button
                  type="button"
                  onClick={() => setBanksFolderOpen((prev) => !prev)}
                  className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-[#FAFAFA] sm:p-5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFF7ED] text-[#C2410C]">
                      {banksFolderOpen ? (
                        <FolderOpen className="h-5 w-5" />
                      ) : (
                        <FolderClosed className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-bold text-[#111111] sm:text-base">
                          Banks & Payment Accounts
                        </h2>
                        <span className="whitespace-nowrap rounded-full bg-[#DCFCE7] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#166534] tabular-nums">
                          {(b.telebirrAccount?.trim() ? 1 : 0) + activeBanksList.length + 1} Active
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#71717A]">
                        Belika {editingBranchTab} · Telebirr, CBE, BOA, Apollo, Awash, Dashen, Chapa & COD
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    <div className="flex items-center gap-1">
                      {previewMethods.map((m) => (
                        <PaymentLogoBadge
                          key={`folder-prev-${m}`}
                          method={m}
                          customLogoUrl={b.paymentLogos?.[m]}
                          size="xs"
                        />
                      ))}
                    </div>
                    <span className="inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs font-semibold text-[#111111]">
                      <span>{banksFolderOpen ? 'Fold Folder' : 'Open Folder'}</span>
                      {banksFolderOpen ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </span>
                  </div>
                </button>

                {banksFolderOpen && (
                  <div className="space-y-4 border-t border-[#E5E7EB] p-4 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-[#71717A]">
                        Leave any bank field blank to hide it from customer checkout. Upload custom logos anytime.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleApplySharedToAll('payments')}
                        className="min-h-[36px] whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs font-semibold text-[#111111] hover:border-[#F97316]"
                      >
                        Copy Accounts & Logos to All 3 Branches
                      </button>
                    </div>

                    {/* Featured Instant Payment Methods: Telebirr + Chapa + Cash on Delivery */}
                    <div className="grid gap-3 md:grid-cols-3">
                      {/* Telebirr Card */}
                      <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <PaymentLogoBadge
                              method="telebirr"
                              customLogoUrl={b.paymentLogos?.telebirr}
                              size="md"
                            />
                            <div>
                              <p className="text-xs font-bold text-[#111111]">Telebirr</p>
                              <p className="text-[11px] text-[#71717A]">ቴሌብር ቀጥታ ክፍያ</p>
                            </div>
                          </div>
                          <span
                            className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                              b.telebirrAccount?.trim()
                                ? 'bg-[#DCFCE7] text-[#166534]'
                                : 'bg-[#E5E7EB] text-[#52525B]'
                            }`}
                          >
                            {b.telebirrAccount?.trim() ? 'Active' : 'Hidden'}
                          </span>
                        </div>

                        <div className="mt-3 space-y-2">
                          <input
                            value={b.telebirrAccount}
                            onChange={(e) => patchBranch({ telebirrAccount: e.target.value })}
                            placeholder="+251 9..."
                            className="min-h-[42px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 font-mono text-xs text-[#111111] focus:border-[#F97316] focus:outline-none"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[11px] font-semibold text-[#111111] hover:border-[#F97316]">
                              <ImagePlus className="h-3.5 w-3.5 text-[#C2410C]" />
                              <span>{b.paymentLogos?.telebirr ? 'Change Logo' : 'Upload Logo'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => void handleUploadPaymentLogo('telebirr', e)}
                                className="sr-only"
                              />
                            </label>
                            {b.paymentLogos?.telebirr && (
                              <button
                                type="button"
                                onClick={() => handleResetPaymentLogo('telebirr')}
                                className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#FECACA] bg-white px-2.5 text-[11px] font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Reset</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Chapa Online Gateway Card */}
                      <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <PaymentLogoBadge
                              method="chapa"
                              customLogoUrl={b.paymentLogos?.chapa}
                              size="md"
                            />
                            <div>
                              <p className="text-xs font-bold text-[#111111]">Chapa</p>
                              <p className="text-[11px] text-[#71717A]">ቻፓ ኦንላይን ክፍያ</p>
                            </div>
                          </div>
                          <span className="whitespace-nowrap rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#166534]">
                            Gateway
                          </span>
                        </div>

                        <p className="mt-3 text-xs text-[#52525B]">
                          Online gateway verification via server `CHAPA_SECRET_KEY`.
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[11px] font-semibold text-[#111111] hover:border-[#F97316]">
                            <ImagePlus className="h-3.5 w-3.5 text-[#C2410C]" />
                            <span>{b.paymentLogos?.chapa ? 'Change Logo' : 'Upload Logo'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => void handleUploadPaymentLogo('chapa', e)}
                              className="sr-only"
                            />
                          </label>
                          {b.paymentLogos?.chapa && (
                            <button
                              type="button"
                              onClick={() => handleResetPaymentLogo('chapa')}
                              className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#FECACA] bg-white px-2.5 text-[11px] font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Reset</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Cash on Delivery Card */}
                      <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <PaymentLogoBadge
                              method="cod"
                              customLogoUrl={b.paymentLogos?.cod}
                              size="md"
                            />
                            <div>
                              <p className="text-xs font-bold text-[#111111]">Cash on Delivery (COD)</p>
                              <p className="text-[11px] text-[#71717A]">እቃው ሲደርስ በጥሬ ገንዘብ (ETB)</p>
                            </div>
                          </div>
                          <span className="whitespace-nowrap rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#166534]">
                            Active
                          </span>
                        </div>

                        <p className="mt-3 text-xs text-[#52525B]">
                          Always available at checkout for Addis Ababa riders & branch pickup.
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[11px] font-semibold text-[#111111] hover:border-[#F97316]">
                            <ImagePlus className="h-3.5 w-3.5 text-[#C2410C]" />
                            <span>{b.paymentLogos?.cod ? 'Change Logo' : 'Upload Logo'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => void handleUploadPaymentLogo('cod', e)}
                              className="sr-only"
                            />
                          </label>
                          {b.paymentLogos?.cod && (
                            <button
                              type="button"
                              onClick={() => handleResetPaymentLogo('cod')}
                              className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#FECACA] bg-white px-2.5 text-[11px] font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Reset</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Ethiopian Banks List with Visual Logos + Account Inputs + Logo Upload */}
                    <div className="divide-y divide-[#E5E7EB] overflow-hidden rounded-xl border border-[#E5E7EB]">
                      {ETHIOPIAN_BANKS.map((bank) => {
                        const value = getBankVal(bank.id);
                        const active = Boolean(value.trim());
                        const customLogo = b.paymentLogos?.[bank.id];
                        return (
                          <div
                            key={bank.id}
                            className="grid grid-cols-1 items-center gap-3 p-3.5 sm:grid-cols-12"
                          >
                            <div className="flex min-w-0 items-center gap-3 sm:col-span-5">
                              <PaymentLogoBadge
                                method={bank.id}
                                customLogoUrl={customLogo}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#111111]">{bank.name}</p>
                                <p className="text-[11px] text-[#71717A]">{bank.nameAm}</p>
                              </div>
                            </div>
                            <div className="sm:col-span-4">
                              <input
                                value={value}
                                onChange={(e) => setBankAccount(bank.id, e.target.value)}
                                placeholder={`${bank.shortName} account number`}
                                className="min-h-[40px] w-full rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 font-mono text-xs text-[#111111] focus:border-[#F97316] focus:bg-white focus:outline-none"
                              />
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-3 sm:justify-end">
                              <label className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-2 text-[11px] font-semibold text-[#111111] hover:border-[#F97316]">
                                <ImagePlus className="h-3 w-3 text-[#C2410C]" />
                                <span>{customLogo ? 'Logo' : 'Upload'}</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => void handleUploadPaymentLogo(bank.id, e)}
                                  className="sr-only"
                                />
                              </label>
                              {customLogo && (
                                <button
                                  type="button"
                                  onClick={() => handleResetPaymentLogo(bank.id)}
                                  title="Reset logo"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2]"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                </button>
                              )}
                              <span
                                className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                  active ? 'bg-[#DCFCE7] text-[#166534]' : 'bg-[#F4F4F5] text-[#71717A]'
                                }`}
                              >
                                {active ? 'Active' : 'Hidden'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </section>
          );
        })()}

        {/* TAB 3: Channels & Store Call Number */}
        {isOwner && subTab === 'social' && (
          <section className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(17,17,17,0.04)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3.5">
              <div>
                <h2 className="text-sm font-bold text-[#111111]">
                  {editingBranchTab} · Store Call Number, Telegram & TikTok
                </h2>
                <p className="text-xs text-[#71717A]">
                  Customer Support runs in-app. Empty TikTok URLs are hidden from storefront links.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleApplySharedToAll('contacts')}
                className="min-h-[36px] rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs font-semibold text-[#111111] hover:border-[#F97316]"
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
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 font-mono text-xs text-[#111111] focus:border-[#F97316] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#52525B]">
                  <TelegramIcon className="h-4 w-4 text-[#0088cc]" />
                  <span>Telegram Channel URL</span>
                </label>
                <div className="relative">
                  <input
                    value={b.telegramChannel}
                    onChange={(e) =>
                      patchBranch({ telegramChannel: e.target.value, telegramSupport: e.target.value })
                    }
                    placeholder="https://t.me/belika"
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] pr-20 pl-3 font-mono text-xs text-[#111111] focus:border-[#F97316] focus:bg-white focus:outline-none"
                  />
                  {b.telegramChannel && (
                    <a
                      href={b.telegramChannel}
                      target="_blank"
                      rel="noreferrer"
                      className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg bg-[#0088cc]/10 px-2 py-1 text-[11px] font-bold text-[#0088cc] hover:bg-[#0088cc]/20"
                    >
                      Test
                    </a>
                  )}
                </div>
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#52525B]">
                  <TikTokIcon className="h-4 w-4 text-[#111111]" />
                  <span>TikTok Account URL</span>
                </label>
                <div className="relative">
                  <input
                    value={b.tiktokUrl}
                    onChange={(e) => patchBranch({ tiktokUrl: e.target.value })}
                    placeholder="https://www.tiktok.com/@belika"
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] pr-20 pl-3 font-mono text-xs text-[#111111] focus:border-[#F97316] focus:bg-white focus:outline-none"
                  />
                  {b.tiktokUrl && (
                    <a
                      href={b.tiktokUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg bg-[#111111]/10 px-2 py-1 text-[11px] font-bold text-[#111111] hover:bg-[#111111]/20"
                    >
                      Test
                    </a>
                  )}
                </div>
              </div>
            </div>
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

          return (
            <section className="space-y-5 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(17,17,17,0.04)] sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3.5">
                <div>
                  <h2 className="text-sm font-bold text-[#111111]">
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
                  className="min-h-[36px] rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs font-semibold text-[#111111] hover:border-[#F97316]"
                >
                  Reset {editingBranchTab} to Auto
                </button>
              </div>

              {deptProducts.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#FAFAFA] py-8 text-center text-xs text-[#71717A]">
                  No published products found in Belika {editingBranchTab} yet.
                </p>
              ) : (
                <>
                  {/* Hero Featured Product Picker */}
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#111111]">
                      Hero Featured Garment
                    </label>
                    <select
                      value={b.heroFeaturedProductId ?? ''}
                      onChange={(e) => patchBranch({ heroFeaturedProductId: e.target.value })}
                      className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs font-semibold text-[#111111] focus:border-[#F97316] focus:bg-white focus:outline-none"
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
                      <span className="text-xs font-bold text-[#111111]">
                        Trending Items in {editingBranchTab} (max 3)
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-[#C2410C] tabular-nums">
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
                                ? 'border-[#111111] bg-[#111111] text-white'
                                : 'border-[#E5E7EB] bg-[#FAFAFA] text-[#111111] hover:border-[#F97316]'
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
                                  active ? 'text-[#FED7AA]' : 'text-[#52525B]'
                                }`}
                              >
                                ETB {prod.price.toLocaleString('en-US')}
                              </p>
                            </div>
                            {active && (
                              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F97316] font-mono text-[10px] font-bold text-white tabular-nums">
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
                      <span className="text-xs font-bold text-[#111111]">
                        “Pair This With” Outfit Suggestions (max 3)
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-[#C2410C] tabular-nums">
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
                                ? 'border-[#F97316] bg-[#FFF7ED] text-[#111111]'
                                : 'border-[#E5E7EB] bg-[#FAFAFA] text-[#111111] hover:border-[#111111]'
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
                              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F97316] font-mono text-[10px] font-bold text-white tabular-nums">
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
          );
        })()}

        {/* TAB 4: Promos & Vouchers */}
        {subTab === 'promos' && (
          <section className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(17,17,17,0.04)] sm:p-6">
            <div className="border-b border-[#E5E7EB] pb-3.5">
              <h2 className="text-sm font-bold text-[#111111]">Promo & Voucher Code Manager</h2>
              <p className="text-xs text-[#71717A]">
                Create percentage or ETB checkout vouchers synced live to storefront & mobile app.
              </p>
            </div>

            <form onSubmit={handleCreatePromo} className="grid grid-cols-1 gap-3 sm:grid-cols-5">
              <input
                value={promoCodeInput}
                onChange={(e) => setPromoCodeInput(e.target.value)}
                placeholder="CODE (BELIKA15)"
                required
                className="min-h-[44px] rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 font-mono text-xs font-bold uppercase text-[#111111] focus:border-[#F97316] focus:bg-white focus:outline-none"
              />
              <select
                value={promoType}
                onChange={(e) => setPromoType(e.target.value as 'percent' | 'fixed')}
                className="min-h-[44px] rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs font-semibold text-[#111111] focus:border-[#F97316] focus:outline-none"
              >
                <option value="percent">% Discount</option>
                <option value="fixed">ETB Fixed Off</option>
              </select>
              <input
                type="number"
                value={promoValue}
                onChange={(e) => setPromoValue(e.target.value)}
                placeholder="Value"
                required
                className="min-h-[44px] rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 font-mono text-xs text-[#111111] focus:border-[#F97316] focus:bg-white focus:outline-none"
              />
              <input
                value={promoLabel}
                onChange={(e) => setPromoLabel(e.target.value)}
                placeholder="Display Label (Optional)"
                className="min-h-[44px] rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs text-[#111111] focus:border-[#F97316] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#F97316] px-4 text-xs font-semibold text-white hover:bg-[#EA580C]"
              >
                <Plus className="h-4 w-4" />
                <span>Add Promo</span>
              </button>
            </form>

            <div className="divide-y divide-[#E5E7EB] overflow-hidden rounded-xl border border-[#E5E7EB]">
              {promos.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#71717A]">No promo codes configured.</p>
              ) : (
                promos.map((p) => (
                  <div
                    key={p.code}
                    className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-[#FAFAFA]"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#111111]">{p.code}</span>
                        <span className="rounded-full bg-[#FFF7ED] px-2 py-0.5 text-[10px] font-bold text-[#C2410C]">
                          {p.type === 'percent' ? `${p.value}% Off` : `ETB ${p.value} Off`}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            p.active ? 'bg-[#DCFCE7] text-[#166534]' : 'bg-[#F4F4F5] text-[#71717A]'
                          }`}
                        >
                          {p.active ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#71717A]">
                        {p.label}
                        {p.minSubtotal ? ` · Min order ETB ${p.minSubtotal.toLocaleString()}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleTogglePromo(p.code)}
                        className="min-h-[34px] rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#111111] hover:border-[#F97316]"
                      >
                        {p.active ? 'Pause' : 'Enable'}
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
                ))
              )}
            </div>
          </section>
        )}

        {/* TAB 5: System Capacity & Downloads */}
        {isOwner && subTab === 'system' && (
          <section className="space-y-4">
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(17,17,17,0.04)] sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
                <div>
                  <h2 className="text-sm font-bold text-[#111111]">Reports & Mobile Export</h2>
                  <p className="text-xs text-[#71717A]">
                    Download Google-Sheets-ready CSV spreadsheets or mobile Expo project source.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={exportingCsvType !== null}
                    onClick={() => void onDownloadCsvReport('sales')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 text-xs font-semibold text-[#111111] hover:border-[#F97316] disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{exportingCsvType === 'sales' ? 'Exporting…' : 'Sales CSV'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingCsvType !== null}
                    onClick={() => void onDownloadCsvReport('inventory')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 text-xs font-semibold text-[#111111] hover:border-[#F97316] disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{exportingCsvType === 'inventory' ? 'Exporting…' : 'Inventory CSV'}</span>
                  </button>
                  {onOpenDownloads && (
                    <button
                      type="button"
                      onClick={onOpenDownloads}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#111111] px-4 text-xs font-semibold text-white hover:bg-[#EA580C]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Expo / Project ZIP</span>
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
                    <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#166534]">
                      {Math.max(1, Math.round(systemCapacity.sqliteBytes / 1024))} KB used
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
                      <div key={stat.label} className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3">
                        <p className="text-[11px] text-[#71717A]">{stat.label}</p>
                        <p className="mt-0.5 font-mono text-base font-bold text-[#111111] tabular-nums">
                          {stat.value}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
