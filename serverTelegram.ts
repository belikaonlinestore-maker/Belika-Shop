import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import type { BelikaStoreDatabase, StoredSupport } from './serverDb.ts';
import type { BelikaMediaStore } from './serverMedia.ts';
import {
  parseTelegramChannelPostWithGemini,
  type ParsedImage,
} from './serverAiRouter.ts';
import { sendFreeTelegramAlertWithResult } from './serverNotify.ts';
import {
  BELIKA_TELEGRAM_BOT_URL,
  BELIKA_TELEGRAM_BOT_USERNAME,
  type BranchDepartment,
  type Department,
} from './shared/belikaDomain.ts';

export type TelegramUpdate = {
  update_id: number;
  message?: TelegramMessage;
  channel_post?: TelegramMessage;
};

export type TelegramMessage = {
  message_id: number;
  date?: number;
  media_group_id?: string;
  text?: string;
  caption?: string;
  from?: {
    id: number;
    is_bot?: boolean;
    first_name?: string;
    last_name?: string;
    username?: string;
  };
  chat: {
    id: number;
    type: 'private' | 'group' | 'supergroup' | 'channel';
    title?: string;
    username?: string;
  };
  reply_to_message?: {
    message_id: number;
    text?: string;
    caption?: string;
  };
  photo?: Array<{
    file_id: string;
    file_unique_id?: string;
    width?: number;
    height?: number;
    file_size?: number;
  }>;
  contact?: {
    phone_number: string;
    first_name?: string;
    last_name?: string;
    user_id?: number;
  };
};

export type TelegramRuntimeDeps = {
  db: BelikaStoreDatabase;
  mediaStore: BelikaMediaStore;
  getCatalog: () => Array<Record<string, unknown>>;
  saveCatalog: (products: Array<Record<string, unknown>>) => void;
  getPublicOrigin?: () => string;
};

export function isTelegramBotConfigured(): boolean {
  return Boolean((process.env.TELEGRAM_BOT_TOKEN || '').trim());
}

export function getTelegramBotToken(): string {
  return (process.env.TELEGRAM_BOT_TOKEN || '').trim();
}

export function getTelegramStaffChatId(): string {
  return (process.env.TELEGRAM_CHAT_ID || '').trim();
}

export function getTelegramWebhookSecret(): string {
  const explicit = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  if (explicit) return explicit;
  const botToken = getTelegramBotToken();
  if (!botToken) return '';
  return crypto
    .createHmac('sha256', botToken)
    .update('belika-tg-webhook-v1')
    .digest('hex')
    .slice(0, 48);
}

export function verifyTelegramWebhookSecret(headerValue: string | undefined): boolean {
  const expected = getTelegramWebhookSecret();
  const received = String(headerValue ?? '').trim();
  if (!expected || !received) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(received, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function escapeTgHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function isWebpBuffer(buffer: Buffer): boolean {
  return (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

async function normalizeImageForTelegram(
  buffer: Buffer,
  mimeType: string,
): Promise<{ buffer: Buffer; mimeType: string; ext: string }> {
  const lower = String(mimeType || '').toLowerCase();
  const webp = lower.includes('webp') || isWebpBuffer(buffer);
  if (webp) {
    try {
      const jpeg = await sharp(buffer).rotate().jpeg({ quality: 88, mozjpeg: true }).toBuffer();
      return { buffer: jpeg, mimeType: 'image/jpeg', ext: 'jpg' };
    } catch (err) {
      console.warn('[telegram:media] WebP-to-JPEG conversion failed:', err instanceof Error ? err.message : String(err));
      return { buffer, mimeType: 'image/webp', ext: 'webp' };
    }
  }
  if (lower.includes('png')) {
    return { buffer, mimeType: 'image/png', ext: 'png' };
  }
  return { buffer, mimeType: 'image/jpeg', ext: 'jpg' };
}

export async function telegramApiCall<T = unknown>(
  method: string,
  payload: Record<string, unknown> = {},
  timeoutMs = 12_000,
): Promise<{ ok: boolean; status: number; result?: T; description?: string }> {
  const botToken = getTelegramBotToken();
  if (!botToken) {
    return { ok: false, status: 503, description: 'TELEGRAM_BOT_TOKEN not configured' };
  }
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/${method}`,
      {
        method: 'POST',
        signal: AbortSignal.timeout(timeoutMs),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    );
    const data = (await res.json().catch(() => null)) as
      | { ok?: boolean; result?: T; description?: string; error_code?: number }
      | null;
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        status: data?.error_code || res.status,
        description: data?.description || `Telegram API error ${res.status}`,
      };
    }
    return { ok: true, status: 200, result: data.result };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      description: err instanceof Error ? err.message : 'Telegram network error',
    };
  }
}

export async function downloadTelegramFileBuffer(fileId: string): Promise<{
  ok: true;
  buffer: Buffer;
  mimeType: string;
} | { ok: false; error: string }> {
  const botToken = getTelegramBotToken();
  if (!botToken || !fileId) {
    return { ok: false, error: 'Missing bot token or file_id' };
  }
  const infoRes = await telegramApiCall<{ file_path?: string; file_size?: number }>('getFile', {
    file_id: fileId,
  });
  const filePath = infoRes.result?.file_path;
  if (!infoRes.ok || !filePath || filePath.includes('..') || filePath.includes('://')) {
    return { ok: false, error: infoRes.description || 'Could not resolve Telegram file path' };
  }
  const cleanRel = filePath.replace(/^\/+/, '');
  const downloadUrl = `https://api.telegram.org/file/bot${encodeURIComponent(botToken)}/${cleanRel
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/')}`;
  try {
    const res = await fetch(downloadUrl, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) {
      return { ok: false, error: `File download failed (${res.status})` };
    }
    const arr = await res.arrayBuffer();
    if (arr.byteLength > 5 * 1024 * 1024) {
      return { ok: false, error: 'Telegram image exceeds 5 MB limit' };
    }
    const buf = Buffer.from(arr);
    const lower = cleanRel.toLowerCase();
    const mimeType = lower.endsWith('.png')
      ? 'image/png'
      : lower.endsWith('.webp')
        ? 'image/webp'
        : 'image/jpeg';
    return { ok: true, buffer: buf, mimeType };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to download Telegram photo',
    };
  }
}

function buildBranchChannelMap(db: BelikaStoreDatabase): Map<string, BranchDepartment> {
  const map = new Map<string, BranchDepartment>();
  const branches = db.getBranches();
  for (const dep of ['Women', 'Men', 'Kids'] as const) {
    const chId = String(branches[dep]?.telegramChannelId ?? '').trim();
    if (chId) {
      map.set(chId, dep);
    }
  }
  return map;
}

export function parseCaptionFallback(caption: string): { name: string; price: number; priceRequired: boolean; sizes: string; description: string } {
  const lines = caption.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const priceLineRegex = /(?:(?:\b(?:price|etb|birr|br\.?)|\u12cb\u130b|\u1265\u122d)\s*[:\-]?\s*([0-9,]{3,8})(?=$|\s|[^0-9]))|(?:([0-9,]{3,8})\s*(?:etb|birr|br\.?|\u1265\u122d)(?=$|\s|[^A-Za-z0-9]))|(?:^\s*([0-9,]{3,6})\s*$)/i;
  const priceMatch = lines.map((line) => line.match(priceLineRegex)).find(Boolean);
  const priceText = priceMatch?.[1] || priceMatch?.[2] || priceMatch?.[3] || "";
  const parsedPrice = Number(priceText.replace(/,/g, ""));
  const price = Number.isFinite(parsedPrice) && parsedPrice >= 100 ? Math.round(parsedPrice) : 0;
  const priceRequired = price <= 0;
  const sizesLineRegex = /^(?:sizes?|\u1218\u1320\u1295|\u1241\u1325\u122d)\s*[:-]?/i;
  const sizesLine = lines.find((line) => sizesLineRegex.test(line));
  const sizesMatch = sizesLine?.match(/^(?:sizes?|\u1218\u1320\u1295|\u1241\u1325\u122d)\s*[:-]?\s*([A-Za-z0-9, /-]{1,40})$/i);
  const rawSizes = sizesMatch ? sizesMatch[1].trim() : "";
  let sizes = "";
  if (rawSizes && !/^(?:available|all|yes|in\s*stock)$/i.test(rawSizes)) {
    const rangeMatch = rawSizes.match(/^(\d{2})\s*[-\u2013]\s*(\d{2})$/);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (Number.isInteger(start) && Number.isInteger(end) && end >= start && end - start <= 15) {
        const arr: string[] = [];
        for (let s = start; s <= end; s += 1) arr.push(String(s));
        sizes = arr.join(", ");
      } else {
        sizes = rawSizes;
      }
    } else if (/^free(?:\s*size)?$/i.test(rawSizes)) {
      sizes = "Free Size";
    } else if (rawSizes.includes("/")) {
      sizes = rawSizes.split(/\s*\/\s*/).map((s) => s.trim()).filter(Boolean).join(", ");
    } else {
      sizes = rawSizes;
    }
  }
  const titleCandidate = lines.find((line) => !priceLineRegex.test(line) && !sizesLineRegex.test(line) && !/^(?:tell?|phone|call|mob|whatsapp)\s*[:\-]?\s*[+0-9\s-]{7,}/i.test(line) && !/^\+?251\d{8,9}$/.test(line.replace(/\s+/g, "")) && !/^09\d{8}$/.test(line.replace(/\s+/g, "")) && !/^@\S+$/.test(line)) || "";
  const inlinePhoneStrip = titleCandidate.replace(/\b(?:tell?|phone|call|mob|whatsapp)\s*[:\-]?\s*[+0-9\s-]{7,}/gi, "").replace(/\b(?:\+?251|0)9\d{8}\b/g, "");
  const rawTitle = inlinePhoneStrip.replace(/[#@]\S+/g, "").trim().slice(0, 100);
  return { name: rawTitle, price, priceRequired, sizes, description: caption.trim().slice(0, 500) };
}
const mediaGroupLocks = new Map<string, Promise<void>>();

async function withMediaGroupLock<T>(key: string, task: () => Promise<T>): Promise<T> {
  const prev = mediaGroupLocks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => next);
  mediaGroupLocks.set(key, chained);
  await prev;
  try {
    return await task();
  } finally {
    release();
    if (mediaGroupLocks.get(key) === chained) {
      mediaGroupLocks.delete(key);
    }
  }
}

async function createStoredThumbnail(
  buffer: Buffer,
  mediaStore: BelikaMediaStore,
): Promise<string | undefined> {
  try {
    const thumbBuf = await sharp(buffer)
      .rotate()
      .resize({ width: 380, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
    const saved = await mediaStore.storeImageBuffer(thumbBuf, 'products');
    if (saved.ok) return saved.url;
  } catch (err) {
    console.warn('[telegram:media] Thumbnail generation skipped:', err instanceof Error ? err.message : String(err));
  }
  return undefined;
}

async function loadExistingAlbumPhotoForAi(
  url: string,
  mediaStore: BelikaMediaStore,
): Promise<ParsedImage | null> {
  if (!url) return null;
  if (url.startsWith('/uploads/')) {
    const rel = url.replace(/^\/uploads\//, '');
    const fullPath = path.resolve(mediaStore.uploadsDir, rel);
    if (fullPath.startsWith(mediaStore.uploadsDir + path.sep) && fs.existsSync(fullPath)) {
      try {
        const buf = await fs.promises.readFile(fullPath);
        if (buf.length > 4 * 1024 * 1024) return null;
        const ext = path.extname(fullPath).toLowerCase();
        const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
        return { data: buf.toString('base64'), mimeType };
      } catch {
        return null;
      }
    }
    return null;
  }
  if (/^https:\/\//i.test(url)) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(6_000) });
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      if (arr.byteLength === 0 || arr.byteLength > 4 * 1024 * 1024) return null;
      const ct = String(res.headers.get('content-type') || '').toLowerCase();
      const mimeType = ct.includes('png') ? 'image/png' : ct.includes('webp') ? 'image/webp' : 'image/jpeg';
      return { data: Buffer.from(arr).toString('base64'), mimeType };
    } catch {
      return null;
    }
  }
  return null;
}

async function handleIncomingChannelPostBatch(
  posts: TelegramMessage[],
  deps: TelegramRuntimeDeps,
): Promise<{ handled: boolean; action?: string; productId?: string; draftsCreated?: number; photosImported?: number }> {
  if (!posts.length) return { handled: false, action: 'empty_batch' };
  const sorted = [...posts].sort((a, b) => a.message_id - b.message_id);
  const firstPost = sorted[0];
  const channelId = String(firstPost.chat.id);
  const mediaGroupId = firstPost.media_group_id;
  const channelMap = buildBranchChannelMap(deps.db);
  const department = channelMap.get(channelId);
  if (!department) {
    return { handled: false, action: 'ignored_unregistered_channel' };
  }

  const pendingPosts = sorted.filter((p) => !deps.db.hasTelegramChannelImport(channelId, p.message_id));
  if (pendingPosts.length === 0) {
    return { handled: true, action: 'duplicate_skipped', draftsCreated: 0, photosImported: 0 };
  }

  type DownloadedPost = {
    post: TelegramMessage;
    caption: string;
    hasPhoto: boolean;
    storedImageUrl?: string;
    storedThumbUrl?: string;
    aiImage?: ParsedImage;
  };

  // Download & persist all photos in parallel (single batch round-trip instead of sequential per-photo waits)
  const downloaded: DownloadedPost[] = await Promise.all(
    pendingPosts.map(async (post): Promise<DownloadedPost> => {
      const caption = String(post.caption ?? post.text ?? '').trim();
      const photos = Array.isArray(post.photo) ? post.photo : [];
      const bestPhoto = photos.length > 0 ? photos[photos.length - 1] : undefined;
      if (!bestPhoto?.file_id) {
        return { post, caption, hasPhoto: false };
      }
      const dl = await downloadTelegramFileBuffer(bestPhoto.file_id);
      if (!dl.ok) {
        throw new Error(`Telegram product photo could not be downloaded: ${dl.error}`);
      }
      const [savedFull, storedThumbUrl] = await Promise.all([
        deps.mediaStore.storeImageBuffer(dl.buffer, 'products'),
        createStoredThumbnail(dl.buffer, deps.mediaStore),
      ]);
      if (!savedFull.ok) {
        throw new Error('Telegram product photo could not be stored; retrying update.');
      }
      const aiImage =
        dl.buffer.length <= 4 * 1024 * 1024
          ? { data: dl.buffer.toString('base64'), mimeType: dl.mimeType }
          : undefined;
      return {
        post,
        caption,
        hasPhoto: true,
        storedImageUrl: savedFull.url,
        storedThumbUrl: storedThumbUrl || savedFull.url,
        aiImage,
      };
    }),
  );

  const combinedCaption =
    downloaded.map((d) => d.caption).find((c) => c.length > 0) || '';

  const persistChannelBatch = async (): Promise<{ handled: boolean; action?: string; productId?: string; draftsCreated?: number; photosImported?: number }> => {
    const freshPending = downloaded.filter(
      (d) => !deps.db.hasTelegramChannelImport(channelId, d.post.message_id),
    );
    if (freshPending.length === 0) {
      return { handled: true, action: 'duplicate_skipped', draftsCreated: 0, photosImported: 0 };
    }

    const newImageEntries = freshPending.filter((d) => Boolean(d.storedImageUrl));

    // If this album already has a draft product (split across poll ticks), merge all new photos in 1 single AI call
    if (mediaGroupId) {
      const existingPid = deps.db.findProductIdByTelegramMediaGroup(channelId, mediaGroupId);
      if (existingPid) {
        const catalogForAlbum = deps.getCatalog();
        const existingIdx = catalogForAlbum.findIndex((p) => String(p.id) === existingPid);
        if (existingIdx >= 0) {
          const target = catalogForAlbum[existingIdx];
          const prevImgs = Array.isArray(target.images)
            ? (target.images as string[]).filter(Boolean)
            : [];
          const prevThumbs = Array.isArray(target.thumbnails)
            ? (target.thumbnails as string[]).filter(Boolean)
            : prevImgs.map((u, i) => (i === 0 ? String(target.thumbnail || u) : u));

          const prevLoaded = await Promise.all(
            prevImgs.slice(0, 6).map((prevUrl) => loadExistingAlbumPhotoForAi(prevUrl, deps.mediaStore)),
          );
          const collectedParsedImages: ParsedImage[] = prevLoaded.filter(
            (img): img is ParsedImage => Boolean(img),
          );
          for (const item of newImageEntries) {
            if (item.aiImage && collectedParsedImages.length < 8) {
              collectedParsedImages.push(item.aiImage);
            }
          }

          const effectiveAlbumCaption = combinedCaption || String(target.description ?? '').trim();
          const fallback = parseCaptionFallback(effectiveAlbumCaption);
          const aiParsed =
            collectedParsedImages.length > 0 || effectiveAlbumCaption
              ? await parseTelegramChannelPostWithGemini({
                  caption: effectiveAlbumCaption,
                  department,
                  images: collectedParsedImages,
                })
              : null;

          const nextImgs = [...prevImgs];
          const nextThumbs = [...prevThumbs];
          let addedCount = 0;
          for (const item of newImageEntries) {
            if (!item.storedImageUrl) continue;
            if (!nextImgs.includes(item.storedImageUrl) && nextImgs.length < 8) {
              nextImgs.push(item.storedImageUrl);
              nextThumbs.push(item.storedThumbUrl || item.storedImageUrl);
              addedCount += 1;
            }
          }

          const prevSwatches = Array.isArray(target.colorSwatches)
            ? (target.colorSwatches as Array<{ name: string; nameAm: string; hex: string }>)
            : [];
          const parsedColors = aiParsed?.colors?.filter((c) => c.name.trim().length > 0) || [];
          const mergedSwatches = [...prevSwatches];
          for (const col of parsedColors) {
            if (!mergedSwatches.some((s) => s.name.toLowerCase() === col.name.toLowerCase())) {
              mergedSwatches.push(col);
            }
          }

          const prevLabels = Array.isArray(target.imageLabels)
            ? (target.imageLabels as unknown[]).map((l) => String(l ?? ''))
            : [];
          const nextLabels = nextImgs.map((_, i) => {
            if (prevLabels[i]) return prevLabels[i];
            if (mergedSwatches[i]?.name) return mergedSwatches[i].name;
            return '';
          });

          const effectiveSizesStr = fallback.sizes || String(target.sizes ?? '').trim();
          const parsedSizes = effectiveSizesStr
            .split(/[,/]+/)
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 8);
          const prevVariants = Array.isArray(target.variants)
            ? (target.variants as Array<Record<string, unknown>>)
            : [];
          const mergedVariants = [...prevVariants];
          if (parsedSizes.length > 0) {
            const swatchColorNames = mergedSwatches.map((s) => s.name.trim()).filter(Boolean);
            const targetColors = swatchColorNames.length > 0 ? swatchColorNames : [''];
            for (const sz of parsedSizes) {
              for (const colName of targetColors) {
                const exists = mergedVariants.some(
                  (v) =>
                    String(v.size ?? '').trim().toLowerCase() === sz.toLowerCase() &&
                    String(v.color ?? '').trim().toLowerCase() === colName.toLowerCase(),
                );
                if (!exists) {
                  mergedVariants.push({
                    id: `${existingPid}-v${mergedVariants.length}`,
                    size: sz,
                    ...(colName ? { color: colName } : {}),
                    stock: 0,
                  });
                }
              }
            }
          }

          const currentName = String(target.name || '');
          const isPlaceholderName = !currentName || /^Telegram import \d+/i.test(currentName);
          const candidateName = fallback.name || aiParsed?.name || '';
          const currentDesc = String(target.description || '').trim();
          const candidateDesc = aiParsed?.description || fallback.description || '';

          const updated: Record<string, unknown> = {
            ...target,
            images: nextImgs,
            thumbnails: nextThumbs,
            thumbnail: target.thumbnail || nextThumbs[0] || nextImgs[0],
            ...(nextLabels.some(Boolean) ? { imageLabels: nextLabels } : {}),
            ...(mergedSwatches.length > 0 ? { colorSwatches: mergedSwatches } : {}),
            ...(mergedVariants.length > 0 ? { variants: mergedVariants } : {}),
            ...(isPlaceholderName && candidateName ? { name: candidateName } : {}),
            ...(!target.nameAm && aiParsed?.nameAm ? { nameAm: aiParsed.nameAm } : {}),
            ...(!target.category && aiParsed?.category ? { category: aiParsed.category } : {}),
            ...(!target.subcategory && aiParsed?.subcategory ? { subcategory: aiParsed.subcategory } : {}),
            ...(!target.brand && aiParsed?.brand ? { brand: aiParsed.brand } : {}),
            ...(!target.fabric && aiParsed?.fabric ? { fabric: aiParsed.fabric } : {}),
            ...(!target.pattern && aiParsed?.pattern ? { pattern: aiParsed.pattern } : {}),
            ...(fallback.price > 0 ? { price: fallback.price, priceRequired: false } : {}),
            ...(fallback.sizes ? { sizes: fallback.sizes } : {}),
            ...(!currentDesc && candidateDesc
              ? { description: candidateDesc }
              : fallback.description && fallback.description.length > currentDesc.length
                ? { description: fallback.description }
                : {}),
            ...(!target.descriptionAm && aiParsed?.descriptionAm ? { descriptionAm: aiParsed.descriptionAm } : {}),
          };
          deps.saveCatalog(catalogForAlbum.map((p, i) => (i === existingIdx ? updated : p)));
          for (const item of freshPending) {
            deps.db.recordTelegramChannelImport({
              channelId,
              messageId: item.post.message_id,
              mediaGroupId,
              productId: existingPid,
              status: 'appended_album_photo',
            });
          }
          return {
            handled: true,
            action: 'appended_album_photo',
            productId: existingPid,
            draftsCreated: 0,
            photosImported: addedCount,
          };
        }
      }
    }

    // Skip pure text announcements / test messages that have no photo and look non-product
    if (
      newImageEntries.length === 0 &&
      (!combinedCaption || /^\/?belika-(women|men|kids)-test/i.test(combinedCaption))
    ) {
      for (const item of freshPending) {
        deps.db.recordTelegramChannelImport({
          channelId,
          messageId: item.post.message_id,
          mediaGroupId,
          productId: `ignored-${item.post.message_id}`,
          status: 'skipped_non_product',
        });
      }
      return { handled: true, action: 'skipped_non_product', draftsCreated: 0, photosImported: 0 };
    }

    // Brand-new product or full album: ONE single Gemini vision call with ALL photos together!
    const batchAiImages = newImageEntries
      .map((item) => item.aiImage)
      .filter((img): img is ParsedImage => Boolean(img))
      .slice(0, 8);
    const aiParsed = await parseTelegramChannelPostWithGemini({
      caption: combinedCaption,
      department,
      images: batchAiImages,
      image: batchAiImages[0],
    });

    if (aiParsed && !aiParsed.isProductPost && newImageEntries.length === 0) {
      for (const item of freshPending) {
        deps.db.recordTelegramChannelImport({
          channelId,
          messageId: item.post.message_id,
          mediaGroupId,
          productId: `ignored-${item.post.message_id}`,
          status: 'skipped_announcement',
        });
      }
      return { handled: true, action: 'skipped_announcement', draftsCreated: 0, photosImported: 0 };
    }

    const fallback = parseCaptionFallback(combinedCaption);
    const name = aiParsed?.name || fallback.name || `Telegram import ${firstPost.message_id} — needs review`;
    const nameAm = aiParsed?.nameAm || '';
    const price = fallback.price;
    const priceRequired = price <= 0;
    const sizesStr = fallback.sizes;
    const sizeList = sizesStr
      .split(/[,/]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);
    const colors = aiParsed?.colors?.filter((color) => color.name.trim().length > 0) || [];

    const uniqueImgs = Array.from(
      new Set(newImageEntries.map((d) => d.storedImageUrl).filter((u): u is string => Boolean(u))),
    ).slice(0, 8);
    const uniqueThumbs = uniqueImgs.map((u) => {
      const match = newImageEntries.find((d) => d.storedImageUrl === u);
      return match?.storedThumbUrl || u;
    });

    const imageLabels = uniqueImgs.map((_, i) => colors[i]?.name || '');
    const productId = `tg-${department.toLowerCase()}-${firstPost.message_id}-${crypto.randomBytes(2).toString('hex')}`;
    const targetColorNames = colors.length > 0 ? colors.map((c) => c.name) : [''];
    const variants: Array<Record<string, unknown>> = [];
    for (const size of sizeList) {
      for (const colName of targetColorNames) {
        variants.push({
          id: `${productId}-v${variants.length}`,
          size,
          ...(colName ? { color: colName } : {}),
          stock: 0,
        });
      }
    }

    const newProduct: Record<string, unknown> = {
      id: productId,
      department,
      category: aiParsed?.category || '',
      ...(aiParsed?.subcategory ? { subcategory: aiParsed.subcategory } : {}),
      name,
      nameAm,
      ...(aiParsed?.brand ? { brand: aiParsed.brand } : {}),
      price,
      ...(priceRequired ? { priceRequired: true } : {}),
      ...(sizesStr ? { sizes: sizesStr } : {}),
      ...(aiParsed?.fabric ? { fabric: aiParsed.fabric } : {}),
      ...(aiParsed?.pattern ? { pattern: aiParsed.pattern } : {}),
      description: aiParsed?.description || fallback.description,
      descriptionAm: aiParsed?.descriptionAm || '',
      images: uniqueImgs,
      ...(uniqueThumbs.length > 0 ? { thumbnails: uniqueThumbs, thumbnail: uniqueThumbs[0] } : {}),
      ...(imageLabels.some(Boolean) ? { imageLabels } : {}),
      ...(colors.length > 0 ? { colorSwatches: colors } : {}),
      status: 'draft',
      approvalStatus: 'pending_approval',
      submittedBy: `Telegram Channel Sync (${department})`,
      createdByBranch: department,
      sourceDepartment: department,
      classificationStatus: 'needs_review',
      telegramSourceChannelId: channelId,
      telegramSourceMessageId: firstPost.message_id,
      rating: 0,
      reviewCount: 0,
      soldCount: 0,
      variants,
    };

    const catalog = deps.getCatalog();
    deps.saveCatalog([newProduct, ...catalog]);

    freshPending.forEach((item, idx) => {
      deps.db.recordTelegramChannelImport({
        channelId,
        messageId: item.post.message_id,
        mediaGroupId,
        productId,
        status: idx === 0 ? 'created_draft' : 'appended_album_photo',
      });
    });

    deps.db.createNotification({
      title: `Telegram Import Ready: ${name}`,
      titleAm: `ከቴሌግራም የገባ ምርት፦ ${nameAm}`,
      body: priceRequired
        ? `New ${department} item imported from Telegram (${uniqueImgs.length} photo(s), price required). Review & approve to publish live.`
        : `New ${department} item imported from Telegram (${uniqueImgs.length} photo(s), ETB ${price.toLocaleString('en-US')}). Review & approve to publish live.`,
      bodyAm: `ከ${department} ቴሌግራም ቻናል አዲስ ምርት (${uniqueImgs.length} ፎቶ፣ ETB ${price.toLocaleString('en-US')}) ገብቷል። በቀጥታ እንዲታይ ያጽድቁት።`,
      kind: 'approval',
      productId,
      department: department as Department,
      targetRole: 'owner',
      actionType: 'approval',
      itemSummary: {
        productName: name,
        thumbnail: uniqueThumbs[0] || uniqueImgs[0],
        price,
      },
    });

    void sendFreeTelegramAlertWithResult({
      heading: `📥 Channel Sync Draft (${department})`,
      lines: [
        `Item: ${name}`,
        `Photos: ${uniqueImgs.length}`,
        `Price: ETB ${price.toLocaleString('en-US')}`,
        ...(sizesStr ? [`Sizes: ${sizesStr}`] : []),
        `Status: Pending Review in Belika Admin`,
      ],
    });

    return {
      handled: true,
      action: 'created_draft',
      productId,
      draftsCreated: 1,
      photosImported: uniqueImgs.length,
    };
  };

  if (mediaGroupId) {
    return withMediaGroupLock(`${channelId}:${mediaGroupId}`, persistChannelBatch);
  }
  return persistChannelBatch();
}

async function handleIncomingChannelPost(
  post: TelegramMessage,
  deps: TelegramRuntimeDeps,
): Promise<{ handled: boolean; action?: string; productId?: string }> {
  return handleIncomingChannelPostBatch([post], deps);
}

// Preserve old marker removed safely

async function handlePrivateBotMessage(
  msg: TelegramMessage,
  deps: TelegramRuntimeDeps,
): Promise<{ handled: boolean; action: string }> {
  const chatId = String(msg.chat.id);
  const fromUsername = msg.from?.username
    ? msg.from.username.replace(/^@+/, '').trim()
    : undefined;
  const fullName =
    [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ').trim() ||
    fromUsername ||
    'Telegram Shopper';
  const text = String(msg.text ?? msg.caption ?? '').trim();

  // 1. User shared their registered Telegram phone via "Share Phone Number" keyboard button
  if (msg.contact?.phone_number) {
    const contactUserId = msg.contact.user_id;
    if (contactUserId && msg.from?.id && contactUserId !== msg.from.id) {
      await telegramApiCall('sendMessage', {
        chat_id: chatId,
        text: 'Please share your own Telegram phone number using the button below.',
      });
      return { handled: true, action: 'contact_mismatch' };
    }
    const cleanPhone = msg.contact.phone_number.trim();
    const matchedToken = deps.db.attachTelegramContactPhoneByChatId(chatId, cleanPhone);
    const linkedAcc = deps.db.findAccountByTelegramChatId(chatId);
    if (linkedAcc && !linkedAcc.phone) {
      deps.db.upsertAccount({ ...linkedAcc, phone: cleanPhone });
    }
    await telegramApiCall('sendMessage', {
      chat_id: chatId,
      text: matchedToken
        ? `✅ Phone number (${cleanPhone}) saved! Return to Belika Store and enter your 6-digit code to finish.`
        : `✅ Phone number (${cleanPhone}) received by Belika Store.`,
      reply_markup: { remove_keyboard: true },
    });
    return { handled: true, action: 'contact_attached' };
  }

  // 2. Deep-link /start reg_<token>, /start link_<token>, /start reset_<token>, /start support_<dept>
  const startMatch = text.match(/^\/start(?:@\w+)?(?:\s+([A-Za-z0-9_-]{3,80}))?/i);
  if (startMatch) {
    const payload = startMatch[1] || '';

    const authMatch = payload.match(/^(reg|link|reset)_([A-Za-z0-9_-]{8,64})$/i);
    if (authMatch) {
      const token = authMatch[2];
      const sess = deps.db.getTelegramAuthSession(token);
      if (!sess) {
        await telegramApiCall('sendMessage', {
          chat_id: chatId,
          text: '⚠️ This verification link has expired. Please return to Belika Store and tap "Verify with Telegram" again.',
        });
        return { handled: true, action: 'auth_session_expired' };
      }

      // Generate a fresh 6-digit OTP on /start and store only its salted hash
      const otpCode = String(crypto.randomInt(100000, 1000000));
      deps.db.attachTelegramUserToAuthSession(token, {
        chatId,
        telegramUsername: fromUsername,
        telegramName: fullName,
        code: otpCode,
      });

      const purposeLabel =
        sess.purpose === 'reset-password'
          ? 'reset your Belika Store password'
          : sess.purpose === 'link'
            ? 'link Telegram to your Belika Store account'
            : 'finish creating your Belika Store account';

      await telegramApiCall('sendMessage', {
        chat_id: chatId,
        parse_mode: 'HTML',
        text: [
          `<b>✨ Belika Boutique · Verification Code</b>`,
          ``,
          `Use this 6-digit code to ${escapeTgHtml(purposeLabel)}:`,
          ``,
          `<code>${otpCode}</code>`,
          ``,
          `<i>Expires in 10 minutes. Never share this code with anyone.</i>`,
        ].join('\n'),
        ...(sess.purpose === 'register' || sess.purpose === 'link'
          ? {
              reply_markup: {
                keyboard: [
                  [{ text: '📱 Share My Phone Number (Optional)', request_contact: true }],
                ],
                one_time_keyboard: true,
                resize_keyboard: true,
              },
            }
          : {}),
      });
      return { handled: true, action: 'auth_otp_sent' };
    }

    const supportMatch = payload.match(/^support(?:_([a-z]+))?$/i);
    if (supportMatch || !payload) {
      const deptHint = supportMatch?.[1]
        ? supportMatch[1].charAt(0).toUpperCase() + supportMatch[1].slice(1).toLowerCase()
        : '';
      await telegramApiCall('sendMessage', {
        chat_id: chatId,
        parse_mode: 'HTML',
        text: [
          `<b>👋 Welcome to Belika Boutique Support${deptHint ? ` (${escapeTgHtml(deptHint)})` : ''}!</b>`,
          ``,
          `Send your question, size inquiry, order number (e.g. <code>ORD-...</code>), or payment receipt photo right here — our Addis Ababa team will reply to you here on Telegram.`,
          ``,
          `<i>ሰላም! የትዕዛዝ ቁጥርዎን፣ የመጠን ጥያቄዎን ወይም የክፍያ ደረሰኝ ፎቶ እዚህ ይላኩልን።</i>`,
        ].join('\n'),
      });
      return { handled: true, action: 'support_welcome_sent' };
    }
  }

  // 3. Regular DM or photo from a customer -> save support ticket + forward to Staff Ops
  const photos = Array.isArray(msg.photo) ? msg.photo : [];
  const bestPhoto = photos.length > 0 ? photos[photos.length - 1] : undefined;
  const effectiveMessage = text || (bestPhoto ? '[Sent a photo/receipt via Telegram]' : '');
  if (!effectiveMessage) {
    return { handled: false, action: 'empty_dm' };
  }

  const linkedAccount =
    deps.db.findAccountByTelegramChatId(chatId) ||
    (fromUsername ? deps.db.findAccountByTelegramUsername(fromUsername) : null);
  const prevSupport = deps.db.findLatestSupportMessageByTelegramChatId(chatId);

  const lowerText = effectiveMessage.toLowerCase();
  let department: string | undefined = prevSupport?.department;
  if (!department) {
    if (/\bmen'?s?\b|suit|shirt/i.test(lowerText)) department = 'Men';
    else if (/\bkids?\b|child|boy|girl/i.test(lowerText)) department = 'Kids';
    else if (/\bwomen'?s?\b|kemis|dress/i.test(lowerText)) department = 'Women';
    else if (linkedAccount?.department) {
      department = linkedAccount.department;
    }
  }

  const orderIdMatch = effectiveMessage.match(/\b(ORD-[A-Z0-9-]{4,30})\b/i);
  const orderId = orderIdMatch ? orderIdMatch[1].toUpperCase() : prevSupport?.orderId;
  const contactLabel = linkedAccount?.phone || linkedAccount?.email || (fromUsername ? `@${fromUsername}` : `tg:${chatId}`);

  const createdSupport: StoredSupport = {
    id: `sup-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    orderId,
    customerName: linkedAccount?.name || fullName,
    contact: contactLabel,
    department,
    topic: bestPhoto ? 'Telegram Receipt / Photo' : 'Telegram Customer DM',
    message: effectiveMessage.slice(0, 800),
    status: 'open',
    createdAt: new Date().toISOString(),
    telegramChatId: chatId,
    telegramUsername: fromUsername,
    telegramMessageId: msg.message_id,
  };
  deps.db.upsertSupport(createdSupport);

  deps.db.createNotification({
    title: `Telegram Support · ${createdSupport.customerName}`,
    titleAm: `የቴሌግራም መልዕክት · ${createdSupport.customerName}`,
    body: createdSupport.message,
    bodyAm: createdSupport.message,
    kind: 'support',
    orderId,
    department:
      department === 'Men' || department === 'Women' || department === 'Kids'
        ? department
        : 'All',
    targetRole: 'staff',
    actionType: 'support',
  });

  const staffChatId = getTelegramStaffChatId();
  if (staffChatId) {
    let staffMsgId: number | undefined;
    if (bestPhoto?.file_id) {
      const captionHtml = [
        `<b>💬 Customer Support (Telegram Photo)</b>`,
        `From: ${escapeTgHtml(createdSupport.customerName)} (${escapeTgHtml(contactLabel)})`,
        ...(department ? [`Department: ${escapeTgHtml(department)}`] : []),
        ...(orderId ? [`Order: ${escapeTgHtml(orderId)}`] : []),
        `Ticket: <code>${createdSupport.id}</code>`,
        text ? `Message: ${escapeTgHtml(text)}` : '',
        ``,
        `<i>↩️ Reply to this message in Staff Ops to answer customer directly.</i>`,
      ]
        .filter(Boolean)
        .join('\n');
      const photoRes = await telegramApiCall<{ message_id?: number }>('sendPhoto', {
        chat_id: staffChatId,
        photo: bestPhoto.file_id,
        caption: captionHtml,
        parse_mode: 'HTML',
      });
      staffMsgId = photoRes.result?.message_id;
    }

    if (!staffMsgId) {
      const sent = await sendFreeTelegramAlertWithResult({
        chatId: staffChatId,
        heading: '💬 Customer Support (Telegram)',
        lines: [
          `From: ${createdSupport.customerName} (${contactLabel})`,
          ...(department ? [`Department: ${department}`] : []),
          ...(orderId ? [`Order: ${orderId}`] : []),
          `Ticket: ${createdSupport.id}`,
          `Message: ${createdSupport.message}`,
          `↩️ Reply to this message here to answer customer directly.`,
        ],
      });
      staffMsgId = sent.messageId;
    }

    if (staffMsgId) {
      deps.db.saveTelegramSupportLink({
        staffChatId,
        staffMessageId: staffMsgId,
        customerChatId: chatId,
        customerName: createdSupport.customerName,
        customerUsername: fromUsername,
        supportId: createdSupport.id,
        department,
      });
    }
  }

  await telegramApiCall('sendMessage', {
    chat_id: chatId,
    text: '✅ Received! Our Belika team has your message and will reply here shortly.',
  });

  return { handled: true, action: 'support_forwarded_to_staff' };
}

async function handleStaffGroupReply(
  msg: TelegramMessage,
  deps: TelegramRuntimeDeps,
): Promise<{ handled: boolean; action: string }> {
  const staffChatId = getTelegramStaffChatId();
  if (!staffChatId || String(msg.chat.id) !== staffChatId) {
    return { handled: false, action: 'not_staff_group' };
  }
  if (!msg.reply_to_message?.message_id) {
    return { handled: false, action: 'not_a_reply' };
  }

  const replyText = String(msg.text ?? msg.caption ?? '').trim();
  if (!replyText || replyText.startsWith('/')) {
    return { handled: false, action: 'empty_or_command' };
  }

  const link = deps.db.findTelegramSupportLink(
    staffChatId,
    msg.reply_to_message.message_id,
  );
  if (!link) {
    return { handled: false, action: 'no_support_link_found' };
  }

  const staffName =
    [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ').trim() ||
    (msg.from?.username ? `@${msg.from.username}` : 'Belika Staff');

  let sentToTelegram = false;
  if (link.customerChatId) {
    const pushRes = await telegramApiCall('sendMessage', {
      chat_id: link.customerChatId,
      parse_mode: 'HTML',
      text: [
        `<b>💬 Belika Boutique Support</b>`,
        ``,
        escapeTgHtml(replyText),
        ``,
        `<i>— ${escapeTgHtml(staffName)}</i>`,
      ].join('\n'),
    });
    sentToTelegram = pushRes.ok;
  }

  if (link.supportId) {
    const ticket = deps.db.getSupportMessageById(link.supportId);
    if (ticket) {
      ticket.reply = replyText.slice(0, 800);
      ticket.status = 'resolved';
      ticket.resolvedBy = staffName;
      ticket.resolvedAt = new Date().toISOString();
      deps.db.upsertSupport(ticket);
      deps.db.createNotification({
        contact: ticket.contact,
        title: `Support Reply: ${ticket.topic}`,
        titleAm: `የድጋፍ መልስ፦ ${ticket.topic}`,
        body: ticket.reply,
        bodyAm: ticket.reply,
        kind: 'support',
        orderId: ticket.orderId,
        targetRole: 'customer',
        actionType: 'support',
      });
    }
  }

  if (!sentToTelegram) {
    await telegramApiCall('sendMessage', {
      chat_id: staffChatId,
      reply_to_message_id: msg.message_id,
      text: 'ℹ️ Reply saved to Belika Admin (this customer has not started @Belikastore_bot on Telegram yet).',
    });
  }

  return {
    handled: true,
    action: sentToTelegram ? 'staff_reply_sent_to_telegram' : 'staff_reply_saved_admin_only',
  };
}

export async function processTelegramUpdate(
  update: TelegramUpdate,
  deps: TelegramRuntimeDeps,
): Promise<{ handled: boolean; action?: string; productId?: string }> {
  if (!update || typeof update !== 'object') {
    return { handled: false, action: 'invalid_update' };
  }
  if (update.channel_post && String(update.channel_post.chat?.type) === 'channel') {
    return handleIncomingChannelPost(update.channel_post, deps);
  }
  const msg = update.message;
  if (!msg || msg.from?.is_bot) {
    return { handled: false, action: 'ignored_message' };
  }
  if (msg.chat?.type === 'private') {
    return handlePrivateBotMessage(msg, deps);
  }
  const staffChatId = getTelegramStaffChatId();
  if (staffChatId && String(msg.chat?.id) === staffChatId) {
    return handleStaffGroupReply(msg, deps);
  }
  return { handled: false, action: 'ignored_chat' };
}

export async function publishProductToTelegramChannel(params: {
  product: Record<string, unknown>;
  branch: Record<string, unknown>;
  mediaStore: BelikaMediaStore;
  publicOrigin?: string;
}): Promise<{ ok: boolean; channelId?: string; messageId?: number; error?: string }> {
  const botToken = getTelegramBotToken();
  if (!botToken) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN is not configured in Secrets.' };
  }

  const branchChannelId = String(params.branch?.telegramChannelId ?? '').trim();
  const rawChannelUrl = String(params.branch?.telegramChannel ?? '').trim();
  const handleMatch = rawChannelUrl.match(/t\.me\/([A-Za-z0-9_]+)/i);
  const targetChatId = branchChannelId || (handleMatch ? `@${handleMatch[1]}` : '');
  if (!targetChatId) {
    return { ok: false, error: 'No Telegram channel ID or handle configured for this department.' };
  }

  const name = String(params.product.name ?? 'Belika Arrival').trim();
  const nameAm = String(params.product.nameAm ?? '').trim();
  const price = Math.round(Number(params.product.price ?? 0));
  const compareAt = Math.round(Number(params.product.compareAtPrice ?? 0));
  const sizes = String(params.product.sizes ?? '').trim();
  const brand = String(params.product.brand ?? 'Belika').trim();
  const dept = String(params.product.department ?? 'Women').trim();
  const desc = String(params.product.description ?? '').trim().slice(0, 260);
  const pid = String(params.product.id ?? '').trim();

  const colorsRaw = Array.isArray(params.product.colorSwatches)
    ? (params.product.colorSwatches as Array<{ name?: string }>)
        .map((c) => String(c?.name ?? '').trim())
        .filter(Boolean)
    : [];
  const variantColors = Array.isArray(params.product.variants)
    ? (params.product.variants as Array<{ color?: string }>)
        .map((v) => String(v?.color ?? '').trim())
        .filter(Boolean)
    : [];
  const colorsList = Array.from(new Set([...colorsRaw, ...variantColors])).slice(0, 8);
  const colorsLine = colorsList.length > 0 ? `🎨 Colors: ${escapeTgHtml(colorsList.join(' · '))}` : '';

  const priceLine =
    compareAt > price
      ? `💰 <b>ETB ${price.toLocaleString('en-US')}</b> <s>ETB ${compareAt.toLocaleString('en-US')}</s>`
      : `💰 <b>ETB ${price.toLocaleString('en-US')}</b>`;

  const caption = [
    `<b>✨ ${escapeTgHtml(name)}</b>`,
    ...(nameAm && nameAm !== name ? [`<i>${escapeTgHtml(nameAm)}</i>`] : []),
    ``,
    priceLine,
    ...(sizes ? [`📏 Sizes: ${escapeTgHtml(sizes)}`] : []),
    ...(colorsLine ? [colorsLine] : []),
    `🏷️ ${escapeTgHtml(brand)} · ${escapeTgHtml(dept)}`,
    ...(desc ? [``, escapeTgHtml(desc)] : []),
    ``,
    `🛍️ Order via Belika Store or message @${BELIKA_TELEGRAM_BOT_USERNAME}`,
  ].join('\n');

  const rawOrigin = String(params.publicOrigin ?? '').trim().replace(/\/+$/, '');
  const origin = /^https:\/\/ais-dev-/i.test(rawOrigin) ? '' : rawOrigin;
  const replyMarkup =
    origin.startsWith('https://') && pid
      ? {
          inline_keyboard: [
            [{ text: '🛍️ Order on Belika Store', url: `${origin}/?product=${encodeURIComponent(pid)}` }],
          ],
        }
      : {
          inline_keyboard: [
            [{ text: '💬 Message @Belikastore_bot', url: `${BELIKA_TELEGRAM_BOT_URL}?start=support_${dept.toLowerCase()}` }],
          ],
        };

  const rawImages = Array.isArray(params.product.images)
    ? params.product.images.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    : [];
  const thumbFallback = typeof params.product.thumbnail === 'string' ? params.product.thumbnail.trim() : '';
  // Do NOT append a separate resized thumbnail URL when full product photos exist (avoids duplicate photo in Telegram album).
  const baseCandidates = rawImages.length > 0 ? rawImages : thumbFallback ? [thumbFallback] : [];
  const candidateImages = Array.from(
    new Set(baseCandidates.map((v) => v.trim()).filter(Boolean)),
  ).slice(0, 10);

  const albumCaption =
    origin.startsWith('https://') && pid
      ? [
          `<b>✨ ${escapeTgHtml(name)}</b>`,
          ...(nameAm && nameAm !== name ? [`<i>${escapeTgHtml(nameAm)}</i>`] : []),
          ``,
          priceLine,
          ...(sizes ? [`📏 Sizes: ${escapeTgHtml(sizes)}`] : []),
          ...(colorsLine ? [colorsLine] : []),
          `🏷️ ${escapeTgHtml(brand)} · ${escapeTgHtml(dept)}`,
          ...(desc ? [``, escapeTgHtml(desc)] : []),
          ``,
          `🛍️ <a href="${escapeTgHtml(`${origin}/?product=${encodeURIComponent(pid)}`)}">Order on Belika Store</a> · @${BELIKA_TELEGRAM_BOT_USERNAME}`,
        ].join('\n')
      : caption;

  const usableImages: Array<{ kind: "https"; url: string } | { kind: "upload"; fullPath: string } | { kind: "data"; buffer: Buffer; mimeType: string; ext: string }> = [];
  for (const img of candidateImages) {
    if (/^https:\/\//i.test(img)) {
      usableImages.push({ kind: "https", url: img });
    } else if (img.startsWith("/uploads/")) {
      const rel = img.replace(/^\/uploads\//, "");
      const fullPath = path.resolve(params.mediaStore.uploadsDir, rel);
      if (fullPath.startsWith(params.mediaStore.uploadsDir + path.sep) && fs.existsSync(fullPath)) {
        usableImages.push({ kind: "upload", fullPath });
      }
    } else if (/^data:image\/(png|jpe?g|webp);base64,/i.test(img)) {
      const m = img.match(/^data:(image\/(png|jpe?g|webp));base64,(.+)$/i);
      if (m) {
        usableImages.push({ kind: "data", buffer: Buffer.from(m[3], "base64"), mimeType: m[1].toLowerCase(), ext: m[2].toLowerCase() === "jpeg" ? "jpg" : m[2].toLowerCase() });
      }
    }
  }

  const isWebpUrl = (url: string) => /\.webp(\?|$)/i.test(url);

  if (usableImages.length >= 2) {
    if (usableImages.every((item) => item.kind === "https" && !isWebpUrl(item.url))) {
      const media = usableImages.map((item, idx) => ({
        type: "photo",
        media: item.kind === "https" ? item.url : "",
        ...(idx === 0 ? { caption: albumCaption.slice(0, 1024), parse_mode: "HTML" } : {}),
      }));
      const mgRes = await telegramApiCall<Array<{ message_id?: number }>>("sendMediaGroup", { chat_id: targetChatId, media });
      if (mgRes.ok && Array.isArray(mgRes.result) && mgRes.result.length > 0) {
        return { ok: true, channelId: targetChatId, messageId: mgRes.result[0]?.message_id };
      }
      console.warn("[telegram:publish] Direct URL sendMediaGroup failed, retrying via multipart upload:", mgRes.description || "unknown error");
    }
    try {
      const form = new FormData();
      form.append("chat_id", targetChatId);
      const mediaDescriptors: Array<Record<string, string>> = [];
      let attachedCount = 0;
      for (let i = 0; i < usableImages.length; i += 1) {
        const item = usableImages[i];
        let rawBuf: Buffer;
        let rawMime = "image/jpeg";
        if (item.kind === "https") {
          const fetched = await fetch(item.url, { signal: AbortSignal.timeout(12_000) });
          if (!fetched.ok) {
            console.warn("[telegram:publish] Failed to fetch remote photo", i, fetched.status);
            continue;
          }
          rawBuf = Buffer.from(await fetched.arrayBuffer());
          rawMime = fetched.headers.get("content-type") || (isWebpUrl(item.url) ? "image/webp" : "image/jpeg");
        } else if (item.kind === "data") {
          rawBuf = item.buffer;
          rawMime = item.mimeType;
        } else {
          rawBuf = await fs.promises.readFile(item.fullPath);
          const ext = path.extname(item.fullPath).toLowerCase();
          rawMime = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
        }
        const normalized = await normalizeImageForTelegram(rawBuf, rawMime);
        const attachKey = "photo" + attachedCount;
        form.append(
          attachKey,
          new Blob([new Uint8Array(normalized.buffer)], { type: normalized.mimeType }),
          `${attachKey}.${normalized.ext}`,
        );
        const desc: Record<string, string> = { type: "photo", media: "attach://" + attachKey };
        if (attachedCount === 0) {
          desc.caption = albumCaption.slice(0, 1024);
          desc.parse_mode = "HTML";
        }
        mediaDescriptors.push(desc);
        attachedCount += 1;
      }
      if (mediaDescriptors.length >= 2) {
        form.append("media", JSON.stringify(mediaDescriptors));
        const tgApiBase = ["https://api.telegram", ".org/bot"].join("");
        const res = await fetch(tgApiBase + encodeURIComponent(botToken) + "/sendMediaGroup", { method: "POST", signal: AbortSignal.timeout(25_000), body: form });
        const data = (await res.json().catch(() => null)) as { ok?: boolean; description?: string; result?: Array<{ message_id?: number }> } | null;
        if (res.ok && data?.ok && Array.isArray(data.result) && data.result.length > 0) {
          return { ok: true, channelId: targetChatId, messageId: data.result[0]?.message_id };
        }
        console.warn("[telegram:publish] Multipart sendMediaGroup rejected by Telegram:", data?.description || `HTTP ${res.status}`);
      }
    } catch (err) {
      console.warn("[telegram:publish] Multi-photo sendMediaGroup upload failed, falling back:", err instanceof Error ? err.message : String(err));
    }
  }

  const primaryPhoto = usableImages[0];
  if (primaryPhoto) {
    if (primaryPhoto.kind === 'https' && !isWebpUrl(primaryPhoto.url)) {
      const photoRes = await telegramApiCall<{ message_id?: number }>('sendPhoto', {
        chat_id: targetChatId,
        photo: primaryPhoto.url,
        caption: caption.slice(0, 1024),
        parse_mode: 'HTML',
        reply_markup: replyMarkup,
      });
      if (photoRes.ok) {
        return {
          ok: true,
          channelId: targetChatId,
          messageId: photoRes.result?.message_id,
        };
      }
    } else {
      try {
        let rawBuf: Buffer;
        let rawMime = 'image/jpeg';
        if (primaryPhoto.kind === 'https') {
          const fetched = await fetch(primaryPhoto.url, { signal: AbortSignal.timeout(12_000) });
          if (!fetched.ok) throw new Error(`Failed to fetch photo (${fetched.status})`);
          rawBuf = Buffer.from(await fetched.arrayBuffer());
          rawMime = fetched.headers.get('content-type') || 'image/webp';
        } else if (primaryPhoto.kind === 'data') {
          rawBuf = primaryPhoto.buffer;
          rawMime = primaryPhoto.mimeType;
        } else {
          rawBuf = await fs.promises.readFile(primaryPhoto.fullPath);
          const ext = path.extname(primaryPhoto.fullPath).toLowerCase();
          rawMime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
        }
        const normalized = await normalizeImageForTelegram(rawBuf, rawMime);
        const form = new FormData();
        form.append('chat_id', targetChatId);
        form.append('caption', caption.slice(0, 1024));
        form.append('parse_mode', 'HTML');
        form.append('reply_markup', JSON.stringify(replyMarkup));
        form.append(
          'photo',
          new Blob([new Uint8Array(normalized.buffer)], { type: normalized.mimeType }),
          `photo.${normalized.ext}`,
        );
        const tgApiBase = ['https://api.telegram', '.org/bot'].join('');
        const res = await fetch(
          `${tgApiBase}${encodeURIComponent(botToken)}/sendPhoto`,
          { method: 'POST', signal: AbortSignal.timeout(15_000), body: form },
        );
        const data = (await res.json().catch(() => null)) as { ok?: boolean; description?: string; result?: { message_id?: number } } | null;
        if (res.ok && data?.ok) {
          return { ok: true, channelId: targetChatId, messageId: data.result?.message_id };
        }
        console.warn('[telegram:publish] sendPhoto upload rejected:', data?.description || `HTTP ${res.status}`);
      } catch (err) {
        console.warn('[telegram:publish] Local/normalized sendPhoto upload failed, falling back to text:', err instanceof Error ? err.message : String(err));
      }
    }
  }

  const msgRes = await telegramApiCall<{ message_id?: number }>('sendMessage', {
    chat_id: targetChatId,
    text: caption,
    parse_mode: 'HTML',
    disable_web_page_preview: false,
    reply_markup: replyMarkup,
  });
  if (!msgRes.ok) {
    return {
      ok: false,
      channelId: targetChatId,
      error: msgRes.description || 'Failed to publish to Telegram channel.',
    };
  }
  return {
    ok: true,
    channelId: targetChatId,
    messageId: msgRes.result?.message_id,
  };
}

export type PollTelegramResult = {
  ok: boolean;
  processed: number;
  draftsCreated?: number;
  photosImported?: number;
  conflict?: boolean;
  error?: string;
};

let activePollPromise: Promise<PollTelegramResult> | null = null;

async function runPollTelegramUpdatesOnce(
  deps: TelegramRuntimeDeps,
  longPollSeconds = 0,
): Promise<PollTelegramResult> {
  if (!isTelegramBotConfigured()) {
    return { ok: false, processed: 0, error: 'TELEGRAM_BOT_TOKEN not configured' };
  }
  const offset = deps.db.getTelegramUpdateOffset();
  const res = await telegramApiCall<TelegramUpdate[]>(
    'getUpdates',
    {
      offset,
      limit: 50,
      timeout: longPollSeconds,
      allowed_updates: ['message', 'channel_post'],
    },
    (longPollSeconds + 10) * 1000,
  );
  if (!res.ok) {
    if (res.status === 409) {
      return { ok: false, processed: 0, conflict: true, error: res.description };
    }
    return { ok: false, processed: 0, error: res.description };
  }

  const updates = Array.isArray(res.result) ? res.result : [];
  if (updates.length === 0) {
    return { ok: true, processed: 0, draftsCreated: 0, photosImported: 0 };
  }

  // Group channel_post updates sharing the same (chat.id, media_group_id) into a single album batch!
  type WorkItem =
    | { kind: 'album'; key: string; updates: TelegramUpdate[]; posts: TelegramMessage[] }
    | { kind: 'single'; update: TelegramUpdate };
  const workItems: WorkItem[] = [];
  const albumMap = new Map<string, { kind: 'album'; key: string; updates: TelegramUpdate[]; posts: TelegramMessage[] }>();

  for (const upd of updates) {
    const post = upd.channel_post;
    if (post && String(post.chat?.type) === 'channel' && post.media_group_id) {
      const key = `${post.chat.id}:${post.media_group_id}`;
      let entry = albumMap.get(key);
      if (!entry) {
        entry = { kind: 'album', key, updates: [], posts: [] };
        albumMap.set(key, entry);
        workItems.push(entry);
      }
      entry.updates.push(upd);
      entry.posts.push(post);
    } else {
      workItems.push({ kind: 'single', update: upd });
    }
  }

  let maxUpdateId = offset - 1;
  let processed = 0;
  let draftsCreated = 0;
  let photosImported = 0;

  for (const item of workItems) {
    try {
      if (item.kind === 'album') {
        const outcome = await handleIncomingChannelPostBatch(item.posts, deps);
        processed += item.updates.length;
        draftsCreated += outcome.draftsCreated ?? 0;
        photosImported += outcome.photosImported ?? 0;
        for (const u of item.updates) {
          if (typeof u.update_id === 'number' && u.update_id > maxUpdateId) maxUpdateId = u.update_id;
        }
      } else {
        const post = item.update.channel_post;
        if (post && String(post.chat?.type) === 'channel') {
          const outcome = await handleIncomingChannelPostBatch([post], deps);
          draftsCreated += outcome.draftsCreated ?? 0;
          photosImported += outcome.photosImported ?? 0;
        } else {
          await processTelegramUpdate(item.update, deps);
        }
        processed += 1;
        if (typeof item.update.update_id === 'number' && item.update.update_id > maxUpdateId) {
          maxUpdateId = item.update.update_id;
        }
      }
    } catch (err) {
      console.warn('Telegram update processing error:', err);
      break;
    }
  }

  if (maxUpdateId >= offset) {
    deps.db.setTelegramUpdateOffset(maxUpdateId + 1);
  }
  return { ok: true, processed, draftsCreated, photosImported };
}

export async function pollTelegramUpdatesOnce(
  deps: TelegramRuntimeDeps,
  longPollSeconds = 0,
): Promise<PollTelegramResult> {
  // Serialize background polling and manual "Pull Telegram" requests so albums never race.
  if (activePollPromise) {
    const prev = await activePollPromise.catch(() => null);
    if (longPollSeconds > 0 && prev) {
      return prev;
    }
    const followUp = runPollTelegramUpdatesOnce(deps, 0);
    activePollPromise = followUp;
    try {
      const res = await followUp;
      if (prev?.ok && res.ok) {
        return {
          ok: true,
          processed: prev.processed + res.processed,
          draftsCreated: (prev.draftsCreated ?? 0) + (res.draftsCreated ?? 0),
          photosImported: (prev.photosImported ?? 0) + (res.photosImported ?? 0),
        };
      }
      return res;
    } finally {
      if (activePollPromise === followUp) activePollPromise = null;
    }
  }
  const run = runPollTelegramUpdatesOnce(deps, longPollSeconds);
  activePollPromise = run;
  try {
    return await run;
  } finally {
    if (activePollPromise === run) activePollPromise = null;
  }
}

export function startTelegramPollingLoop(deps: TelegramRuntimeDeps): () => void {
  if (!isTelegramBotConfigured()) {
    return () => {};
  }
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let loggedWebhookMode = false;

  const tick = async () => {
    if (stopped) return;
    let nextDelayMs = 1500;
    try {
      const outcome = await pollTelegramUpdatesOnce(deps, 15);
      if (outcome.conflict) {
        if (!loggedWebhookMode) {
          console.log('ℹ️ Telegram webhook is active; pausing getUpdates poller.');
          loggedWebhookMode = true;
        }
        nextDelayMs = 60_000;
      } else if (!outcome.ok) {
        nextDelayMs = 8000;
      } else {
        loggedWebhookMode = false;
        nextDelayMs = 400;
      }
    } catch (err) {
      console.warn('[telegram:poll] Telegram poll iteration failed:', err instanceof Error ? err.message : String(err));
      nextDelayMs = 8000;
    }
    if (!stopped) {
      timer = setTimeout(() => void tick(), nextDelayMs);
    }
  };

  timer = setTimeout(() => void tick(), 2000);
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}
