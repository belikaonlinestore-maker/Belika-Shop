import { useState } from 'react';
import { Banknote } from 'lucide-react';
import { OFFICIAL_PAYMENT_LOGO_MAP } from '../assets/payments';
import { getPaymentMethodEntry, PaymentMethod } from '../data/belikaCatalog';

export interface PaymentLogoBadgeProps {
  method?: PaymentMethod | string;
  customLogoUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  variant?: 'square' | 'chip';
  className?: string;
  imgClassName?: string;
  title?: string;
}

const SIZE_CLASSES: Record<NonNullable<PaymentLogoBadgeProps['size']>, string> = {
  xs: 'h-6 w-6 rounded-md',
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-9 w-9 rounded-xl',
  lg: 'h-11 w-11 rounded-xl',
};

const CHIP_SIZE_CLASSES: Record<NonNullable<PaymentLogoBadgeProps['size']>, string> = {
  xs: 'h-6 min-w-[42px] max-w-[68px] rounded-[5px] px-1.5 py-0.5',
  sm: 'h-8 min-w-[58px] max-w-[92px] rounded-[6px] px-2 py-1',
  md: 'h-10 min-w-[72px] max-w-[116px] rounded-[6px] px-2.5 py-1.5',
  lg: 'h-12 min-w-[96px] max-w-[160px] rounded-[8px] px-3 py-1.5',
};

const CHIP_IMG_MAX_H: Record<NonNullable<PaymentLogoBadgeProps['size']>, string> = {
  xs: 'max-h-[16px]',
  sm: 'max-h-[22px]',
  md: 'max-h-[26px]',
  lg: 'max-h-[32px]',
};

/**
 * Authentic brand vector SVGs modeled after official Ethiopian brand logos from Logo.et & EthiopianLogos.
 * Built with precision geometry, exact official color palettes, and balanced typography.
 */
function TelebirrVectorLogo() {
  return (
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <rect width="100" height="100" rx="20" fill="url(#tb-bg)" />
      <defs>
        <linearGradient id="tb-bg" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0072CE" />
          <stop offset="1" stopColor="#005CB9" />
        </linearGradient>
        <linearGradient id="tb-green" x1="25" y1="20" x2="80" y2="75" gradientUnits="userSpaceOnUse">
          <stop stopColor="#9DE224" />
          <stop offset="1" stopColor="#689F38" />
        </linearGradient>
      </defs>
      {/* Telebirr dynamic dual-fluttering leaves */}
      <path
        d="M47 18C33 21 23 33 25 47C27 57 35 64 46 65C43 56 43 45 50 37C55 31 63 27 71 25C64 21 55 18 47 18Z"
        fill="#FFFFFF"
        fillOpacity="0.95"
      />
      <path
        d="M51 22C65 20 75 31 73 44C71 54 62 62 51 63C55 54 55 44 48 36C43 30 35 26 27 24C34 20 43 18 51 22Z"
        fill="url(#tb-green)"
      />
      <circle cx="49" cy="40" r="4.5" fill="#FFFFFF" />
      {/* telebirr wordmark */}
      <text x="50" y="84" textAnchor="middle" fill="#FFFFFF" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="800" fontSize="13.5" letterSpacing="-0.3">
        tele<tspan fill="#9DE224">birr</tspan>
      </text>
    </svg>
  );
}

function CbeVectorLogo() {
  return (
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <rect width="100" height="100" rx="20" fill="url(#cbe-bg)" />
      <defs>
        <linearGradient id="cbe-bg" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop stopColor="#5E1671" />
          <stop offset="1" stopColor="#440D54" />
        </linearGradient>
        <linearGradient id="cbe-gold" x1="20" y1="20" x2="80" y2="80" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFC837" />
          <stop offset="1" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      {/* Commercial Bank of Ethiopia golden vault disc */}
      <circle cx="50" cy="41" r="23" fill="url(#cbe-gold)" />
      {/* Opposing balance scale cuts */}
      <path d="M50 20C38 20 29 29 29 41C29 53 38 62 50 62C42 59 37 51 37 41C37 31 42 23 50 20Z" fill="#4B0F5D" />
      <path d="M50 20C62 20 71 29 71 41C71 53 62 62 50 62C58 59 63 51 63 41C63 31 58 23 50 20Z" fill="#4B0F5D" />
      {/* Central wealth pillar */}
      <rect x="47.5" y="25" width="5" height="32" rx="2.5" fill="#FFF2B2" />
      <circle cx="50" cy="41" r="5" fill="#FFC837" stroke="#4B0F5D" strokeWidth="2" />
      {/* CBE typography */}
      <text x="50" y="85" textAnchor="middle" fill="#FFFFFF" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="900" fontSize="16" letterSpacing="1">
        CBE
      </text>
      <rect x="36" y="89" width="28" height="2" rx="1" fill="#FFC837" />
    </svg>
  );
}

function BoaVectorLogo() {
  return (
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <rect width="100" height="100" rx="20" fill="url(#boa-bg)" />
      <defs>
        <linearGradient id="boa-bg" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8A1538" />
          <stop offset="1" stopColor="#670B26" />
        </linearGradient>
        <linearGradient id="boa-gold" x1="20" y1="20" x2="80" y2="80" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FCD34D" />
          <stop offset="1" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      {/* Bank of Abyssinia Crown Arch & Queen Profile Emblem */}
      <path
        d="M50 17C33 17 24 29 24 44C24 53 29 59 36 62L33 45C33 35 40 27 50 27C60 27 67 35 67 45L64 62C71 59 76 53 76 44C76 29 67 17 50 17Z"
        fill="url(#boa-gold)"
      />
      {/* Crown tiara rays */}
      <polygon points="50,13 46,23 54,23" fill="#FDE68A" />
      <polygon points="41,16 39,25 46,23" fill="#FCD34D" />
      <polygon points="59,16 54,23 61,25" fill="#FCD34D" />
      <polygon points="33,22 33,30 39,26" fill="#F59E0B" />
      <polygon points="67,22 61,26 67,30" fill="#F59E0B" />
      {/* Central 8-point Abyssinian star */}
      <path d="M50 35L52 41L58 43L52 45L50 51L48 45L42 43L48 41Z" fill="#FFFFFF" />
      {/* BOA Typography */}
      <text x="50" y="83" textAnchor="middle" fill="#FFFFFF" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="900" fontSize="15" letterSpacing="1">
        BOA
      </text>
      <text x="50" y="93" textAnchor="middle" fill="#FCD34D" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="700" fontSize="6.5" letterSpacing="1.2">
        ABYSSINIA
      </text>
    </svg>
  );
}

function ApolloVectorLogo() {
  return (
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <rect width="100" height="100" rx="20" fill="url(#apollo-bg)" />
      <defs>
        <linearGradient id="apollo-bg" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0B1120" />
          <stop offset="1" stopColor="#020617" />
        </linearGradient>
        <linearGradient id="apollo-orange" x1="20" y1="20" x2="80" y2="80" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FF7A00" />
          <stop offset="1" stopColor="#FF3D00" />
        </linearGradient>
      </defs>
      {/* Apollo next-gen digital banking orbit & delta */}
      <ellipse
        cx="50"
        cy="41"
        rx="28"
        ry="12"
        stroke="#38BDF8"
        strokeWidth="2.5"
        strokeDasharray="6 2"
        transform="rotate(-25 50 41)"
        opacity="0.85"
      />
      <path d="M50 17L68 53L55 49L50 37L45 49L32 53Z" fill="url(#apollo-orange)" />
      <polygon points="50,25 53,36 47,36" fill="#FFFFFF" />
      <circle cx="68" cy="33" r="3" fill="#38BDF8" />
      {/* APOLLO typography */}
      <text x="50" y="83" textAnchor="middle" fill="#FFFFFF" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="900" fontSize="13.5" letterSpacing="2">
        APOLLO
      </text>
      <text x="50" y="93" textAnchor="middle" fill="#FF7A00" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="700" fontSize="6.5" letterSpacing="1.5">
        BY BOA
      </text>
    </svg>
  );
}

function AwashVectorLogo() {
  return (
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <rect width="100" height="100" rx="20" fill="url(#awash-bg)" />
      <defs>
        <linearGradient id="awash-bg" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0B3C85" />
          <stop offset="1" stopColor="#00255A" />
        </linearGradient>
        <linearGradient id="awash-sun" x1="0" y1="0" x2="0" y2="1" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FBBF24" />
          <stop offset="1" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      {/* Awash golden rising sun */}
      <circle cx="50" cy="33" r="14" fill="url(#awash-sun)" />
      <path d="M50 14V18M36 19L39 22M64 19L61 22M30 33H34M70 33H66" stroke="#FBBF24" strokeWidth="2.5" strokeLinecap="round" />
      {/* Undulating river waves of the Awash */}
      <path d="M22 55C30 49 38 59 50 53C62 47 70 57 78 51V61C70 67 62 57 50 63C38 69 30 59 22 65Z" fill="#60A5FA" />
      <path d="M22 46C30 40 38 50 50 44C62 38 70 48 78 42V48C70 54 62 44 50 50C38 56 30 46 22 52Z" fill="#FFFFFF" fillOpacity="0.95" />
      {/* AWASH typography */}
      <text x="50" y="83" textAnchor="middle" fill="#FFFFFF" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="900" fontSize="13.5" letterSpacing="1">
        AWASH
      </text>
      <text x="50" y="93" textAnchor="middle" fill="#FBBF24" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="700" fontSize="6.5" letterSpacing="1.2">
        BANK
      </text>
    </svg>
  );
}

function DashenVectorLogo() {
  return (
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <rect width="100" height="100" rx="20" fill="url(#dashen-bg)" />
      <defs>
        <linearGradient id="dashen-bg" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0A1D3E" />
          <stop offset="1" stopColor="#040D1D" />
        </linearGradient>
        <linearGradient id="dashen-cyan" x1="20" y1="20" x2="80" y2="80" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="1" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      {/* Mount Ras Dashen geometric triangular peak chevrons */}
      <polygon points="50,17 22,57 35,57 50,35" fill="url(#dashen-cyan)" />
      <polygon points="50,17 78,57 65,57 50,35" fill="#FFFFFF" />
      <polygon points="50,23 38,53 44,53 50,41 56,53 62,53" fill="#38BDF8" opacity="0.6" />
      <circle cx="50" cy="45" r="3.5" fill="#FFFFFF" />
      {/* DASHEN typography */}
      <text x="50" y="83" textAnchor="middle" fill="#FFFFFF" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="900" fontSize="13.5" letterSpacing="1">
        DASHEN
      </text>
      <text x="50" y="93" textAnchor="middle" fill="#38BDF8" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="700" fontSize="6.5" letterSpacing="1.2">
        BANK
      </text>
    </svg>
  );
}

function ChapaVectorLogo() {
  return (
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <rect width="100" height="100" rx="20" fill="url(#chapa-bg)" />
      <defs>
        <linearGradient id="chapa-bg" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop stopColor="#003D32" />
          <stop offset="1" stopColor="#001F19" />
        </linearGradient>
        <linearGradient id="chapa-mint" x1="20" y1="20" x2="80" y2="80" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      {/* Chapa continuous loop ribbon "C" */}
      <path
        d="M68 31C64 24 57 20 48 20C34 20 24 31 24 45C24 59 34 70 48 70C58 70 65 65 69 57L59 52C57 57 53 60 48 60C40 60 34 53 34 45C34 37 40 30 48 30C53 30 57 33 60 37L68 31Z"
        fill="url(#chapa-mint)"
      />
      <circle cx="68" cy="31" r="5" fill="#34D399" />
      <circle cx="68" cy="59" r="4.5" fill="#A7F3D0" />
      {/* chapa typography */}
      <text x="50" y="86" textAnchor="middle" fill="#FFFFFF" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="800" fontSize="14" letterSpacing="-0.2">
        chapa
      </text>
    </svg>
  );
}

function CodVectorLogo() {
  return (
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <rect width="100" height="100" rx="20" fill="url(#cod-bg)" />
      <defs>
        <linearGradient id="cod-bg" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop stopColor="#14532D" />
          <stop offset="1" stopColor="#0B381D" />
        </linearGradient>
        <linearGradient id="cod-mint" x1="20" y1="20" x2="80" y2="80" gradientUnits="userSpaceOnUse">
          <stop stopColor="#BBF7D0" />
          <stop offset="1" stopColor="#86EFAC" />
        </linearGradient>
      </defs>
      {/* Banknote / Cash delivery seal */}
      <rect x="22" y="24" width="56" height="34" rx="4" fill="#166534" stroke="url(#cod-mint)" strokeWidth="2.5" />
      <circle cx="50" cy="41" r="9" fill="url(#cod-mint)" />
      <text x="50" y="45" textAnchor="middle" fill="#14532D" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="900" fontSize="10">
        Br
      </text>
      <circle cx="28" cy="41" r="2.5" fill="url(#cod-mint)" />
      <circle cx="72" cy="41" r="2.5" fill="url(#cod-mint)" />
      {/* COD typography */}
      <text x="50" y="80" textAnchor="middle" fill="#FFFFFF" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="900" fontSize="15" letterSpacing="1">
        COD
      </text>
      <text x="50" y="90" textAnchor="middle" fill="#86EFAC" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="700" fontSize="6.5" letterSpacing="0.8">
        ON DELIVERY
      </text>
    </svg>
  );
}

/**
 * Extended authentic vectors for other Ethiopian financial institutions from Logo.et
 */
function WegagenVectorLogo() {
  return (
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <rect width="100" height="100" rx="20" fill="#7F1D1D" />
      <path d="M50 16L60 38H40L50 16Z" fill="#EA580C" />
      <circle cx="50" cy="44" r="14" fill="#F97316" />
      <path d="M30 54C38 48 62 48 70 54" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
      <text x="50" y="84" textAnchor="middle" fill="#FFFFFF" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="900" fontSize="12" letterSpacing="1">
        WEGAGEN
      </text>
    </svg>
  );
}

function HibretVectorLogo() {
  return (
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <rect width="100" height="100" rx="20" fill="#0F294A" />
      <circle cx="42" cy="38" r="15" stroke="#D97706" strokeWidth="4" />
      <circle cx="58" cy="38" r="15" stroke="#F59E0B" strokeWidth="4" />
      <text x="50" y="84" textAnchor="middle" fill="#FFFFFF" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="900" fontSize="13" letterSpacing="1">
        HIBRET
      </text>
    </svg>
  );
}

function NibVectorLogo() {
  return (
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <rect width="100" height="100" rx="20" fill="#1E3A8A" />
      <polygon points="50,22 64,30 64,46 50,54 36,46 36,30" fill="#F59E0B" />
      <ellipse cx="50" cy="38" rx="6" ry="9" fill="#1E3A8A" />
      <circle cx="44" cy="34" r="4" fill="#FFFFFF" opacity="0.8" />
      <circle cx="56" cy="34" r="4" fill="#FFFFFF" opacity="0.8" />
      <text x="50" y="84" textAnchor="middle" fill="#FFFFFF" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="900" fontSize="16" letterSpacing="2">
        NIB
      </text>
    </svg>
  );
}

function BerhanVectorLogo() {
  return (
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <rect width="100" height="100" rx="20" fill="#1E293B" />
      <circle cx="50" cy="38" r="12" fill="#EAB308" />
      <polygon points="50,16 54,24 62,20 58,28 66,32 58,36 64,44 56,44 58,52 50,46" fill="#FACC15" />
      <text x="50" y="84" textAnchor="middle" fill="#FFFFFF" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="900" fontSize="12" letterSpacing="1">
        BERHAN
      </text>
    </svg>
  );
}

function GenericBankVectorLogo({ label, bg = 'var(--color-charcoal, #24242C)', accent = 'var(--color-accent, #F5A25A)' }: { label: string; bg?: string; accent?: string }) {
  const displayLabel = (label || 'BANK').toUpperCase().slice(0, 5);
  return (
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
      <rect width="100" height="100" rx="20" fill={bg} />
      {/* Bank vault / shield icon */}
      <path d="M50 20L68 30V48C68 60 58 70 50 74C42 70 32 60 32 48V30L50 20Z" fill={accent} opacity="0.25" />
      <path d="M50 24L64 32V46C64 56 56 64 50 68C44 64 36 56 36 46V32L50 24Z" stroke={accent} strokeWidth="2.5" />
      <circle cx="50" cy="44" r="6" fill="#FFFFFF" />
      <text x="50" y="85" textAnchor="middle" fill="#FFFFFF" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="900" fontSize={displayLabel.length > 4 ? '11' : '13'} letterSpacing="1">
        {displayLabel}
      </text>
    </svg>
  );
}

/**
 * Returns the matching authentic vector SVG for any configured Ethiopian payment method or bank.
 */
export function renderPaymentVectorLogo(methodKey: string) {
  const key = String(methodKey || '').trim().toLowerCase();
  switch (key) {
    case 'telebirr':
      return <TelebirrVectorLogo />;
    case 'cbe':
      return <CbeVectorLogo />;
    case 'boa':
      return <BoaVectorLogo />;
    case 'apollo':
      return <ApolloVectorLogo />;
    case 'awash':
      return <AwashVectorLogo />;
    case 'dashen':
      return <DashenVectorLogo />;
    case 'chapa':
      return <ChapaVectorLogo />;
    case 'cod':
      return <CodVectorLogo />;
    case 'wegagen':
      return <WegagenVectorLogo />;
    case 'hibret':
      return <HibretVectorLogo />;
    case 'nib':
      return <NibVectorLogo />;
    case 'berhan':
      return <BerhanVectorLogo />;
    default: {
      const entry = getPaymentMethodEntry(key);
      const label = entry ? entry.shortName : key;
      const bg = entry ? entry.badgeBg : 'var(--color-charcoal, #24242C)';
      const accent = entry ? entry.badgeAccent : 'var(--color-accent, #F5A25A)';
      return <GenericBankVectorLogo label={label} bg={bg} accent={accent} />;
    }
  }
}

/**
 * PaymentLogoBadge:
 * Reuses the exact official Ethiopian payment logo files from src/assets/payments/ on a crisp white chip.
 * If an admin uploads a custom image file override, it displays that image inside the same white chip.
 */
export function PaymentLogoBadge({
  method = 'cod',
  customLogoUrl,
  size = 'sm',
  variant = 'square',
  className = '',
  imgClassName = '',
  title,
}: PaymentLogoBadgeProps) {
  const [customImgFailed, setCustomImgFailed] = useState(false);
  const key = String(method || 'cod').trim().toLowerCase();
  const entry = getPaymentMethodEntry(key);
  const label = entry ? entry.name : key.toUpperCase();
  const officialLogo =
    key in OFFICIAL_PAYMENT_LOGO_MAP
      ? OFFICIAL_PAYMENT_LOGO_MAP[key as keyof typeof OFFICIAL_PAYMENT_LOGO_MAP]
      : undefined;

  const isChip = variant === 'chip';
  const boxClass = isChip ? CHIP_SIZE_CLASSES[size] : SIZE_CLASSES[size];
  const maxHClass =
    imgClassName ||
    (isChip
      ? key === 'dashen' && size === 'md'
        ? 'max-h-[30px]'
        : key === 'dashen' && size === 'lg'
          ? 'max-h-[32px]'
          : CHIP_IMG_MAX_H[size]
      : 'h-full w-full');

  // If a custom image override was uploaded and hasn't failed, render it on a white rounded chip
  if (customLogoUrl && !customImgFailed) {
    return (
      <span
        title={title || label}
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#E5E7EB] bg-white shadow-xs select-none ${
          isChip ? boxClass : `p-0.5 ${boxClass}`
        } ${className}`}
      >
        <img
          src={customLogoUrl}
          alt={label}
          referrerPolicy="no-referrer"
          onError={() => setCustomImgFailed(true)}
          className={`h-auto w-auto max-w-full object-contain ${maxHClass}`}
          draggable={false}
        />
      </span>
    );
  }

  // Reuse the exact official PNG logo files used by the footer on a white rounded chip
  if (officialLogo) {
    return (
      <span
        title={title || officialLogo.name}
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#E5E7EB] bg-white select-none ${
          isChip ? boxClass : `px-1 py-0.5 ${boxClass}`
        } ${className}`}
      >
        <img
          src={officialLogo.src}
          alt={officialLogo.name}
          className={`h-auto w-auto max-w-full object-contain ${maxHClass}`}
          draggable={false}
        />
      </span>
    );
  }

  if (key === 'cod' && isChip) {
    return (
      <span
        title={title || label}
        aria-label={label}
        className={`inline-flex shrink-0 items-center justify-center gap-1.5 overflow-hidden border border-[#E5E7EB] bg-white text-charcoal select-none ${boxClass} ${className}`}
      >
        <Banknote className="h-4 w-4 shrink-0 text-[#D9741F]" aria-hidden="true" />
        <span className="text-[11px] font-bold tracking-tight whitespace-nowrap text-charcoal">
          COD
        </span>
      </span>
    );
  }

  return (
    <span
      title={title || label}
      aria-label={`${label} logo`}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden select-none transition-transform ${
        isChip ? `border border-[#E5E7EB] bg-white ${boxClass}` : boxClass
      } ${className}`}
    >
      {renderPaymentVectorLogo(key)}
    </span>
  );
}
