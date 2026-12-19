let cachedWebpSupport: boolean | null = null;

function getPreferredUploadMimeType(): 'image/webp' | 'image/jpeg' {
  if (cachedWebpSupport === null) {
    try {
      const probe = document.createElement('canvas');
      probe.width = 2;
      probe.height = 2;
      cachedWebpSupport = probe.toDataURL('image/webp', 0.8).startsWith('data:image/webp');
    } catch {
      cachedWebpSupport = false;
    }
  }
  return cachedWebpSupport ? 'image/webp' : 'image/jpeg';
}

function encodeCanvasImage(canvas: HTMLCanvasElement, quality: number): string {
  const mime = getPreferredUploadMimeType();
  const out = canvas.toDataURL(mime, quality);
  if (mime === 'image/webp' && !out.startsWith('data:image/webp')) {
    cachedWebpSupport = false;
    return canvas.toDataURL('image/jpeg', quality);
  }
  return out;
}

function computeResizedDimensions(
  naturalWidth: number,
  naturalHeight: number,
  maxWidth: number,
  maxHeight = Math.round(maxWidth * 2),
): { width: number; height: number } {
  const safeW = Math.max(1, naturalWidth || 1);
  const safeH = Math.max(1, naturalHeight || 1);
  const scaleW = maxWidth / safeW;
  const scaleH = maxHeight / safeH;
  const scale = Math.min(1, scaleW, scaleH);
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

function renderResizedToDataUrl(
  img: HTMLImageElement,
  maxWidth: number,
  quality: number,
  maxHeight = Math.round(maxWidth * 2),
): { dataUrl: string; width: number; height: number } {
  const { width, height } = computeResizedDimensions(img.width, img.height, maxWidth, maxHeight);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context unavailable.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);
  return {
    dataUrl: encodeCanvasImage(canvas, quality),
    width,
    height,
  };
}

async function decodeImageFile<T>(file: File, onLoaded: (img: HTMLImageElement) => T): Promise<T> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error(`Unsupported file type "${file.type}". Please select an image.`);
  }

  // Prefer object URL so large mobile camera photos don't allocate extra base64 memory before resizing
  const objectUrl =
    typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
      ? URL.createObjectURL(file)
      : null;

  try {
    if (objectUrl) {
      return await new Promise<T>((resolve, reject) => {
        const img = new Image();
        img.onerror = () => reject(new Error(`Could not decode photo "${file.name}".`));
        img.onload = () => {
          try {
            resolve(onLoaded(img));
          } catch (err) {
            reject(err instanceof Error ? err : new Error('Image compression failed.'));
          }
        };
        img.src = objectUrl;
      });
    }
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }

  return new Promise<T>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Empty image data.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        try {
          resolve(onLoaded(img));
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Image compression failed.'));
        }
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export interface CompressedPhotoPair {
  full: string;
  thumbnail: string;
  width: number;
  height: number;
  thumbWidth: number;
  thumbHeight: number;
}

/**
 * Compresses an uploaded photo client-side as WebP (with JPEG fallback):
 * - full image: max 1200px wide
 * - thumbnail image: max 400px wide (for lists & product grids)
 */
export async function fileToCompressedPhotoPair(
  file: File,
  options?: {
    maxWidth?: number;
    quality?: number;
    thumbWidth?: number;
    thumbQuality?: number;
  },
): Promise<CompressedPhotoPair> {
  const maxWidth = options?.maxWidth ?? 1200;
  const quality = options?.quality ?? 0.82;
  const thumbMaxWidth = options?.thumbWidth ?? 400;
  const thumbQuality = options?.thumbQuality ?? 0.76;

  return decodeImageFile(file, (img) => {
    const fullRendered = renderResizedToDataUrl(img, maxWidth, quality, Math.round(maxWidth * 1.6));
    const thumbRendered = renderResizedToDataUrl(
      img,
      thumbMaxWidth,
      thumbQuality,
      Math.round(thumbMaxWidth * 1.6),
    );
    return {
      full: fullRendered.dataUrl,
      thumbnail: thumbRendered.dataUrl,
      width: fullRendered.width,
      height: fullRendered.height,
      thumbWidth: thumbRendered.width,
      thumbHeight: thumbRendered.height,
    };
  });
}

export async function fileToOptimizedDataUrl(
  file: File,
  maxWidth = 1200,
  quality = 0.82,
): Promise<string> {
  return decodeImageFile(file, (img) => {
    return renderResizedToDataUrl(img, maxWidth, quality, Math.round(maxWidth * 1.6)).dataUrl;
  });
}

function loadImageElement(src: string, crossOrigin?: 'anonymous' | 'use-credentials' | null): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Loads an image without tainting HTMLCanvasElement.
 * For cross-origin URLs, fetches via CORS into a temporary Object URL first
 * (avoiding browser cache tainting when the image was earlier rendered in <img>),
 * and falls back cleanly without throwing SecurityError.
 */
export async function loadCorsSafeImage(
  src: string,
): Promise<{ img: HTMLImageElement; release: () => void } | null> {
  if (!src || typeof document === 'undefined') return null;
  const trimmed = src.trim();
  if (!trimmed) return null;

  const isRemote = /^(?:https?:)?\/\//i.test(trimmed);
  if (!isRemote) {
    const img = await loadImageElement(trimmed);
    return img ? { img, release: () => {} } : null;
  }

  // Try CORS fetch -> blob Object URL first so canvas exports never hit tainted cache
  if (typeof fetch === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    for (const cacheMode of ['default', 'no-store'] as const) {
      try {
        const res = await fetch(trimmed, { mode: 'cors', credentials: 'omit', cache: cacheMode });
        if (res.ok) {
          const blob = await res.blob();
          const objUrl = URL.createObjectURL(blob);
          const img = await loadImageElement(objUrl);
          if (img) {
            return { img, release: () => URL.revokeObjectURL(objUrl) };
          }
          URL.revokeObjectURL(objUrl);
        }
      } catch {
        // try next fallback
      }
    }
  }

  // Direct CORS <img> attempt
  const corsImg = await loadImageElement(trimmed, 'anonymous');
  if (corsImg) {
    return { img: corsImg, release: () => {} };
  }
  return null;
}

export async function dataUrlToThumbnail(
  dataUrl: string,
  maxWidth = 400,
  quality = 0.76,
): Promise<string> {
  const loaded = await loadCorsSafeImage(dataUrl);
  if (!loaded) return dataUrl;
  try {
    return renderResizedToDataUrl(loaded.img, maxWidth, quality, Math.round(maxWidth * 1.6)).dataUrl;
  } catch {
    return dataUrl;
  } finally {
    loaded.release();
  }
}

export async function downscaleDataUrlForAi(
  dataUrl: string,
  maxDimension = 448,
  quality = 0.65,
): Promise<string> {
  const loaded = await loadCorsSafeImage(dataUrl);
  if (!loaded) return dataUrl;
  try {
    const { img } = loaded;
    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    if (
      scale >= 0.99 &&
      dataUrl.startsWith('data:image/') &&
      dataUrl.length < 140_000
    ) {
      return dataUrl;
    }
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0, width, height);
    return encodeCanvasImage(canvas, quality);
  } catch {
    return dataUrl;
  } finally {
    loaded.release();
  }
}

export async function safeReadJsonResponse<T = Record<string, unknown>>(
  res: Response,
): Promise<{ ok: boolean; status: number; data: T | null; errorText?: string }> {
  const raw = await res.text();
  try {
    const parsed = JSON.parse(raw) as T;
    if (!res.ok && parsed && typeof parsed === 'object') {
      const rec = parsed as Record<string, unknown>;
      const nestedErr =
        rec.error && typeof rec.error === 'object'
          ? (rec.error as Record<string, unknown>)
          : null;
      if (nestedErr && typeof nestedErr.message === 'string') {
        rec.error = nestedErr.message;
      }
      const errMsg =
        typeof rec.error === 'string'
          ? rec.error
          : typeof rec.message === 'string'
            ? rec.message
            : undefined;
      return { ok: false, status: res.status, data: parsed, ...(errMsg ? { errorText: errMsg } : {}) };
    }
    return { ok: res.ok, status: res.status, data: parsed };
  } catch {
    const looksLikeHtml = /^\s*</.test(raw);
    if (res.status === 413) {
      return {
        ok: false,
        status: res.status,
        data: null,
        errorText: 'Selected photos were too large for one upload. Try fewer photos or tap AI Recognize again.',
      };
    }
    if (looksLikeHtml || res.status >= 500) {
      return {
        ok: false,
        status: res.status,
        data: null,
        errorText: 'Server is restarting or momentarily busy.',
      };
    }
    return {
      ok: false,
      status: res.status,
      data: null,
      errorText: raw.slice(0, 160) || `Request failed (${res.status}).`,
    };
  }
}

export async function fetchAiJsonWithRetry<T = Record<string, unknown>>(
  url: string,
  body: Record<string, unknown>,
  retries = 1,
  extraHeaders?: Record<string, string>,
  timeoutMs = 45000,
): Promise<{ ok: boolean; status: number; data: T | null; errorText?: string }> {
  let lastResult: { ok: boolean; status: number; data: T | null; errorText?: string } = {
    ok: false,
    status: 0,
    data: null,
    errorText: 'Network error reaching server.',
  };

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(extraHeaders || {}),
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        const parsed = await safeReadJsonResponse<T>(res);
        if (parsed.ok) return parsed;
        lastResult = parsed;
        // Retry on transient 503 high-demand spikes or non-JSON 5xx/proxy restarts, not 400 or explicit config errors
        const hasExplicitJson = Boolean(parsed.data);
        const shouldRetry =
          parsed.status === 503 || (!hasExplicitJson && (parsed.status === 0 || parsed.status >= 500));
        if (!shouldRetry || attempt === retries) {
          return parsed;
        }
      } finally {
        window.clearTimeout(timeout);
      }
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      lastResult = {
        ok: false,
        status: isAbort ? 504 : 0,
        data: null,
        errorText: isAbort
          ? 'AI request timed out — please retry with fewer or clearer photos.'
          : err instanceof Error
            ? err.message
            : 'Network connection interrupted.',
      };
      if (isAbort || attempt === retries) {
        return lastResult;
      }
    }
    await new Promise((r) => window.setTimeout(r, 1100));
  }

  return lastResult;
}

export function canvasFrameToDataUrl(
  video: HTMLVideoElement,
  maxWidth = 1200,
  quality = 0.82,
): string {
  const vw = video.videoWidth || 720;
  const vh = video.videoHeight || 720;
  const { width, height } = computeResizedDimensions(vw, vh, maxWidth, Math.round(maxWidth * 1.6));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.drawImage(video, 0, 0, width, height);
  return encodeCanvasImage(canvas, quality);
}
