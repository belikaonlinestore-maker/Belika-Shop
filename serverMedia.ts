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

type R2Config = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicUrl: string;
};

function getR2Config(): R2Config | null {
  const accountId = (process.env.R2_ACCOUNT_ID || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucket = (process.env.R2_BUCKET || '').trim();
  const publicUrl = (process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) {
    return null;
  }
  if (!/^https:\/\//i.test(publicUrl) || !/^[a-z0-9-]+$/i.test(accountId)) {
    return null;
  }
  return { accountId, accessKeyId, secretAccessKey, bucket, publicUrl };
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

async function putObjectToR2(
  cfg: R2Config,
  objectKey: string,
  body: Buffer,
  contentType: string,
  cacheControl = 'public, max-age=31536000, immutable',
): Promise<string> {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = 'eu-west-1';
  const service = 's3';
  const refMatch = cfg.publicUrl.match(/^https:\/\/([a-z0-9-]+)\.supabase\.co/i); const projectRef = refMatch ? refMatch[1] : (/^[a-z0-9]{20}$/i.test(cfg.accountId) ? cfg.accountId : 'wjxbuazbuluzwptoecbg'); const host = `${projectRef}.storage.supabase.co`;
  const cleanKey = objectKey.replace(/^\/+/, '');
  const canonicalUri = `/storage/v1/s3/${encodeURIComponent(cfg.bucket)}/${cleanKey
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/')}`;
  const payloadHash = sha256Hex(body);

  const canonicalHeaders =
    `content-type:${contentType}\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    'PUT',
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const endpoint = `https://${host}${canonicalUri}`;
  const res = await fetch(endpoint, {
    method: 'PUT',
    signal: AbortSignal.timeout(15_000),
    headers: {
      'Content-Type': contentType,
            'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
    body: new Uint8Array(body),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => ""); throw new Error(`R2 upload failed (${res.status}) [${host}${canonicalUri}]: ${errBody.slice(0, 300)}`);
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

  public isR2Enabled(): boolean {
    return getR2Config() !== null;
  }

  public getR2PublicUrl(): string | null {
    return getR2Config()?.publicUrl ?? null;
  }

  public async storeDataUrl(
    dataUrl: string,
  ): Promise<{ ok: true; url: string; storage: 'r2' | 'disk'; bytes: number } | { ok: false; error: string }> {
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

    const r2Cfg = getR2Config();
    if (r2Cfg) {
      const objectKey = `products/${fileName}`;
      const url = await putObjectToR2(r2Cfg, objectKey, buffer, detected.mime);
      return { ok: true, url, storage: 'r2', bytes: buffer.length };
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
  ): Promise<{ ok: true; url: string; storage: 'r2' | 'disk'; bytes: number } | { ok: false; error: string }> {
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

    const r2Cfg = getR2Config();
    if (r2Cfg) {
      const objectKey = `receipts/${fileName}`;
      const url = await putObjectToR2(
        r2Cfg,
        objectKey,
        buffer,
        detected.mime,
        'private, max-age=31536000, immutable',
      );
      return { ok: true, url, storage: 'r2', bytes: buffer.length };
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
  ): Promise<{ ok: true; url: string; storage: 'r2' | 'disk'; bytes: number } | { ok: false; error: string }> {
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

    const r2Cfg = getR2Config();
    if (r2Cfg) {
      const objectKey = `${folder}/${fileName}`;
      const cacheCtrl =
        folder === 'receipts'
          ? 'private, max-age=31536000, immutable'
          : 'public, max-age=31536000, immutable';
      const url = await putObjectToR2(r2Cfg, objectKey, buffer, detected.mime, cacheCtrl);
      return { ok: true, url, storage: 'r2', bytes: buffer.length };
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



