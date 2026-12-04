import React from 'react';

interface IconProps extends React.SVGProps<SVGSVGElement> {
  className?: string;
  size?: number | string;
}

/**
 * Crisp official-style vector SVG for Telegram
 */
export function TelegramIcon({ className = 'h-4 w-4', size, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      {...props}
    >
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .37z" />
    </svg>
  );
}

/**
 * Crisp official-style vector SVG for TikTok
 */
export function TikTokIcon({ className = 'h-4 w-4', size, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      {...props}
    >
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.88 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.88c.3 0 .58.05.85.14V9.45a6.3 6.3 0 0 0-.85-.06 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.75a8.28 8.28 0 0 0 4.84 1.54V6.84a4.85 4.85 0 0 1-1.08-.15z" />
    </svg>
  );
}

/**
 * Crisp official-style vector SVG for Google Maps Pin
 */
export function GoogleMapsIcon({ className = 'h-4 w-4', size, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      {...props}
    >
      <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z" />
    </svg>
  );
}

/**
 * Vector BELIKA interlocking geometric emblem in primary burgundy (#70243A)
 * and sparing champagne gold (#C5A46D), or inverted white + champagne gold on dark headers.
 */
export function BelikaLogoMark({
  className = 'h-7 w-6',
  variant = 'light',
}: {
  className?: string;
  variant?: 'light' | 'dark';
}) {
  const primaryFill = variant === 'dark' ? '#FFFFFF' : '#70243A';
  return (
    <svg viewBox="0 0 256 320" aria-hidden="true" className={className}>
      <path d="M24 64 H156 V100 H60 V208 L112 156 V206 L24 294 Z" fill={primaryFill} />
      <path
        d="M232 200 H100 V164 H196 V56 L144 108 V58 L232 -30 Z"
        transform="translate(0, 48)"
        fill="#C5A46D"
      />
    </svg>
  );
}

export function BelikaWordmark({
  variant = 'light',
  size = 'md',
}: {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
}) {
  const markSize =
    size === 'sm'
      ? 'h-5 w-4'
      : size === 'lg'
        ? 'h-8 w-7'
        : 'h-6 w-5 sm:h-7 sm:w-6';
  const textSize =
    size === 'sm'
      ? 'text-[18px] tracking-[0.14em]'
      : size === 'lg'
        ? 'text-[26px] tracking-[0.12em]'
        : 'text-[21px] sm:text-[24px] tracking-[0.13em]';
  const textColor = variant === 'dark' ? 'text-white' : 'text-[#242024]';

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 select-none">
      <BelikaLogoMark className={`${markSize} shrink-0`} variant={variant} />
      <span className={`font-display leading-none font-bold ${textSize} ${textColor}`}>
        BELIKA
      </span>
    </span>
  );
}

