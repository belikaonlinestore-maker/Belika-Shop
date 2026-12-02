import React, { useState } from 'react';
import { PaymentMethod } from '../data/belikaCatalog';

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

type BrandMeta = {
  bg: string;
  border: string;
  accent: string;
  text: string;
  label: string;
  sublabel?: string;
};

const BRAND_CONFIGS: Record<string, BrandMeta> = {
  telebirr: {
    bg: '#0072CE',
    border: '#005BB5',
    accent: '#10B981',
    text: '#FFFFFF',
    label: 'telebirr',
    sublabel: 'PAY',
  },
  cbe: {
    bg: '#5B21B6',
    border: '#4C1D95',
    accent: '#F59E0B',
    text: '#FFFFFF',
    label: 'CBE',
    sublabel: 'BANK',
  },
  boa: {
    bg: '#881337',
    border: '#700D2B',
    accent: '#FBBF24',
    text: '#FFFFFF',
    label: 'BOA',
    sublabel: 'BANK',
  },
  awash: {
    bg: '#1D4ED8',
    border: '#1E40AF',
    accent: '#F59E0B',
    text: '#FFFFFF',
    label: 'AWASH',
    sublabel: 'BANK',
  },
  dashen: {
    bg: '#0F172A',
    border: '#020617',
    accent: '#38BDF8',
    text: '#FFFFFF',
    label: 'DASHEN',
    sublabel: 'BANK',
  },
  cod: {
    bg: '#166534',
    border: '#14532D',
    accent: '#BBF7D0',
    text: '#FFFFFF',
    label: 'COD',
    sublabel: 'ETB',
  },
  chapa: {
    bg: '#0D9488',
    border: '#0F766E',
    accent: '#A7F3D0',
    text: '#FFFFFF',
    label: 'CHAPA',
    sublabel: 'PAY',
  },
  wegagen: {
    bg: '#C2410C',
    border: '#9A3412',
    accent: '#FED7AA',
    text: '#FFFFFF',
    label: 'WEG',
    sublabel: 'BANK',
  },
  hibret: {
    bg: '#4338CA',
    border: '#3730A3',
    accent: '#C7D2FE',
    text: '#FFFFFF',
    label: 'HIBRET',
    sublabel: 'BANK',
  },
  zemen: {
    bg: '#B91C1C',
    border: '#991B1B',
    accent: '#FDE68A',
    text: '#FFFFFF',
    label: 'ZEMEN',
    sublabel: 'BANK',
  },
  nib: {
    bg: '#92400E',
    border: '#78350F',
    accent: '#FDE68A',
    text: '#FFFFFF',
    label: 'NIB',
    sublabel: 'BANK',
  },
  coop: {
    bg: '#15803D',
    border: '#166534',
    accent: '#FDE047',
    text: '#FFFFFF',
    label: 'COOP',
    sublabel: 'BANK',
  },
  bunna: {
    bg: '#78350F',
    border: '#572608',
    accent: '#FDBA74',
    text: '#FFFFFF',
    label: 'BUNNA',
    sublabel: 'BANK',
  },
  enat: {
    bg: '#9D174D',
    border: '#831843',
    accent: '#FBCFE8',
    text: '#FFFFFF',
    label: 'ENAT',
    sublabel: 'BANK',
  },
  berhan: {
    bg: '#0369A1',
    border: '#075985',
    accent: '#BAE6FD',
    text: '#FFFFFF',
    label: 'BERHAN',
    sublabel: 'BANK',
  },
  oromia: {
    bg: '#047857',
    border: '#065F46',
    accent: '#FBBF24',
    text: '#FFFFFF',
    label: 'OROMIA',
    sublabel: 'BANK',
  },
  abay: {
    bg: '#0E7490',
    border: '#155E75',
    accent: '#A5F3FC',
    text: '#FFFFFF',
    label: 'ABAY',
    sublabel: 'BANK',
  },
  amhara: {
    bg: '#1E40AF',
    border: '#1E3A8A',
    accent: '#F59E0B',
    text: '#FFFFFF',
    label: 'AMHARA',
    sublabel: 'BANK',
  },
};

export function PaymentLogoBadge({
  method = 'cod',
  customLogoUrl,
  size = 'sm',
  className = '',
}: PaymentLogoBadgeProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const key = String(method || 'cod').toLowerCase();
  const brand = BRAND_CONFIGS[key] ?? {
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
