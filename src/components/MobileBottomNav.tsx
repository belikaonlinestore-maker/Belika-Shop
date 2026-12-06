import React from 'react';
import { Camera, Heart, LayoutGrid, Store, User } from 'lucide-react';
import { COPY, type Language } from '../data/belikaCatalog';

export type CustomerBottomTab = 'shop' | 'categories' | 'visual' | 'wishlist' | 'account';

export interface MobileBottomNavProps {
  language: Language;
  activeTab: CustomerBottomTab | null;
  wishlistCount: number;
  unreadNotificationCount: number;
  userName?: string | null;
  position?: 'fixed' | 'static';
  ariaLabel?: string;
  className?: string;
  onSelectShop: () => void;
  onSelectCategories: () => void;
  onSelectVisual: () => void;
  onSelectWishlist: () => void;
  onSelectAccount: () => void;
}

export function MobileBottomNav({
  language,
  activeTab,
  wishlistCount,
  unreadNotificationCount,
  userName,
  position = 'fixed',
  ariaLabel = 'Mobile quick navigation',
  className = '',
  onSelectShop,
  onSelectCategories,
  onSelectVisual,
  onSelectWishlist,
  onSelectAccount,
}: MobileBottomNavProps) {
  const t = COPY[language];
  const accountLabel =
    userName && userName.trim()
      ? userName.trim().split(/\s+/)[0]
      : language === 'en'
        ? 'Account'
        : 'መለያ';

  const basePositionClass =
    position === 'fixed'
      ? 'fixed right-0 bottom-0 left-0 z-40 bg-paper/96 shadow-[0_-4px_18px_rgba(36,36,44,0.06)] backdrop-blur-md md:hidden'
      : 'shrink-0 bg-paper/96';

  return (
    <nav
      aria-label={ariaLabel}
      className={`grid min-h-[58px] grid-cols-5 border-t border-border pb-[env(safe-area-inset-bottom)] ${basePositionClass} ${className}`}
    >
      <button
        type="button"
        aria-current={activeTab === 'shop' ? 'page' : undefined}
        onClick={onSelectShop}
        className={`relative flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 text-[10.5px] transition-colors ${
          activeTab === 'shop' ? 'font-bold text-accent-strong' : 'font-medium text-[#52525B]'
        }`}
      >
        {activeTab === 'shop' && (
          <span aria-hidden="true" className="absolute top-0 right-3 left-3 h-0.5 bg-accent" />
        )}
        <span className="flex h-7 items-center justify-center">
          <Store className="h-[19px] w-[19px] shrink-0" strokeWidth={1.85} />
        </span>
        <span className="max-w-full truncate leading-[13px] whitespace-nowrap">{t.shop}</span>
      </button>

      <button
        type="button"
        aria-current={activeTab === 'categories' ? 'page' : undefined}
        onClick={onSelectCategories}
        className={`relative flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 text-[10.5px] transition-colors ${
          activeTab === 'categories'
            ? 'font-bold text-accent-strong'
            : 'font-medium text-[#52525B]'
        }`}
      >
        {activeTab === 'categories' && (
          <span aria-hidden="true" className="absolute top-0 right-3 left-3 h-0.5 bg-accent" />
        )}
        <span className="flex h-7 items-center justify-center">
          <LayoutGrid className="h-[19px] w-[19px] shrink-0" strokeWidth={1.85} />
        </span>
        <span className="max-w-full truncate leading-[13px] whitespace-nowrap">
          {t.categories}
        </span>
      </button>

      <button
        type="button"
        aria-current={activeTab === 'visual' ? 'page' : undefined}
        onClick={onSelectVisual}
        className="relative flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 text-[10.5px] font-semibold text-accent-strong"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-soft text-accent-strong">
          <Camera className="h-4 w-4" strokeWidth={2} />
        </span>
        <span className="max-w-full truncate leading-[13px] whitespace-nowrap">
          {language === 'en' ? 'Visual' : 'ካሜራ'}
        </span>
      </button>

      <button
        type="button"
        aria-current={activeTab === 'wishlist' ? 'page' : undefined}
        onClick={onSelectWishlist}
        className={`relative flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 text-[10.5px] transition-colors ${
          activeTab === 'wishlist' ? 'font-bold text-accent-strong' : 'font-medium text-[#52525B]'
        }`}
      >
        {activeTab === 'wishlist' && (
          <span aria-hidden="true" className="absolute top-0 right-3 left-3 h-0.5 bg-accent" />
        )}
        <span className="flex h-7 items-center justify-center">
          <span className="relative inline-flex">
            <Heart
              className={`h-[19px] w-[19px] ${
                activeTab === 'wishlist' ? 'fill-accent-strong text-accent-strong' : ''
              }`}
              strokeWidth={1.85}
            />
            {wishlistCount > 0 && (
              <span className="absolute -top-1.5 -right-2.5 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-accent px-1 text-[9px] font-bold text-charcoal tabular-nums">
                {wishlistCount > 99 ? '99+' : wishlistCount}
              </span>
            )}
          </span>
        </span>
        <span className="max-w-full truncate leading-[13px] whitespace-nowrap">{t.wishlist}</span>
      </button>

      <button
        type="button"
        aria-current={activeTab === 'account' ? 'page' : undefined}
        onClick={onSelectAccount}
        className={`relative flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 text-[10.5px] transition-colors ${
          activeTab === 'account' ? 'font-bold text-accent-strong' : 'font-medium text-[#52525B]'
        }`}
      >
        {activeTab === 'account' && (
          <span aria-hidden="true" className="absolute top-0 right-3 left-3 h-0.5 bg-accent" />
        )}
        <span className="flex h-7 items-center justify-center">
          <span className="relative inline-flex">
            <User className="h-[19px] w-[19px]" strokeWidth={1.85} />
            {unreadNotificationCount > 0 && (
              <span className="absolute -top-1 -right-1.5 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[9px] font-bold text-white tabular-nums">
                {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
              </span>
            )}
          </span>
        </span>
        <span className="max-w-full truncate leading-[13px] whitespace-nowrap">{accountLabel}</span>
      </button>
    </nav>
  );
}
