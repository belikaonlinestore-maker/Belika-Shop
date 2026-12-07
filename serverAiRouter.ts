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
  id: 'gemini-4-hydrogen',
  label: 'Gemini 4 Flash',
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
  const k = (process.env.GEMINI_API_KEY || '').trim();
  if (k && !/^(MY_|YOUR_|REPLACE_|PLACEHOLDER|EXAMPLE)/i.test(k)) {
    return [k];
  }
  return [];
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
