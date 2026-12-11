import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export type ParsedImage = {
  data: string;
  mimeType: string;
};

export type AiSourceMeta = {
  id: string;
  label: string;
};

const GEMINI_VISION_MODEL = {
  id: 'gemini-2.5-flash',
  label: 'Gemini 2.5 Flash',
} as const;

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.toLowerCase().includes('quota') ||
    msg.toLowerCase().includes('rate limit')
  );
}

function isAuthOrKeyError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  return (
    status === 401 ||
    status === 403 ||
    msg.includes('API_KEY_INVALID') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.toLowerCase().includes('invalid api key') ||
    msg.toLowerCase().includes('unauthorized')
  );
}

function isRetryableError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const msg = err instanceof Error ? err.message : String(err);
  return (
    isQuotaError(err) ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    /timed out|temporarily|unavailable|overloaded|503|502|504/i.test(msg)
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`));
    }, ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function extractJsonObject(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      const sliced = candidate.slice(firstBrace, lastBrace + 1);
      const parsed = JSON.parse(sliced);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    }
  }
  throw new Error('Gemini returned an invalid JSON response.');
}

function getGeminiKeys(): string[] {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_2,
    process.env.API_KEY,
  ];
  const valid: string[] = [];
  for (const raw of candidates) {
    const k = (raw || '').trim();
    if (k && !/^(MY_|YOUR_|REPLACE_|PLACEHOLDER|EXAMPLE)/i.test(k) && !valid.includes(k)) {
      valid.push(k);
    }
  }
  return valid;
}

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

const GARMENT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING },
    nameAm: { type: Type.STRING },
    brand: { type: Type.STRING },
    department: { type: Type.STRING, enum: ['Men', 'Women', 'Kids'] },
    category: { type: Type.STRING },
    subcategory: { type: Type.STRING },
    colors: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          nameAm: { type: Type.STRING },
          hex: { type: Type.STRING },
        },
        required: ['name', 'nameAm', 'hex'],
      },
    },
    perImageColors: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    pattern: { type: Type.STRING },
    fabric: { type: Type.STRING },
    suggestedPriceEtb: { type: Type.INTEGER },
    recommendedSizes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    sizeGuidance: { type: Type.STRING },
    sizeGuidanceAm: { type: Type.STRING },
    styleTags: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    customizable: { type: Type.BOOLEAN },
    description: { type: Type.STRING },
    productGroups: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          photoNumbers: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
          },
          name: { type: Type.STRING },
          nameAm: { type: Type.STRING },
          brand: { type: Type.STRING },
          department: { type: Type.STRING, enum: ['Men', 'Women', 'Kids'] },
          category: { type: Type.STRING },
          subcategory: { type: Type.STRING },
          colors: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                nameAm: { type: Type.STRING },
                hex: { type: Type.STRING },
              },
              required: ['name', 'nameAm', 'hex'],
            },
          },
          perImageColors: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          pattern: { type: Type.STRING },
          fabric: { type: Type.STRING },
          recommendedSizes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          sizeGuidance: { type: Type.STRING },
          sizeGuidanceAm: { type: Type.STRING },
          styleTags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          customizable: { type: Type.BOOLEAN },
          description: { type: Type.STRING },
        },
        required: [
          'photoNumbers',
          'name',
          'nameAm',
          'brand',
          'department',
          'category',
          'subcategory',
          'colors',
          'perImageColors',
          'pattern',
          'fabric',
          'recommendedSizes',
          'sizeGuidance',
          'sizeGuidanceAm',
          'styleTags',
          'customizable',
          'description',
        ],
      },
    },
  },
  required: [
    'name',
    'nameAm',
    'brand',
    'department',
    'category',
    'subcategory',
    'colors',
    'perImageColors',
    'pattern',
    'fabric',
    'suggestedPriceEtb',
    'recommendedSizes',
    'sizeGuidance',
    'sizeGuidanceAm',
    'styleTags',
    'customizable',
    'description',
    'productGroups',
  ],
};

const VISUAL_SEARCH_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    detectedItem: { type: Type.STRING },
    detectedItemAm: { type: Type.STRING },
    department: { type: Type.STRING, enum: ['All', 'Men', 'Women', 'Kids'] },
    category: { type: Type.STRING },
    colors: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          nameAm: { type: Type.STRING },
          hex: { type: Type.STRING },
        },
        required: ['name', 'nameAm', 'hex'],
      },
    },
    styleKeywords: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    matches: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          score: { type: Type.INTEGER },
          reason: { type: Type.STRING },
          reasonAm: { type: Type.STRING },
        },
        required: ['id', 'score', 'reason', 'reasonAm'],
      },
    },
  },
  required: [
    'detectedItem',
    'detectedItemAm',
    'department',
    'category',
    'colors',
    'styleKeywords',
    'matches',
  ],
};

export function getConfiguredAiSources(): Array<{ id: string; label: string; coolingDown: boolean }> {
  const keys = getGeminiKeys();
  if (keys.length === 0) return [];
  return [
    {
      id: `gemini:${GEMINI_VISION_MODEL.id}`,
      label: GEMINI_VISION_MODEL.label,
      coolingDown: false,
    },
  ];
}

async function runSingleGeminiRequest(options: {
  apiKey: string;
  mode: 'garment' | 'visual-search';
  images: ParsedImage[];
  prompt: string;
}): Promise<Record<string, unknown>> {
  const ai = createGeminiClient(options.apiKey);
  const selectedImages = options.mode === 'garment' ? options.images : options.images.slice(0, 1);
  const schema =
    options.mode === 'garment' ? GARMENT_RESPONSE_SCHEMA : VISUAL_SEARCH_RESPONSE_SCHEMA;

  const contentParts =
    options.mode === 'garment'
      ? [
          ...selectedImages.flatMap((img, idx) => [
            { text: `Photo ${idx + 1} of ${selectedImages.length}:` },
            { inlineData: { data: img.data, mimeType: img.mimeType } },
          ]),
          { text: options.prompt },
        ]
      : [
          { inlineData: { data: selectedImages[0].data, mimeType: selectedImages[0].mimeType } },
          { text: options.prompt },
        ];

  const response = await withTimeout(
    ai.models.generateContent({
      model: GEMINI_VISION_MODEL.id,
      contents: {
        parts: contentParts,
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: schema,
      },
    }),
    options.mode === 'garment' ? 35000 : 25000,
    GEMINI_VISION_MODEL.label,
  );

  const text = response.text?.trim();
  if (!text) {
    throw new Error(`${GEMINI_VISION_MODEL.label} returned an empty response.`);
  }
  return extractJsonObject(text);
}

export async function runGeminiVision(options: {
  mode: 'garment' | 'visual-search';
  images: ParsedImage[];
  prompt: string;
}): Promise<
  | { ok: true; data: Record<string, unknown>; aiSource: AiSourceMeta }
  | { ok: false; status: number; error: string }
> {
  const keys = getGeminiKeys();
  if (keys.length === 0) {
    return {
      ok: false,
      status: 503,
      error: 'Gemini AI key is not configured in Settings > Secrets (GEMINI_API_KEY).',
    };
  }

  let lastError: unknown = null;
  const maxAttempts = 3;

  for (let keyIndex = 0; keyIndex < keys.length; keyIndex += 1) {
    const apiKey = keys[keyIndex];
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const data = await runSingleGeminiRequest({
          apiKey,
          mode: options.mode,
          images: options.images,
          prompt: options.prompt,
        });
        return {
          ok: true,
          data,
          aiSource: {
            id: `gemini:${GEMINI_VISION_MODEL.id}`,
            label: GEMINI_VISION_MODEL.label,
          },
        };
      } catch (err) {
        lastError = err;
        if (isAuthOrKeyError(err)) {
          break;
        }
        if (isRetryableError(err) && attempt < maxAttempts) {
          await sleep(750 * attempt);
          continue;
        }
        break;
      }
    }
  }

  if (isAuthOrKeyError(lastError)) {
    return {
      ok: false,
      status: 403,
      error: 'Gemini API key is invalid or rejected. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }

  if (isQuotaError(lastError)) {
    return {
      ok: false,
      status: 429,
      error: 'Gemini request quota reached temporarily. Please wait a moment and try again.',
    };
  }

  const rawMsg = lastError instanceof Error ? lastError.message : 'Gemini photo detection failed.';
  return {
    ok: false,
    status: 502,
    error: rawMsg,
  };
}

const TELEGRAM_CHANNEL_POST_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    isProductPost: { type: Type.BOOLEAN },
    name: { type: Type.STRING },
    nameAm: { type: Type.STRING },
    brand: { type: Type.STRING },
    category: { type: Type.STRING },
    subcategory: { type: Type.STRING },
    price: { type: Type.INTEGER },
    compareAtPrice: { type: Type.INTEGER },
    sizes: { type: Type.STRING },
    colors: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          nameAm: { type: Type.STRING },
          hex: { type: Type.STRING },
        },
        required: ['name', 'nameAm', 'hex'],
      },
    },
    description: { type: Type.STRING },
    descriptionAm: { type: Type.STRING },
    fabric: { type: Type.STRING },
    pattern: { type: Type.STRING },
  },
  required: [
    'isProductPost',
    'name',
    'nameAm',
    'brand',
    'category',
    'subcategory',
    'price',
    'sizes',
    'colors',
    'description',
    'descriptionAm',
    'fabric',
    'pattern',
  ],
};

export type TelegramChannelPostExtraction = {
  isProductPost: boolean;
  name: string;
  nameAm: string;
  brand: string;
  category: string;
  subcategory: string;
  price: number;
  priceRequired?: boolean;
  compareAtPrice?: number;
  sizes: string;
  colors: Array<{ name: string; nameAm: string; hex: string }>;
  description: string;
  descriptionAm: string;
  fabric: string;
  pattern: string;
};

export async function parseTelegramChannelPostWithGemini(options: {
  caption: string;
  department: 'Women' | 'Men' | 'Kids';
  image?: ParsedImage;
}): Promise<TelegramChannelPostExtraction | null> {
  const keys = getGeminiKeys();
  if (keys.length === 0) return null;

  const prompt = [
    `You are cataloguing a post from the official Belika Boutique "${options.department}" Telegram upload channel.`,
    `Channel post caption: """${options.caption || '(No caption — analyze the garment photo directly)'}"""`,
    'IMPORTANT: Analyze the garment PHOTO visually as your primary source for item type, category, subcategory, colors, fabric, pattern, and rich bilingual descriptions. From the caption, extract ONLY the product name, price in ETB, and useful garment hints (sizes/material)�completely ignore phone numbers, addresses, delivery text, links, hashtags, and promo boilerplate. Set isProductPost=false ONLY for pure announcements/test messages with no photo and no product info.',
    "COLOR DETECTION RULE: For each photo, identify ONLY the single dominant colorway (e.g. \"White / Black\" or \"Black / Charcoal\"). NEVER split secondary accents like a white sole, laces, or logo into separate color options. Only return multiple colors when distinct colorways are actually shown across photos.",
    'Extract or generate accurate bilingual English + Amharic fashion boutique details.',
    'If price in ETB is explicitly written in the caption (e.g. "4500", "4,500 br", "4500 birr"), return that integer price; otherwise return 0 (never guess or invent a price).',
    'If compareAtPrice is not mentioned, set compareAtPrice to 0.',
    `Use sensible categories for "${options.department}" (e.g. Dresses & Kemis, Tops & Knitwear, Outerwear & Coats, Suits & Shirts, Trousers & Jeans, Girls Dresses, Boys Outfits, Footwear & Bags).`,
    'Return comma-separated sizes if present (e.g. "S, M, L, XL" or "4y, 6y, 8y").',
  ].join('\n');

  const contentParts = options.image
    ? [
        { inlineData: { data: options.image.data, mimeType: options.image.mimeType } },
        { text: prompt },
      ]
    : [{ text: prompt }];

  for (const apiKey of keys) {
    try {
      const ai = createGeminiClient(apiKey);
      const response = await withTimeout(
        ai.models.generateContent({
          model: GEMINI_VISION_MODEL.id,
          contents: { parts: contentParts },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: TELEGRAM_CHANNEL_POST_SCHEMA,
          },
        }),
        25_000,
        GEMINI_VISION_MODEL.label,
      );
      const text = response.text?.trim();
      if (!text) continue;
      const parsed = extractJsonObject(text);
      const rawColors = Array.isArray(parsed.colors) ? parsed.colors : [];
      const colors = rawColors
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map((c) => ({
          name: String(c.name || 'Classic').trim().slice(0, 40),
          nameAm: String(c.nameAm || c.name || 'ክላሲክ').trim().slice(0, 40),
          hex: /^#[0-9A-Fa-f]{6}$/.test(String(c.hex || '')) ? String(c.hex) : '#1C1917',
        }))
        .slice(0, 6);
      const compareVal = Number(parsed.compareAtPrice ?? 0);
      const rawPrice = Number(parsed.price ?? 0);
      const hasExplicitPrice = Number.isFinite(rawPrice) && rawPrice > 0;
      const priceVal = hasExplicitPrice ? Math.max(100, Math.round(rawPrice)) : 0;
      return {
        isProductPost: parsed.isProductPost !== false,
        name: String(parsed.name || `Belika ${options.department} Arrival`).trim().slice(0, 120),
        nameAm: String(parsed.nameAm || parsed.name || 'የቤሊካ አዲስ እቃ').trim().slice(0, 120),
        brand: String(parsed.brand || 'Belika').trim().slice(0, 60),
        category: String(
          parsed.category ||
            (options.department === 'Men'
              ? 'Suits & Shirts'
              : options.department === 'Kids'
                ? 'Girls Dresses'
                : 'Dresses & Kemis'),
        )
          .trim()
          .slice(0, 80),
        subcategory: String(parsed.subcategory || 'New Arrival').trim().slice(0, 80),
        price: priceVal,
        priceRequired: !hasExplicitPrice,
        compareAtPrice: priceVal > 0 && compareVal > priceVal ? Math.round(compareVal) : undefined,
        sizes: String(parsed.sizes || (options.department === 'Kids' ? '4y, 6y, 8y, 10y' : 'S, M, L, XL'))
          .trim()
          .slice(0, 100),
        colors:
          colors.length > 0
            ? colors
            : [{ name: 'Obsidian', nameAm: 'ጥቁር', hex: '#1C1917' }],
        description: String(
          parsed.description || options.caption || `Imported from Belika ${options.department} Telegram channel.`,
        )
          .trim()
          .slice(0, 600),
        descriptionAm: String(
          parsed.descriptionAm || options.caption || 'ከቤሊካ ቴሌግራም ቻናል የገባ።',
        )
          .trim()
          .slice(0, 600),
        fabric: String(parsed.fabric || 'Premium Blend').trim().slice(0, 80),
        pattern: String(parsed.pattern || 'Solid').trim().slice(0, 80),
      };
    } catch {
      // Fall through to caller fallback
    }
  }
  return null;
}

