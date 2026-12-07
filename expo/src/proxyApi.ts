import { Platform } from 'react-native';

import { Platform } from 'react-native';

export const PUBLISHED_API_BASE = 'https://belikaonlinestore.ai.studio';
export const SHARED_API_BASE = 'https://ais-pre-koeh254wp46rbpjoh4mhdn-700550986313.europe-west3.run.app';
export const DEV_API_BASE = 'https://ais-dev-koeh254wp46rbpjoh4mhdn-700550986313.europe-west3.run.app';
export const DEFAULT_API_BASE = process.env.EXPO_PUBLIC_API_URL || PUBLISHED_API_BASE;
export const INSTAGRAM_URL = 'https://www.instagram.com/belika.store/';

export const SHARED_PROXY_TOKEN = process.env.EXPO_PUBLIC_PROXY_TOKEN || '';
const primedProxyOrigins = new Map<string, Promise<boolean>>();

export function getUrlOrigin(url: string): string | null {
  const match = url.match(/^(https?:\/\/[^/?#]+)/i);
  return match ? match[1] : null;
}

export async function ensureSharedProxySession(baseOrUrl: string): Promise<boolean> {
  if (Platform.OS === 'web' || !SHARED_PROXY_TOKEN) return true;
  const origin = getUrlOrigin(baseOrUrl);
  if (!origin || !origin.includes('ais-pre-')) return true;

  const existing = primedProxyOrigins.get(origin);
  if (existing) return existing;

  const task = (async () => {
    try {
      const res1 = await fetch(
        `${origin}/api/health?__aistudio_auth_token=${encodeURIComponent(SHARED_PROXY_TOKEN)}`,
        { credentials: 'include' },
      );
      const text1 = (await res1.text()).trim();
      if (!text1.startsWith('<')) return true;
    } catch {
      // Fall through to cookie-check flow
    }
    try {
      const res2 = await fetch(`${origin}/api/health`, {
        credentials: 'include',
        headers: { Cookie: '__SECURE-aistudio_auth_flow_may_set_cookies=true' },
      });
      const text2 = (await res2.text()).trim();
      if (!text2.startsWith('<')) return true;
    } catch {
      // Ignore network failure here; caller handles offline state
    }
    primedProxyOrigins.delete(origin);
    return false;
  })();

  primedProxyOrigins.set(origin, task);
  return task;
}

export function buildProxyRequestInit(url: string, options?: RequestInit): RequestInit {
  const init: RequestInit = { ...options, credentials: 'include' };
  const rawHeaders = (options?.headers as Record<string, string> | undefined) ?? {};
  const mergedHeaders: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...rawHeaders,
  };
  if (Platform.OS !== 'web' && SHARED_PROXY_TOKEN && url.includes('ais-pre-')) {
    const hasCookie = Object.keys(mergedHeaders).some((k) => k.toLowerCase() === 'cookie');
    if (!hasCookie) {
      mergedHeaders.Cookie = `__SECURE-aistudio_auth_token=${SHARED_PROXY_TOKEN}`;
    }
  }
  init.headers = mergedHeaders;
  return init;
}

export async function proxyFetch(url: string, options?: RequestInit): Promise<Response> {
  if (Platform.OS !== 'web' && SHARED_PROXY_TOKEN && url.includes('ais-pre-')) {
    await ensureSharedProxySession(url);
  }
  const res = await fetch(url, buildProxyRequestInit(url, options));
  if (
    Platform.OS !== 'web' &&
    SHARED_PROXY_TOKEN &&
    url.includes('ais-pre-') &&
    (res.url?.includes('__cookie_check') || res.url?.includes('applet-auth-bridge') || res.status === 405)
  ) {
    const origin = getUrlOrigin(url);
    if (origin) primedProxyOrigins.delete(origin);
    await ensureSharedProxySession(url);
    return fetch(url, buildProxyRequestInit(url, options));
  }
  return res;
}

export async function safeFetchJson<T = any>(
  url: string,
  options?: RequestInit,
  retries = 1,
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 22000);
    try {
      const res = await proxyFetch(url, { ...options, signal: controller.signal });
      const rawText = await res.text();
      const trimmed = rawText.trim();
      const contentType = res.headers.get('content-type') || '';

      if (trimmed.startsWith('<') || contentType.includes('text/html')) {
        const lowerBody = rawText.toLowerCase();
        const isGoogleAuthWall =
          res.url?.includes('__cookie_check') ||
          res.url?.includes('applet-auth-bridge') ||
          res.url?.includes('accounts.google.com') ||
          lowerBody.includes('__cookie_check') ||
          lowerBody.includes('<title>cookie check</title>') ||
          lowerBody.includes('applet-auth-bridge') ||
          lowerBody.includes('_aistudio-iframe.js') ||
          lowerBody.includes('accounts.google.com');

        if (url.includes('ais-dev-')) {
          throw new Error(
            'The AI Studio Dev URL (ais-dev-...) requires a browser sign-in cookie, so Expo Go cannot call it from your phone. Use a public Cloud Run URL in Belika Server URL, or run AI upload directly in Chrome Web Preview.',
          );
        }
        if (isGoogleAuthWall) {
          throw new Error(
            'AI Studio blocked this preview URL (ais-pre-...) with a Google cookie/login check. To use server AI & Maps in Expo Go: deploy your app to Cloud Run (or Share → Anyone with the link if eligible), then paste that public https://...run.app URL into Belika Server URL below.',
          );
        }
        if (res.status === 404 && url.includes('ais-pre-')) {
          throw new Error(
            'Your Shared App URL (ais-pre-...) is not published yet (404). Open AI Studio, deploy/publish your app, then tap Test Server below.',
          );
        }
        const htmlErr = new Error(`Server returned an HTML page (HTTP ${res.status}) instead of JSON.`);
        if (res.status >= 500 && attempt < retries) {
          lastError = htmlErr;
          await new Promise((r) => setTimeout(r, 1100));
          continue;
        }
        throw htmlErr;
      }

      let data: any;
      try {
        data = trimmed ? JSON.parse(trimmed) : {};
      } catch {
        throw new Error(`Invalid JSON response from server (HTTP ${res.status}).`);
      }

      if (!res.ok) {
        throw new Error(data?.error || `Request failed (HTTP ${res.status}).`);
      }
      return data as T;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Network request failed.');
      const msg = lastError.message;
      const isNonRetryable =
        msg.includes('not published yet') ||
        msg.includes('browser sign-in cookie') ||
        msg.includes('cookie/login check') ||
        msg.includes('public access') ||
        msg.includes('HTML page') ||
        msg.includes('Request failed (HTTP 4');
      if (isNonRetryable || attempt >= retries) {
        throw lastError;
      }
      await new Promise((r) => setTimeout(r, 1100));
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw lastError || new Error('Network request failed.');
}
