import awashLogo from './awash.webp';
import boaLogo from './boa.webp';
import cbeLogo from './cbe.webp';
import chapaLogo from './chapa.webp';
import dashenLogo from './dashen.webp';
import telebirrLogo from './telebirr.webp';

export interface FooterPaymentLogo {
  id: 'telebirr' | 'chapa' | 'dashen' | 'cbe' | 'awash' | 'boa';
  name: string;
  src: string;
  maxHeightClass: string;
}

export const FOOTER_PAYMENT_LOGOS: readonly FooterPaymentLogo[] = [
  { id: 'telebirr', name: 'Telebirr', src: telebirrLogo, maxHeightClass: 'max-h-[28px]' },
  { id: 'chapa', name: 'Chapa', src: chapaLogo, maxHeightClass: 'max-h-[28px]' },
  { id: 'dashen', name: 'Dashen Bank', src: dashenLogo, maxHeightClass: 'max-h-[36px]' },
  {
    id: 'cbe',
    name: 'Commercial Bank of Ethiopia',
    src: cbeLogo,
    maxHeightClass: 'max-h-[28px]',
  },
  { id: 'awash', name: 'Awash Bank', src: awashLogo, maxHeightClass: 'max-h-[28px]' },
  { id: 'boa', name: 'Bank of Abyssinia', src: boaLogo, maxHeightClass: 'max-h-[28px]' },
] as const;

export const OFFICIAL_PAYMENT_LOGO_MAP: Record<FooterPaymentLogo['id'], FooterPaymentLogo> = {
  telebirr: FOOTER_PAYMENT_LOGOS[0],
  chapa: FOOTER_PAYMENT_LOGOS[1],
  dashen: FOOTER_PAYMENT_LOGOS[2],
  cbe: FOOTER_PAYMENT_LOGOS[3],
  awash: FOOTER_PAYMENT_LOGOS[4],
  boa: FOOTER_PAYMENT_LOGOS[5],
};

