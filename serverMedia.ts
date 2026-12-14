import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export type StoredImageFormat = {
  ext: 'webp' | 'jpg' | 'png' | 'gif';
  mime: string;
};

const MAX_IMAGE_BINARY_BYTES = 5 * 1024 * 1024; // 5MB per compressed product photo
const MAX_IMAGE_BASE64_CHARS = Math.ceil((MAX_IMAGE_BINARY_BYTES * 4) / 3) + 4;

export function detectImageMagic(buf: Buffer): StoredImageFormat | null {
  if (!buf || buf.length < 12 || buf.length > MAX_IMAGE_BINARY_BYTES) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  if (buf.subarray(0, 4).toString('ascii') === 'GIF8') {
    return { ext: 'gif', mime: 'image/gif' };
  }
  return null;
}

export type MediaStorageProvider = 'r2' | 'supabase' | 'disk';

type RemoteStorageConfig =
  | {
      provider: 'r2';
      accountId: string;
      accessKeyId: string;
      secretAccessKey: string;
      bucket: string;
      publicUrl: string;
      endpointBase: string;
      region: string;
    }
  | {
      provider: 'supabase';
      mode: 'rest';
      supabaseUrl: string;
      serviceKey: string;
      bucket: string;
      publicUrl: string;
    }
  | {
      provider: 'supabase';
      mode: 's3';
      accessKeyId: string;
      secretAccessKey: string;
      bucket: string;
      publicUrl: string;
      endpointBase: string;
      region: string;
    };

function isSupabaseHostname(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    return /^(?:[a-z0-9-]+\.)?(?:storage\.)?supabase\.co$/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

function extractSupabaseProjectRef(rawUrlOrRef: string): string {
  const trimmed = rawUrlOrRef.trim();
  if (!trimmed) return '';
  if (/^[a-z0-9-]{6,}$/i.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const match = parsed.hostname.match(/^([a-z0-9-]+)(?:\.storage)?\.supabase\.co$/i);
    return match && match[1] ? match[1] : '';
  } catch {
    return '';
  }
}

function extractSupabaseProjectRefFromJwt(token: string): string {
  const parts = token.trim().split('.');
  if (parts.length !== 3 || !parts[1]) return '';
  try {
    const parsed = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      iss?: unknown;
      ref?: unknown;
    };
    if (
      String(parsed?.iss || '').toLowerCase() === 'supabase' &&
      typeof parsed?.ref === 'string' &&
      /^[a-z0-9-]{6,}$/i.test(parsed.ref.trim())
    ) {
      return parsed.ref.trim();
    }
  } catch {
    // Ignore non-JWT or malformed strings
  }
  return '';
}

function resolveSupabasePublicUrl(
  rawPublicUrl: string,
  projectUrl: string,
  bucket: string,
  explicitProvider: '' | 'r2' | 'supabase',
): string {
  const fallback = projectUrl ? `${projectUrl}/storage/v1/object/public/${encodeURIComponent(bucket)}` : '';
  const trimmed = rawPublicUrl.trim().replace(/\/+$/, '');
  if (!trimmed || !/^https:\/\//i.test(trimmed)) {
    return fallback;
  }
  if (isSupabaseHostname(trimmed)) {
    // Never return bare https://supabase.co or https://<ref>.supabase.co as a media object base URL
    if (/\/storage\/v1\/object\/public\/[^/]+/i.test(trimmed)) {
      return trimmed;
    }
    return fallback;
  }
  if (!explicitProvider) {
    return trimmed;
  }
  return fallback;
}

function normalizeSupabaseProjectUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/\.storage\.supabase\.co$/i, '.supabase.co');
    if (!/\.supabase\.co$/i.test(host) || /^supabase\.co$/i.test(host)) return '';
    return `https://${host}`;
  } catch {
    return '';
  }
}

function resolveMediaStorageConfig(): RemoteStorageConfig | null {
  const explicitProviderRaw = (process.env.MEDIA_STORAGE_PROVIDER || '').trim().toLowerCase();
  const explicitProvider =
    explicitProviderRaw === 'r2' || explicitProviderRaw === 'supabase' ? explicitProviderRaw : '';

  const accountId = (process.env.SUPABASE_PROJECT_REF || process.env.R2_ACCOUNT_ID || '').trim();
  const accessKeyId = (process.env.SUPABASE_S3_ACCESS_KEY_ID || process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.SUPABASE_S3_SECRET_ACCESS_KEY || process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const r2Bucket = (process.env.R2_BUCKET || process.env.R2_BUCKET_NAME || '').trim();
  const publicUrl = (process.env.SUPABASE_PUBLIC_URL || process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  const r2Endpoint = (process.env.SUPABASE_S3_ENDPOINT || process.env.R2_ENDPOINT || '').trim().replace(/\/+$/, '');
  const r2Region = (process.env.SUPABASE_STORAGE_REGION || process.env.R2_REGION || '').trim();

  const supabaseUrlEnv = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseServiceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const hasAnySupabaseSignal = Boolean(supabaseUrlEnv || supabaseServiceKey || process.env.SUPABASE_STORAGE_BUCKET || process.env.SUPABASE_PUBLIC_URL || accessKeyId);
  const supabaseBucket = (process.env.SUPABASE_STORAGE_BUCKET || r2Bucket || (hasAnySupabaseSignal ? 'belika-media' : '')).trim();

  const r2PointsToSupabase = isSupabaseHostname(publicUrl) || isSupabaseHostname(r2Endpoint);

  const trySupabase = (): RemoteStorageConfig | null => {
    const bucket = supabaseBucket;
    if (!bucket) return null;

    const jwtProjectRef = extractSupabaseProjectRefFromJwt(supabaseServiceKey);
    const projectRef =
      extractSupabaseProjectRef(r2Endpoint) ||
      extractSupabaseProjectRef(supabaseUrlEnv) ||
      extractSupabaseProjectRef(publicUrl) ||
      jwtProjectRef ||
      (r2PointsToSupabase || explicitProvider === 'supabase' ? extractSupabaseProjectRef(accountId) : '');

    // 0. Prefer Supabase Storage REST API whenever SUPABASE_SERVICE_ROLE_KEY is configured
    if (supabaseServiceKey) {
      const directUrl = normalizeSupabaseProjectUrl(supabaseUrlEnv) || normalizeSupabaseProjectUrl(publicUrl) || (projectRef ? `https://${projectRef}.supabase.co` : '');
      if (directUrl) {
        const effectivePublicUrl = resolveSupabasePublicUrl(publicUrl, directUrl, bucket, '');
        if (effectivePublicUrl) {
          return { provider: 'supabase', mode: 'rest', serviceKey: supabaseServiceKey, bucket, publicUrl: effectivePublicUrl, supabaseUrl: directUrl };
        }
      }
    }

    // 1. Supabase Storage S3 API (explicit R2_ENDPOINT OR 5-var .env.example S3 credentials without JWT key)
    const hasExplicitS3Endpoint =
      Boolean(r2Endpoint) &&
      isSupabaseHostname(r2Endpoint) &&
      (/\.storage\.supabase\.co/i.test(r2Endpoint) || /\/storage\/v1\/s3$/i.test(r2Endpoint));
    const looksLikeJwtKey = /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(secretAccessKey);
    const hasS3Credentials =
      Boolean(accessKeyId) &&
      Boolean(secretAccessKey) &&
      !looksLikeJwtKey &&
      !supabaseServiceKey &&
      Boolean(projectRef || hasExplicitS3Endpoint);

    if ((hasExplicitS3Endpoint && accessKeyId && secretAccessKey) || hasS3Credentials) {
      const normalizedS3Base = hasExplicitS3Endpoint
        ? r2Endpoint
            .replace(/^https:\/\/([a-z0-9-]+)\.supabase\.co\/?$/i, 'https://$1.storage.supabase.co/storage/v1/s3')
            .replace(/\/+$/, '')
        : `https://${projectRef}.storage.supabase.co/storage/v1/s3`;
      const projectUrl =
        normalizeSupabaseProjectUrl(supabaseUrlEnv || normalizedS3Base) ||
        (projectRef ? `https://${projectRef}.supabase.co` : '');
      const effectivePublicUrl = resolveSupabasePublicUrl(publicUrl, projectUrl, bucket, '');
      if (!effectivePublicUrl) return null;
      return {
        provider: 'supabase',
        mode: 's3',
        accessKeyId,
        secretAccessKey,
        bucket,
        publicUrl: effectivePublicUrl,
        endpointBase: normalizedS3Base,
        region: r2Region || (process.env.SUPABASE_STORAGE_REGION || 'eu-west-1').trim() || 'eu-west-1',
      };
    }

    // 2. Supabase Storage REST API
    const resolvedSupabaseUrl =
      normalizeSupabaseProjectUrl(supabaseUrlEnv) ||
      normalizeSupabaseProjectUrl(r2Endpoint) ||
      normalizeSupabaseProjectUrl(publicUrl) ||
      (projectRef ? `https://${projectRef}.supabase.co` : '');
    if (!resolvedSupabaseUrl) return null;

    // Never mix Cloudflare R2 secrets into Supabase REST calls; only allow R2_SECRET_ACCESS_KEY
    // when R2_PUBLIC_URL or R2_ENDPOINT explicitly targets this Supabase URL and no S3 accessKeyId is paired.
    const serviceKey = supabaseServiceKey || (r2PointsToSupabase && !accessKeyId ? secretAccessKey : '');
    if (!serviceKey) return null;

    const effectivePublicUrl = resolveSupabasePublicUrl(publicUrl, resolvedSupabaseUrl, bucket, explicitProvider);

    return {
      provider: 'supabase',
      mode: 'rest',
      supabaseUrl: resolvedSupabaseUrl,
      serviceKey,
      bucket,
      publicUrl: effectivePublicUrl,
    };
  };

  const tryR2 = (): RemoteStorageConfig | null => {
    if (!accountId || !accessKeyId || !secretAccessKey || !r2Bucket || !publicUrl) {
      return null;
    }
    if (!/^https:\/\//i.test(publicUrl) || !/^[a-z0-9-]+$/i.test(accountId)) {
      return null;
    }
    // Reject mixed Supabase hostnames in R2 mode so R2 S3 requests never target Supabase with R2 credentials
    if (r2PointsToSupabase) {
      return null;
    }
    let endpointBase = `https://${accountId}.r2.cloudflarestorage.com`;
    if (r2Endpoint) {
      if (!/^https:\/\//i.test(r2Endpoint) || isSupabaseHostname(r2Endpoint)) {
        return null;
      }
      endpointBase = r2Endpoint;
    }
    return {
      provider: 'r2',
      accountId,
      accessKeyId,
      secretAccessKey,
      bucket: r2Bucket,
      publicUrl,
      endpointBase,
      region: r2Region || 'auto',
    };
  };

  if (explicitProvider === 'r2') {
    return tryR2();
  }
  if (explicitProvider === 'supabase') {
    return trySupabase();
  }

  // Auto-detection:
  // If R2_PUBLIC_URL or R2_ENDPOINT explicitly points to Supabase, honor Supabase cleanly.
  if (r2PointsToSupabase) {
    return trySupabase();
  }
  // If Cloudflare R2 credentials + non-Supabase R2_PUBLIC_URL are configured, use real Cloudflare R2.
  const r2 = tryR2();
  if (r2) {
    return r2;
  }
  // Otherwise, if dedicated SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are configured, use Supabase Storage.
  return trySupabase();
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function encodeRfc3986Path(rawPath: string): string {
  return rawPath
    .split('/')
    .map((segment) =>
      encodeURIComponent(segment).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`),
    )
    .join('/');
}

function formatFetchFailureMessage(err: unknown, providerLabel: string): string {
  const errObj = err as { message?: string; name?: string; cause?: { message?: string; code?: string } };
  const baseMsg = err instanceof Error ? err.message : String(err || 'Network error');
  const causeMsg =
    errObj?.cause && typeof errObj.cause === 'object'
      ? [errObj.cause.code, errObj.cause.message].filter(Boolean).join(': ')
      : '';
  const detail = causeMsg ? `${baseMsg} (${causeMsg})` : baseMsg;
  const tlsHint =
    providerLabel === 'Cloudflare R2' && /HANDSHAKE_FAILURE|SSL alert number 40/i.test(detail)
      ? ' — Verify R2_ACCOUNT_ID / R2_ENDPOINT matches your Cloudflare R2 account or Supabase Storage project URL.'
      : '';
  return `${providerLabel} storage request failed: ${detail}${tlsHint}`;
}

class RemoteStorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RemoteStorageError';
  }
}

async function putObjectS3SigV4(params: {
  endpointBase: string;
  bucket: string;
  objectKey: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  body: Buffer;
  contentType: string;
  cacheControl: string;
  publicUrl: string;
  providerLabel: string;
}): Promise<string> {
  const cleanKey = params.objectKey.replace(/^\/+/, '');
  const baseNormalized = params.endpointBase.replace(/\/+$/, '');
  const url = new URL(`${baseNormalized}/${encodeRfc3986Path(params.bucket)}/${encodeRfc3986Path(cleanKey)}`);

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(params.body);

  const canonicalUri = encodeRfc3986Path(decodeURIComponent(url.pathname));
  const canonicalHeaders =
    `host:${url.host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    'PUT',
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${params.region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${params.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, params.region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${params.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  let res: Response;
  try {
    res = await fetch(url.toString(), {
      method: 'PUT',
      signal: AbortSignal.timeout(15_000),
      headers: {
        Authorization: authorization,
        'x-amz-date': amzDate,
        'x-amz-content-sha256': payloadHash,
        'Content-Type': params.contentType,
        'Cache-Control': params.cacheControl,
      },
      body: new Uint8Array(params.body),
    });
  } catch (err) {
    throw new RemoteStorageError(formatFetchFailureMessage(err, params.providerLabel));
  }

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new RemoteStorageError(
      `${params.providerLabel} upload failed (${res.status}): ${errBody.slice(0, 300)}`,
    );
  }
  return `${params.publicUrl}/${cleanKey}`;
}

async function putObjectToRemoteStorage(
  cfg: RemoteStorageConfig,
  objectKey: string,
  body: Buffer,
  contentType: string,
  cacheControl = 'public, max-age=31536000, immutable',
): Promise<string> {
  if (cfg.provider === 'r2') {
    return putObjectS3SigV4({
      endpointBase: cfg.endpointBase,
      bucket: cfg.bucket,
      objectKey,
      region: cfg.region,
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
      body,
      contentType,
      cacheControl,
      publicUrl: cfg.publicUrl,
      providerLabel: 'Cloudflare R2',
    });
  }

  if (cfg.mode === 's3') {
    return putObjectS3SigV4({
      endpointBase: cfg.endpointBase,
      bucket: cfg.bucket,
      objectKey,
      region: cfg.region,
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
      body,
      contentType,
      cacheControl,
      publicUrl: cfg.publicUrl,
      providerLabel: 'Supabase Storage S3',
    });
  }

  const cleanKey = objectKey.replace(/^\/+/, '');
  const encodedPath = cleanKey.split('/').map((s) => encodeURIComponent(s)).join('/');
  const endpoint = `${cfg.supabaseUrl}/storage/v1/object/${encodeURIComponent(cfg.bucket)}/${encodedPath}`;
  const isPrivateOrNoStore = /private|no-store|no-cache/i.test(cacheControl);
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const cacheControlSeconds = isPrivateOrNoStore ? '0' : (maxAgeMatch ? maxAgeMatch[1] : '31536000');

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      signal: AbortSignal.timeout(15_000),
      headers: {
        Authorization: `Bearer ${cfg.serviceKey}`,
        apikey: cfg.serviceKey,
        'Content-Type': contentType,
        'x-upsert': 'true',
        'cache-control': cacheControlSeconds,
      },
      body: new Uint8Array(body),
    });
  } catch (err) {
    throw new RemoteStorageError(formatFetchFailureMessage(err, 'Supabase Storage REST'));
  }

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new RemoteStorageError(
      `Supabase Storage upload failed (${res.status}): ${errBody.slice(0, 300)}`,
    );
  }
  return `${cfg.publicUrl}/${cleanKey}`;
}

export class BelikaMediaStore {
  public readonly uploadsDir: string;
  public readonly productsDir: string;
  public readonly receiptsDir: string;

  constructor(baseDir: string, customUploadsDir?: string) {
    const rawDir = (customUploadsDir ?? process.env.BELIKA_UPLOADS_DIR ?? '').trim();
    this.uploadsDir = rawDir ? path.resolve(rawDir) : path.resolve(baseDir, 'uploads');
    this.productsDir = path.resolve(this.uploadsDir, 'products');
    this.receiptsDir = path.resolve(this.uploadsDir, 'receipts');
    fs.mkdirSync(this.productsDir, { recursive: true });
    fs.mkdirSync(this.receiptsDir, { recursive: true });
  }

  public getStorageProvider(): MediaStorageProvider {
    return resolveMediaStorageConfig()?.provider ?? 'disk';
  }

  public isSupabaseMediaEnabled(): boolean {
    return resolveMediaStorageConfig() !== null;
  }

  public getSupabasePublicUrl(): string | null {
    return resolveMediaStorageConfig()?.publicUrl ?? null;
  }

  /** @deprecated Use isSupabaseMediaEnabled() */
  public isR2Enabled(): boolean {
    return this.isSupabaseMediaEnabled();
  }

  /** @deprecated Use getSupabasePublicUrl() */
  public getR2PublicUrl(): string | null {
    return this.getSupabasePublicUrl();
  }

  public async storeDataUrl(
    dataUrl: string,
  ): Promise<
    | { ok: true; url: string; storage: MediaStorageProvider; bytes: number }
    | { ok: false; error: string; remoteError?: boolean }
  > {
    const trimmed = dataUrl.trim();
    const match = trimmed.match(/^data:image\/(?:png|jpe?g|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) {
      return { ok: false, error: 'Invalid base64 image payload.' };
    }
    const base64Clean = match[1].replace(/\s+/g, '');
    if (base64Clean.length > MAX_IMAGE_BASE64_CHARS) {
      return {
        ok: false,
        error: 'Unsupported or oversized image binary (max 5 MB WebP, JPEG, PNG, or GIF).',
      };
    }
    const buffer = Buffer.from(base64Clean, 'base64');
    const detected = detectImageMagic(buffer);
    if (!detected) {
      return {
        ok: false,
        error: 'Unsupported or oversized image binary (max 5 MB WebP, JPEG, PNG, or GIF).',
      };
    }

    const hash = sha256Hex(buffer);
    const fileName = `${hash}.${detected.ext}`;

    const storageCfg = resolveMediaStorageConfig();
    if (storageCfg) {
      const objectKey = `products/${fileName}`;
      try {
        const url = await putObjectToRemoteStorage(storageCfg, objectKey, buffer, detected.mime);
        return { ok: true, url, storage: storageCfg.provider, bytes: buffer.length };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Remote media storage upload failed.';
        console.warn('[media] Product photo upload failed:', msg);
        return { ok: false, error: msg, remoteError: true };
      }
    }

    const targetPath = path.resolve(this.productsDir, fileName);
    if (!targetPath.startsWith(this.productsDir + path.sep)) {
      return { ok: false, error: 'Invalid storage path.' };
    }
    if (!fs.existsSync(targetPath)) {
      const tmpPath = `${targetPath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
      await fs.promises.writeFile(tmpPath, buffer, { mode: 0o644 });
      await fs.promises.rename(tmpPath, targetPath);
    }
    return {
      ok: true,
      url: `/uploads/products/${fileName}`,
      storage: 'disk',
      bytes: buffer.length,
    };
  }

  public async storeReceiptDataUrl(
    dataUrl: string,
  ): Promise<
    | { ok: true; url: string; storage: MediaStorageProvider; bytes: number }
    | { ok: false; error: string; remoteError?: boolean }
  > {
    const trimmed = dataUrl.trim();
    // Strictly allow JPEG, PNG, and WebP raster images (explicitly blocks image/svg+xml and GIF)
    const match = trimmed.match(/^data:image\/(?:png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) {
      return {
        ok: false,
        error: 'Invalid payment receipt format. Only JPEG, PNG, or WebP raster images are accepted.',
      };
    }
    const base64Clean = match[1].replace(/\s+/g, '');
    if (base64Clean.length > MAX_IMAGE_BASE64_CHARS) {
      return {
        ok: false,
        error: 'Payment receipt image is too large (max 5 MB JPEG, PNG, or WebP).',
      };
    }
    const buffer = Buffer.from(base64Clean, 'base64');
    const detected = detectImageMagic(buffer);
    if (!detected || (detected.ext !== 'jpg' && detected.ext !== 'png' && detected.ext !== 'webp')) {
      return {
        ok: false,
        error: 'Unsupported or corrupted payment receipt image (must be a valid JPEG, PNG, or WebP file, max 5 MB).',
      };
    }

    const hash = sha256Hex(buffer);
    const fileName = `${hash}.${detected.ext}`;

    const storageCfg = resolveMediaStorageConfig();
    if (storageCfg) {
      const objectKey = `receipts/${fileName}`;
      try {
        const url = await putObjectToRemoteStorage(
          storageCfg,
          objectKey,
          buffer,
          detected.mime,
          'private, no-store, max-age=0',
        );
        return { ok: true, url, storage: storageCfg.provider, bytes: buffer.length };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Remote receipt upload failed.';
        console.warn('[media] Receipt upload failed:', msg);
        return { ok: false, error: msg, remoteError: true };
      }
    }

    const targetPath = path.resolve(this.receiptsDir, fileName);
    if (!targetPath.startsWith(this.receiptsDir + path.sep)) {
      return { ok: false, error: 'Invalid receipt storage path.' };
    }
    if (!fs.existsSync(targetPath)) {
      const tmpPath = `${targetPath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
      await fs.promises.writeFile(tmpPath, buffer, { mode: 0o640 });
      await fs.promises.rename(tmpPath, targetPath);
    }
    return {
      ok: true,
      url: `/uploads/receipts/${fileName}`,
      storage: 'disk',
      bytes: buffer.length,
    };
  }

  public async storeImageBuffer(
    buffer: Buffer,
    folder: 'products' | 'receipts' = 'products',
  ): Promise<
    | { ok: true; url: string; storage: MediaStorageProvider; bytes: number }
    | { ok: false; error: string; remoteError?: boolean }
  > {
    const detected = detectImageMagic(buffer);
    if (!detected) {
      return {
        ok: false,
        error: 'Unsupported or oversized image binary (max 5 MB WebP, JPEG, PNG, or GIF).',
      };
    }
    if (folder === 'receipts' && detected.ext === 'gif') {
      return {
        ok: false,
        error: 'GIF files are not accepted for payment receipts.',
      };
    }

    const hash = sha256Hex(buffer);
    const fileName = `${hash}.${detected.ext}`;

    const storageCfg = resolveMediaStorageConfig();
    if (storageCfg) {
      const objectKey = `${folder}/${fileName}`;
      const cacheCtrl =
        folder === 'receipts'
          ? 'private, max-age=31536000, immutable'
          : 'public, max-age=31536000, immutable';
      try {
        const url = await putObjectToRemoteStorage(storageCfg, objectKey, buffer, detected.mime, cacheCtrl);
        return { ok: true, url, storage: storageCfg.provider, bytes: buffer.length };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Remote image buffer upload failed.';
        console.warn('[media] Buffer upload failed:', msg);
        return { ok: false, error: msg, remoteError: true };
      }
    }

    const targetDir = folder === 'receipts' ? this.receiptsDir : this.productsDir;
    const targetPath = path.resolve(targetDir, fileName);
    if (!targetPath.startsWith(targetDir + path.sep)) {
      return { ok: false, error: 'Invalid storage path.' };
    }
    if (!fs.existsSync(targetPath)) {
      const tmpPath = `${targetPath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
      await fs.promises.writeFile(tmpPath, buffer, { mode: folder === 'receipts' ? 0o640 : 0o644 });
      await fs.promises.rename(tmpPath, targetPath);
    }
    return {
      ok: true,
      url: `/uploads/${folder}/${fileName}`,
      storage: 'disk',
      bytes: buffer.length,
    };
  }

  public async externalizeImageRef(rawRef: string): Promise<string> {
    const trimmed = rawRef.trim();
    if (!trimmed.startsWith('data:image/')) {
      return trimmed;
    }
    try {
      const stored = await this.storeDataUrl(trimmed);
      return stored.ok ? stored.url : trimmed;
    } catch {
      return trimmed;
    }
  }
}




