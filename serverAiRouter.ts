import { GoogleGenAI, Type } from '@google/genai';

export type ParsedImage = {
  data: string;
  mimeType: string;
};

export type AiSourceMeta = {
  id: string;
  label: string;
  switchedFrom: string[];
};

type ProviderCooldown = {
  until: number;
  reason: string;
};

type ProviderCandidate = {
  id: string;
  label: string;
  runGarmentAnalysis: (
    images: ParsedImage[],
    prompt: string,
  ) => Promise<Record<string, unknown>>;
  runVisualSearch: (
    image: ParsedImage,
    prompt: string,
  ) => Promise<Record<string, unknown>>;
};

const GEMINI_FREE_MODELS = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Free)' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite (Free)' },
] as const;

const OPENROUTER_FREE_VISION_MODELS = [
  { id: 'google/gemma-3-27b-it:free', label: 'OpenRouter Gemma 3 27B (Free)' },
  { id: 'qwen/qwen2.5-vl-32b-instruct:free', label: 'OpenRouter Qwen 2.5 VL (Free)' },
  { id: 'meta-llama/llama-3.2-11b-vision-instruct:free', label: 'OpenRouter Llama 3.2 Vision (Free)' },
  { id: 'mistralai/mistral-small-3.1-24b-instruct:free', label: 'OpenRouter Mistral Small 3.1 (Free)' },
] as const;

const GROQ_FREE_VISION_MODELS = [
  { id: 'meta-llama/llama-4-scout-17b-16e-instruct', label: 'Groq Llama 4 Scout Vision (Free)' },
  { id: 'llama-3.2-11b-vision-preview', label: 'Groq Llama 3.2 Vision (Free)' },
] as const;

const HF_FREE_VISION_MODELS = [
  { id: 'Qwen/Qwen2.5-VL-7B-Instruct', label: 'HuggingFace Qwen 2.5 VL (Free)' },
  { id: 'meta-llama/Llama-3.2-11B-Vision-Instruct', label: 'HuggingFace Llama 3.2 Vision (Free)' },
] as const;

const providerCooldowns = new Map<string, ProviderCooldown>();

function getCooldown(id: string): ProviderCooldown | null {
  const entry = providerCooldowns.get(id);
  if (!entry) return null;
  if (Date.now() >= entry.until) {
    providerCooldowns.delete(id);
    return null;
  }
  return entry;
}

function setCooldown(id: string, ms: number, reason: string) {
  providerCooldowns.set(id, {
    until: Date.now() + ms,
    reason,
  });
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
  throw new Error('AI returned an invalid JSON payload.');
}

function getGeminiKeys(): string[] {
  const rawList = [
    ...(process.env.GEMINI_API_KEYS || '').split(','),
    process.env.GEMINI_API_KEY || '',
    process.env.GEMINI_API_KEY_BACKUP || '',
  ];
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const item of rawList) {
    const k = item.trim();
    if (k && !seen.has(k) && !/^(MY_|YOUR_|REPLACE_|PLACEHOLDER|EXAMPLE)/i.test(k)) {
      seen.add(k);
      keys.push(k);
    }
  }
  return keys;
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

async function callOpenAiCompatibleVision(options: {
  endpoint: string;
  apiKey: string;
  model: string;
  images: ParsedImage[];
  prompt: string;
  schemaHint: string;
  extraHeaders?: Record<string, string>;
}): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const contentParts = [
      ...options.images.slice(0, 4).map((img) => ({
        type: 'image_url',
        image_url: {
          url: `data:${img.mimeType};base64,${img.data}`,
        },
      })),
      {
        type: 'text',
        text: `${options.prompt}\n\nRespond ONLY with valid JSON (no markdown fences) matching this structure:\n${options.schemaHint}`,
      },
    ];

    const res = await fetch(options.endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${options.apiKey}`,
        ...(options.extraHeaders || {}),
      },
      body: JSON.stringify({
        model: options.model,
        messages: [
          {
            role: 'user',
            content: contentParts,
          },
        ],
        temperature: 0.2,
        max_tokens: 1400,
      }),
    });

    const rawText = await res.text();
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}: ${rawText.slice(0, 220)}`) as Error & {
        status?: number;
      };
      err.status = res.status;
      throw err;
    }

    const payload = JSON.parse(rawText) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const reply = payload.choices?.[0]?.message?.content;
    if (!reply || !reply.trim()) {
      throw new Error('Provider returned an empty completion.');
    }
    return extractJsonObject(reply);
  } finally {
    clearTimeout(timeout);
  }
}

const GARMENT_JSON_HINT = `{
  "name": "string",
  "nameAm": "string (Amharic)",
  "brand": "string",
  "department": "Men | Women | Kids",
  "category": "string",
  "subcategory": "string",
  "colors": [{ "name": "string", "nameAm": "string", "hex": "#RRGGBB" }],
  "perImageColors": ["string matching each photo in order"],
  "pattern": "string",
  "fabric": "string",
  "suggestedPriceEtb": 2500,
  "recommendedSizes": ["M", "L"],
  "sizeGuidance": "string",
  "sizeGuidanceAm": "string",
  "styleTags": ["string"],
  "customizable": false,
  "description": "string"
}`;

const VISUAL_SEARCH_JSON_HINT = `{
  "detectedItem": "string",
  "detectedItemAm": "string",
  "department": "All | Men | Women | Kids",
  "category": "string",
  "colors": [{ "name": "string", "nameAm": "string", "hex": "#RRGGBB" }],
  "styleKeywords": ["string"],
  "matches": [{ "id": "catalog-id", "score": 92, "reason": "string", "reasonAm": "string" }]
}`;

function buildProviderPool(): ProviderCandidate[] {
  const pool: ProviderCandidate[] = [];

  // 1. Google Gemini Free Tier Keys + Free Model Cascade
  const geminiKeys = getGeminiKeys();
  geminiKeys.forEach((apiKey, keyIndex) => {
    const keyTag = geminiKeys.length > 1 ? ` #${keyIndex + 1}` : '';
    for (const model of GEMINI_FREE_MODELS) {
      const id = `gemini:${model.id}:k${keyIndex}`;
      const label = `${model.label}${keyTag}`;
      pool.push({
        id,
        label,
        runGarmentAnalysis: async (images, prompt) => {
          const ai = createGeminiClient(apiKey);
          const contents = [
            {
              role: 'user',
              parts: [
                ...images.map((img) => ({
                  inlineData: { data: img.data, mimeType: img.mimeType },
                })),
                { text: prompt },
              ],
            },
          ];

          let response;
          try {
            response = await withTimeout(
              ai.models.generateContent({
                model: model.id,
                contents,
                config: {
                  tools: [{ googleSearch: {} }],
                  responseMimeType: 'application/json',
                  responseSchema: GARMENT_RESPONSE_SCHEMA,
                },
              }),
              28000,
              label,
            );
          } catch (groundedErr) {
            const msg = groundedErr instanceof Error ? groundedErr.message : String(groundedErr);
            if (isAuthOrKeyError(groundedErr) || isQuotaError(groundedErr)) {
              throw groundedErr;
            }
            // Retry without googleSearch tool if tool+schema combination is rejected
            if (/tool|search|schema|unsupported|400/i.test(msg)) {
              response = await withTimeout(
                ai.models.generateContent({
                  model: model.id,
                  contents,
                  config: {
                    responseMimeType: 'application/json',
                    responseSchema: GARMENT_RESPONSE_SCHEMA,
                  },
                }),
                22000,
                label,
              );
            } else {
              throw groundedErr;
            }
          }

          if (!response.text) throw new Error(`${label} returned an empty response.`);
          const parsed = extractJsonObject(response.text);
          const rawChunks = (
            response as {
              candidates?: Array<{
                groundingMetadata?: {
                  groundingChunks?: Array<{ web?: { title?: string; uri?: string } }>;
                };
              }>;
            }
          ).candidates?.[0]?.groundingMetadata?.groundingChunks;
          if (Array.isArray(rawChunks) && rawChunks.length > 0) {
            const onlineMatches = rawChunks
              .map((chunk) => ({
                title: String(chunk?.web?.title ?? '').trim(),
                uri: String(chunk?.web?.uri ?? '').trim(),
              }))
              .filter((item) => item.uri.startsWith('http'))
              .slice(0, 4);
            if (onlineMatches.length > 0) {
              parsed.onlineMatches = onlineMatches;
            }
          }
          return parsed;
        },
        runVisualSearch: async (image, prompt) => {
          const ai = createGeminiClient(apiKey);
          const response = await withTimeout(
            ai.models.generateContent({
              model: model.id,
              contents: [
                {
                  role: 'user',
                  parts: [
                    { inlineData: { data: image.data, mimeType: image.mimeType } },
                    { text: prompt },
                  ],
                },
              ],
              config: {
                responseMimeType: 'application/json',
                responseSchema: VISUAL_SEARCH_RESPONSE_SCHEMA,
              },
            }),
            20000,
            label,
          );
          if (!response.text) throw new Error(`${label} returned an empty response.`);
          return extractJsonObject(response.text);
        },
      });
    }
  });

  // 2. Groq Free Tier Vision
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey && !/^(YOUR_|PLACEHOLDER|EXAMPLE)/i.test(groqKey)) {
    for (const model of GROQ_FREE_VISION_MODELS) {
      pool.push({
        id: `groq:${model.id}`,
        label: model.label,
        runGarmentAnalysis: (images, prompt) =>
          callOpenAiCompatibleVision({
            endpoint: 'https://api.groq.com/openai/v1/chat/completions',
            apiKey: groqKey,
            model: model.id,
            images,
            prompt,
            schemaHint: GARMENT_JSON_HINT,
          }),
        runVisualSearch: (image, prompt) =>
          callOpenAiCompatibleVision({
            endpoint: 'https://api.groq.com/openai/v1/chat/completions',
            apiKey: groqKey,
            model: model.id,
            images: [image],
            prompt,
            schemaHint: VISUAL_SEARCH_JSON_HINT,
          }),
      });
    }
  }

  // 3. OpenRouter Free Vision Models (:free)
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  if (openRouterKey && !/^(YOUR_|PLACEHOLDER|EXAMPLE)/i.test(openRouterKey)) {
    for (const model of OPENROUTER_FREE_VISION_MODELS) {
      pool.push({
        id: `openrouter:${model.id}`,
        label: model.label,
        runGarmentAnalysis: (images, prompt) =>
          callOpenAiCompatibleVision({
            endpoint: 'https://openrouter.ai/api/v1/chat/completions',
            apiKey: openRouterKey,
            model: model.id,
            images,
            prompt,
            schemaHint: GARMENT_JSON_HINT,
            extraHeaders: {
              'X-Title': 'Belika Shop',
            },
          }),
        runVisualSearch: (image, prompt) =>
          callOpenAiCompatibleVision({
            endpoint: 'https://openrouter.ai/api/v1/chat/completions',
            apiKey: openRouterKey,
            model: model.id,
            images: [image],
            prompt,
            schemaHint: VISUAL_SEARCH_JSON_HINT,
            extraHeaders: {
              'X-Title': 'Belika Shop',
            },
          }),
      });
    }
  }

  // 4. Hugging Face Free Inference Router
  const hfKey = (process.env.HF_TOKEN || process.env.HUGGINGFACE_API_KEY)?.trim();
  if (hfKey && !/^(YOUR_|PLACEHOLDER|EXAMPLE)/i.test(hfKey)) {
    for (const model of HF_FREE_VISION_MODELS) {
      pool.push({
        id: `hf:${model.id}`,
        label: model.label,
        runGarmentAnalysis: (images, prompt) =>
          callOpenAiCompatibleVision({
            endpoint: 'https://router.huggingface.co/v1/chat/completions',
            apiKey: hfKey,
            model: model.id,
            images,
            prompt,
            schemaHint: GARMENT_JSON_HINT,
          }),
        runVisualSearch: (image, prompt) =>
          callOpenAiCompatibleVision({
            endpoint: 'https://router.huggingface.co/v1/chat/completions',
            apiKey: hfKey,
            model: model.id,
            images: [image],
            prompt,
            schemaHint: VISUAL_SEARCH_JSON_HINT,
          }),
      });
    }
  }

  // 5. GitHub Models Free Tier
  const githubToken = process.env.GITHUB_TOKEN?.trim();
  if (githubToken && !/^(YOUR_|PLACEHOLDER|EXAMPLE)/i.test(githubToken)) {
    pool.push({
      id: 'github:gpt-4o-mini',
      label: 'GitHub Models GPT-4o Mini (Free)',
      runGarmentAnalysis: (images, prompt) =>
        callOpenAiCompatibleVision({
          endpoint: 'https://models.inference.ai.azure.com/chat/completions',
          apiKey: githubToken,
          model: 'gpt-4o-mini',
          images,
          prompt,
          schemaHint: GARMENT_JSON_HINT,
        }),
      runVisualSearch: (image, prompt) =>
        callOpenAiCompatibleVision({
          endpoint: 'https://models.inference.ai.azure.com/chat/completions',
          apiKey: githubToken,
          model: 'gpt-4o-mini',
          images: [image],
          prompt,
          schemaHint: VISUAL_SEARCH_JSON_HINT,
        }),
    });
  }

  return pool;
}

export function getConfiguredAiSources(): Array<{ id: string; label: string; coolingDown: boolean }> {
  return buildProviderPool().map((p) => ({
    id: p.id,
    label: p.label,
    coolingDown: Boolean(getCooldown(p.id)),
  }));
}

export type PreferredAiProvider = 'auto' | 'gemini' | 'groq' | 'openrouter' | 'hf' | 'github';

export async function runAutoSwitchingAi(options: {
  mode: 'garment' | 'visual-search';
  images: ParsedImage[];
  prompt: string;
  preferredProvider?: PreferredAiProvider;
}): Promise<
  | { ok: true; data: Record<string, unknown>; aiSource: AiSourceMeta }
  | { ok: false; status: number; error: string; tried: string[] }
> {
  const pool = buildProviderPool();
  if (pool.length === 0) {
    return {
      ok: false,
      status: 503,
      error:
        'No server AI API key is configured (GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY, HF_TOKEN, or GITHUB_TOKEN).',
      tried: [],
    };
  }

  const pref = options.preferredProvider && options.preferredProvider !== 'auto'
    ? `${options.preferredProvider}:`
    : null;

  // Prefer selected provider first (if set), then providers not currently in cooldown
  const ready = pool.filter((p) => !getCooldown(p.id));
  const cooling = pool.filter((p) => Boolean(getCooldown(p.id)));
  const baseOrdered = [...ready, ...cooling];
  const ordered = pref
    ? [
        ...baseOrdered.filter((p) => p.id.startsWith(pref)),
        ...baseOrdered.filter((p) => !p.id.startsWith(pref)),
      ]
    : baseOrdered;

  const switchedFrom: string[] = [];
  let lastError: unknown = null;

  for (const candidate of ordered) {
    try {
      const data =
        options.mode === 'garment'
          ? await candidate.runGarmentAnalysis(options.images, options.prompt)
          : await candidate.runVisualSearch(options.images[0], options.prompt);

      return {
        ok: true,
        data,
        aiSource: {
          id: candidate.id,
          label: candidate.label,
          switchedFrom,
        },
      };
    } catch (err) {
      lastError = err;
      const reason = err instanceof Error ? err.message : String(err);
      if (isAuthOrKeyError(err)) {
        setCooldown(candidate.id, 300_000, reason);
      } else if (isQuotaError(err)) {
        setCooldown(candidate.id, 60_000, reason);
      } else {
        setCooldown(candidate.id, 20_000, reason);
      }
      switchedFrom.push(candidate.label);
    }
  }

  const msg = lastError instanceof Error ? lastError.message : 'All server AI sources failed.';
  const status = isQuotaError(lastError) ? 429 : 503;
  return {
    ok: false,
    status,
    error: msg,
    tried: switchedFrom,
  };
}
