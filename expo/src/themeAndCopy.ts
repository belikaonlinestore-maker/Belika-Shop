import { Dimensions, Platform, StatusBar } from "react-native";
import {
  DEFAULT_CATEGORIES,
  type CustomerAddress,
  type DeliveryCoordinates,
  type HeroPromoSlide,
  type Language,
  type Product,
  type StoreCategory,
} from "./domain";
import { PUBLISHED_API_BASE } from "./proxyApi";

export const SCREEN_WIDTH = Dimensions.get('window').width;
export const GALLERY_WIDTH = SCREEN_WIDTH - 32;
export const PDP_SLIDE_HEIGHT = Math.min(Math.round(GALLERY_WIDTH * (4 / 3)), 410);
export const TOP_INSET = Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 44;

export const ADDIS_ZONES: Array<{ label: string; labelAm: string; coords: DeliveryCoordinates }> = [
  { label: 'Bole Medhanialem', labelAm: 'ቦሌ መድኃኔዓለም', coords: { lat: 8.9974, lng: 38.7868 } },
  { label: 'Kazanchis', labelAm: 'ካዛንቺስ', coords: { lat: 9.0175, lng: 38.7681 } },
  { label: 'Piazza', labelAm: 'ፒያሳ', coords: { lat: 9.0331, lng: 38.7501 } },
  { label: 'Sarbet', labelAm: 'ሳርቤት', coords: { lat: 8.9962, lng: 38.7385 } },
  { label: 'Megenagna', labelAm: 'መገናኛ', coords: { lat: 9.0205, lng: 38.8022 } },
  { label: 'CMC / Ayat', labelAm: 'ሲኤምሲ', coords: { lat: 9.0254, lng: 38.8421 } },
];

export const ADDIS_PRESETS: Array<{ label: string; subcity: string; address: string }> = [
  { label: 'Jemo (ጀሞ)', subcity: 'Nifas Silk-Lafto', address: 'Jemo Condominium, Addis Ababa' },
  { label: 'Moon Star (ሙን ስታር)', subcity: 'Bole', address: 'Moon Star Area, Bole, Addis Ababa' },
  { label: 'Bole (ቦሌ)', subcity: 'Bole', address: 'Bole Medhanealem, Addis Ababa' },
  { label: 'CMC (ሲ ኤም ሲ)', subcity: 'Yeka', address: 'CMC Residential Area, Addis Ababa' },
  { label: 'Ayat (አያት)', subcity: 'Yeka', address: 'Ayat Condominium, Addis Ababa' },
  { label: 'Kazanchis (ካዛንቺስ)', subcity: 'Kirkos', address: 'Kazanchis, Addis Ababa' },
];

export const STORAGE_KEYS = {
  products: 'belika:v5:products',
  categories: 'belika:v3:categories',
  telegramCandidates: 'belika:v1:telegramCandidates',
  cart: 'belika:v2:cart',
  favorites: 'belika:v1:favorites',
  recentlyViewed: 'belika:v2:recentlyViewed',
  orders: 'belika:v3:orders',
  movements: 'belika:v1:movements',
  promos: 'belika:v1:promos',
  profile: 'belika:v1:profile',
  branches: 'belika:v2:branches',
  supportMessages: 'belika:v1:supportMessages',
  waitlist: 'belika:v1:waitlist',
  shopSales: 'belika:v1:shopSales',
  apiBaseUrl: 'belika:v2:apiBaseUrl',
};

export const COPY = {
  en: {
    shop: 'Shop',
    bag: 'Bag',
    search: 'Search outfits, Kemis, colors…',
    cameraBtn: 'Camera Search',
    departments: 'Our Shops',
    categories: 'Categories',
    allCategories: 'All',
    featured: 'Curated Boutique Feed',
    flashDrops: 'Flash Drops',
    recentlyViewed: 'Recently Viewed',
    all: 'All Shops',
    men: 'Belika Man',
    women: 'Belika Women',
    kids: 'Belika Kids',
    bannerTop: 'Addis Ababa, Ethiopia · Belika Online Store',
    bannerTitle: 'Modern Ethiopian fashion, smartly curated.',
    bannerText: 'Snap any outfit to find matching colors & styles, check exact garment sizing, or pin your Addis Ababa delivery spot on Google Maps.',
    bannerButton: 'Explore collection',
    sizes: 'Sizes',
    demo: 'Sample catalog · confirm price, size, and stock directly with Belika.',
    empty: 'No matching products found.',
    kidsSoon: 'Kids products will appear here once verified items are added.',
    wishlist: 'Wishlist',
    wishlistEmpty: 'Your wishlist is empty. Tap ♡ on any item to save it here.',
    samplePhoto: 'SAMPLE PHOTO',
    viewDetails: 'View',
    details: 'Item details',
    chooseSize: 'Choose size',
    sizeGuidance: 'Fit & Fabric Details',
    sizeHelp: 'Sizes come from shop notes. Confirm exact fit availability with staff.',
    photoHelp: 'Colors are extracted from photos; confirm exact shade with the shop.',
    customFitLabel: 'Gift / Delivery Note (optional)',
    customFitPlaceholder: 'e.g., Gift wrap or delivery note…',
    addToCart: 'Add to bag',
    cartTitle: 'Your bag',
    emptyCart: 'Your bag is empty.',
    subtotal: 'Subtotal',
    checkoutLater: 'Saved locally on this phone with your pinned Addis delivery address.',
    remove: 'Remove',
    staff: 'Studio',
    staffTitle: 'Belika Merchant Studio',
    localOnly: 'Saved on this phone. AI photo recognition & reverse-geocoding connect to your Belika server URL.',
    productName: 'Product name (English)',
    productNameAm: 'Amharic name (አማርኛ)',
    priceETB: 'Price in ETB',
    department: 'Department',
    colors: 'Colors',
    sizesInput: 'Sizes, comma separated',
    colorsInput: 'Colors, comma separated',
    addDraft: 'Save as draft',
    publishNow: 'Publish now',
    draft: 'Draft',
    published: 'Published',
    verifyPublish: 'Verify & publish',
    stock: 'Stock',
    orders: 'Orders',
    noOrders: 'No order requests yet.',
    orderRequest: 'Checkout & Delivery Pin',
    customerName: 'Customer name',
    customerPhone: 'Contact phone',
    fulfillment: 'Receiving method',
    pickup: 'Shop pickup (Megenagna)',
    delivery: 'Addis delivery',
    deliveryAddress: 'Delivery address (Sub-city & street)',
    deliveryLandmark: 'Nearby landmark / gate / floor',
    deliveryFeeNote: 'Estimated courier fee is calculated by Addis zone distance from Megenagna.',
    deliveryAddressRequired: 'Enter or select a delivery address.',
    orderSummary: 'Order summary',
    submitRequest: 'Submit order request',
    requested: 'Requested',
    confirmOrder: 'Confirm & reserve stock',
    completeOrder: 'Mark completed',
    cancelOrder: 'Cancel',
    stockError: 'Not enough stock for this variant.',
    chooseVariant: 'Choose a size and color.',
    remaining: 'available',
    outOfStock: 'Out of stock',
    orderSaved: 'Order request saved on this phone.',
    contactRequired: 'Enter customer name and phone.',
    sampleWarning: 'Sample stock (3 per variant) is for testing. Update with verified counts.',
    confirmed: 'Confirmed',
    outForDelivery: 'Out for delivery',
    completed: 'Completed',
    cancelled: 'Cancelled',
    total: 'Est. Total',
    inventoryHistory: 'Recent stock movements',
    noMovements: 'No stock movements recorded yet.',
    addProductHelp: 'Upload garment photos to auto-detect name, brand, material, colors, department & category. Enter price, sizes & quantities manually.',
    productFieldsRequired: 'Enter a product name, valid price, available sizes, and colors.',
    filters: 'Filters',
    clearFilters: 'Reset',
    myOrders: 'Recent Orders & Tracking',
    backToShop: 'Back to Shop',
  },
  am: {
    shop: 'መደብር',
    bag: 'ጋሪ',
    search: 'ልብሶችን፣ ቀሚስን፣ ቀለምን ይፈልጉ',
    cameraBtn: 'በካሜራ ፈልግ',
    departments: 'ክፍሎቻችን',
    categories: 'ምድቦች',
    allCategories: 'ሁሉም',
    featured: 'የተመረጡ ምርቶች',
    flashDrops: 'ፈጣን ቅናሾች',
    recentlyViewed: 'በቅርብ የታዩ',
    all: 'ሁሉም ሱቆች',
    men: 'ቤሊካ ወንዶች',
    women: 'ቤሊካ ሴቶች',
    kids: 'ቤሊካ ልጆች',
    bannerTop: 'አዲስ አበባ፣ ኢትዮጵያ · ቤሊካ ኦንላይን ስቶር',
    bannerTitle: 'ዘመናዊ የኢትዮጵያ ፋሽን እና ብልህ ግዢ።',
    bannerText: 'በካሜራ ፎቶ አንስተው ተመሳሳይ ልብሶችንና ቀለሞችን ይፈልጉ፣ ልክዎን ያስተካክሉ፣ እና በGoogle Maps አድራሻ ይምረጡ።',
    bannerButton: 'ስብስቡን ይመልከቱ',
    sizes: 'መጠን',
    demo: 'የሙከራ ካታሎግ · ዋጋን፣ መጠንን እና ክምችትን ከሱቁ ጋር ያረጋግጡ።',
    samplePhoto: 'የናሙና ምስል',
    empty: 'የሚዛመድ ምርት አልተገኘም።',
    kidsSoon: 'የተረጋገጡ የልጆች ምርቶች ሲጨመሩ እዚህ ይታያሉ።',
    wishlist: 'የምወዳቸው',
    wishlistEmpty: 'የምወዳቸው ዝርዝር ባዶ ነው።',
    viewDetails: 'ዝርዝር',
    details: 'የምርት ዝርዝር',
    chooseSize: 'መጠን ይምረጡ',
    sizeGuidance: 'የመጠን እና የጨርቅ መመሪያ',
    sizeHelp: 'መጠኖቹ ከፖስቱ የተወሰዱ ናቸው፤ ከሱቁ ጋር ያረጋግጡ።',
    photoHelp: 'ቀለሞቹ ከፎቶዎቹ የተለዩ ናቸው፤ ከሱቁ ጋር ያረጋግጡ።',
    customFitLabel: 'የማድረሻ / የስጦታ ማስታወሻ (አማራጭ)',
    customFitPlaceholder: 'ለምሳሌ፦ የስጦታ ማሸጊያ…',
    addToCart: 'ወደ ጋሪ ጨምር',
    cartTitle: 'ጋሪዎ',
    emptyCart: 'ጋሪዎ ባዶ ነው።',
    subtotal: 'ንዑስ ድምር',
    checkoutLater: 'በዚህ ስልክ ላይ ከማድረሻ አድራሻዎ ጋር ይቀመጣል።',
    remove: 'አስወግድ',
    staff: 'ነጋዴ',
    staffTitle: 'የቤሊካ ነጋዴ ክፍል',
    localOnly: 'በዚህ ስልክ ላይ ይቀመጣል። የAI ምስል መለያ ከቤሊካ ሰርቨር ጋር ይገናኛል።',
    productName: 'የምርት ስም (እንግሊዝኛ)',
    productNameAm: 'የአማርኛ ስም',
    priceETB: 'ዋጋ በብር',
    department: 'ክፍል',
    colors: 'ቀለሞች',
    sizesInput: 'መጠኖች፣ በኮማ ይለዩ',
    colorsInput: 'ቀለሞች፣ በኮማ ይለዩ',
    addDraft: 'እንደ ረቂቅ ጨምር',
    publishNow: 'ወዲያውኑ አትም',
    draft: 'ረቂቅ',
    published: 'ታትሟል',
    verifyPublish: 'አረጋግጥ እና አትም',
    stock: 'ክምችት',
    orders: 'ትዕዛዞች',
    noOrders: 'ገና የትዕዛዝ ጥያቄ የለም።',
    orderRequest: 'አድራሻ እና ትዕዛዝ መላኪያ',
    customerName: 'የደንበኛ ስም',
    customerPhone: 'ስልክ ቁጥር',
    fulfillment: 'የመቀበያ መንገድ',
    pickup: 'በሱቅ መውሰድ (መገናኛ)',
    delivery: 'አዲስ አበባ ማድረስ',
    deliveryAddress: 'የማድረሻ አድራሻ (ክፍለ ከተማና ሰፈር)',
    deliveryLandmark: 'የቅርብ ምልክት / በር',
    deliveryFeeNote: 'የማድረሻ ዋጋ ከመገናኛ ሱቃችን ርቀት አንጻር ይገመታል።',
    deliveryAddressRequired: 'እባክዎ የማድረሻ አድራሻ ይምረጡ ወይም ያስገቡ።',
    orderSummary: 'የትዕዛዝ ማጠቃለያ',
    submitRequest: 'የትዕዛዝ ጥያቄ አስቀምጥ',
    requested: 'ተጠይቋል',
    confirmOrder: 'አረጋግጥ እና ክምችት ያዝ',
    completeOrder: 'ተጠናቋል በል',
    cancelOrder: 'ሰርዝ',
    stockError: 'ለዚህ ትዕዛዝ በቂ ክምችት የለም።',
    chooseVariant: 'መጠንና ቀለም ይምረጡ።',
    remaining: 'ቀሪ',
    outOfStock: 'ከክምችት ውጪ',
    orderSaved: 'የትዕዛዝ ጥያቄው በዚህ ስልክ ተቀምጧል።',
    contactRequired: 'የደንበኛ ስምና ስልክ ያስገቡ።',
    sampleWarning: 'የናሙና ክምችት ለሙከራ ብቻ ነው። በተረጋገጠ ቁጥር ይተኩ።',
    confirmed: 'ተረጋግጧል',
    outForDelivery: 'በመንገድ ላይ ነው',
    completed: 'ተጠናቋል',
    cancelled: 'ተሰርዟል',
    total: 'ጠቅላላ ግምት',
    inventoryHistory: 'የቅርብ የክምችት ለውጦች',
    noMovements: 'ገና የክምችት ለውጥ አልተመዘገበም።',
    addProductHelp: 'ፎቶ ሲጫኑ AI ስም፣ ብራንድ፣ ጨርቅ፣ ቀለም፣ ክፍል እና ምድብን በራሱ ይለያል። ዋጋ፣ መጠንና ብዛትን እርስዎ ያስገቡ።',
    productFieldsRequired: 'የምርት ስም፣ ትክክክለኛ ዋጋ፣ መጠኖችና ቀለሞች ያስገቡ።',
    filters: 'ማጣሪያ',
    clearFilters: 'አጽዳ',
    myOrders: 'የቅርብ ትዕዛዞች እና ክትትል',
    backToShop: 'ወደ መደብር ተመለስ',
  },
};

export const COLORS = {
  ivory: '#FAF8F5',
  forest: '#1F7A4D',
  forestSoft: '#166534',
  ink: '#24242C',
  terracotta: '#D9741F',
  crimson: '#DC2626',
  crimsonSoft: '#FEF2F2',
  crimsonBorder: '#FECACA',
  error: '#DC2626',
  gold: '#D9741F',
  goldDark: '#B85D12',
  goldSoft: '#FEF3E8',
  goldBorder: '#F8D4B0',
  accentOrange: '#F5A25A',
  accentStrong: '#D9741F',
  amber: '#B45309',
  emerald: '#1F7A4D',
  white: '#FFFFFF',
  surface: '#FFFFFF',
  muted: '#52525B',
  subtle: '#71717A',
  line: '#ECE8E2',
  lineStrong: '#DDD8D0',
  sand: '#FAF8F5',
  surfaceAlt: '#F3EFE9',
};

export const HERO_PREVIEW_PHOTO = require('../assets/hero_editorial.jpg');
export const BELIKA_LOGO_ICON = require('../assets/belika_logo_icon.jpg');
export const BELIKA_LOGO_SPLASH = require('../assets/belika_logo_splash.jpg');
export const BELIKA_LOGO_TRANSPARENT = require('../assets/belika_logo_transparent.png');

export const CATEGORY_THUMBNAILS: Record<string, any> = {
  // Women
  'Dresses & Kemis': require('../assets/womens_kemis.jpg'),
  'Tops & Blouses': require('../assets/cotton_tee.jpg'),
  'Tops & Crops': require('../assets/cotton_tee.jpg'),
  'Trousers & Jeans': require('../assets/cargo_trousers.jpg'),
  'Skirts & Shorts': require('../assets/womens_midi_skirt.jpg'),
  'Skirts & Tights': require('../assets/womens_midi_skirt.jpg'),
  'Jumpsuits & Co-ord Sets': require('../assets/womens_coord_set.jpg'),
  'Jumpsuits & Sets': require('../assets/womens_coord_set.jpg'),
  'Activewear & Loungewear': require('../assets/womens_coord_set.jpg'),
  'Outerwear & Knitwear': require('../assets/mens_jacket.jpg'),
  'Outerwear & Jackets': require('../assets/mens_jacket.jpg'),
  'Women Shoes': require('../assets/womens_flats.jpg'),
  'Women Bags & Accessories': require('../assets/womens_kemis.jpg'),
  // Men
  'Tops, Polos & Shirts': require('../assets/polo_trio.jpg'),
  'Tops & Polos': require('../assets/polo_trio.jpg'),
  'Suits & Traditional Sets': require('../assets/mens_suit.jpg'),
  'Suits & Sets': require('../assets/mens_suit.jpg'),
  'Trousers & Denim': require('../assets/cargo_trousers.jpg'),
  'Activewear & Hoodies': require('../assets/cotton_tee.jpg'),
  'Men Shoes': require('../assets/kids_sneakers.jpg'),
  'Jackets & Outerwear': require('../assets/mens_jacket.jpg'),
  'Men Bags & Accessories': require('../assets/mens_suit.jpg'),
  // Kids
  'Baby & Toddler (0–24M)': require('../assets/kids_coord_set.jpg'),
  'Girls & Dresses': require('../assets/kids_coord_set.jpg'),
  'Kids Dresses & Sets': require('../assets/kids_coord_set.jpg'),
  'Boys Tops & Bottoms': require('../assets/kids_coord_set.jpg'),
  'Kids Tops & Bottoms': require('../assets/kids_coord_set.jpg'),
  'Kids Shoes': require('../assets/kids_sneakers.jpg'),
  'Kids Outerwear & Hoodies': require('../assets/kids_coord_set.jpg'),
  'Kids Outerwear': require('../assets/kids_coord_set.jpg'),
  'Kids Bags & Accessories': require('../assets/kids_coord_set.jpg'),
};

export const HERO_PROMO_SLIDES: HeroPromoSlide[] = [
  {
    id: 'promo-women-new',
    department: 'Women',
    badgeEn: 'BELIKA WOMEN · NEW EDIT',
    badgeAm: 'ቤሊካ ሴቶች · አዲስ የገቡ',
    titleEn: 'Handwoven Kemis & Linen Edit',
    titleAm: 'አዲስ የጥበብ ቀሚስ እና ሊነን',
    subtitleEn: 'Studio silhouettes · Code BELIKA10 for 10% off.',
    subtitleAm: 'ለአዲስ አበባ የተዘጋጁ · በBELIKA10 10% ቅናሽ።',
    ctaEn: 'Shop Women',
    ctaAm: 'የሴቶች ይዩ',
    image: require('../assets/hero_editorial.jpg'),
    accentHex: '#D9741F',
  },
  {
    id: 'promo-men-trending',
    department: 'Men',
    badgeEn: 'BELIKA MAN · NEW EDIT',
    badgeAm: 'ቤሊካ ወንዶች · አዲስ ስብስብ',
    titleEn: 'Diplomat Jackets & Smart Polos',
    titleAm: 'ዘመናዊ ዲፕሎማት ጃኬት እና ፖሎ',
    subtitleEn: 'Tailored suits, knit polos & utility cargos.',
    subtitleAm: 'ጥራት ያላቸው የወንዶች ሱቶች እና ፖሎዎች።',
    ctaEn: 'Shop Men',
    ctaAm: 'የወንዶች ይዩ',
    image: require('../assets/mens_suit.jpg'),
    accentHex: '#24242C',
  },
  {
    id: 'promo-kids-new',
    department: 'Kids',
    badgeEn: 'BELIKA KIDS · NEW DROP',
    badgeAm: 'ቤሊካ ልጆች · አዲስ ስብስብ',
    titleEn: 'Comfort Court Sneakers & Sets',
    titleAm: 'ለልጆች ምቹ ጫማዎች እና አልባሳት',
    subtitleEn: 'Breathable everyday footwear & co-ord sets.',
    subtitleAm: 'ለትምህርት ቤት እና ለእረፍት የተመረጡ።',
    ctaEn: 'Shop Kids',
    ctaAm: 'የልጆች ይዩ',
    image: require('../assets/kids_sneakers.jpg'),
    accentHex: '#F5A25A',
  },
  {
    id: 'promo-sale-all',
    department: 'All',
    badgeEn: 'BELIKA EDIT · SEASONAL PICKS',
    badgeAm: 'ቤሊካ · ልዩ የወቅቱ ስብስብ',
    titleEn: 'Boutique Picks · BELIKA10',
    titleAm: 'ልዩ ስብስብ · በBELIKA10',
    subtitleEn: 'Free Addis delivery on ETB 5,000+ orders.',
    subtitleAm: 'ከ5,000 ብር በላይ ነጻ የአዲስ አበባ ማድረስ።',
    ctaEn: 'Shop Look',
    ctaAm: 'አሁን ይግዙ',
    image: require('../assets/polo_trio.jpg'),
    accentHex: '#D9741F',
  },
];

export function convertCmTextToInches(text: string): string {
  return text.replace(/\d+(\.\d+)?/g, (num) => (Number(num) / 2.54).toFixed(1));
}

export function getLocalizedColor(product: Product, colorName: string | null | undefined, language: Language): string {
  if (!colorName) return '';
  if (language === 'en') return colorName;
  const swatch = product.colorSwatches?.find((s) => s.name.toLowerCase() === colorName.toLowerCase());
  if (swatch?.nameAm) return swatch.nameAm;
  const idx = product.imageLabels?.findIndex((l) => l.toLowerCase() === colorName.toLowerCase()) ?? -1;
  if (idx >= 0 && product.imageLabelsAm?.[idx]) return product.imageLabelsAm[idx];
  return colorName;
}

export function getLocalizedSize(sizeName: string | null | undefined, language: Language): string {
  if (!sizeName) return '';
  if (language === 'am' && sizeName.trim().toLowerCase() === 'free size') return 'ነጻ መጠን';
  return sizeName;
}

export function getLocalizedCategory(category: string, language: Language, categoriesList: StoreCategory[] = DEFAULT_CATEGORIES): string {
  if (language === 'en') return category;
  const match = categoriesList.find((c) => c.name.toLowerCase() === category.toLowerCase());
  return match?.nameAm || category;
}

export function monogramFor(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase() || 'BL';
}

export function resolveImageSource(img: any, baseUrl: string = PUBLISHED_API_BASE) {
  if (!img) return HERO_PREVIEW_PHOTO;
  if (typeof img === 'string') {
    const clean = img.trim();
    if (clean.startsWith('/')) {
      return { uri: `${baseUrl.replace(/\/+$/, '')}${clean}` };
    }
    return { uri: clean };
  }
  return img;
}

export const HUB_COLORS = {
  wine: '#24242C', // Primary BELIKA Charcoal (header & primary CTAs)
  wineDark: '#1A1A20', // Charcoal pressed
  wineDeep: '#141418',
  accent: '#D9741F', // Contrast-safe Strong Orange for text/icons on light surfaces
  accentBright: '#F5A25A', // Signature Belika Orange (dark headers, hairlines, indicator bars)
  pinkSoft: '#FEF3E8', // Warm orange tint for unread alerts & soft highlights
  pinkBand: '#FAF8F5', // Clean Warm Cream card band header
  pinkBorder: '#ECE8E2', // Clean hairline border
  warmBorder: '#F8D4B0', // Warm orange highlight border
  canvas: '#FAF8F5', // Warm Cream background
  card: COLORS.white, // '#FFFFFF'
  border: COLORS.line, // '#ECE8E2'
  surfaceSubtle: COLORS.surfaceAlt, // '#F3EFE9'
  ink: '#24242C', // Deep Charcoal text
  body: COLORS.muted, // '#52525B'
  muted: COLORS.subtle, // '#71717A'
  mintBg: '#ECFDF5',
  mintBorder: '#BBF7D0',
  green: COLORS.emerald, // '#1F7A4D'
  greenBright: '#16A34A',
  badgeRed: '#DC2626', // Notification badge
  danger: '#DC2626',
  amber: '#B45309', // Semantic warning amber
} as const;

export function hubGetInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'B';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function hubFormatShortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function hubFormatDateTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const datePart = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const timePart = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${datePart} · ${timePart}`;
}

export function hubFormatAddressTitle(addr: CustomerAddress): string {
  if (addr.subcity && addr.subcity.trim()) {
    const cleanSub = addr.subcity.trim().replace(/\s*subcity$/i, '');
    return `${addr.city}, ${cleanSub}`;
  }
  if (addr.label && addr.label.trim().toLowerCase() !== addr.city.trim().toLowerCase()) {
    return `${addr.city}, ${addr.label}`;
  }
  return addr.city;
}

