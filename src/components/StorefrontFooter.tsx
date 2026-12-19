import React, { useEffect, useRef, useState } from "react";
import {
  Banknote,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  MapPin,
  MessageCircle,
  Phone,
  Store,
  X,
} from "lucide-react";
import {
  COPY,
  DEFAULT_BRANCHES,
  branchServesDepartment,
  formatFooterBranchLines,
  isGooglePlusCodeAddress,
  isPaymentMethodActive,
  resolveFooterStoreBranches,
  sanitizeRealBranchField,
  type BranchDepartment,
  type BranchInfo,
  type Department,
  type Language,
  type StoreOrder,
} from "../data/belikaCatalog";
import { TelegramIcon, TikTokIcon } from "./BrandIcons";
import belikaLogoWhiteText from "../assets/belika_logo_white_text.png";
import { FOOTER_PAYMENT_LOGOS } from "../assets/payments";
import { evaluateOpenStatusFromHours, type CustomerView } from "../utils/storeBootstrap";

export interface StorefrontFooterProps {
  footerRef: React.RefObject<HTMLElement | null>;
  language: Language;
  department: Department;
  setDepartment: (dep: Department) => void;
  setView: (view: CustomerView) => void;
  setSelectedCategory: (cat: string) => void;
  setSelectedSubcategory: (sub: string) => void;
  orders: StoreOrder[];
  branches: Record<BranchDepartment, BranchInfo>;
  activeBranchInfo: BranchInfo;
  cartCount: number;
  cartSubtotal: number;
  scrollToCatalog: () => void;
  handleRefreshToHome: () => void;
  setShowSupportModal: (open: boolean) => void;
  setSupportOrderId: (id: string | undefined) => void;
  setSupportDepartment: (dep: BranchDepartment) => void;
}

export function StorefrontFooter({
  footerRef,
  language,
  department,
  setDepartment,
  setView,
  setSelectedCategory,
  setSelectedSubcategory,
  orders,
  branches,
  activeBranchInfo,
  cartCount,
  cartSubtotal,
  scrollToCatalog,
  handleRefreshToHome,
  setShowSupportModal,
  setSupportOrderId,
  setSupportDepartment,
}: StorefrontFooterProps) {
  const t = COPY[language];
  const [expandedFooterList, setExpandedFooterList] = useState<
    'call' | 'telegram' | 'tiktok' | null
  >(null);
  const [openFooterSection, setOpenFooterSection] = useState<'branches' | null>(null);

  useEffect(() => {
    setExpandedFooterList(null);
  }, [department]);
  const [activePolicyModal, setActivePolicyModal] = useState<'returns' | 'privacy' | 'terms' | null>(null);
  const [showFooterDeptMenu, setShowFooterDeptMenu] = useState(false);

  const [footerNowMs, setFooterNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setFooterNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!activePolicyModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActivePolicyModal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePolicyModal]);
  const [selectedFooterBranchId, setSelectedFooterBranchId] = useState<string>('megenagna');
  const [showFooterBranchMenu, setShowFooterBranchMenu] = useState(false);
  const [showBranchDrawer, setShowBranchDrawer] = useState(false);
  const [branchDrawerFilter, setBranchDrawerFilter] = useState<'All' | BranchDepartment>('All');
  const [expandedDrawerBranchId, setExpandedDrawerBranchId] = useState<string | null>(null);
  const footerDeptMenuRef = useRef<HTMLDivElement>(null);
  const footerBranchMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showFooterDeptMenu && !showFooterBranchMenu && !showBranchDrawer) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (
        showFooterDeptMenu &&
        footerDeptMenuRef.current &&
        !footerDeptMenuRef.current.contains(target)
      ) {
        setShowFooterDeptMenu(false);
      }
      if (
        showFooterBranchMenu &&
        footerBranchMenuRef.current &&
        !footerBranchMenuRef.current.contains(target)
      ) {
        setShowFooterBranchMenu(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowFooterDeptMenu(false);
        setShowFooterBranchMenu(false);
        setShowBranchDrawer(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showFooterDeptMenu, showFooterBranchMenu, showBranchDrawer]);

  // Clean Dark Editorial Storefront Footer (Live-Synced with Admin Dashboard)
  return (
      <footer
        ref={footerRef}
        className={`border-t border-[#3A3A44] bg-[#24242C] text-white md:pb-5 ${
          cartCount > 0 && cartSubtotal > 0
            ? 'pb-[calc(9.25rem+env(safe-area-inset-bottom))]'
            : 'pb-[calc(5.25rem+env(safe-area-inset-bottom))]'
        }`}
      >
        {(() => {
          const branchDepts: BranchDepartment[] = ['Women', 'Men', 'Kids'];
          const selectedDept: BranchDepartment | null =
            department === 'All' ? null : department;

          const getFooterShopName = (dep: BranchDepartment) => {
            if (language === 'en') {
              return dep === 'Women'
                ? 'Belika Women'
                : dep === 'Men'
                  ? 'Belika Men'
                  : 'Belika Kids';
            }
            return dep === 'Women' ? 'ቤሊካ ሴቶች' : dep === 'Men' ? 'ቤሊካ ወንዶች' : 'ቤሊካ ልጆች';
          };

          const getShopPhone = (dep: BranchDepartment) =>
            sanitizeRealBranchField(branches[dep]?.salesPhone);

          const getShopTelegram = (dep: BranchDepartment) => {
            const raw = sanitizeRealBranchField(branches[dep]?.telegramChannel);
            return /^https?:\/\//i.test(raw) ? raw : '';
          };

          const getShopTikTok = (dep: BranchDepartment) => {
            const raw = sanitizeRealBranchField(branches[dep]?.tiktokUrl);
            return /^https?:\/\//i.test(raw) ? raw : '';
          };

          const savedHoursEn = sanitizeRealBranchField(activeBranchInfo.hours);
          const savedHoursAm = sanitizeRealBranchField(activeBranchInfo.hoursAm);
          const footerHoursLabel =
            language === 'en'
              ? savedHoursEn
              : savedHoursEn
                ? savedHoursAm && savedHoursEn === DEFAULT_BRANCHES[activeBranchInfo.department].hours
                  ? savedHoursAm
                  : savedHoursEn
                : '';
          const branchOpenStatus = savedHoursEn
            ? evaluateOpenStatusFromHours(savedHoursEn, footerNowMs)
            : null;

          const allFooterBranches = resolveFooterStoreBranches(branches, activeBranchInfo);

          const getDeptBranchCard = (dep: BranchDepartment) => {
            const branchInfo = branches[dep];
            const rawStoreLocs = Array.isArray(branchInfo.storeLocations)
              ? branchInfo.storeLocations
              : null;
            const depLocations = rawStoreLocs ?? allFooterBranches;
            const exactDeptLoc =
              depLocations.find(
                (loc) => Array.isArray(loc.departments) && loc.departments.includes(dep),
              ) ??
              allFooterBranches.find(
                (loc) => Array.isArray(loc.departments) && loc.departments.includes(dep),
              ) ??
              null;
            const sharedLoc =
              depLocations.find(
                (loc) => !loc.departments || loc.departments.length === 0,
              ) ?? null;

            const rawAddress = sanitizeRealBranchField(
              language === 'en'
                ? branchInfo.address
                : branchInfo.addressAm || branchInfo.address,
            );
            const rawBranchMaps = sanitizeRealBranchField(branchInfo.mapsUrl);
            const rawLandmark = sanitizeRealBranchField(
              language === 'en'
                ? branchInfo.landmark
                : branchInfo.landmarkAm || branchInfo.landmark,
            );
            const cleanRawAddress = isGooglePlusCodeAddress(rawAddress) ? '' : rawAddress;
            const isCustomDeptAddress =
              Boolean(cleanRawAddress) &&
              (branchInfo.address || '').trim() !== DEFAULT_BRANCHES[dep].address.trim();

            const hasAdminLocations = rawStoreLocs !== null && rawStoreLocs.length > 0;
            const matchedLoc = exactDeptLoc ?? sharedLoc;
            const formatted = matchedLoc ? formatFooterBranchLines(matchedLoc, language) : null;
            const locParts = [
              formatted?.branchName,
              formatted?.buildingLine,
              formatted?.secondaryLine,
            ].filter(Boolean);

            let addressLine = '';
            let candidateMaps = '';

            if (exactDeptLoc) {
              addressLine = locParts.join(' · ') || cleanRawAddress || rawLandmark;
              candidateMaps = formatted?.mapsUrl || '';
            } else if (isCustomDeptAddress) {
              addressLine = cleanRawAddress;
              candidateMaps = rawBranchMaps || formatted?.mapsUrl || '';
            } else if (matchedLoc) {
              addressLine = locParts.join(' · ') || cleanRawAddress || rawLandmark;
              candidateMaps = formatted?.mapsUrl || '';
            } else if (!hasAdminLocations) {
              addressLine = cleanRawAddress || rawLandmark;
              candidateMaps = rawBranchMaps;
            }

            const mapsUrl = /^https?:\/\//i.test(candidateMaps) ? candidateMaps : '';
            return {
              addressLine,
              mapsUrl,
              hasBranch: Boolean(addressLine || mapsUrl),
            };
          };

          const directPhone = selectedDept ? getShopPhone(selectedDept) : '';
          const directTelegram = selectedDept ? getShopTelegram(selectedDept) : '';
          const directTikTok = selectedDept ? getShopTikTok(selectedDept) : '';
          const directActionCount =
            (directPhone ? 1 : 0) + (directTelegram ? 1 : 0) + (directTikTok ? 1 : 0);

          const visibleBranchCards = (selectedDept ? [selectedDept] : branchDepts).map((dep) => ({
            dep,
            ...getDeptBranchCard(dep),
          }));
          const showBranchesSection = selectedDept ? visibleBranchCards[0].hasBranch : true;

          const footerDeptNavItems = [
            { id: 'All', labelEn: 'All shops', labelAm: 'ሁሉም ሱቆች' },
            { id: 'Women', labelEn: 'Women', labelAm: 'የሴቶች' },
            { id: 'Men', labelEn: 'Men', labelAm: 'የወንዶች' },
            { id: 'Kids', labelEn: 'Kids', labelAm: 'የልጆች' },
          ] as const;

          const activeFooterDeptLabel =
            department === 'All'
              ? language === 'en'
                ? 'All shops'
                : 'ሁሉም ሱቆች'
              : department === 'Women'
                ? language === 'en'
                  ? 'Women'
                  : 'የሴቶች'
                : department === 'Men'
                  ? language === 'en'
                    ? 'Men'
                    : 'የወንዶች'
                  : language === 'en'
                    ? 'Kids'
                    : 'የልጆች';

          const branchesHeading =
            language === 'en' ? 'Our branches' : 'የእኛ ቅርንጫፎች';

          const drawerBranches = allFooterBranches.filter((loc) =>
            branchServesDepartment(loc, branchDrawerFilter),
          );

          const liveStatusLabel =
            branchOpenStatus === null
              ? ''
              : branchOpenStatus
                ? language === 'en'
                  ? 'Open now'
                  : 'አሁን ክፍት ነው'
                : language === 'en'
                  ? 'Closed'
                  : 'ዝግ ነው';

          const activeFooterPaymentLogos = FOOTER_PAYMENT_LOGOS.filter((pm) =>
            isPaymentMethodActive(activeBranchInfo, pm.id),
          );
          const isFooterCodEnabled = isPaymentMethodActive(activeBranchInfo, 'cod');
          const showFooterPayments = activeFooterPaymentLogos.length > 0 || isFooterCodEnabled;

          return (
            <>
              <div className="mx-auto max-w-[1440px] px-4 pt-3 pb-2 sm:px-6 md:py-5 lg:px-8">
                {/* 1. Top Row: Logo + Divider + ONLINE STORE Left, "All shops" Outlined Pill Right */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleRefreshToHome}
                    aria-label="Belika Online Store Home"
                    className="inline-flex min-h-[48px] min-w-0 shrink-0 items-center gap-2 transition active:opacity-75 focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <img
                      src={belikaLogoWhiteText}
                      alt="Belika"
                      width={112}
                      height={32}
                      loading="lazy"
                      decoding="async"
                      className="h-[26px] w-auto shrink-0 object-contain sm:h-8"
                      draggable={false}
                    />
                    <span
                      aria-hidden="true"
                      className="h-[18px] w-px shrink-0 bg-white/25 max-[339px]:hidden"
                    />
                    <span className="font-sans text-[10.5px] leading-none font-semibold tracking-[0.1em] whitespace-nowrap text-accent uppercase max-[339px]:hidden sm:text-[11px]">
                      Online Store
                    </span>
                  </button>

                  <div ref={footerDeptMenuRef} className="relative shrink-0">
                    <button
                      type="button"
                      aria-haspopup="menu"
                      aria-expanded={showFooterDeptMenu}
                      onClick={() => setShowFooterDeptMenu((prev) => !prev)}
                      className="inline-flex min-h-[48px] items-center transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <span className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-transparent px-3 py-1.5 text-[12px] leading-none font-medium whitespace-nowrap text-white transition hover:border-accent hover:text-accent active:border-accent active:bg-white/10">
                        <span>{activeFooterDeptLabel}</span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 shrink-0 text-accent transition-transform ${
                            showFooterDeptMenu ? 'rotate-180' : ''
                          }`}
                        />
                      </span>
                    </button>

                    {showFooterDeptMenu && (
                      <div
                        role="menu"
                        aria-label={language === 'en' ? 'Switch department' : 'ክፍል ይቀይሩ'}
                        className="absolute top-full right-0 z-30 mt-1 min-w-[164px] rounded-xl border border-[#3A3A44] bg-[#24242C] p-1.5 shadow-2xl"
                      >
                        {footerDeptNavItems.map((item) => {
                          const isCurrent = department === item.id;
                          return (
                            <button
                              key={`footer-menu-${item.id}`}
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setView('shop');
                                setDepartment(item.id);
                                setSelectedCategory('All');
                                setSelectedSubcategory('All');
                                setExpandedFooterList(null);
                                setShowFooterDeptMenu(false);
                                scrollToCatalog();
                              }}
                              className={`flex min-h-[48px] w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition active:bg-white/15 ${
                                isCurrent
                                  ? 'bg-accent/15 text-accent'
                                  : 'text-[#B8B8C0] hover:bg-white/10 hover:text-accent'
                              }`}
                            >
                              <span>{language === 'en' ? item.labelEn : item.labelAm}</span>
                              {isCurrent && (
                                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. Delivery Tagline + Live Opening Hours Status */}
                <div className="mt-1 space-y-1 text-[12px] leading-snug text-[#B8B8C0] md:flex md:items-center md:gap-4 md:space-y-0">
                  <p>
                    {language === 'en'
                      ? 'Same-day Addis Ababa delivery'
                      : 'በተመሳሳይ ቀን በአዲስ አበባ ማድረስ'}
                  </p>
                  {footerHoursLabel && (
                    <p className="flex items-center gap-1.5">
                      {branchOpenStatus !== null && (
                        <>
                          <span
                            aria-hidden="true"
                            className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                              branchOpenStatus ? 'bg-[#22C55E]' : 'bg-[#8E8E98]'
                            }`}
                          />
                          <span
                            className={branchOpenStatus ? 'font-medium text-white' : 'text-[#B8B8C0]'}
                          >
                            {liveStatusLabel}
                          </span>
                          <span aria-hidden="true" className="text-[#5A5A66]">
                            ·
                          </span>
                        </>
                      )}
                      <span className="truncate">{footerHoursLabel}</span>
                    </p>
                  )}
                </div>

                {/* 3. Top Buttons: Direct one-tap links for single department, or 3-row inline lists for All shops */}
                {selectedDept ? (
                  directActionCount > 0 && (
                    <div className="mt-3 md:max-w-md">
                      <div
                        className={`grid gap-2 ${
                          directActionCount === 3
                            ? 'grid-cols-3'
                            : directActionCount === 2
                              ? 'grid-cols-2'
                              : 'grid-cols-1'
                        }`}
                      >
                        {directPhone && (
                          <a
                            href={`tel:${directPhone.replace(/\s+/g, '')}`}
                            aria-label={
                              language === 'en'
                                ? `Call ${getFooterShopName(selectedDept)}`
                                : `ወደ ${getFooterShopName(selectedDept)} ይደውሉ`
                            }
                            className="inline-flex min-h-[48px] min-w-0 items-center justify-center gap-1.5 rounded-[6px] border border-transparent bg-[#2E2E38] px-2 text-[12px] font-medium text-white transition hover:bg-[#383844] hover:text-accent active:scale-[0.98] active:bg-[#3A3A46]"
                          >
                            <Phone className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                            <span className="truncate whitespace-nowrap">
                              {language === 'en' ? 'Call' : 'ደውል'}
                            </span>
                          </a>
                        )}

                        {directTelegram && (
                          <a
                            href={directTelegram}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={
                              language === 'en'
                                ? `Open ${getFooterShopName(selectedDept)} Telegram`
                                : `የ${getFooterShopName(selectedDept)} ቴሌግራም ክፈት`
                            }
                            className="inline-flex min-h-[48px] min-w-0 items-center justify-center gap-1.5 rounded-[6px] border border-transparent bg-[#2E2E38] px-2 text-[12px] font-medium text-white transition hover:bg-[#383844] hover:text-accent active:scale-[0.98] active:bg-[#3A3A46]"
                          >
                            <TelegramIcon className="h-3.5 w-3.5 shrink-0 text-accent" />
                            <span className="truncate whitespace-nowrap">
                              {language === 'en' ? 'Telegram' : 'ቴሌግራም'}
                            </span>
                          </a>
                        )}

                        {directTikTok && (
                          <a
                            href={directTikTok}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={
                              language === 'en'
                                ? `Open ${getFooterShopName(selectedDept)} TikTok`
                                : `የ${getFooterShopName(selectedDept)} ቲክቶክ ክፈት`
                            }
                            className="inline-flex min-h-[48px] min-w-0 items-center justify-center gap-1.5 rounded-[6px] border border-transparent bg-[#2E2E38] px-2 text-[12px] font-medium text-white transition hover:bg-[#383844] hover:text-accent active:scale-[0.98] active:bg-[#3A3A46]"
                          >
                            <TikTokIcon className="h-3.5 w-3.5 shrink-0 text-accent" />
                            <span className="truncate whitespace-nowrap">TikTok</span>
                          </a>
                        )}
                      </div>
                    </div>
                  )
                ) : (
                  <div className="mt-3 md:max-w-md">
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        aria-expanded={expandedFooterList === 'call'}
                        onClick={() => {
                          setOpenFooterSection(null);
                          setExpandedFooterList((prev) => (prev === 'call' ? null : 'call'));
                        }}
                        className={`inline-flex min-h-[48px] min-w-0 items-center justify-center gap-1.5 rounded-[6px] border px-2 text-[12px] font-medium transition active:scale-[0.98] active:bg-[#3A3A46] ${
                          expandedFooterList === 'call'
                            ? 'border-accent bg-[#2E2E38] text-accent'
                            : 'border-transparent bg-[#2E2E38] text-white hover:bg-[#383844] hover:text-accent'
                        }`}
                      >
                        <Phone className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                        <span className="truncate whitespace-nowrap">
                          {language === 'en' ? 'Call' : 'ደውል'}
                        </span>
                      </button>

                      <button
                        type="button"
                        aria-expanded={expandedFooterList === 'telegram'}
                        onClick={() => {
                          setOpenFooterSection(null);
                          setExpandedFooterList((prev) =>
                            prev === 'telegram' ? null : 'telegram',
                          );
                        }}
                        className={`inline-flex min-h-[48px] min-w-0 items-center justify-center gap-1.5 rounded-[6px] border px-2 text-[12px] font-medium transition active:scale-[0.98] active:bg-[#3A3A46] ${
                          expandedFooterList === 'telegram'
                            ? 'border-accent bg-[#2E2E38] text-accent'
                            : 'border-transparent bg-[#2E2E38] text-white hover:bg-[#383844] hover:text-accent'
                        }`}
                      >
                        <TelegramIcon className="h-3.5 w-3.5 shrink-0 text-accent" />
                        <span className="truncate whitespace-nowrap">
                          {language === 'en' ? 'Telegram' : 'ቴሌግራም'}
                        </span>
                      </button>

                      <button
                        type="button"
                        aria-expanded={expandedFooterList === 'tiktok'}
                        onClick={() => {
                          setOpenFooterSection(null);
                          setExpandedFooterList((prev) => (prev === 'tiktok' ? null : 'tiktok'));
                        }}
                        className={`inline-flex min-h-[48px] min-w-0 items-center justify-center gap-1.5 rounded-[6px] border px-2 text-[12px] font-medium transition active:scale-[0.98] active:bg-[#3A3A46] ${
                          expandedFooterList === 'tiktok'
                            ? 'border-accent bg-[#2E2E38] text-accent'
                            : 'border-transparent bg-[#2E2E38] text-white hover:bg-[#383844] hover:text-accent'
                        }`}
                      >
                        <TikTokIcon className="h-3.5 w-3.5 shrink-0 text-accent" />
                        <span className="truncate whitespace-nowrap">TikTok</span>
                      </button>
                    </div>

                    {expandedFooterList === 'call' && (
                      <div className="mt-2 space-y-1.5" role="region" aria-label="Call a shop">
                        {branchDepts.map((dep) => {
                          const phone = getShopPhone(dep);
                          if (!phone) {
                            return (
                              <div
                                key={`foot-call-${dep}`}
                                className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[6px] border border-[#3A3A44] bg-[#2E2E38]/60 px-3 py-2 text-[13px] text-[#8E8E98]"
                              >
                                <span className="flex min-w-0 items-center gap-2.5">
                                  <Phone className="h-4 w-4 shrink-0 text-[#8E8E98]" aria-hidden="true" />
                                  <span className="truncate font-medium">{getFooterShopName(dep)}</span>
                                </span>
                                <span className="shrink-0 text-[11px]">
                                  {language === 'en' ? 'Unavailable' : 'የለም'}
                                </span>
                              </div>
                            );
                          }
                          return (
                            <a
                              key={`foot-call-${dep}`}
                              href={`tel:${phone.replace(/\s+/g, '')}`}
                              className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[6px] border border-[#3A3A44] bg-[#2E2E38] px-3 py-2 text-left text-[13px] text-white transition hover:border-accent active:scale-[0.99] active:bg-[#3A3A46]"
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <Phone className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                                <span className="truncate font-medium">{getFooterShopName(dep)}</span>
                              </span>
                              <span className="flex shrink-0 items-center gap-2">
                                <span className="font-sans text-[12px] text-[#B8B8C0] tabular-nums lining-nums">
                                  {phone}
                                </span>
                                <ChevronRight className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                              </span>
                            </a>
                          );
                        })}
                      </div>
                    )}

                    {(expandedFooterList === 'telegram' || expandedFooterList === 'tiktok') && (
                      <div
                        className="mt-2 space-y-1.5"
                        role="region"
                        aria-label={
                          expandedFooterList === 'telegram'
                            ? 'Telegram channels'
                            : 'TikTok channels'
                        }
                      >
                        {branchDepts.map((dep) => {
                          const isTikTok = expandedFooterList === 'tiktok';
                          const url = isTikTok ? getShopTikTok(dep) : getShopTelegram(dep);
                          if (!url) {
                            return (
                              <div
                                key={`foot-${expandedFooterList}-${dep}`}
                                className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[6px] border border-[#3A3A44] bg-[#2E2E38]/60 px-3 py-2 text-[13px] text-[#8E8E98]"
                              >
                                <span className="flex min-w-0 items-center gap-2.5">
                                  {isTikTok ? (
                                    <TikTokIcon className="h-4 w-4 shrink-0 text-[#8E8E98]" />
                                  ) : (
                                    <TelegramIcon className="h-4 w-4 shrink-0 text-[#8E8E98]" />
                                  )}
                                  <span className="truncate font-medium">
                                    {getFooterShopName(dep)}
                                  </span>
                                </span>
                                <span className="shrink-0 text-[11px]">
                                  {language === 'en' ? 'Soon' : 'በቅርቡ'}
                                </span>
                              </div>
                            );
                          }
                          return (
                            <a
                              key={`foot-${expandedFooterList}-${dep}`}
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[6px] border border-[#3A3A44] bg-[#2E2E38] px-3 py-2 text-left text-[13px] text-white transition hover:border-accent active:scale-[0.99] active:bg-[#3A3A46]"
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                {isTikTok ? (
                                  <TikTokIcon className="h-4 w-4 shrink-0 text-accent" />
                                ) : (
                                  <TelegramIcon className="h-4 w-4 shrink-0 text-accent" />
                                )}
                                <span className="truncate font-medium">
                                  {getFooterShopName(dep)}
                                </span>
                              </span>
                              <ChevronRight className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                            </a>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* 4. Sections Below: "Our branches" accordion + direct "Customer support" row */}
                <div className="mt-3 divide-y divide-[#3A3A44] border-y border-[#3A3A44] md:grid md:grid-cols-12 md:items-start md:gap-6 md:divide-y-0 md:py-4">
                  {/* 4a. Our branches (single card for active department, or 3 cards for All shops) */}
                  {showBranchesSection && (
                    <div className="md:col-span-8 md:space-y-2">
                      <button
                        type="button"
                        aria-expanded={openFooterSection === 'branches'}
                        onClick={() => {
                          setExpandedFooterList(null);
                          setOpenFooterSection((prev) => (prev === 'branches' ? null : 'branches'));
                        }}
                        className="flex min-h-[48px] w-full items-center justify-between gap-2 py-2 text-left text-[14px] font-normal text-white transition-colors hover:text-accent active:bg-white/5 active:text-accent md:hidden"
                      >
                        <span className="truncate">{branchesHeading}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-accent transition-transform ${
                            openFooterSection === 'branches' ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      <h3 className="hidden text-[14px] font-normal text-white md:block">
                        {branchesHeading}
                      </h3>

                      <div
                        className={`${
                          openFooterSection === 'branches' ? 'block pb-3' : 'hidden'
                        } md:block md:pb-0`}
                      >
                        <div
                          className={
                            selectedDept
                              ? 'space-y-2 md:max-w-md md:space-y-0'
                              : 'space-y-2 md:grid md:grid-cols-3 md:gap-2.5 md:space-y-0'
                          }
                        >
                          {visibleBranchCards.map(({ dep, addressLine, mapsUrl }) => (
                            <div
                              key={`branch-card-${dep}`}
                              className={`flex items-center justify-between gap-3 rounded-[6px] border p-2.5 transition ${
                                selectedDept
                                  ? 'border-accent bg-accent/15'
                                  : 'border-[#3A3A44] bg-[#2E2E38] md:flex-col md:items-stretch'
                              }`}
                            >
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <p className="truncate text-[13px] font-medium text-white">
                                  {getFooterShopName(dep)}
                                </p>
                                {addressLine ? (
                                  <p className="line-clamp-2 text-[11.5px] leading-snug text-[#B8B8C0]">
                                    {addressLine}
                                  </p>
                                ) : (
                                  !selectedDept && (
                                    <p className="text-[11.5px] leading-snug text-[#8E8E98]">
                                      {language === 'en' ? 'Address unavailable' : 'አድራሻ የለም'}
                                    </p>
                                  )
                                )}
                              </div>
                              {mapsUrl && (
                                <a
                                  href={mapsUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  aria-label={
                                    language === 'en'
                                      ? `Open ${getFooterShopName(dep)} map`
                                      : `የ${getFooterShopName(dep)} ካርታ ክፈት`
                                  }
                                  className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-[6px] border border-[#3A3A44] bg-[#24242C] px-3 text-xs font-medium whitespace-nowrap text-accent transition hover:border-accent active:scale-[0.98] active:bg-[#3A3A46]"
                                >
                                  <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                                  <span>{language === 'en' ? 'Map' : 'ካርታ'}</span>
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 4b. Direct full-width Customer support row */}
                  <div className={showBranchesSection ? 'md:col-span-4 md:space-y-2' : 'md:col-span-12 md:max-w-sm md:space-y-2'}>
                    <h3 className="hidden text-[14px] font-normal text-white md:block">
                      {language === 'en' ? 'Support' : 'ድጋፍ'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setSupportOrderId(undefined);
                        setSupportDepartment(
                          department === 'Men' || department === 'Kids' ? department : 'Women',
                        );
                        setShowSupportModal(true);
                      }}
                      className="flex min-h-[48px] w-full items-center justify-between gap-3 py-2 text-left text-[14px] font-normal text-white transition hover:text-accent active:bg-white/5 active:text-accent md:rounded-[6px] md:border md:border-[#3A3A44] md:bg-[#2E2E38] md:px-3 md:hover:border-accent md:active:scale-[0.98] md:active:bg-[#3A3A46]"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <MessageCircle className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                        <span className="truncate">
                          {language === 'en' ? 'Customer support' : 'የደንበኛ ድጋፍ'}
                        </span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* 5. "We accept" + Active Official Payment Logos Grid + Cash on delivery */}
                {showFooterPayments && (
                  <div className="mt-3">
                    <p className="text-[12px] text-[#B8B8C0]">
                      {language === 'en' ? 'We accept' : 'የምንቀበላቸው ክፍያዎች'}
                    </p>

                    {activeFooterPaymentLogos.length > 0 && (
                      <div className="mt-2 grid grid-cols-3 gap-2 md:max-w-[420px]">
                        {activeFooterPaymentLogos.map((pm) => (
                          <div
                            key={`foot-pay-${pm.id}`}
                            title={pm.name}
                            className="flex h-[48px] min-w-0 items-center justify-center rounded-[6px] bg-white px-[10px] py-[6px]"
                          >
                            <img
                              src={pm.src}
                              alt={pm.name}
                              width={88}
                              height={28}
                              className={`h-auto w-auto max-w-full ${pm.maxHeightClass} object-contain`}
                              loading="lazy"
                              decoding="async"
                              draggable={false}
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    {isFooterCodEnabled && (
                      <p className="mt-2 flex items-center gap-1.5 text-[12px] text-[#B8B8C0]">
                        <Banknote className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                        <span>
                          {language === 'en' ? 'Cash on delivery' : 'ሲደርስ በጥሬ ገንዘብ'}
                        </span>
                      </p>
                    )}
                  </div>
                )}

                {/* 6. Small Centered Row: Returns · Privacy · Terms */}
                <div className="mt-1.5 flex items-center justify-center gap-1 text-[12px] text-[#B8B8C0]">
                  <button
                    type="button"
                    onClick={() => setActivePolicyModal('returns')}
                    className="inline-flex min-h-[48px] items-center rounded-[6px] px-2 transition-colors hover:text-accent active:bg-white/5 active:text-accent"
                  >
                    {language === 'en' ? 'Returns' : 'መመለሻ'}
                  </button>
                  <span aria-hidden="true" className="text-[#5A5A66]">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => setActivePolicyModal('privacy')}
                    className="inline-flex min-h-[48px] items-center rounded-[6px] px-2 transition-colors hover:text-accent active:bg-white/5 active:text-accent"
                  >
                    {language === 'en' ? 'Privacy' : 'ግላዊነት'}
                  </button>
                  <span aria-hidden="true" className="text-[#5A5A66]">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => setActivePolicyModal('terms')}
                    className="inline-flex min-h-[48px] items-center rounded-[6px] px-2 transition-colors hover:text-accent active:bg-white/5 active:text-accent"
                  >
                    {language === 'en' ? 'Terms' : 'ውሎች'}
                  </button>
                </div>

                {/* 7. Centered Copyright Line + Back to top */}
                <p className="-mt-1 text-center text-[11px] text-[#8E8E98]">
                  {language === 'en'
                    ? `© ${new Date().getFullYear()} Belika Online Store`
                    : `© ${new Date().getFullYear()} ቤሊካ ኦንላይን ሱቅ`}
                </p>
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                    className="inline-flex min-h-[48px] items-center gap-1 rounded-[6px] px-3 text-[11.5px] text-[#B8B8C0] transition-colors hover:text-accent active:bg-white/5 active:text-accent"
                  >
                    <ChevronUp className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                    <span>{language === 'en' ? 'Back to top' : 'ወደ ላይ ተመለስ'}</span>
                  </button>
                </div>
              </div>

              {/* All Shops Slide-Up Branch Selector Drawer (when 2+ branches exist) */}
              {showBranchDrawer && allFooterBranches.length > 1 && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={language === 'en' ? 'Store Branches' : 'የመደብር ቅርንጫፎች'}
                  onClick={() => setShowBranchDrawer(false)}
                  className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-[1px] sm:items-center sm:p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-lg rounded-t-2xl border border-white/15 bg-charcoal p-4 pb-6 text-white shadow-2xl sm:rounded-2xl sm:p-5"
                  >
                    <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" />

                    <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-white">
                          {language === 'en' ? 'Store Branches' : 'የመደብር ቅርንጫፎች'}
                        </h3>
                        <span className="rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-accent-border">
                          {allFooterBranches.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowBranchDrawer(false)}
                        aria-label={language === 'en' ? 'Close branches drawer' : 'ዝጋ'}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-[#D4D4D8] hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Department Filter Pills */}
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {(['All', 'Women', 'Men', 'Kids'] as const).map((depFilter) => {
                        const isActive = branchDrawerFilter === depFilter;
                        return (
                          <button
                            key={`drawer-filter-${depFilter}`}
                            type="button"
                            onClick={() => {
                              setBranchDrawerFilter(depFilter);
                              const matching = allFooterBranches.filter((loc) =>
                                branchServesDepartment(loc, depFilter),
                              );
                              if (matching.length > 0 && !matching.some((m) => m.id === expandedDrawerBranchId)) {
                                setExpandedDrawerBranchId(matching[0].id);
                              }
                            }}
                            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                              isActive
                                ? 'bg-accent text-charcoal'
                                : 'border border-white/15 bg-white/5 text-[#D4D4D8] hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            {depFilter}
                          </button>
                        );
                      })}
                    </div>

                    {/* Compact Branch Rows (Tap to Expand Details) */}
                    <div className="mt-3 max-h-[55vh] space-y-2 overflow-y-auto pr-0.5">
                      {drawerBranches.length === 0 ? (
                        <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-4 text-center text-xs text-[#A1A1AA]">
                          {language === 'en'
                            ? `No branches assigned specifically to ${branchDrawerFilter}.`
                            : `ለ${branchDrawerFilter} የተመደበ ቅርንጫፍ የለም።`}
                        </p>
                      ) : (
                        drawerBranches.map((branchItem) => {
                          const display = formatFooterBranchLines(branchItem, language);
                          const rowTitle =
                            display.branchName || display.buildingLine || display.secondaryLine;
                          if (!rowTitle) return null;
                          const isExpanded = expandedDrawerBranchId === branchItem.id;
                          const isActiveBranch =
                            (selectedFooterBranchId || allFooterBranches[0]?.id) === branchItem.id;

                          return (
                            <div
                              key={`drawer-branch-${branchItem.id}`}
                              className={`overflow-hidden rounded-xl border transition ${
                                isExpanded
                                  ? 'border-accent/60 bg-white/[0.06]'
                                  : 'border-white/10 bg-white/[0.03]'
                              }`}
                            >
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() => {
                                  setSelectedFooterBranchId(branchItem.id);
                                  setExpandedDrawerBranchId(isExpanded ? null : branchItem.id);
                                }}
                                className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <span
                                    className={`h-2 w-2 shrink-0 rounded-full ${
                                      isActiveBranch ? 'bg-accent' : 'bg-white/25'
                                    }`}
                                  />
                                  <span className="truncate text-xs font-bold text-white sm:text-sm">
                                    {rowTitle}
                                  </span>
                                  {branchItem.departments &&
                                    branchItem.departments.length > 0 &&
                                    branchItem.departments.length < 3 && (
                                      <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-[#D4D4D8]">
                                        {branchItem.departments.join(' · ')}
                                      </span>
                                    )}
                                </div>
                                {isExpanded ? (
                                  <ChevronUp className="h-4 w-4 shrink-0 text-accent" />
                                ) : (
                                  <ChevronDown className="h-4 w-4 shrink-0 text-[#A1A1AA]" />
                                )}
                              </button>

                              {isExpanded && (
                                <div className="space-y-2.5 border-t border-white/10 px-3.5 py-3 text-xs">
                                  {(display.buildingLine || display.secondaryLine) && (
                                    <div className="space-y-0.5">
                                      {display.buildingLine && (
                                        <p className="font-semibold text-white">
                                          {display.buildingLine}
                                        </p>
                                      )}
                                      {display.secondaryLine && (
                                        <p className="text-[#A1A1AA]">{display.secondaryLine}</p>
                                      )}
                                    </div>
                                  )}

                                  {(display.phone || display.mapsUrl) && (
                                    <div className="flex flex-wrap items-center gap-2">
                                      {display.phone && (
                                        <a
                                          href={`tel:${display.phone}`}
                                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-charcoal transition hover:bg-[#F4F4F5]"
                                        >
                                          <Phone className="h-3.5 w-3.5 shrink-0" />
                                          <span>
                                            {language === 'en' ? 'Call Store' : 'ይደውሉ'}
                                          </span>
                                        </a>
                                      )}
                                      {display.mapsUrl && (
                                        <a
                                          href={display.mapsUrl}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-accent-strong px-3 py-1.5 text-xs font-bold text-white transition hover:bg-accent-strong-hover"
                                        >
                                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                                          <span>{language === 'en' ? 'Location' : 'አቅጣጫ'}</span>
                                        </a>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Compact Returns / Privacy / Terms Policy Modal */}
              {activePolicyModal && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={
                    activePolicyModal === 'returns'
                      ? language === 'en'
                        ? 'Returns policy'
                        : 'የመመለሻ ፖሊሲ'
                      : activePolicyModal === 'privacy'
                        ? language === 'en'
                          ? 'Privacy policy'
                          : 'የግላዊነት ፖሊሲ'
                        : language === 'en'
                          ? 'Terms of service'
                          : 'የአገልግሎት ውሎች'
                  }
                  onClick={() => setActivePolicyModal(null)}
                  className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-[1px] sm:items-center sm:p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-md rounded-t-2xl border border-[#3A3A44] bg-[#24242C] p-5 text-white shadow-2xl sm:rounded-2xl"
                  >
                    <div className="flex items-center justify-between gap-3 border-b border-[#3A3A44] pb-3">
                      <h3 className="text-[16px] font-semibold text-white">
                        {activePolicyModal === 'returns'
                          ? language === 'en'
                            ? 'Returns & exchanges'
                            : 'መመለሻ እና መለወጫ'
                          : activePolicyModal === 'privacy'
                            ? language === 'en'
                              ? 'Privacy'
                              : 'ግላዊነት'
                            : language === 'en'
                              ? 'Terms'
                              : 'ውሎች'}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActivePolicyModal(null)}
                        aria-label={language === 'en' ? 'Close' : 'ዝጋ'}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[#B8B8C0] transition hover:bg-white/10 hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-3 space-y-2.5 text-[13px] leading-relaxed text-[#B8B8C0]">
                      {activePolicyModal === 'returns' &&
                        (language === 'en' ? (
                          <>
                            <p>
                              Unworn items with original tags and receipt can be exchanged for a
                              different size or store credit within 7 days of delivery at any
                              Belika branch in Addis Ababa.
                            </p>
                            <p>
                              Need help with a size exchange? Reach us through Customer support or
                              call the store during opening hours ({footerHoursLabel}).
                            </p>
                          </>
                        ) : (
                          <>
                            <p>
                              ያልተለበሱ እና መለያቸው ያልተነሳ እቃዎች በደረሰኝ በ7 ቀናት ውስጥ በማንኛውም የቤሊካ አዲስ አበባ
                              ቅርንጫፍ በሌላ መጠን መለወጥ ይቻላል።
                            </p>
                            <p>
                              እርዳታ ከፈለጉ በደንበኛ ድጋፍ ወይም በስራ ሰዓት ({footerHoursLabel}) ወደ ሱቅ ይደውሉ።
                            </p>
                          </>
                        ))}
                      {activePolicyModal === 'privacy' &&
                        (language === 'en' ? (
                          <>
                            <p>
                              Belika collects only the name, phone number, delivery address, and
                              payment reference needed to fulfill your order and keep you updated.
                            </p>
                            <p>
                              We never sell your contact details. To update or remove your account
                              details, contact Customer support anytime.
                            </p>
                          </>
                        ) : (
                          <>
                            <p>
                              ቤሊካ ትዕዛዝዎን ለማድረስ እና መረጃ ለመላክ አስፈላጊ የሆኑትን ስም፣ ስልክ ቁጥር፣ የማድረሻ
                              አድራሻ እና የክፍያ ማረጋገጫ ብቻ ይጠቀማል።
                            </p>
                            <p>
                              የግል መረጃዎን ለሶስተኛ ወገን አንሸጥም። መረጃዎን ለማስተካከል ወይም ለመሰረዝ የደንበኛ ድጋፍን
                              ያግኙ።
                            </p>
                          </>
                        ))}
                      {activePolicyModal === 'terms' &&
                        (language === 'en' ? (
                          <>
                            <p>
                              All prices are listed in Ethiopian Birr (ETB). Same-day delivery
                              applies across Addis Ababa for confirmed orders placed during store
                              hours ({footerHoursLabel}).
                            </p>
                            <p>
                              Bank transfer and mobile wallet orders are confirmed once payment
                              proof is verified. Cash on delivery is available on eligible orders.
                            </p>
                          </>
                        ) : (
                          <>
                            <p>
                              ሁሉም ዋጋዎች በኢትዮጵያ ብር (ETB) የተቀመጡ ናቸው። በስራ ሰዓት ({footerHoursLabel})
                              ለተረጋገጡ ትዕዛዞች በአዲስ አበባ ውስጥ በተመሳሳይ ቀን ማድረስ ይሰጣል።
                            </p>
                            <p>
                              የባንክ እና የሞባይል ክፍያ ትዕዛዞች የክፍያ ማረጋገጫ ሲታይ ይረጋገጣሉ። ሲደርስ በጥሬ ገንዘብ
                              መክፈልም ይቻላል።
                            </p>
                          </>
                        ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          );
        })()}
      </footer>
  );
}
