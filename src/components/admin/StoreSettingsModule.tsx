import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Database,
  Download,
  MapPin,
  Phone,
  Plus,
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
  PromoCode,
} from '../../data/belikaCatalog';
import { DeliveryAddressMap } from '../DeliveryAddressMap';
import { safeReadJsonResponse } from '../../utils/imageHelper';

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
          ? `Copied ${editingBranchTab} banks & Telebirr to all 3 branches. Save to publish.`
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
          { id: 'location' as const, label: 'Locations & Map', icon: <MapPin className="h-3.5 w-3.5" /> },
          { id: 'payments' as const, label: 'Banks & Telebirr', icon: <CreditCard className="h-3.5 w-3.5" /> },
          { id: 'social' as const, label: 'Phones & Channels', icon: <Send className="h-3.5 w-3.5" /> },
        ]
      : []),
    { id: 'promos', label: `Promos (${promos.length})`, icon: <Tag className="h-3.5 w-3.5" /> },
    ...(isOwner ? [{ id: 'system' as const, label: 'System & Exports', icon: <Database className="h-3.5 w-3.5" /> }] : []),
  ];

  const isBranchEditorTab = subTab === 'location' || subTab === 'payments' || subTab === 'social';

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 text-[#0F172A]">
      <header className="sticky top-0 z-20 border-b border-[#E2E8F0] bg-[#FFFFFF]/95 px-4 py-3 backdrop-blur sm:px-6">
        <div className="mx-auto max-w-6xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2 w-2 rounded-full bg-[#4F46E5]" />
                <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#4F46E5]">
                  {language === 'en' ? 'Store & Promotions' : 'መደብር እና ቅናሾች'}
                </span>
              </div>
              <h1 className="text-lg font-bold tracking-tight text-[#0F172A] sm:text-xl">
                {language === 'en' ? 'Store Control, Banks & Vouchers' : 'የመደብር፣ ባንክ እና ቅናሽ መቆጣጠሪያ'}
              </h1>
            </div>

            {isOwner && isBranchEditorTab && (
              <button
                type="button"
                disabled={savingBranches}
                onClick={() => void handleCommitBranches()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#4F46E5] disabled:opacity-50"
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
                  className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#0F172A] text-white'
                      : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A]'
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
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <span className="text-xs font-semibold text-[#64748B]">Editing Branch:</span>
            <div className="flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1">
              {(['Women', 'Men', 'Kids'] as BranchDepartment[]).map((dep) => (
                <button
                  key={dep}
                  type="button"
                  onClick={() => setEditingBranchTab(dep)}
                  className={`min-h-[34px] rounded-lg px-3.5 text-xs font-bold transition-colors ${
                    editingBranchTab === dep
                      ? 'bg-[#0F172A] text-white'
                      : 'text-[#64748B] hover:text-[#0F172A]'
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
          <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3.5">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">
                  {editingBranchTab} · Store Address & Google Maps Pin
                </h2>
                <p className="text-xs text-[#64748B]">
                  Drop a map pin or update pickup hours shown across checkout and storefront.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleApplySharedToAll('location')}
                className="min-h-[36px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] hover:border-[#4F46E5]"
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
                <label className="mb-1 block text-xs font-semibold text-[#475569]">Branch Title</label>
                <input
                  value={b.title}
                  onChange={(e) => patchBranch({ title: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#475569]">Street Address</label>
                <input
                  value={b.address}
                  onChange={(e) => patchBranch({ address: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#475569]">Landmark Note</label>
                <input
                  value={b.landmark}
                  onChange={(e) => patchBranch({ landmark: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#475569]">Opening Hours</label>
                <input
                  value={b.hours}
                  onChange={(e) => patchBranch({ hours: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </section>
        )}

        {/* TAB 2: Banks & Telebirr */}
        {isOwner && subTab === 'payments' && (
          <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3.5">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">
                  {editingBranchTab} · Ethiopian Banks & Telebirr Accounts
                </h2>
                <p className="text-xs text-[#64748B]">
                  Leave any bank field blank to automatically hide it from customer checkout.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleApplySharedToAll('payments')}
                className="min-h-[36px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] hover:border-[#4F46E5]"
              >
                Copy to All 3 Branches
              </button>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <label className="mb-1 block text-xs font-bold text-[#0F172A]">Telebirr Merchant / Phone</label>
              <input
                value={b.telebirrAccount}
                onChange={(e) => patchBranch({ telebirrAccount: e.target.value })}
                placeholder="+251 9..."
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 font-mono text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none sm:max-w-sm"
              />
            </div>

            <div className="divide-y divide-[#E2E8F0] overflow-hidden rounded-xl border border-[#E2E8F0]">
              {ETHIOPIAN_BANKS.map((bank) => {
                const value = getBankVal(bank.id);
                const active = Boolean(value.trim());
                return (
                  <div
                    key={bank.id}
                    className="grid grid-cols-1 items-center gap-2 p-3 sm:grid-cols-12"
                  >
                    <div className="sm:col-span-5">
                      <p className="text-xs font-bold text-[#0F172A]">{bank.name}</p>
                      <p className="text-[11px] text-[#64748B]">{bank.nameAm}</p>
                    </div>
                    <div className="sm:col-span-5">
                      <input
                        value={value}
                        onChange={(e) => setBankAccount(bank.id, e.target.value)}
                        placeholder={`${bank.shortName} account number`}
                        className="min-h-[38px] w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2 flex sm:justify-end">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          active ? 'bg-[#DCFCE7] text-[#166534]' : 'bg-[#F1F5F9] text-[#64748B]'
                        }`}
                      >
                        {active ? 'Active' : 'Hidden'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB 3: Channels & Phones */}
        {isOwner && subTab === 'social' && (
          <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3.5">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">
                  {editingBranchTab} · Phones, Telegram & TikTok
                </h2>
                <p className="text-xs text-[#64748B]">
                  Empty TikTok URLs are hidden from storefront links until ready.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleApplySharedToAll('contacts')}
                className="min-h-[36px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] hover:border-[#4F46E5]"
              >
                Copy Phones to All 3 Branches
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#475569]">
                  <Phone className="h-3.5 w-3.5" />
                  <span>Sales Phone Number</span>
                </label>
                <input
                  value={b.salesPhone}
                  onChange={(e) => patchBranch({ salesPhone: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#475569]">
                  <Phone className="h-3.5 w-3.5" />
                  <span>Customer Support Phone</span>
                </label>
                <input
                  value={b.supportPhone}
                  onChange={(e) => patchBranch({ supportPhone: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#475569]">
                  Telegram Channel URL
                </label>
                <input
                  value={b.telegramChannel}
                  onChange={(e) =>
                    patchBranch({ telegramChannel: e.target.value, telegramSupport: e.target.value })
                  }
                  placeholder="https://t.me/belika"
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#475569]">
                  TikTok Channel URL (Optional)
                </label>
                <input
                  value={b.tiktokUrl}
                  onChange={(e) => patchBranch({ tiktokUrl: e.target.value })}
                  placeholder="https://www.tiktok.com/@belika"
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: Promos & Vouchers */}
        {subTab === 'promos' && (
          <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="border-b border-[#E2E8F0] pb-3.5">
              <h2 className="text-sm font-bold text-[#0F172A]">Promo & Voucher Code Manager</h2>
              <p className="text-xs text-[#64748B]">
                Create percentage or ETB checkout vouchers synced live to storefront & mobile app.
              </p>
            </div>

            <form onSubmit={handleCreatePromo} className="grid grid-cols-1 gap-3 sm:grid-cols-5">
              <input
                value={promoCodeInput}
                onChange={(e) => setPromoCodeInput(e.target.value)}
                placeholder="CODE (BELIKA15)"
                required
                className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-xs font-bold uppercase text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
              />
              <select
                value={promoType}
                onChange={(e) => setPromoType(e.target.value as 'percent' | 'fixed')}
                className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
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
                className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
              />
              <input
                value={promoLabel}
                onChange={(e) => setPromoLabel(e.target.value)}
                placeholder="Display Label (Optional)"
                className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#4F46E5] px-4 text-xs font-semibold text-white hover:bg-[#4338CA]"
              >
                <Plus className="h-4 w-4" />
                <span>Add Promo</span>
              </button>
            </form>

            <div className="divide-y divide-[#E2E8F0] overflow-hidden rounded-xl border border-[#E2E8F0]">
              {promos.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#64748B]">No promo codes configured.</p>
              ) : (
                promos.map((p) => (
                  <div
                    key={p.code}
                    className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-[#F8FAFC]"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#0F172A]">{p.code}</span>
                        <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-bold text-[#4F46E5]">
                          {p.type === 'percent' ? `${p.value}% Off` : `ETB ${p.value} Off`}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            p.active ? 'bg-[#DCFCE7] text-[#166534]' : 'bg-[#F1F5F9] text-[#64748B]'
                          }`}
                        >
                          {p.active ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#64748B]">
                        {p.label}
                        {p.minSubtotal ? ` · Min order ETB ${p.minSubtotal.toLocaleString()}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleTogglePromo(p.code)}
                        className="min-h-[34px] rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F172A] hover:border-[#4F46E5]"
                      >
                        {p.active ? 'Pause' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePromo(p.code)}
                        aria-label={`Delete ${p.code}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#FFE4E6] text-[#9F1239] hover:bg-[#FFE4E6]"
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
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
                <div>
                  <h2 className="text-sm font-bold text-[#0F172A]">Reports & Mobile Export</h2>
                  <p className="text-xs text-[#64748B]">
                    Download Google-Sheets-ready CSV spreadsheets or mobile Expo project source.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={exportingCsvType !== null}
                    onClick={() => void onDownloadCsvReport('sales')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-xs font-semibold text-[#0F172A] hover:border-[#4F46E5] disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{exportingCsvType === 'sales' ? 'Exporting…' : 'Sales CSV'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingCsvType !== null}
                    onClick={() => void onDownloadCsvReport('inventory')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-xs font-semibold text-[#0F172A] hover:border-[#4F46E5] disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{exportingCsvType === 'inventory' ? 'Exporting…' : 'Inventory CSV'}</span>
                  </button>
                  {onOpenDownloads && (
                    <button
                      type="button"
                      onClick={onOpenDownloads}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 text-xs font-semibold text-white hover:bg-[#4F46E5]"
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
                    <span className="text-xs font-semibold text-[#64748B]">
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
                      <div key={stat.label} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                        <p className="text-[11px] text-[#64748B]">{stat.label}</p>
                        <p className="mt-0.5 font-mono text-base font-bold text-[#0F172A] tabular-nums">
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
