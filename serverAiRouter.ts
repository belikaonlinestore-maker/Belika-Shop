import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import fs from 'node:fs';
import path from 'node:path';

export type ParsedImage = {
  data: string;
  mimeType: string;
};

export type AiSourceMeta = {
  id: string;
  label: string;
};

type GeminiModelEntry = { id: string; label: string; supportsThinkingLevel?: boolean };
function getGeminiVisionModels(): GeminiModelEntry[] {
  const custom = (process.env.GEMINI_MODEL || "").trim();
  const defaults: GeminiModelEntry[] = [
    { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen", supportsThinkingLevel: true },
    { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite", supportsThinkingLevel: false },
  ];
  if (!custom) return defaults;
  return [{ id: custom, label: custom, supportsThinkingLevel: /^gemini-(3|4)/i.test(custom) }, ...defaults.filter((m) => m.id !== custom)];
}

const COOLDOWN_CACHE_FILE = path.join(process.cwd(), '.belika_model_cooldowns.json');

function loadCooldowns(): Map<string, number> {
  const map = new Map<string, number>();
  try {
    if (fs.existsSync(COOLDOWN_CACHE_FILE)) {
      const raw = fs.readFileSync(COOLDOWN_CACHE_FILE, 'utf8');
      const data = JSON.parse(raw) as Record<string, number>;
      const now = Date.now();
      for (const [id, until] of Object.entries(data)) {
        if (typeof until === 'number' && until > now) {
          map.set(id, until);
        }
      }
    }
  } catch {
    // ignore
  }
  return map;
}

function saveCooldowns(map: Map<string, number>): void {
  try {
    const obj: Record<string, number> = {};
    const now = Date.now();
    for (const [id, until] of map.entries()) {
      if (until > now) {
        obj[id] = until;
      }
    }
    fs.writeFileSync(COOLDOWN_CACHE_FILE, JSON.stringify(obj, null, 2), 'utf8');
  } catch {
    // ignore
  }
}

const modelCooldownUntil = loadCooldowns();

export function isGeminiModelCoolingDown(modelId: string): boolean {
  const until = modelCooldownUntil.get(modelId);
  if (!until) return false;
  if (Date.now() >= until) {
    modelCooldownUntil.delete(modelId);
    saveCooldowns(modelCooldownUntil);
    return false;
  }
  return true;
}

function markModelCoolingDown(modelId: string, durationMs: number): void {
  const nextUntil = Date.now() + Math.max(5_000, durationMs);
  const prev = modelCooldownUntil.get(modelId) ?? 0;
  if (nextUntil > prev) {
    modelCooldownUntil.set(modelId, nextUntil);
    saveCooldowns(modelCooldownUntil);
  }
}

export function clearGeminiModelCooldowns(): void {
  modelCooldownUntil.clear();
  try {
    if (fs.existsSync(COOLDOWN_CACHE_FILE)) {
      fs.unlinkSync(COOLDOWN_CACHE_FILE);
    }
  } catch {
    // ignore
  }
}

function getPrioritizedGeminiVisionModels(): GeminiModelEntry[] {
  const models = getGeminiVisionModels();
  const healthy = models.filter((m) => !isGeminiModelCoolingDown(m.id));
  const cooling = models.filter((m) => isGeminiModelCoolingDown(m.id));
  if (healthy.length > 0) {
    return healthy;
  }
  return [...healthy, ...cooling];
}

export function getDefaultGeminiTimeoutMs(
  mode: 'garment' | 'visual-search' | 'telegram',
  modelIndex: number,
): number {
  if (mode === 'garment') {
    if (modelIndex === 0) return 45_000;
    if (modelIndex === 1) return 22_000;
    return 15_000;
  }
  if (mode === 'telegram') {
    if (modelIndex === 0) return 35_000;
    if (modelIndex === 1) return 20_000;
    return 15_000;
  }
  if (modelIndex === 0) return 32_000;
  if (modelIndex === 1) return 18_000;
  return 14_000;
}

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

function isModelUnavailableError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const msg = err instanceof Error ? err.message : String(err);
  return status === 404 || /not found|no longer available|deprecated|not supported for generateContent|models\//i.test(msg);
}

function isHighDemandOrUnavailableError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const msg = err instanceof Error ? err.message : String(err);
  return (
    status === 503 ||
    /\b503\b|"status"\s*:\s*"UNAVAILABLE"|experiencing high demand|high demand|overloaded|model is currently unavailable|temporarily unavailable/i.test(
      msg,
    )
  );
}

function formatFriendlyGeminiError(err: unknown, fallbackMessage: string): string {
  if (isHighDemandOrUnavailableError(err)) {
    return 'Gemini AI is temporarily experiencing high demand. Please wait a few seconds and try again.';
  }
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: { message?: unknown; status?: unknown; code?: unknown }; message?: unknown };
      const nestedMsg = typeof parsed?.error?.message === 'string' ? parsed.error.message.trim() : '';
      if (nestedMsg) return nestedMsg;
      if (typeof parsed?.message === 'string' && parsed.message.trim()) return parsed.message.trim();
    } catch {
      // fall through to raw message
    }
  }
  return trimmed || fallbackMessage;
}

function isTimeoutError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const name = err instanceof Error ? err.name : '';
  return (
    name === 'AbortError' ||
    name === 'TimeoutError' ||
    /timed out|timeout|aborted/i.test(msg)
  );
}

function isRetryableError(err: unknown): boolean {
  if (isTimeoutError(err)) return false;
  const status = (err as { status?: number })?.status;
  const msg = err instanceof Error ? err.message : String(err);
  return (
    isQuotaError(err) ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    /temporarily|unavailable|overloaded|503|502|504/i.test(msg)
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withAbortableTimeout<T>(
  run: (signal: AbortSignal) => Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  const controller = new AbortController();
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      const timeoutErr = new Error(`${label} timed out after ${Math.round(ms / 1000)}s`);
      timeoutErr.name = 'TimeoutError';
      controller.abort(timeoutErr);
      reject(timeoutErr);
    }, ms);
    Promise.resolve()
      .then(() => run(controller.signal))
      .then((val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        if (settled) return;
        settled = true;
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

export const GARMENT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING },
    nameAm: { type: Type.STRING },
    brand: { type: Type.STRING },
    department: { type: Type.STRING },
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
        required: ['name', 'hex'],
      },
    },
    perImageColors: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    allInOnePhotoNumber: { type: Type.INTEGER },
    bestCardPhotoNumber: { type: Type.INTEGER },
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
    descriptionAm: { type: Type.STRING },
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
          department: { type: Type.STRING },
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
              required: ['name', 'hex'],
            },
          },
          perImageColors: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          allInOnePhotoNumber: { type: Type.INTEGER },
          bestCardPhotoNumber: { type: Type.INTEGER },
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
          'department',
          'category',
          'colors',
          'perImageColors',
        ],
      },
    },
  },
  required: [
    'name',
    'department',
    'category',
    'colors',
    'perImageColors',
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
  return getGeminiVisionModels().map((m) => ({
    id: "gemini:" + m.id,
    label: m.label,
    coolingDown: isGeminiModelCoolingDown(m.id),
  }));
}

async function runSingleGeminiRequest(options: {
  apiKey: string;
  model: GeminiModelEntry;
  mode: 'garment' | 'visual-search';
  images: ParsedImage[];
  prompt: string;
  timeoutMs: number;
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

  const response = await withAbortableTimeout(
    (abortSignal) =>
      ai.models.generateContent({
        model: options.model.id,
        contents: { parts: contentParts },
        config: {
          ...(options.model.supportsThinkingLevel ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          responseMimeType: "application/json",
          responseSchema: schema,
          abortSignal,
        },
      }),
    options.timeoutMs,
    options.model.label,
  );
  const text = response.text?.trim();
  if (!text) throw new Error(options.model.label + " returned an empty response.");
  return extractJsonObject(text);
}

export async function runGeminiVision(options: {
  mode: 'garment' | 'visual-search';
  images: ParsedImage[];
  prompt: string;
  timeoutMs?: number;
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
  const maxAttempts = 2;
  const models = getPrioritizedGeminiVisionModels();
  for (let keyIndex = 0; keyIndex < keys.length; keyIndex += 1) {
    const apiKey = keys[keyIndex];
    for (let modelIndex = 0; modelIndex < models.length; modelIndex += 1) {
      const model = models[modelIndex];
      const defaultTimeoutMs = getDefaultGeminiTimeoutMs(options.mode, modelIndex);
      const attemptTimeoutMs =
        typeof options.timeoutMs === 'number' && options.timeoutMs > 0
          ? options.timeoutMs
          : defaultTimeoutMs;
      const hasFallbackRemaining = modelIndex + 1 < models.length || keyIndex + 1 < keys.length;
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
          const data = await runSingleGeminiRequest({
            apiKey,
            model,
            mode: options.mode,
            images: options.images,
            prompt: options.prompt,
            timeoutMs: attemptTimeoutMs,
          });
          console.info("[ai] Gemini " + options.mode + " succeeded using " + model.id);
          return { ok: true, data, aiSource: { id: "gemini:" + model.id, label: model.label } };
        } catch (err) {
          lastError = err;
          const errMsg = err instanceof Error ? err.message : String(err);
          const highDemand = isHighDemandOrUnavailableError(err);
          const timedOut = isTimeoutError(err);
          const quotaHit = isQuotaError(err);
          if (quotaHit) {
            markModelCoolingDown(model.id, 24 * 60 * 60 * 1000);
          } else if (highDemand) {
            markModelCoolingDown(model.id, 90_000);
          } else if (timedOut) {
            markModelCoolingDown(model.id, 60_000);
          }
          // Fail over immediately on timeout, auth/key error, unavailable model, quota error, or 503 high demand when a fallback exists.
          const failOverNow =
            timedOut ||
            isAuthOrKeyError(err) ||
            isModelUnavailableError(err) ||
            quotaHit ||
            (highDemand && hasFallbackRemaining);
          const willRetry = !failOverNow && isRetryableError(err) && attempt < maxAttempts;
          if (willRetry || hasFallbackRemaining) {
            console.info(`[ai] Gemini ${model.id} attempt ${attempt} ${willRetry ? 'retrying' : 'switching to fallback'}: ${errMsg}`);
          } else {
            console.warn(`[ai] Gemini ${model.id} attempt ${attempt} failed:`, errMsg);
          }
          if (failOverNow) break;
          if (willRetry) { await sleep(650 * attempt); continue; }
          break;
        }
      }
      if (isAuthOrKeyError(lastError)) break;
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

  if (isTimeoutError(lastError)) {
    const rawMsg = lastError instanceof Error ? lastError.message : 'Gemini photo detection timed out';
    return {
      ok: false,
      status: 504,
      error: `${rawMsg}. Please try again or upload fewer photos at once.`,
    };
  }

  if (isHighDemandOrUnavailableError(lastError)) {
    return {
      ok: false,
      status: 503,
      error: formatFriendlyGeminiError(lastError, 'Gemini AI is temporarily experiencing high demand.'),
    };
  }

  return {
    ok: false,
    status: 502,
    error: formatFriendlyGeminiError(lastError, 'Gemini photo detection failed.'),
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
  // Only the post classification is mandatory. Missing product facts stay empty
  // so the importer can request staff confirmation instead of inventing values.
  required: ['isProductPost'],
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
  images?: ParsedImage[];
}): Promise<TelegramChannelPostExtraction | null> {
  const keys = getGeminiKeys();
  if (keys.length === 0) return null;

  const prompt = [
    `You are cataloguing a post from the official Belika Boutique "${options.department}" Telegram upload channel.`,
    `Channel post caption: """${options.caption || '(No caption — analyze the garment photo directly)'}"""`,
    'Analyze the photo only for visible garment characteristics and return suggestions, not verified facts. Never infer available sizes, stock quantity, fabric composition/material, brand, or price from an image. Extract price and sizes only when explicitly written in the caption; otherwise return empty/zero. Leave uncertain name, category, colour, fabric, and pattern empty. Ignore phone numbers, addresses, delivery text, links, hashtags, and promotional boilerplate. Set isProductPost=false for announcements/test messages with no product information.',
    "COLOR DETECTION RULE: For each photo, identify ONLY the single dominant colorway (e.g. \"White / Black\" or \"Black / Charcoal\"). NEVER split secondary accents like a white sole, laces, or logo into separate color options. Only return multiple colors when distinct colorways are actually shown across photos.",
    'Do not generate missing product facts or default values. Bilingual descriptions may describe only clearly visible features; leave them empty when uncertain.',
    'If price in ETB is explicitly written in the caption (e.g. "4500", "4,500 br", "4500 birr"), return that integer price; otherwise return 0 (never guess or invent a price).',
    'If compareAtPrice is not mentioned, set compareAtPrice to 0.',
    `Use sensible categories for "${options.department}" (e.g. Dresses & Kemis, Tops & Knitwear, Outerwear & Coats, Suits & Shirts, Trousers & Jeans, Girls Dresses, Boys Outfits, Footwear & Bags).`,
    'Return comma-separated sizes only when explicitly stated in the caption. Never recommend or infer available sizes.',
  ].join('\n');

  const allImages: ParsedImage[] = Array.isArray(options.images) && options.images.length > 0 ? options.images.slice(0, 6) : options.image ? [options.image] : [];
  const multiHint = allImages.length > 1
    ? "Inspecting " + allImages.length + " photos of ONE single Telegram product post. Write ONE unified product name and ONE combined description, and list EVERY distinct colorway shown across all " + allImages.length + " photos in colors."
    : "If this photo displays multiple colorways of the SAME shoe/garment together on risers/racks, list each distinct colorway separately in colors.";
  const contentParts = allImages.length > 0
    ? [...allImages.map((img) => ({ inlineData: { data: img.data, mimeType: img.mimeType } })), { text: prompt + "\n" + multiHint }]
    : [{ text: prompt + "\n" + multiHint }];
  const models = getPrioritizedGeminiVisionModels();
  let lastTelegramError: unknown = null;
  for (let keyIndex = 0; keyIndex < keys.length; keyIndex += 1) {
    const apiKey = keys[keyIndex];
    for (let modelIndex = 0; modelIndex < models.length; modelIndex += 1) {
      const model = models[modelIndex];
      const hasFallbackRemaining = modelIndex + 1 < models.length || keyIndex + 1 < keys.length;
      try {
        const ai = createGeminiClient(apiKey);
        const response = await withAbortableTimeout(
          (abortSignal) =>
            ai.models.generateContent({
              model: model.id,
              contents: { parts: contentParts },
              config: {
                ...(model.supportsThinkingLevel ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
                responseMimeType: "application/json",
                responseSchema: TELEGRAM_CHANNEL_POST_SCHEMA,
                abortSignal,
              },
            }),
          getDefaultGeminiTimeoutMs('telegram', modelIndex),
          model.label,
        );
        const text = response.text?.trim();
        if (!text) continue;
        const parsed = extractJsonObject(text);
        const rawColors = Array.isArray(parsed.colors) ? parsed.colors : [];
        const colors = rawColors
          .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
          .map((c) => ({
            name: String(c.name || '').trim().slice(0, 40),
            nameAm: String(c.nameAm || '').trim().slice(0, 40),
            hex: String(c.hex || ''),
          }))
          .filter((c) => c.name.length > 0 && /^#[0-9A-Fa-f]{6}$/.test(c.hex))
          .slice(0, 6);
        const compareVal = Number(parsed.compareAtPrice ?? 0);
        const rawPrice = Number(parsed.price ?? 0);
        const hasExplicitPrice = Number.isFinite(rawPrice) && rawPrice > 0;
        const priceVal = hasExplicitPrice ? Math.max(100, Math.round(rawPrice)) : 0;
        return {
          isProductPost: parsed.isProductPost !== false,
          name: String(parsed.name || '').trim().slice(0, 120),
          nameAm: String(parsed.nameAm || '').trim().slice(0, 120),
          brand: String(parsed.brand || '').trim().slice(0, 60),
          category: String(parsed.category || '').trim().slice(0, 80),
          subcategory: String(parsed.subcategory || '').trim().slice(0, 80),
          price: priceVal,
          priceRequired: !hasExplicitPrice,
          compareAtPrice: priceVal > 0 && compareVal > priceVal ? Math.round(compareVal) : undefined,
          sizes: String(parsed.sizes || '').trim().slice(0, 100),
          colors,
          description: String(
            parsed.description || options.caption || '',
          )
            .trim()
            .slice(0, 600),
          descriptionAm: String(
            parsed.descriptionAm || '',
          )
            .trim()
            .slice(0, 600),
          fabric: String(parsed.fabric || '').trim().slice(0, 80),
          pattern: String(parsed.pattern || '').trim().slice(0, 80),
        };
      } catch (err) {
        lastTelegramError = err;
        if (isQuotaError(err)) {
          markModelCoolingDown(model.id, 24 * 60 * 60 * 1000);
        } else if (isHighDemandOrUnavailableError(err)) {
          markModelCoolingDown(model.id, 90_000);
        } else if (isTimeoutError(err)) {
          markModelCoolingDown(model.id, 60_000);
        }
        const errMsg = err instanceof Error ? err.message : String(err);
        if (hasFallbackRemaining) {
          console.info(`[telegram:ai] ${model.id} switching to fallback: ${errMsg}`);
        } else {
          console.warn('[telegram:ai] Failed to parse Telegram channel post with Gemini:', errMsg);
        }
      }
    }
  }
  if (lastTelegramError) {
    return null;
  }
  return null;
}