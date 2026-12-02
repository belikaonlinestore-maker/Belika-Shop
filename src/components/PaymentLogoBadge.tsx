import React, { useState } from 'react';
import { PaymentMethod } from '../data/belikaCatalog';

export interface PaymentLogoBadgeProps {
  method?: PaymentMethod | string;
  customLogoUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PaymentLogoBadgeProps['size']>, string> = {
  xs: 'h-6 w-6 rounded-md',
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-9 w-9 rounded-xl',
  lg: 'h-11 w-11 rounded-xl',
};

type BrandMeta = {
  bg: string;
  accent: string;
  text: string;
  monogram: string;
};

const BANK_BRANDS: Record<string, BrandMeta> = {
  telebirr: { bg: '#0072CE', accent: '#10B981', text: '#FFFFFF', monogram: 'tb' },
  cbe: { bg: '#5B21B6', accent: '#F59E0B', text: '#FFFFFF', monogram: 'CBE' },
  boa: { bg: '#881337', accent: '#FBBF24', text: '#FFFFFF', monogram: 'BOA' },
  awash: { bg: '#1D4ED8', accent: '#F59E0B', text: '#FFFFFF', monogram: 'AW' },
  dashen: { bg: '#0F172A', accent: '#38BDF8', text: '#FFFFFF', monogram: 'DB' },
  chapa: { bg: '#0D9488', accent: '#A7F3D0', text: '#FFFFFF', monogram: 'CH' },
  cod: { bg: '#166534', accent: '#BBF7D0', text: '#FFFFFF', monogram: 'ETB' },
  wegagen: { bg: '#EA580C', accent: '#FED7AA', text: '#FFFFFF', monogram: 'WG' },
  hibret: { bg: '#4338CA', accent: '#C7D2FE', text: '#FFFFFF', monogram: 'HB' },
  zemen: { bg: '#B91C1C', accent: '#FDE68A', text: '#FFFFFF', monogram: 'ZM' },
  nib: { bg: '#92400E', accent: '#FDE68A', text: '#FFFFFF', monogram: 'NIB' },
  coop: { bg: '#15803D', accent: '#FDE047', text: '#FFFFFF', monogram: 'CO' },
  bunna: { bg: '#78350F', accent: '#FDBA74', text: '#FFFFFF', monogram: 'BN' },
  enat: { bg: '#9D174D', accent: '#FBCFE8', text: '#FFFFFF', monogram: 'EN' },
  berhan: { bg: '#0369A1', accent: '#BAE6FD', text: '#FFFFFF', monogram: 'BR' },
  oromia: { bg: '#047857', accent: '#FBBF24', text: '#FFFFFF', monogram: 'OR' },
  abay: { bg: '#0E7490', accent: '#A5F3FC', text: '#FFFFFF', monogram: 'AB' },
  amhara: { bg: '#1E40AF', accent: '#F59E0B', text: '#FFFFFF', monogram: 'AM' },
};

export function PaymentLogoBadge({
  method = 'cod',
  customLogoUrl,
  size = 'sm',
  className = '',
}: PaymentLogoBadgeProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const key = String(method || 'cod').toLowerCase();
  const brand = BANK_BRANDS[key] ?? {
    bg: '#111111',
    accent: '#F97316',
    text: '#FFFFFF',
    monogram: key.slice(0, 3).toUpperCase() || 'PAY',
  };

  if (customLogoUrl && !imgFailed) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#E5E7EB] bg-white p-0.5 ${SIZE_CLASSES[size]} ${className}`}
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

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden shadow-xs ${SIZE_CLASSES[size]} ${className}`}
      style={{ backgroundColor: brand.bg }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 36 36" className="h-full w-full" fill="none">
        <rect width="36" height="36" rx="8" fill={brand.bg} />
        <circle cx="30" cy="6" r="10" fill={brand.accent} fillOpacity="0.24" />
        {key === 'telebirr' ? (
          <>
            <path
              d="M11 23C11 16.5 16 11 23 10.5C21.5 16 18 19.5 13 21.5"
              stroke={brand.accent}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <circle cx="23.5" cy="11" r="2.6" fill="#FFFFFF" />
            <text
              x="18"
              y="28.5"
              textAnchor="middle"
              fill={brand.text}
              fontSize="7.5"
              fontWeight="800"
              fontFamily="system-ui, sans-serif"
            >
              telebirr
            </text>
          </>
        ) : key === 'cbe' ? (
          <>
            <path
              d="M18 6L27 10.5V16.5C27 21.8 23.1 26.4 18 28.5C12.9 26.4 9 21.8 9 16.5V10.5L18 6Z"
              stroke={brand.accent}
              strokeWidth="2.2"
              fill={brand.accent}
              fillOpacity="0.16"
            />
            <text
              x="18"
              y="20.5"
              textAnchor="middle"
              fill={brand.text}
              fontSize="9"
              fontWeight="800"
              fontFamily="system-ui, sans-serif"
            >
              CBE
            </text>
          </>
        ) : key === 'boa' ? (
          <>
            <polygon
              points="18,6 21,12.5 28,13 22.8,17.5 24.5,24.5 18,20.8 11.5,24.5 13.2,17.5 8,13 15,12.5"
              fill={brand.accent}
              fillOpacity="0.32"
              stroke={brand.accent}
              strokeWidth="1.6"
            />
            <text
              x="18"
              y="30"
              textAnchor="middle"
              fill={brand.text}
              fontSize="8.5"
              fontWeight="800"
              fontFamily="system-ui, sans-serif"
            >
              BOA
            </text>
          </>
        ) : key === 'awash' ? (
          <>
            <path
              d="M8 21C11 16 14 16 17 20C20 24 23 24 28 16"
              stroke={brand.accent}
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <text
              x="18"
              y="14"
              textAnchor="middle"
              fill={brand.text}
              fontSize="8.5"
              fontWeight="800"
              fontFamily="system-ui, sans-serif"
            >
              AW
            </text>
          </>
        ) : key === 'dashen' ? (
          <>
            <path
              d="M7 24L14.5 12L19.5 19L23.5 14.5L29 24H7Z"
              fill={brand.accent}
              fillOpacity="0.3"
              stroke={brand.accent}
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <text
              x="18"
              y="22.5"
              textAnchor="middle"
              fill={brand.text}
              fontSize="8"
              fontWeight="800"
              fontFamily="system-ui, sans-serif"
            >
              DB
            </text>
          </>
        ) : key === 'cod' ? (
          <>
            <rect
              x="7"
              y="10"
              width="22"
              height="16"
              rx="3"
              stroke={brand.accent}
              strokeWidth="1.8"
              fill={brand.accent}
              fillOpacity="0.16"
            />
            <text
              x="18"
              y="21"
              textAnchor="middle"
              fill={brand.text}
              fontSize="8.5"
              fontWeight="800"
              fontFamily="system-ui, sans-serif"
            >
              ETB
            </text>
          </>
        ) : (
          <>
            <rect
              x="7"
              y="7"
              width="22"
              height="22"
              rx="5"
              stroke={brand.accent}
              strokeWidth="1.5"
              strokeOpacity="0.6"
            />
            <text
              x="18"
              y="21.5"
              textAnchor="middle"
              fill={brand.text}
              fontSize="9.5"
              fontWeight="800"
              fontFamily="system-ui, sans-serif"
            >
              {brand.monogram}
            </text>
          </>
        )}
      </svg>
    </span>
  );
}
