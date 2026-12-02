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
  Tag,
  Trash2,
} from 'lucide-react';
import {
  AuthUser,
  BranchDepartment,
  BranchInfo,
  createDefaultBankAccounts,
  ETHIOPIAN_BANKS,
  EthiopianBankId,
  Language,
  PaymentMethod,
  PromoCode,
} from '../../data/belikaCatalog';
import { DeliveryAddressMap } from '../DeliveryAddressMap';
import { PaymentLogoBadge } from '../PaymentLogoBadge';
import { GoogleMapsIcon, TelegramIcon, TikTokIcon } from '../BrandIcons';
import { fileToOptimizedDataUrl, safeReadJsonResponse } from '../../utils/imageHelper';

export type StoreControlSubTab = 'location' | 'payments' | 'social' | 'promos' | 'system';

export interface StoreSettingsModuleProps {
  language: Language;
  currentUser: AuthUser;
  authToken: string | null;
  branches: Record<BranchDepartment, BranchInfo>;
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
            supportPhone: src.supportPhone,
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
          : `Copied ${editingBranchTab} phones to all 3 branches. Save to publish.`,
    );
  };

  const handleCommitBranches = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSavingBranches(true);
    try {
      const res = await onSaveBranches(branchDrafts);
      if (res.ok) {
        onToast('info', 'Store locations, bank accounts & channels saved.');
      } else {
        onToast('error', res.error || 'Could not save store settings.');
      }
    } finally {
      setSavingBranches(false);
    }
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
          { id: 'social' as const, label: 'Phones & Channels', icon: <TelegramIcon className="h-3.5 w-3.5 text-[#0088cc]" /> },
        ]
      : []),
    { id: 'promos', label: `Promos (${promos.length})`, icon: <Tag className="h-3.5 w-3.5" /> },
    ...(isOwner ? [{ id: 'system' as const, label: 'System & Exports', icon: <Database className="h-3.5 w-3.5" /> }] : []),
  ];

  const isBranchEditorTab = subTab === 'location' || subTab === 'payments' || subTab === 'social';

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

        {/* TAB 1: Locations & Map */}
        {isOwner && subTab === 'location' && (
          <section className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(17,17,17,0.04)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3.5">
              <div>
                <h2 className="text-sm font-bold text-[#111111]">
                  {editingBranchTab} · Store Address & Google Maps Pin
                </h2>
                <p className="text-xs text-[#71717A]">
                  Drop a map pin or update pickup hours shown across checkout and storefront.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleApplySharedToAll('location')}
                className="min-h-[36px] rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs font-semibold text-[#111111] hover:border-[#F97316]"
              >
                Apply to All 3 Branches
              </button>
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
                onToast('info', 'Exact map coordinates bound to branch draft.');
              }}
            />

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
          </section>
        )}

        {/* TAB 2: Folded Banks & Payment Accounts Folder */}
        {isOwner && subTab === 'payments' && (() => {
          const activeBanksList = ETHIOPIAN_BANKS.filter((bank) => Boolean(getBankVal(bank.id).trim()));
          const previewMethods: PaymentMethod[] = [
            'telebirr',
            ...activeBanksList.map((bank) => bank.id as PaymentMethod),
            'cod',
          ];
          const uniquePreview = Array.from(
            new Set<PaymentMethod>([
              ...previewMethods,
              'cbe',
              'boa',
              'awash',
              'dashen',
            ]),
          ).slice(0, 6);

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
                        Belika {editingBranchTab} · Telebirr, CBE, BOA, Awash, Dashen & COD logos
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    <div className="flex items-center gap-1">
                      {uniquePreview.map((m) => (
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

                    {/* Featured Instant Payment Methods: Telebirr + Cash on Delivery */}
                    <div className="grid gap-3 md:grid-cols-2">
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

        {/* TAB 3: Channels & Phones */}
        {isOwner && subTab === 'social' && (
          <section className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(17,17,17,0.04)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3.5">
              <div>
                <h2 className="text-sm font-bold text-[#111111]">
                  {editingBranchTab} · Phones, Telegram & TikTok
                </h2>
                <p className="text-xs text-[#71717A]">
                  Empty TikTok URLs are hidden from storefront links until ready.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleApplySharedToAll('contacts')}
                className="min-h-[36px] rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs font-semibold text-[#111111] hover:border-[#F97316]"
              >
                Copy Phones to All 3 Branches
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#52525B]">
                  <Phone className="h-3.5 w-3.5" />
                  <span>Sales Phone Number</span>
                </label>
                <input
                  value={b.salesPhone}
                  onChange={(e) => patchBranch({ salesPhone: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 font-mono text-xs text-[#111111] focus:border-[#F97316] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#52525B]">
                  <Phone className="h-3.5 w-3.5" />
                  <span>Customer Support Phone</span>
                </label>
                <input
                  value={b.supportPhone}
                  onChange={(e) => patchBranch({ supportPhone: e.target.value })}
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
