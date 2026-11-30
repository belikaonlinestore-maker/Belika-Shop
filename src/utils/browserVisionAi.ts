import type { AiGarmentAnalysis, AiVisualSearchResult, Department } from '../data/belikaCatalog';

type PaletteEntry = {
  name: string;
  nameAm: string;
  hex: string;
  rgb: [number, number, number];
};

const FASHION_PALETTE: PaletteEntry[] = [
  { name: 'Black', nameAm: 'ጥቁር', hex: '#18181A', rgb: [24, 24, 26] },
  { name: 'Charcoal', nameAm: 'ጥቁር ግራጫ', hex: '#3A3B40', rgb: [58, 59, 64] },
  { name: 'Heather Grey', nameAm: 'ግራጫ', hex: '#8E9196', rgb: [142, 145, 150] },
  { name: 'Silver', nameAm: 'ብር', hex: '#C4C7CC', rgb: [196, 199, 204] },
  { name: 'White', nameAm: 'ነጭ', hex: '#F4F4F0', rgb: [244, 244, 240] },
  { name: 'Ivory Cream', nameAm: 'ክሬም', hex: '#EDE6D6', rgb: [237, 230, 214] },
  { name: 'Sand Beige', nameAm: 'አሸዋማ ቤዥ', hex: '#D6C4A8', rgb: [214, 196, 168] },
  { name: 'Tan', nameAm: 'ቀላ ያለ ቡናማ', hex: '#B8926A', rgb: [184, 146, 106] },
  { name: 'Khaki', nameAm: 'ካኪ', hex: '#9E9377', rgb: [158, 147, 119] },
  { name: 'Taupe', nameAm: 'ቶፕ ግራጫ', hex: '#7C7066', rgb: [124, 112, 102] },
  { name: 'Chocolate Brown', nameAm: 'ቡናማ', hex: '#5D4031', rgb: [93, 64, 49] },
  { name: 'Espresso', nameAm: 'ጠቆር ቡናማ', hex: '#38251D', rgb: [56, 37, 29] },
  { name: 'Navy', nameAm: 'ሰማያዊ ጥቁር', hex: '#1E2C47', rgb: [30, 44, 71] },
  { name: 'Denim Blue', nameAm: 'የጂንስ ሰማያዊ', hex: '#3D5F8A', rgb: [61, 95, 138] },
  { name: 'Cobalt Blue', nameAm: 'ደማቅ ሰማያዊ', hex: '#2356A8', rgb: [35, 86, 168] },
  { name: 'Sky Blue', nameAm: 'ሰማያዊ', hex: '#7FA9D6', rgb: [127, 169, 214] },
  { name: 'Olive Green', nameAm: 'ወይራ አረንጓዴ', hex: '#5F6644', rgb: [95, 102, 68] },
  { name: 'Sage', nameAm: 'ፈዛዛ አረንጓዴ', hex: '#8EA288', rgb: [142, 162, 136] },
  { name: 'Forest Green', nameAm: 'ጥቁር አረንጓዴ', hex: '#264A36', rgb: [38, 74, 54] },
  { name: 'Teal', nameAm: 'ቲል አረንጓዴ', hex: '#2B6E6C', rgb: [43, 110, 108] },
  { name: 'Burgundy', nameAm: 'ወይን ጠጅ ቀይ', hex: '#6F202D', rgb: [111, 32, 45] },
  { name: 'Crimson Red', nameAm: 'ቀይ', hex: '#B8292F', rgb: [184, 41, 47] },
  { name: 'Terracotta', nameAm: 'ሸክላ ቀይ', hex: '#B8543B', rgb: [184, 84, 59] },
  { name: 'Blush Pink', nameAm: 'ሮዝ', hex: '#E3B0B5', rgb: [227, 176, 181] },
  { name: 'Dusty Rose', nameAm: 'ደብዛዛ ሮዝ', hex: '#BA7E86', rgb: [186, 126, 134] },
  { name: 'Mustard Gold', nameAm: 'ቢጫ ወርቅ', hex: '#C7922B', rgb: [199, 146, 43] },
  { name: 'Plum Purple', nameAm: 'ሐምራዊ', hex: '#5D355E', rgb: [93, 53, 94] },
];

type GarmentTaxonomyRule = {
  keywords: string[];
  name: string;
  nameAm: string;
  categoryKeywords: string[];
  defaultCategory: string;
  subcategory: string;
  department: Exclude<Department, 'All'>;
  fabric: string;
  sizes: string[];
  sizeGuidance: string;
  sizeGuidanceAm: string;
  tags: string[];
  suggestedPriceEtb: number;
};

const GARMENT_RULES: GarmentTaxonomyRule[] = [
  {
    keywords: ['maillot', 'bodysuit', 'jumpsuit', 'romper', 'leotard', 'swimsuit', 'legging', 'brassiere', 'bikini', 'activewear'],
    name: 'Sculpting Activewear Jumpsuit / Bodysuit',
    nameAm: 'የሴቶች ስፖርት ጃምፕሱት / ቦዲሱት',
    categoryKeywords: ['jumpsuit', 'set', 'active', 'sport'],
    defaultCategory: 'Jumpsuits & Sets',
    subcategory: 'Sculpting Activewear',
    department: 'Women',
    fabric: 'Nylon-Spandex Contour Stretch Knit',
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    sizeGuidance: 'Compression athletic fit; take your true size or size up 1 for relaxed comfort.',
    sizeGuidanceAm: 'ሰውነትን የሚይዝ የስፖርት ልክ፤ ለላላ ምቾት 1 መጠን ከፍ አድርገው ይምረጡ።',
    tags: ['activewear', 'jumpsuit', 'sculpting', 'contour', 'women'],
    suggestedPriceEtb: 3400,
  },
  {
    keywords: ['jersey', 't-shirt', 'tee', 'polo', 'shirt'],
    name: 'Cotton Everyday Tee / Polo Shirt',
    nameAm: 'የጥጥ ቲሸርት / ፖሎ ሸሚዝ',
    categoryKeywords: ['polo', 'top', 'tee', 'shirt'],
    defaultCategory: 'Tops & Polos',
    subcategory: 'Everyday Tops',
    department: 'Men',
    fabric: '100% Combed Cotton Knit',
    sizes: ['S', 'M', 'L', 'XL'],
    sizeGuidance: 'Regular boutique fit. Choose your standard size.',
    sizeGuidanceAm: 'መደበኛ የአካል ልክ ነው።',
    tags: ['cotton', 'casual', 'everyday', 'breathable'],
    suggestedPriceEtb: 1850,
  },
  {
    keywords: ['gown', 'overskirt', 'hoopskirt', 'dress', 'abaya', 'kimono', 'stole', 'shawl', 'sari'],
    name: 'Embroidered Boutique Dress / Kemis',
    nameAm: 'የሴቶች ቀሚስ / ሀበሻ ቀሚስ',
    categoryKeywords: ['dress', 'kemis'],
    defaultCategory: 'Dresses & Kemis',
    subcategory: 'Boutique Dresses',
    department: 'Women',
    fabric: 'Soft Woven Cotton Blend',
    sizes: ['S', 'M', 'L', 'XL'],
    sizeGuidance: 'Flowing silhouette; standard boutique sizing.',
    sizeGuidanceAm: 'ለሰውነት ምቹ የሆነ ልክ።',
    tags: ['dress', 'kemis', 'elegant', 'occasion'],
    suggestedPriceEtb: 4900,
  },
  {
    keywords: ['running shoe', 'sneaker', 'trainer', 'athletic shoe', 'tennis shoe', 'shoe'],
    name: 'Performance Street Sneakers',
    nameAm: 'ዘመናዊ ስኒከር ጫማ',
    categoryKeywords: ['shoe', 'sneaker', 'footwear'],
    defaultCategory: 'Men Shoes',
    subcategory: 'Street Sneakers',
    department: 'Men',
    fabric: 'Breathable Mesh & Cushioned EVA Sole',
    sizes: ['39', '40', '41', '42', '43'],
    sizeGuidance: 'True to EU shoe sizing. Size up 1 if wearing thick athletic socks.',
    sizeGuidanceAm: 'በመደበኛ EU የጫማ መጠን ልክ ነው።',
    tags: ['sneakers', 'footwear', 'casual', 'athleisure'],
    suggestedPriceEtb: 4200,
  },
  {
    keywords: ['suit', 'blazer', 'tuxedo', 'bowtie', 'tie'],
    name: 'Tailored Two-Piece Blazer Suit',
    nameAm: 'የተስተካከለ ሙሉ ሱት',
    categoryKeywords: ['suit', 'set'],
    defaultCategory: 'Suits & Sets',
    subcategory: 'Tailored Suits',
    department: 'Men',
    fabric: 'Structured Wool-Blend Suiting',
    sizes: ['48', '50', '52', '54'],
    sizeGuidance: 'Structured shoulder fit. Check chest measurement before confirming.',
    sizeGuidanceAm: 'የተስተካከለ ቁርጥ፤ ከማዘዝዎ በፊት የደረት ልክ ያረጋግጡ።',
    tags: ['formal', 'tailored', 'suit', 'occasion'],
    suggestedPriceEtb: 8500,
  },
  {
    keywords: ['jacket', 'trench coat', 'coat', 'cardigan', 'sweatshirt', 'hoodie', 'parka', 'windbreaker'],
    name: 'Structured Layering Jacket',
    nameAm: 'ዘመናዊ ጃኬት',
    categoryKeywords: ['jacket', 'outerwear'],
    defaultCategory: 'Jackets & Outerwear',
    subcategory: 'Layering Outerwear',
    department: 'Men',
    fabric: 'Brushed Cotton Twill & Soft Lining',
    sizes: ['M', 'L', 'XL', 'XXL'],
    sizeGuidance: 'Relaxed fit designed to layer comfortably over tees or shirts.',
    sizeGuidanceAm: 'ከቲሸርት ወይም ሸሚዝ በላይ ለመልበስ ምቹ የሆነ ልክ።',
    tags: ['outerwear', 'jacket', 'layering', 'streetwear'],
    suggestedPriceEtb: 4600,
  },
  {
    keywords: ['gown', 'overskirt', 'hoopskirt', 'dress', 'abaya', 'kimono', 'stole', 'shawl', 'sari'],
    name: 'Embroidered Boutique Dress / Kemis',
    nameAm: 'የሴቶች ቀሚስ / ሀበሻ ቀሚስ',
    categoryKeywords: ['dress', 'kemis'],
    defaultCategory: 'Dresses & Kemis',
    subcategory: 'Boutique Dresses',
    department: 'Women',
    fabric: 'Soft Woven Cotton Blend',
    sizes: ['S', 'M', 'L', 'XL'],
    sizeGuidance: 'Flowing silhouette; standard boutique sizing.',
    sizeGuidanceAm: 'ለሰውነት ምቹ የሆነ ልክ።',
    tags: ['dress', 'kemis', 'elegant', 'occasion'],
    suggestedPriceEtb: 4900,
  },
  {
    keywords: ['miniskirt', 'skirt', 'sarong'],
    name: 'Pleated Boutique Midi Skirt',
    nameAm: 'የሴቶች ቀሚስ / ጉርድ ቀሚስ',
    categoryKeywords: ['skirt'],
    defaultCategory: 'Skirts & Tights',
    subcategory: 'Midi Skirts',
    department: 'Women',
    fabric: 'Fluid Crepe & Woven Poly-Cotton',
    sizes: ['S', 'M', 'L'],
    sizeGuidance: 'High-waisted elasticated fit.',
    sizeGuidanceAm: 'ወገብ ላይ በሚመች ሁኔታ የሚለበስ።',
    tags: ['skirt', 'midi', 'pleated', 'chic'],
    suggestedPriceEtb: 2400,
  },
  {
    keywords: ['jean', 'denim', 'trouser', 'pants', 'shorts', 'swimming trunks', 'cargo'],
    name: 'Relaxed Utility & Denim Trousers',
    nameAm: 'ምቹ የካርጎ / ጂንስ ሱሪ',
    categoryKeywords: ['trouser', 'denim', 'pants'],
    defaultCategory: 'Trousers & Denim',
    subcategory: 'Everyday Trousers',
    department: 'Men',
    fabric: 'Heavyweight Cotton Twill / Stretch Denim',
    sizes: ['30', '32', '34', '36'],
    sizeGuidance: 'True to waist size with comfortable leg room.',
    sizeGuidanceAm: 'መደበኛ የወገብ መጠን።',
    tags: ['trousers', 'denim', 'cargo', 'streetwear'],
    suggestedPriceEtb: 3200,
  },
  {
    keywords: ['backpack', 'handbag', 'purse', 'wallet', 'sunglasses', 'cap', 'hat', 'bonnet'],
    name: 'Belika Everyday Fashion Accessory',
    nameAm: 'የፋሽን ቦርሳ / መለዋወጫ',
    categoryKeywords: ['set', 'accessory', 'jumpsuit'],
    defaultCategory: 'Jumpsuits & Sets',
    subcategory: 'Boutique Accessories',
    department: 'Women',
    fabric: 'Woven Canvas & Metallic Trim',
    sizes: ['Free size'],
    sizeGuidance: 'One size fits all.',
    sizeGuidanceAm: 'ለሁሉም የሚሆን አንድ መጠን።',
    tags: ['accessory', 'everyday', 'boutique'],
    suggestedPriceEtb: 2100,
  },
];

let cachedModelPromise: Promise<{
  classify: (img: HTMLImageElement, topk?: number) => Promise<Array<{ className: string; probability: number }>>;
}> | null = null;

async function getMobileNetModel() {
  if (!cachedModelPromise) {
    cachedModelPromise = (async () => {
      const tf = await import('@tensorflow/tfjs');
      try {
        await tf.setBackend('webgl');
      } catch {
        await tf.setBackend('cpu');
      }
      await tf.ready();
      const mobilenet = await import('@tensorflow-models/mobilenet');
      return await mobilenet.load({ version: 2, alpha: 1.0 });
    })().catch((err) => {
      cachedModelPromise = null;
      throw err;
    });
  }
  return cachedModelPromise;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image for local AI analysis.'));
    img.src = src;
  });
}

function closestPaletteColor(r: number, g: number, b: number): PaletteEntry {
  let best = FASHION_PALETTE[0];
  let bestDist = Number.POSITIVE_INFINITY;
  for (const entry of FASHION_PALETTE) {
    const dr = r - entry.rgb[0];
    const dg = g - entry.rgb[1];
    const db = b - entry.rgb[2];
    // Perceptual RGB weighting
    const dist = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
    if (dist < bestDist) {
      bestDist = dist;
      best = entry;
    }
  }
  return best;
}

function extractDominantGarmentColor(img: HTMLImageElement): PaletteEntry {
  const size = 72;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return FASHION_PALETTE[0];

  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  const counts = new Map<string, { entry: PaletteEntry; weight: number }>();
  let whiteWeight = 0;
  let nonWhiteWeight = 0;

  // Focus on center 72% where the product sits
  const minBound = Math.floor(size * 0.14);
  const maxBound = Math.ceil(size * 0.86);

  for (let y = minBound; y < maxBound; y += 1) {
    for (let x = minBound; x < maxBound; x += 1) {
      const idx = (y * size + x) * 4;
      const a = data[idx + 3];
      if (a < 128) continue;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      const isStudioWhite = r > 236 && g > 236 && b > 236;
      const matched = closestPaletteColor(r, g, b);

      // Weight center pixels slightly higher than edges
      const dx = (x - size / 2) / (size / 2);
      const dy = (y - size / 2) / (size / 2);
      const centerWeight = 1.5 - Math.min(1, Math.hypot(dx, dy)) * 0.7;

      if (isStudioWhite) {
        whiteWeight += centerWeight;
      } else {
        nonWhiteWeight += centerWeight;
      }

      const prev = counts.get(matched.name);
      counts.set(matched.name, {
        entry: matched,
        weight: (prev?.weight ?? 0) + centerWeight,
      });
    }
  }

  const ranked = Array.from(counts.values()).sort((a, b) => b.weight - a.weight);
  // Ignore White background if non-white garment pixels make up >= 22% of the center frame
  if (ranked[0]?.entry.name === 'White' && nonWhiteWeight > whiteWeight * 0.28) {
    const nonWhite = ranked.find((item) => item.entry.name !== 'White');
    if (nonWhite) return nonWhite.entry;
  }
  return ranked[0]?.entry ?? FASHION_PALETTE[0];
}

function extractGarmentColorsList(img: HTMLImageElement): PaletteEntry[] {
  const size = 72;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [FASHION_PALETTE[0]];

  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  const counts = new Map<string, { entry: PaletteEntry; weight: number }>();
  let totalWeight = 0;
  let whiteWeight = 0;
  let nonWhiteWeight = 0;

  const minBound = Math.floor(size * 0.16);
  const maxBound = Math.ceil(size * 0.84);

  for (let y = minBound; y < maxBound; y += 1) {
    for (let x = minBound; x < maxBound; x += 1) {
      const idx = (y * size + x) * 4;
      if (data[idx + 3] < 128) continue;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const isStudioWhite = r > 236 && g > 236 && b > 236;
      const matched = closestPaletteColor(r, g, b);
      const dx = (x - size / 2) / (size / 2);
      const dy = (y - size / 2) / (size / 2);
      const centerWeight = 1.5 - Math.min(1, Math.hypot(dx, dy)) * 0.7;
      totalWeight += centerWeight;
      if (isStudioWhite) whiteWeight += centerWeight;
      else nonWhiteWeight += centerWeight;

      const prev = counts.get(matched.name);
      counts.set(matched.name, {
        entry: matched,
        weight: (prev?.weight ?? 0) + centerWeight,
      });
    }
  }

  let ranked = Array.from(counts.values()).sort((a, b) => b.weight - a.weight);
  if (ranked[0]?.entry.name === 'White' && nonWhiteWeight > whiteWeight * 0.28) {
    ranked = ranked.filter((item) => item.entry.name !== 'White');
  }
  const picked = ranked
    .filter((item, idx) => idx === 0 || item.weight >= Math.max(totalWeight * 0.14, ranked[0].weight * 0.3))
    .slice(0, 3)
    .map((item) => item.entry);
  return picked.length > 0 ? picked : [FASHION_PALETTE[0]];
}

function matchGarmentRule(
  labels: string[],
  note: string,
): GarmentTaxonomyRule {
  const combined = `${labels.join(' ')} ${note}`.toLowerCase();

  for (const rule of GARMENT_RULES) {
    if (rule.keywords.some((kw) => combined.includes(kw))) {
      return rule;
    }
  }

  // Fallback default apparel rule
  return {
    keywords: [],
    name: note.trim() ? note.trim().slice(0, 60) : 'Belika Boutique Apparel',
    nameAm: 'የቤሊካ ፋሽን ልብስ',
    categoryKeywords: ['top', 'dress', 'set'],
    defaultCategory: 'Tops & Polos',
    subcategory: 'Boutique Arrivals',
    department: combined.includes('kid') || combined.includes('child')
      ? 'Kids'
      : combined.includes('women') || combined.includes('lady') || combined.includes('dress')
        ? 'Women'
        : 'Men',
    fabric: 'Cotton Blend',
    sizes: ['S', 'M', 'L', 'XL'],
    sizeGuidance: 'True to standard Ethiopian boutique sizing.',
    sizeGuidanceAm: 'መደበኛ የመደብሩ ልክ።',
    tags: ['boutique', 'everyday', 'new-arrival'],
    suggestedPriceEtb: 2500,
  };
}

function pickBestCategory(
  rule: GarmentTaxonomyRule,
  dept: Exclude<Department, 'All'>,
  existingCategories: string[],
): string {
  if (!existingCategories.length) return rule.defaultCategory;
  const deptToken = dept.toLowerCase();
  const scored = existingCategories.map((cat) => {
    const lower = cat.toLowerCase();
    let score = 0;
    if (lower.includes(deptToken)) score += 3;
    for (const kw of rule.categoryKeywords) {
      if (lower.includes(kw)) score += 5;
    }
    if (lower === rule.defaultCategory.toLowerCase()) score += 4;
    return { cat, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0] && scored[0].score > 0 ? scored[0].cat : existingCategories[0];
}

function inferDepartment(rule: GarmentTaxonomyRule, note: string): Exclude<Department, 'All'> {
  const lower = note.toLowerCase();
  if (/\b(kid|kids|child|children|boy|girl|toddler)\b/.test(lower)) return 'Kids';
  if (/\b(women|woman|lady|ladies|female|dress|kemis|skirt|flats|heels)\b/.test(lower)) return 'Women';
  if (/\b(men|man|male|mens|suit|polo|cargo)\b/.test(lower)) return 'Men';
  return rule.department;
}

export async function runBrowserGarmentAnalysis(options: {
  images: string[];
  note?: string;
  existingCategories?: string[];
  switchedFromReason?: string;
}): Promise<AiGarmentAnalysis> {
  const imgElements = await Promise.all(options.images.map((src) => loadImageElement(src)));

  // Extract real garment colors (supports multi-tone prints & trims) for every photo
  const perImagePaletteLists = imgElements.map((img) => extractGarmentColorsList(img));
  const perImagePalette = perImagePaletteLists.map((list) => list[0]);
  const uniqueSwatches = new Map<string, { name: string; nameAm: string; hex: string }>();
  for (const list of perImagePaletteLists) {
    for (const c of list) {
      if (!uniqueSwatches.has(c.name)) {
        uniqueSwatches.set(c.name, { name: c.name, nameAm: c.nameAm, hex: c.hex });
      }
    }
  }

  let detectedLabels: string[] = [];
  let neuralLoaded = false;

  try {
    const model = await getMobileNetModel();
    const firstPredictions = await model.classify(imgElements[0], 5);
    detectedLabels = firstPredictions.map((p) => p.className);
    neuralLoaded = true;
  } catch {
    // If CDN weights cannot be fetched offline, still use note + color extraction gracefully
    detectedLabels = [];
  }

  const note = options.note?.trim() || '';
  const rule = matchGarmentRule(detectedLabels, note);
  const department = inferDepartment(rule, note);
  const category = pickBestCategory(rule, department, options.existingCategories ?? []);
  const sizes =
    department === 'Kids' && rule.categoryKeywords.includes('shoe')
      ? ['28', '30', '32', '34']
      : department === 'Kids'
        ? ['4Y', '6Y', '8Y', '10Y']
        : rule.sizes;

  const primaryLabel = detectedLabels[0]?.split(',')[0]?.trim();
  const displayName =
    note && note.length >= 4 && note.length <= 55
      ? `${note.charAt(0).toUpperCase()}${note.slice(1)}`
      : primaryLabel && rule.keywords.length > 0
        ? `${rule.name} (${primaryLabel.replace(/\b\w/g, (ch) => ch.toUpperCase())})`
        : rule.name;

  return {
    name: displayName,
    nameAm: rule.nameAm,
    brand: 'Belika Select',
    department,
    category,
    subcategory: rule.subcategory,
    colors: Array.from(uniqueSwatches.values()),
    perImageColors: perImagePalette.map((c) => c.name),
    pattern: 'Solid / Textured',
    fabric: rule.fabric,
    suggestedPriceEtb: rule.suggestedPriceEtb,
    recommendedSizes: sizes,
    sizeGuidance: rule.sizeGuidance,
    sizeGuidanceAm: rule.sizeGuidanceAm,
    styleTags: Array.from(new Set([...rule.tags, ...perImagePalette.map((c) => c.name.toLowerCase())])).slice(0, 6),
    customizable: department === 'Women' && category.toLowerCase().includes('kemis'),
    description: neuralLoaded
      ? `Recognized via on-device MobileNet neural vision (${detectedLabels.slice(0, 2).join(', ') || 'apparel'}).`
      : 'Detected garment palette via on-device vision analyzer.',
    aiSource: {
      id: neuralLoaded ? 'browser:tfjs-mobilenet-v2' : 'browser:color-vision',
      label: neuralLoaded
        ? 'On-Device MobileNet v2 Vision AI (Free)'
        : 'On-Device Color Vision Analyzer (Free)',
      switchedFrom: options.switchedFromReason ? [options.switchedFromReason] : [],
    },
  };
}

export async function runBrowserVisualSearch(options: {
  imageBase64: string;
  catalog: Array<{
    id: string;
    name: string;
    nameAm: string;
    department: string;
    category: string;
    subcategory: string;
    colors: string[];
    styleTags: string[];
    price: number;
  }>;
  switchedFromReason?: string;
}): Promise<AiVisualSearchResult> {
  const img = await loadImageElement(options.imageBase64);
  const dominantColor = extractDominantGarmentColor(img);

  let detectedLabels: string[] = [];
  let neuralLoaded = false;
  try {
    const model = await getMobileNetModel();
    const predictions = await model.classify(img, 5);
    detectedLabels = predictions.map((p) => p.className);
    neuralLoaded = true;
  } catch {
    detectedLabels = [];
  }

  const rule = matchGarmentRule(detectedLabels, '');
  const detectedKeywords = Array.from(
    new Set([
      ...rule.tags,
      ...rule.categoryKeywords,
      ...detectedLabels.flatMap((l) => l.toLowerCase().split(/[,\s]+/)),
      dominantColor.name.toLowerCase(),
    ]),
  ).filter((w) => w.length >= 3);

  const scored = options.catalog
    .map((item) => {
      const hay = `${item.name} ${item.category} ${item.subcategory} ${item.styleTags.join(' ')}`.toLowerCase();
      let score = 42;
      const reasons: string[] = [];

      if (item.department === rule.department) {
        score += 12;
      }
      if (rule.categoryKeywords.some((kw) => item.category.toLowerCase().includes(kw))) {
        score += 24;
        reasons.push(`Same category (${item.category})`);
      }
      const matchedKeywords = detectedKeywords.filter((kw) => hay.includes(kw));
      if (matchedKeywords.length > 0) {
        score += Math.min(20, matchedKeywords.length * 7);
        reasons.push(`Style match (${matchedKeywords.slice(0, 2).join(', ')})`);
      }
      const colorMatch = item.colors.some(
        (c) =>
          c.toLowerCase().includes(dominantColor.name.toLowerCase()) ||
          dominantColor.name.toLowerCase().includes(c.toLowerCase()),
      );
      if (colorMatch) {
        score += 16;
        reasons.push(`Color match (${dominantColor.name})`);
      }

      return {
        id: item.id,
        score: Math.min(98, score),
        reason: reasons.length ? reasons.join(' · ') : `Suggested from ${item.department} ${item.category}`,
        reasonAm: reasons.length ? `ተመሳሳይ ${item.category} እና ቀለም (${dominantColor.nameAm})` : `ከ${item.category} ክፍል የተመረጠ`,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  return {
    detectedItem: rule.name,
    detectedItemAm: rule.nameAm,
    department: rule.department,
    category: rule.defaultCategory,
    colors: [{ name: dominantColor.name, nameAm: dominantColor.nameAm, hex: dominantColor.hex }],
    styleKeywords: detectedKeywords.slice(0, 5),
    matches: scored,
    aiSource: {
      id: neuralLoaded ? 'browser:tfjs-mobilenet-v2' : 'browser:color-vision',
      label: neuralLoaded
        ? 'On-Device MobileNet v2 Vision AI (Free)'
        : 'On-Device Color Vision Analyzer (Free)',
      switchedFrom: options.switchedFromReason ? [options.switchedFromReason] : [],
    },
  };
}
