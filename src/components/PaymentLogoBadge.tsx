import React, { useState } from 'react';
import { getPaymentMethodEntry, PaymentMethod } from '../data/belikaCatalog';

export interface PaymentLogoBadgeProps {
  method?: PaymentMethod | string;
  customLogoUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PaymentLogoBadgeProps['size']>, string> = {
  xs: 'h-6 w-6 rounded-md text-[9px]',
  sm: 'h-8 w-8 rounded-lg text-[11px]',
  md: 'h-9 w-9 rounded-xl text-xs',
  lg: 'h-11 w-11 rounded-xl text-sm',
};

export function PaymentLogoBadge({
  method = 'cod',
  customLogoUrl,
  size = 'sm',
  className = '',
}: PaymentLogoBadgeProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const key = String(method || 'cod').trim().toLowerCase();
  const entry = getPaymentMethodEntry(key);
  const brand = entry
    ? {
        bg: entry.badgeBg,
        border: entry.badgeBorder,
        accent: entry.badgeAccent,
        text: entry.badgeText,
        label: entry.badgeLabel,
        sublabel: entry.badgeSublabel,
      }
    : {
        bg: '#111111',
        border: '#27272A',
        accent: '#F97316',
        text: '#FFFFFF',
        label: key.slice(0, 4).toUpperCase() || 'PAY',
        sublabel: 'ETB',
      };

  if (customLogoUrl && !imgFailed) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#E5E7EB] bg-white p-0.5 shadow-xs ${SIZE_CLASSES[size]} ${className}`}
      >
        <img
          src={customLogoUrl}
          alt={key}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full rounded-[inherit] object-contain"
        />
      </span>
    );
  }

  // Clean typographic monogram brand badges
  return (
    <span
      className={`relative inline-flex shrink-0 flex-col items-center justify-center overflow-hidden border shadow-xs select-none transition-transform ${SIZE_CLASSES[size]} ${className}`}
      style={{
        backgroundColor: brand.bg,
        borderColor: brand.border,
        color: brand.text,
      }}
      aria-label={`${brand.label} payment badge`}
    >
      {/* Top micro brand highlight bar */}
      <span
        className="absolute top-0 inset-x-0 h-[2px] opacity-80"
        style={{ backgroundColor: brand.accent }}
        aria-hidden="true"
      />

      {key === 'telebirr' ? (
        <span className="flex flex-col items-center justify-center leading-none tracking-tight">
          <span className="font-extrabold tracking-tight" style={{ fontSize: size === 'xs' ? '7.5px' : size === 'sm' ? '9px' : '10.5px' }}>
            tele<span style={{ color: brand.accent }}>birr</span>
          </span>
          {size !== 'xs' && (
            <span
              className="mt-0.5 font-bold uppercase tracking-[0.14em] opacity-85"
              style={{ fontSize: '6px', color: brand.accent }}
            >
              PAY
            </span>
          )}
        </span>
      ) : key === 'cod' ? (
        <span className="flex flex-col items-center justify-center leading-none tracking-wider">
          <span className="font-extrabold tracking-wider" style={{ fontSize: size === 'xs' ? '8px' : size === 'sm' ? '10px' : '11px' }}>
            COD
          </span>
          {size !== 'xs' && (
            <span
              className="mt-0.5 font-bold tracking-widest opacity-85"
              style={{ fontSize: '6px', color: brand.accent }}
            >
              ETB
            </span>
          )}
        </span>
      ) : (
        <span className="flex flex-col items-center justify-center leading-none text-center">
          <span
            className="font-extrabold tracking-tight"
            style={{
              fontSize:
                brand.label.length > 5
                  ? size === 'xs'
                    ? '6.5px'
                    : size === 'sm'
                      ? '8px'
                      : '9.5px'
                  : size === 'xs'
                    ? '8px'
                    : size === 'sm'
                      ? '10px'
                      : '11px',
            }}
          >
            {brand.label}
          </span>
          {size !== 'xs' && brand.sublabel && (
            <span
              className="mt-0.5 font-bold tracking-[0.16em] opacity-85"
              style={{ fontSize: '5.5px', color: brand.accent }}
            >
              {brand.sublabel}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
