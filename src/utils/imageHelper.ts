export async function fileToOptimizedDataUrl(
  file: File,
  maxDimension = 768,
  quality = 0.76,
): Promise<string> {
  // Prefer object URL so large mobile camera photos don't allocate extra base64 memory before resizing
  const objectUrl = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
    ? URL.createObjectURL(file)
    : null;

  try {
    if (objectUrl) {
      return await new Promise<string>((resolve, reject) => {
        const img = new Image();
        img.onerror = () => reject(new Error(`Could not decode photo "${file.name}".`));
        img.onload = () => {
          try {
            const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
            const width = Math.max(1, Math.round(img.width * scale));
            const height = Math.max(1, Math.round(img.height * scale));
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('Canvas context unavailable.'));
              return;
            }
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/jpeg', quality));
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

  return new Promise((resolve, reject) => {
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
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export async function downscaleDataUrlForAi(
  dataUrl: string,
  maxDimension = 448,
  quality = 0.65,
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve(dataUrl);
    img.onload = () => {
      const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
      if (scale >= 0.99 && dataUrl.length < 140_000) {
        resolve(dataUrl);
        return;
      }
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.src = dataUrl;
  });
}

export async function safeReadJsonResponse<T = Record<string, unknown>>(
  res: Response,
): Promise<{ ok: boolean; status: number; data: T | null; errorText?: string }> {
  const raw = await res.text();
  try {
    const parsed = JSON.parse(raw) as T;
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
      const timeout = window.setTimeout(() => controller.abort(), 45000);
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
        // Only retry on transient proxy/server errors (502/503/504 or HTML restarting page), not 400 or explicit missing-key 503 JSON
        const hasExplicitJson = Boolean(parsed.data);
        const shouldRetry = !hasExplicitJson && (parsed.status === 0 || parsed.status >= 500);
        if (!shouldRetry || attempt === retries) {
          return parsed;
        }
      } finally {
        window.clearTimeout(timeout);
      }
    } catch (err) {
      lastResult = {
        ok: false,
        status: 0,
        data: null,
        errorText: err instanceof Error ? err.message : 'Network connection interrupted.',
      };
      if (attempt === retries) {
        return lastResult;
      }
    }
    await new Promise((r) => window.setTimeout(r, 1100));
  }

  return lastResult;
}

export function canvasFrameToDataUrl(
  video: HTMLVideoElement,
  maxDimension = 768,
  quality = 0.8,
): string {
  const vw = video.videoWidth || 720;
  const vh = video.videoHeight || 720;
  const scale = Math.min(1, maxDimension / Math.max(vw, vh));
  const width = Math.max(1, Math.round(vw * scale));
  const height = Math.max(1, Math.round(vh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.drawImage(video, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}
