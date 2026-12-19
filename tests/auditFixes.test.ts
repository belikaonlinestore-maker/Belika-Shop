import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server.ts';
import {
  clearGeminiModelCooldowns,
  GARMENT_RESPONSE_SCHEMA,
  getConfiguredAiSources,
  getDefaultGeminiTimeoutMs,
  runGeminiVision,
} from '../serverAiRouter.ts';
import { BelikaMediaStore } from '../serverMedia.ts';
import { getTelegramWebhookSecret } from '../serverTelegram.ts';

type AppContext = Awaited<ReturnType<typeof createApp>>;

const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const TINY_PNG_DATA_URL_2 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('BELIKA Audit Priority Fixes Regression Suite', () => {
  let ctx: AppContext;
  let tempDir: string;
  let originalFetch: typeof globalThis.fetch;
  let originalPasscode: string | undefined;
  let originalBotToken: string | undefined;
  let originalChatId: string | undefined;
  let originalGeminiKey: string | undefined;

  const envSnapshot: Record<string, string | undefined> = {};
  const saveEnvKeys = [
    'MEDIA_STORAGE_PROVIDER',
    'R2_ACCOUNT_ID',
    'R2_ACCESS_KEY_ID',
    'R2_SECRET_ACCESS_KEY',
    'R2_BUCKET_NAME',
    'R2_BUCKET',
    'R2_PUBLIC_URL',
    'R2_ENDPOINT',
    'R2_REGION',
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'SUPABASE_STORAGE_BUCKET',
    'SUPABASE_BACKUP_BUCKET',
    'SUPABASE_STORAGE_REGION',
  ];

  let fetchCalls: Array<{ url: string; method: string; headers: Record<string, string>; body: unknown }> = [];

  beforeEach(async () => {
    originalFetch = globalThis.fetch;
    originalPasscode = process.env.BELIKA_ADMIN_PASSCODE;
    originalBotToken = process.env.TELEGRAM_BOT_TOKEN;
    originalChatId = process.env.TELEGRAM_CHAT_ID;
    originalGeminiKey = process.env.GEMINI_API_KEY;
    for (const key of saveEnvKeys) {
      envSnapshot[key] = process.env[key];
      delete process.env[key];
    }

    process.env.BELIKA_ADMIN_PASSCODE = 'belika-audit-pass-2026';
    process.env.TELEGRAM_BOT_TOKEN = '123456:AUDIT_TEST_TOKEN';
    process.env.TELEGRAM_CHAT_ID = '-5534286790';
    process.env.GEMINI_API_KEY = 'audit-gemini-mock-key';
    clearGeminiModelCooldowns();

    fetchCalls = [];

    globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      const method = String(init?.method || 'GET').toUpperCase();
      const rawHeaders = (init?.headers ?? {}) as Record<string, string> | Headers;
      const headers: Record<string, string> = {};
      if (rawHeaders instanceof Headers) {
        rawHeaders.forEach((v, k) => {
          headers[k.toLowerCase()] = v;
        });
      } else if (rawHeaders && typeof rawHeaders === 'object') {
        for (const [k, v] of Object.entries(rawHeaders)) {
          headers[k.toLowerCase()] = String(v);
        }
      }

      let parsedBody: unknown = init?.body;
      if (typeof init?.body === 'string') {
        try {
          parsedBody = JSON.parse(init.body);
        } catch {
          parsedBody = init.body;
        }
      } else if (init?.body && typeof (init.body as FormData).get === 'function') {
        const fd = init.body as FormData;
        parsedBody = {
          isFormData: true,
          chat_id: fd.get('chat_id'),
          media: fd.get('media'),
        };
      }

      fetchCalls.push({ url, method, headers, body: parsedBody });

      if (url.includes('generativelanguage.googleapis.com')) {
        // Handle Telegram post Gemini parse vs /api/ai/analyze-garment
        const bodyText = typeof init?.body === 'string' ? init.body : '';
        if (bodyText.includes('Telegram') || bodyText.includes('channel post') || bodyText.includes('extract product')) {
          return {
            ok: true,
            status: 200,
            headers: new Headers({ 'content-type': 'application/json' }),
            json: async () => ({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          name: 'Emerald Silk Midi Dress',
                          nameAm: 'ኤመራልድ ሐር ቀሚስ',
                          brand: 'Belika Studio',
                          department: 'Women',
                          category: 'Dresses',
                          subcategory: 'Midi',
                          priceEtb: 4200,
                          sizes: 'S, M, L',
                          colors: bodyText.includes('Emerald Silk Midi')
                            ? [{ name: 'Emerald Green', nameAm: 'አረንጓዴ', hex: '#047857' }]
                            : [{ name: 'Burgundy', nameAm: 'ቡርጋንዲ', hex: '#800020' }],
                          colorForThisPhoto: bodyText.includes('Emerald Silk Midi') ? 'Emerald Green' : 'Burgundy',
                          fabric: 'Silk blend',
                          pattern: 'Solid',
                          description: 'Flowing silk midi dress imported via Telegram.',
                          descriptionAm: 'ለስላሳ ሐር ቀሚስ።',
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
          } as unknown as Response;
        }

        // Handle splitOutfitItems mode vs regular /api/ai/analyze-garment
        if (bodyText.includes('OUTFIT ITEM SPLITTING MODE')) {
          return {
            ok: true,
            status: 200,
            headers: new Headers({ 'content-type': 'application/json' }),
            json: async () => ({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          name: 'Linen Blazer & Trousers Set',
                          nameAm: 'ሊነን ኮት እና ሱሪ',
                          brand: '',
                          department: 'Women',
                          category: 'Outerwear',
                          subcategory: 'Blazers',
                          colors: [{ name: 'Sand', nameAm: 'አሸዋማ', hex: '#C2B280' }],
                          perImageColors: ['Sand'],
                          description: 'Tailored two-piece look.',
                          descriptionAm: 'የተስተካከለ የሁለት ክፍል ልብስ።',
                          productGroups: [
                            {
                              photoNumbers: [1],
                              box2d: [40, 110, 490, 890],
                              name: 'Sand Linen Blazer',
                              nameAm: 'አሸዋማ ሊነን ኮት',
                              department: 'Women',
                              category: 'Outerwear',
                              colors: [{ name: 'Sand', nameAm: 'አሸዋማ', hex: '#C2B280' }],
                              perImageColors: ['Sand'],
                              description: 'Relaxed single-breasted blazer.',
                              descriptionAm: 'ለስላሳ ሊነን ኮት።',
                            },
                            {
                              photoNumbers: [1],
                              box2d: [500, 140, 960, 860],
                              name: 'Tailored Linen Trousers',
                              nameAm: 'የሊነን ሱሪ',
                              department: 'Women',
                              category: 'Bottoms',
                              colors: [{ name: 'Sand', nameAm: 'አሸዋማ', hex: '#C2B280' }],
                              perImageColors: ['Sand'],
                              description: 'High-waisted pleated linen trousers.',
                              descriptionAm: 'ከፍተኛ ወገብ ያለው ሊነን ሱሪ።',
                            },
                          ],
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
          } as unknown as Response;
        }

        // /api/ai/analyze-garment: intentionally omit 'Burgundy' from top-level colors so backend fallback synthesizes it
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        name: 'Ribbed Knit Cardigan',
                        nameAm: 'ካርዲጋን',
                        brand: 'Belika Essentials',
                        department: 'Women',
                        category: 'Outerwear',
                        subcategory: 'Cardigans',
                        colors: [{ name: 'Olive', nameAm: 'ወይራ', hex: '#556B2F' }],
                        perImageColors: ['Olive', 'Burgundy'],
                        recommendedSizes: ['S', 'M', 'L'],
                        sizeGuidance: 'Relaxed fit',
                        sizeGuidanceAm: 'መደበኛ ልክ',
                        fabric: 'Cotton knit',
                        pattern: 'Ribbed',
                        styleTags: ['casual', 'knitwear'],
                        customizable: false,
                        description: 'Soft ribbed knit cardigan in dual colorways.',
                        descriptionAm: 'ለስላሳ ካርዲጋን በሁለት ቀለሞች።',
                        suggestedPriceEtb: 9999, // Must be stripped by backend!
                        productGroups: [
                          {
                            photoNumbers: [1, 2],
                            name: 'Ribbed Knit Cardigan',
                            nameAm: 'ካርዲጋን',
                            brand: 'Belika Essentials',
                            department: 'Women',
                            category: 'Outerwear',
                            subcategory: 'Cardigans',
                            colors: [{ name: 'Olive', nameAm: 'ወይራ', hex: '#556B2F' }],
                            perImageColors: ['Olive', 'Burgundy'],
                            recommendedSizes: ['S', 'M', 'L'],
                            sizeGuidance: 'Relaxed fit',
                            sizeGuidanceAm: 'መደበኛ ልክ',
                            fabric: 'Cotton knit',
                            pattern: 'Ribbed',
                            styleTags: ['casual'],
                            customizable: false,
                            description: 'Soft ribbed knit cardigan in dual colorways.',
                            descriptionAm: 'ለስላሳ ካርዲጋን በሁለት ቀለሞች።',
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        } as unknown as Response;
      }

      if (url.includes('api.telegram.org') && url.includes('/getFile')) {
        const fidFromBody =
          parsedBody && typeof parsedBody === 'object' && 'file_id' in parsedBody
            ? String((parsedBody as { file_id?: unknown }).file_id ?? '')
            : '';
        const fidMatch = url.match(/file_id=([^&]+)/);
        const fid = fidFromBody || (fidMatch ? decodeURIComponent(fidMatch[1]) : 'tg-file-1');
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            result: { file_id: fid, file_path: `photos/${fid}.jpg` },
          }),
        } as unknown as Response;
      }

      if (url.includes('api.telegram.org') && url.includes('/file/bot')) {
        const suffix = url.split('/').pop() || 'photo.jpg';
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'image/jpeg' }),
          arrayBuffer: async () =>
            Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(`fake-jpeg-bytes-${suffix}`)]),
        } as unknown as Response;
      }

      if (url.includes('api.telegram.org')) {
        const chatId =
          parsedBody && typeof parsedBody === 'object' && 'chat_id' in parsedBody
            ? (parsedBody as { chat_id: unknown }).chat_id
            : -1005605023729;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            result: {
              message_id: 99000 + fetchCalls.length,
              chat: { id: chatId },
            },
          }),
        } as unknown as Response;
      }

      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
      } as unknown as Response;
    }) as unknown as typeof globalThis.fetch;

    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'belika-audit-fixes-'));
    ctx = await createApp({
      dbPath: path.join(tempDir, 'test.sqlite'),
      attachVite: false,
    });
  });

  afterEach(() => {
    ctx.db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
    globalThis.fetch = originalFetch;

    if (originalPasscode === undefined) delete process.env.BELIKA_ADMIN_PASSCODE;
    else process.env.BELIKA_ADMIN_PASSCODE = originalPasscode;
    if (originalBotToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = originalBotToken;
    if (originalChatId === undefined) delete process.env.TELEGRAM_CHAT_ID;
    else process.env.TELEGRAM_CHAT_ID = originalChatId;
    if (originalGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalGeminiKey;

    for (const key of saveEnvKeys) {
      if (envSnapshot[key] === undefined) delete process.env[key];
      else process.env[key] = envSnapshot[key];
    }
  });

  async function claimOwnerAgent() {
    const agent = request.agent(ctx.app);
    const res = await agent
      .post('/api/auth/claim-owner')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Belika Owner',
        identifier: 'owner@belika.et',
        password: 'owner-password-123',
        passcode: 'belika-audit-pass-2026',
      });
    expect(res.status).toBe(201);
    return { agent, token: res.body.token as string };
  }

  it('1. preserves drafts, pending_approval, and Telegram imports during partial PUT /api/admin/products and gates includeDrafts=1', async () => {
    const { agent, token } = await claimOwnerAgent();

    // Seed a draft, a pending approval item, and a Telegram import
    const draftRes = await request(ctx.app)
      .post('/api/admin/products/upsert')
      .set('Authorization', `Bearer ${token}`)
      .send({
        product: {
          id: 'draft-keep-1',
          department: 'Women',
          category: 'Dresses',
          name: 'Unfinished Draft Dress',
          price: 0,
          status: 'draft',
          approvalStatus: 'pending_approval',
          tint: '#111111',
        },
      });
    expect(draftRes.status).toBe(200);

    const pendingRes = await request(ctx.app)
      .post('/api/admin/products/upsert')
      .set('Authorization', `Bearer ${token}`)
      .send({
        product: {
          id: 'pending-keep-2',
          department: 'Men',
          category: 'Shirts',
          name: 'Pending Branch Shirt',
          price: 1800,
          status: 'published',
          approvalStatus: 'pending_approval',
          tint: '#222222',
        },
      });
    expect(pendingRes.status).toBe(200);

    const tgRes = await request(ctx.app)
      .post('/api/telegram/webhook')
      .set('x-telegram-bot-api-secret-token', getTelegramWebhookSecret())
      .send({
        update_id: 777001,
        channel_post: {
          message_id: 301,
          chat: { id: -1005605023729, title: 'Belika Woman', type: 'channel' },
          date: Math.floor(Date.now() / 1000),
          caption: 'Emerald Silk Midi Dress\nPrice: 4200 ETB',
          photo: [{ file_id: 'tg-keep-3', file_unique_id: 'u3', width: 800, height: 800 }],
        },
      });
    expect(tgRes.status).toBe(200);
    expect(tgRes.body.action).toBe('created_draft');

    // Public catalog MUST hide drafts and pending_approval even if ?includeDrafts=1 is requested anonymously
    const anonIncludeDrafts = await request(ctx.app).get('/api/products?includeDrafts=1');
    expect(anonIncludeDrafts.status).toBe(200);
    const anonIds = (anonIncludeDrafts.body.products as Array<{ id: string }>).map((p) => p.id);
    expect(anonIds).not.toContain('draft-keep-1');
    expect(anonIds).not.toContain('pending-keep-2');

    // Authenticated staff with ?includeDrafts=1 sees all drafts/imports
    const staffIncludeDrafts = await agent.get('/api/products?includeDrafts=1');
    expect(staffIncludeDrafts.status).toBe(200);
    const staffIds = (staffIncludeDrafts.body.products as Array<{ id: string }>).map((p) => p.id);
    expect(staffIds).toContain('draft-keep-1');
    expect(staffIds).toContain('pending-keep-2');

    // Send a partial PUT /api/admin/products containing only one approved item
    const partialPutRes = await request(ctx.app)
      .put('/api/admin/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        products: [
          {
            id: 'approved-item-4',
            department: 'Women',
            category: 'Dresses',
            name: 'Approved Linen Wrap',
            price: 3500,
            status: 'published',
            approvalStatus: 'approved',
            tint: '#333333',
            variants: [{ id: 'approved-item-4-v0', size: 'M', color: 'Cream', stock: 5 }],
          },
        ],
      });
    expect(partialPutRes.status).toBe(200);

    const savedIds = (partialPutRes.body.products as Array<{ id: string }>).map((p) => p.id);
    expect(savedIds).toContain('approved-item-4');
    expect(savedIds).toContain('draft-keep-1');
    expect(savedIds).toContain('pending-keep-2');
    expect(savedIds.some((id) => id.startsWith('tg-women-'))).toBe(true);
  });

  it('2. blocks removed Cloudflare R2 provider while preserving Supabase Storage REST uploads', async () => {
    // 2a. Unsupported MEDIA_STORAGE_PROVIDER=r2 cannot activate Cloudflare R2
    process.env.MEDIA_STORAGE_PROVIDER = 'r2';
    process.env.R2_ACCOUNT_ID = 'cf-acct-12345';
    process.env.R2_ACCESS_KEY_ID = 'r2-access-key';
    process.env.R2_SECRET_ACCESS_KEY = 'r2-secret-key';
    process.env.R2_BUCKET_NAME = 'belika-media';
    process.env.R2_PUBLIC_URL = 'https://cdn.belikashop.example';

    const r2Store = new BelikaMediaStore(path.join(tempDir, 'uploads-r2'));
    expect(r2Store.getStorageProvider()).toBe('disk');
    expect(r2Store.isR2Enabled()).toBe(false);
    expect(fetchCalls.some((c) => c.url.includes('r2.cloudflarestorage.com'))).toBe(false);

    // 2c. Explicit Supabase Storage REST configuration
    delete process.env.R2_ACCOUNT_ID;
    delete process.env.R2_ACCESS_KEY_ID;
    delete process.env.R2_SECRET_ACCESS_KEY;
    delete process.env.R2_PUBLIC_URL;
    process.env.MEDIA_STORAGE_PROVIDER = 'supabase';
    process.env.SUPABASE_URL = 'https://cleanproj.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb-service-role-secret';
    process.env.SUPABASE_STORAGE_BUCKET = 'belika-media';

    fetchCalls = [];
    const sbStore = new BelikaMediaStore(path.join(tempDir, 'uploads-sb'));
    expect(sbStore.getStorageProvider()).toBe('supabase');
    const sbResult = await sbStore.storeDataUrl(TINY_PNG_DATA_URL);
    expect(sbResult.ok).toBe(true);
    if (sbResult.ok) {
      expect(sbResult.storage).toBe('supabase');
      expect(sbResult.url).toContain('https://cleanproj.supabase.co/storage/v1/object/public/belika-media/');
    }
    const sbCall = fetchCalls.find((c) => c.url.includes('cleanproj.supabase.co/storage/v1/object/belika-media/'));
    expect(sbCall).toBeDefined();
    expect(sbCall?.method).toBe('POST');
    expect(sbCall?.headers.authorization).toBe('Bearer sb-service-role-secret');
    expect(sbCall?.headers.apikey).toBe('sb-service-role-secret');
  });

  it('3. authenticates Telegram publishing via session cookie + X-Requested-With after refresh and publishes multi-photo albums via sendMediaGroup', async () => {
    const { agent } = await claimOwnerAgent();

    // Upload 2 photos so they exist as /uploads/products/...
    const upRes = await agent
      .post('/api/admin/media/upload')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        images: [
          { full: TINY_PNG_DATA_URL, thumbnail: TINY_PNG_DATA_URL },
          { full: TINY_PNG_DATA_URL_2, thumbnail: TINY_PNG_DATA_URL_2 },
        ],
      });
    expect(upRes.status).toBe(200);
    const urls = (upRes.body.items as Array<{ fullUrl: string }>).map((i) => i.fullUrl);
    expect(urls.length).toBe(2);
    expect(urls[0]).not.toBe(urls[1]);

    const createRes = await agent
      .post('/api/admin/products/upsert')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        product: {
          id: 'multi-photo-publish-1',
          department: 'Women',
          category: 'Dresses',
          name: 'Dual Color Satin Gown',
          price: 5400,
          status: 'published',
          approvalStatus: 'approved',
          images: urls,
          thumbnail: urls[0],
          tint: '#AA3355',
          variants: [{ id: 'mp-v1', size: 'M', color: 'Burgundy', stock: 4 }],
        },
      });
    expect(createRes.status).toBe(200);

    // Cookie POST without Origin or X-Requested-With must be rejected cleanly by CSRF check
    const missingCsrf = await agent.post('/api/admin/products/multi-photo-publish-1/publish-telegram').send({});
    expect(missingCsrf.status).toBe(403);

    // Cookie POST with X-Requested-With (no Bearer token, simulating post-refresh state) succeeds and uses sendMediaGroup
    fetchCalls = [];
    const pubRes = await agent
      .post('/api/admin/products/multi-photo-publish-1/publish-telegram')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({});
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.ok).toBe(true);

    const mediaGroupCall = fetchCalls.find((c) => c.url.includes('/sendMediaGroup'));
    expect(mediaGroupCall).toBeDefined();
  });

  it('4. propagates HTTP 403/400 errors from async catalog routes cleanly instead of hanging or returning 500', async () => {
    const { agent } = await claimOwnerAgent();

    // Seed a Women product as owner
    const womenRes = await agent
      .post('/api/admin/products/upsert')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        product: {
          id: 'women-owned-1',
          department: 'Women',
          category: 'Dresses',
          name: 'Women Only Dress',
          price: 2500,
          status: 'published',
          approvalStatus: 'approved',
          tint: '#000000',
          variants: [{ id: 'wo-v1', size: 'S', color: 'Black', stock: 3 }],
        },
      });
    expect(womenRes.status).toBe(200);

    // Create a Men-scoped merchant
    const merchantRes = await agent
      .post('/api/admin/staff')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        name: 'Men Manager',
        identifier: 'men.mgr@belika.et',
        password: 'men-manager-password',
        assignedBranch: 'Men',
        permissions: { approve_products: true, adjust_stock: true, manage_orders: true },
      });
    expect(merchantRes.status).toBe(201);

    const loginRes = await request(ctx.app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ identifier: 'men.mgr@belika.et', password: 'men-manager-password' });
    expect(loginRes.status).toBe(200);
    const menToken = loginRes.body.token as string;

    // Clear initial temporary PIN gate before verifying branch scoping
    const changePinRes = await request(ctx.app)
      .post('/api/auth/change-pin')
      .set('Authorization', `Bearer ${menToken}`)
      .send({ currentPassword: 'men-manager-password', newPassword: 'men-manager-password-updated' });
    expect(changePinRes.status).toBe(200);

    // Cross-branch upsert MUST respond immediately with HTTP 403
    const crossUpsert = await request(ctx.app)
      .post('/api/admin/products/upsert')
      .set('Authorization', `Bearer ${menToken}`)
      .send({
        product: {
          id: 'women-owned-1',
          department: 'Women',
          category: 'Dresses',
          name: 'Tampered Dress',
          price: 100,
          tint: '#000000',
        },
      });
    expect(crossUpsert.status).toBe(403);
    expect(crossUpsert.body.error).toContain('Cross-branch');

    // Cross-branch PUT /api/admin/products MUST also respond cleanly with HTTP 403
    const crossPut = await request(ctx.app)
      .put('/api/admin/products')
      .set('Authorization', `Bearer ${menToken}`)
      .send({
        products: [
          {
            id: 'women-owned-1',
            department: 'Women',
            category: 'Dresses',
            name: 'Tampered Dress',
            price: 100,
            tint: '#000000',
          },
        ],
      });
    expect(crossPut.status).toBe(403);
    expect(crossPut.body.error).toContain('Cross-branch');

    // Blank id MUST respond with HTTP 400
    const blankUpsert = await agent
      .post('/api/admin/products/upsert')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ product: { id: '   ', name: 'No Id', price: 100 } });
    expect(blankUpsert.status).toBe(400);
  });

  it('5. serializes concurrent Telegram media_group_id webhook deliveries into one draft with merged images, caption metadata, and colorways', async () => {
    const secret = getTelegramWebhookSecret();
    const sharedGroupId = 'album-group-999';

    // Deliver two concurrent channel_post updates for the same media_group_id:
    // message 501 has NO caption (photo 1), message 502 HAS the caption (photo 2)
    const [res1, res2] = await Promise.all([
      request(ctx.app)
        .post('/api/telegram/webhook')
        .set('x-telegram-bot-api-secret-token', secret)
        .send({
          update_id: 888101,
          channel_post: {
            message_id: 501,
            media_group_id: sharedGroupId,
            chat: { id: -1005605023729, title: 'Belika Woman', type: 'channel' },
            date: Math.floor(Date.now() / 1000),
            photo: [{ file_id: 'album-photo-1', file_unique_id: 'ap1', width: 900, height: 900 }],
          },
        }),
      request(ctx.app)
        .post('/api/telegram/webhook')
        .set('x-telegram-bot-api-secret-token', secret)
        .send({
          update_id: 888102,
          channel_post: {
            message_id: 502,
            media_group_id: sharedGroupId,
            chat: { id: -1005605023729, title: 'Belika Woman', type: 'channel' },
            date: Math.floor(Date.now() / 1000),
            caption: 'Emerald Silk Midi Dress\nPrice: 4200 ETB\nSizes: S, M, L',
            photo: [{ file_id: 'album-photo-2', file_unique_id: 'ap2', width: 900, height: 900 }],
          },
        }),
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);

    const catalog = ctx.db.getProducts() ?? [];
    const albumDrafts = catalog.filter(
      (p) => typeof p.id === 'string' && String(p.id).startsWith('tg-women-'),
    );
    expect(albumDrafts.length).toBe(1);
    const draft = albumDrafts[0] as {
      name: string;
      price: number;
      sizes: string;
      images?: string[];
      imageLabels?: string[];
      colorSwatches?: Array<{ name: string; hex: string }>;
      description?: string;
    };

    expect(draft.images?.length).toBe(2);
    expect(draft.name).toBe('Emerald Silk Midi Dress');
    expect(draft.price).toBe(4200);
    expect(draft.sizes).toContain('S');
    expect(draft.description).toContain('Emerald Silk Midi Dress');
    expect(draft.imageLabels?.length).toBe(2);
    expect((draft.colorSwatches ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it('6. enforces clean Gemini AI garment schema (no suggestedPriceEtb), propagates descriptionAm + box2d in outfit-split mode, and uses non-deprecated vision models', async () => {
    const schemaProps = GARMENT_RESPONSE_SCHEMA.properties as Record<string, unknown>;
    expect(schemaProps.suggestedPriceEtb).toBeUndefined();
    expect(schemaProps.descriptionAm).toBeDefined();
    expect(GARMENT_RESPONSE_SCHEMA.required).not.toContain('suggestedPriceEtb');
    expect(GARMENT_RESPONSE_SCHEMA.required).not.toContain('description');

    const { agent } = await claimOwnerAgent();
    const healthRes = await agent.get('/api/health');
    expect(healthRes.status).toBe(200);
    const aiSources = Array.isArray(healthRes.body.aiSources)
      ? (healthRes.body.aiSources as Array<{ id: string }>)
      : [];
    expect(aiSources[0]?.id).toBe('gemini:gemini-4-hydrogen');
    expect(aiSources.some((s) => s.id.includes('gemini-2.0-flash'))).toBe(false);

    const aiRes = await agent
      .post('/api/ai/analyze-garment')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        images: [TINY_PNG_DATA_URL, TINY_PNG_DATA_URL],
        note: 'Ribbed knit cardigan',
        existingCategories: ['Outerwear', 'Dresses'],
      });

    expect(aiRes.status).toBe(200);
    expect(aiRes.body.name).toBe('Ribbed Knit Cardigan');
    expect(aiRes.body.descriptionAm).toBe('ለስላሳ ካርዲጋን በሁለት ቀለሞች።');
    expect(aiRes.body.productGroups[0].descriptionAm).toBe('ለስላሳ ካርዲጋን በሁለት ቀለሞች።');
    expect(aiRes.body.suggestedPriceEtb).toBeUndefined();

    const colorNames = (aiRes.body.colors as Array<{ name: string; hex: string }>).map((c) => c.name);
    expect(colorNames).toContain('Olive');
    expect(colorNames).toContain('Burgundy');

    const groupColorNames = (
      aiRes.body.productGroups[0].colors as Array<{ name: string; hex: string }>
    ).map((c) => c.name);
    expect(groupColorNames).toContain('Olive');
    expect(groupColorNames).toContain('Burgundy');

    const outfitRes = await agent
      .post('/api/ai/analyze-garment')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        images: [TINY_PNG_DATA_URL],
        splitOutfitItems: true,
        existingCategories: ['Outerwear', 'Bottoms'],
      });

    expect(outfitRes.status).toBe(200);
    expect(outfitRes.body.productGroups).toHaveLength(2);
    expect(outfitRes.body.productGroups[0].box2d).toEqual([40, 110, 490, 890]);
    expect(outfitRes.body.productGroups[1].box2d).toEqual([500, 140, 960, 860]);
    expect(outfitRes.body.productGroups[1].descriptionAm).toBe('ከፍተኛ ወገብ ያለው ሊነን ሱሪ።');
  });

  it('7. never falls back to a hardcoded Supabase ref and preserves existing Owner accounts during cold-start recovery', async () => {
    // 7a. With no SUPABASE_URL or R2 Supabase URL set, startup MUST NOT contact supabase.co
    expect(fetchCalls.some((c) => c.url.includes('supabase.co'))).toBe(false);

    // Claim owner in a dedicated DB, then reboot with Supabase backup enabled
    const coldDir = fs.mkdtempSync(path.join(os.tmpdir(), 'belika-coldstart-'));
    const coldDbPath = path.join(coldDir, 'cold.sqlite');
    let firstCtx: AppContext | null = null;
    let secondCtx: AppContext | null = null;
    try {
      firstCtx = await createApp({ dbPath: coldDbPath, attachVite: false });
      const claimRes = await request(firstCtx.app)
        .post('/api/auth/claim-owner')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({
          name: 'Real Existing Owner',
          identifier: 'owner.keep@belika.et',
          password: 'owner-password-123',
          passcode: 'belika-audit-pass-2026',
        });
      expect(claimRes.status).toBe(201);
      const ownerId = claimRes.body.user.id as string;
      firstCtx.db.close();
      firstCtx = null;

      // Now simulate cold-start restore where store-state.json has a stale name for the SAME owner ID and 1 archived order
      process.env.SUPABASE_URL = 'https://coldstart-test.supabase.co';
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb-coldstart-key';
      process.env.SUPABASE_BACKUP_BUCKET = 'belika-media';

      const prevFetch = globalThis.fetch;
      const coldCalls: Array<{ url: string; method: string }> = [];
      globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
        const url = String(input);
        const method = String(init?.method || 'GET').toUpperCase();
        coldCalls.push({ url, method });
        if (url.includes('coldstart-test.supabase.co') && url.includes('store-state.json') && method === 'GET') {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              accounts: [
                {
                  id: ownerId,
                  name: 'Stale Overwrite Attempt',
                  identifier: 'owner.keep@belika.et',
                  role: 'owner',
                  passwordHash: 'tampered',
                },
              ],
              orders: [
                {
                  id: 'ORD-COLD-RESTORED-1',
                  customerName: 'Restored Customer',
                  customerPhone: '0911223344',
                  status: 'pending',
                  total: 1850,
                  items: [],
                  createdAt: new Date().toISOString(),
                },
              ],
            }),
          } as unknown as Response;
        }
        return prevFetch(input as any, init);
      }) as unknown as typeof globalThis.fetch;

      secondCtx = await createApp({ dbPath: coldDbPath, attachVite: false });
      const existingOwner = secondCtx.db.findAccountById(ownerId);
      expect(existingOwner).toBeDefined();
      expect(existingOwner?.name).toBe('Real Existing Owner');

      const restoredOrder = secondCtx.db.getOrderById('ORD-COLD-RESTORED-1');
      expect(restoredOrder).toBeDefined();
      // Cold-start restore uses origUpsertOrder/origUpsertAccount so it must not re-upload store-state.json in a feedback loop
      expect(coldCalls.some((c) => c.method === 'POST' && c.url.includes('store-state.json'))).toBe(false);
    } finally {
      secondCtx?.db.close();
      firstCtx?.db.close();
      fs.rmSync(coldDir, { recursive: true, force: true });
    }
  });

  it('8. auto-derives Supabase Storage S3 SigV4 endpoint from .env.example 5-var config without R2_ENDPOINT or REST secret leakage', async () => {
    process.env.R2_ACCOUNT_ID = 'myprojref123';
    process.env.R2_ACCESS_KEY_ID = 'sb_s3_access_key';
    process.env.R2_SECRET_ACCESS_KEY = 'sb_s3_secret_key';
    process.env.R2_BUCKET = 'belika-media';
    process.env.R2_PUBLIC_URL = 'https://myprojref123.supabase.co/storage/v1/object/public/belika-media';

    fetchCalls = [];
    const sbS3Store = new BelikaMediaStore(path.join(tempDir, 'uploads-sb-s3-auto'));
    expect(sbS3Store.getStorageProvider()).toBe('supabase');
    expect(sbS3Store.isR2Enabled()).toBe(true);

    const res = await sbS3Store.storeDataUrl(TINY_PNG_DATA_URL);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.storage).toBe('supabase');
      expect(res.url.startsWith('https://myprojref123.supabase.co/storage/v1/object/public/belika-media/products/')).toBe(true);
    }

    const s3Put = fetchCalls.find((c) => c.url.includes('myprojref123.storage.supabase.co/storage/v1/s3/belika-media/products/'));
    expect(s3Put).toBeDefined();
    expect(s3Put?.method).toBe('PUT');
    expect(s3Put?.headers.authorization).toContain('AWS4-HMAC-SHA256');
    expect(s3Put?.headers.apikey).toBeUndefined();
    expect(fetchCalls.some((c) => c.url.includes('/storage/v1/object/belika-media/'))).toBe(false);
  });

  it('9. catches remote storage network fetch failures cleanly and returns HTTP 502 JSON without unhandled 500 error', async () => {
    process.env.R2_ACCOUNT_ID = 'failprojref1';
    process.env.R2_ACCESS_KEY_ID = 'sb_s3_access_key';
    process.env.R2_SECRET_ACCESS_KEY = 'sb_s3_secret_key';
    process.env.R2_BUCKET = 'belika-media';
    process.env.R2_PUBLIC_URL = 'https://failprojref1.supabase.co/storage/v1/object/public/belika-media';

    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('failprojref1.storage.supabase.co')) {
        throw new TypeError('fetch failed');
      }
      return prevFetch(input as any, init);
    }) as unknown as typeof globalThis.fetch;

    const { agent } = await claimOwnerAgent();
    const uploadRes = await agent
      .post('/api/admin/media/upload')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({
        images: [{ full: TINY_PNG_DATA_URL, thumbnail: TINY_PNG_DATA_URL }],
      });

    expect(uploadRes.status).toBe(502);
    expect(typeof uploadRes.body.error).toBe('string');
    expect(uploadRes.body.error).toContain('fetch failed');
  });

  it('10. prevents Cloudflare R2 TLS handshake failure when R2_PUBLIC_URL/SUPABASE_URL is bare https://supabase.co and extracts authoritative ref from service_role JWT', async () => {
    const fakeHeader = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const fakePayload = Buffer.from(
      JSON.stringify({ iss: 'supabase', ref: 'realsbprojref1', role: 'service_role' }),
    ).toString('base64url');
    const fakeJwt = `${fakeHeader}.${fakePayload}.fakesig`;

    process.env.R2_ACCOUNT_ID = 'typo-wrong-ref';
    process.env.R2_ACCESS_KEY_ID = 'shortid';
    process.env.R2_SECRET_ACCESS_KEY = 'some-secret-value';
    process.env.R2_BUCKET = 'belika-media';
    process.env.R2_PUBLIC_URL = 'https://supabase.co';
    process.env.SUPABASE_URL = 'https://supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = fakeJwt;

    fetchCalls = [];
    const store = new BelikaMediaStore(path.join(tempDir, 'uploads-bare-supabase'));
    expect(store.getStorageProvider()).toBe('supabase');
    expect(store.isR2Enabled()).toBe(true);
    expect(store.getR2PublicUrl()).toBe('https://realsbprojref1.supabase.co/storage/v1/object/public/belika-media');

    const res = await store.storeDataUrl(TINY_PNG_DATA_URL);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.storage).toBe('supabase');
      expect(res.url).toMatch(
        /^https:\/\/realsbprojref1\.supabase\.co\/storage\/v1\/object\/public\/belika-media\/products\/[a-f0-9]{64}\.png$/,
      );
    }

    expect(fetchCalls.some((c) => c.url.includes('r2.cloudflarestorage.com'))).toBe(false);
    const sbRestUpload = fetchCalls.find((c) =>
      c.url.includes('realsbprojref1.supabase.co/storage/v1/object/belika-media/products/'),
    );
    expect(sbRestUpload).toBeDefined();
    expect(sbRestUpload?.method).toBe('POST');
    expect(sbRestUpload?.headers.authorization).toBe(`Bearer ${fakeJwt}`);

    // Verify payment receipts upload privately into belika-private (never public belika-media)
    fetchCalls = [];
    const receiptRes = await store.storeReceiptDataUrl(TINY_PNG_DATA_URL);
    expect(receiptRes.ok).toBe(true);
    if (receiptRes.ok) {
      expect(receiptRes.storage).toBe('supabase');
      expect(receiptRes.url).toMatch(/^\/uploads\/receipts\/[a-f0-9]{64}\.png$/);
    }
    expect(fetchCalls.some((c) => c.url.includes('/storage/v1/object/belika-private/receipts/'))).toBe(true);
    expect(fetchCalls.some((c) => c.url.includes('/storage/v1/object/belika-media/receipts/'))).toBe(false);

    // Verify unsupported MEDIA_STORAGE_PROVIDER=r2 cannot activate Cloudflare R2
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.R2_PUBLIC_URL;
    process.env.MEDIA_STORAGE_PROVIDER = 'r2';
    process.env.R2_ACCOUNT_ID = 'cf-bad-account';
    expect(store.getStorageProvider()).toBe('disk');
  });

  it('11. enforces Pre-Publish Completeness Gate blocking approval of products missing Price (ETB), Sizes, or Colors', async () => {
    const { token } = await claimOwnerAgent();

    // Seed draft with price=0 and no sizes or colors
    const incompletePid = 'incomplete-item-999';
    const draftRes = await request(ctx.app)
      .post('/api/admin/products/upsert')
      .set('Authorization', `Bearer ${token}`)
      .send({
        product: {
          id: incompletePid,
          department: 'Women',
          category: 'Dresses',
          name: 'Incomplete Draft',
          price: 0,
          status: 'draft',
          approvalStatus: 'pending_approval',
        },
      });
    expect(draftRes.status).toBe(200);

    // Attempting to approve must fail with HTTP 400 listing missing fields
    const approveFail = await request(ctx.app)
      .post(`/api/admin/products/${incompletePid}/approval`)
      .set('Authorization', `Bearer ${token}`)
      .send({ decision: 'approved' });

    expect(approveFail.status).toBe(400);
    expect(approveFail.body.error).toContain('Cannot approve or publish incomplete product');
    expect(approveFail.body.error).toContain('Price (ETB)');

    // Now update with price, sizes, and colors -> approval succeeds
    const fixRes = await request(ctx.app)
      .post('/api/admin/products/upsert')
      .set('Authorization', `Bearer ${token}`)
      .send({
        product: {
          id: incompletePid,
          department: 'Women',
          category: 'Dresses',
          name: 'Complete Draft',
          price: 2400,
          sizes: 'S, M, L',
          colorSwatches: [{ name: 'Crimson', hex: '#DC2626' }],
          variants: [{ id: `${incompletePid}-v1`, size: 'M', color: 'Crimson', stock: 5 }],
          status: 'draft',
          approvalStatus: 'pending_approval',
        },
      });
    expect(fixRes.status).toBe(200);

    const approveOk = await request(ctx.app)
      .post(`/api/admin/products/${incompletePid}/approval`)
      .set('Authorization', `Bearer ${token}`)
      .send({ decision: 'approved' });

    expect(approveOk.status).toBe(200);
    expect(approveOk.body.product.approvalStatus).toBe('approved');
    expect(approveOk.body.product.status).toBe('published');
  });

  it('12. handles cold-start store-state restore with conflicting account identifiers without UNIQUE constraint failed error', async () => {
    const testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'belika-coldstart-account-conflict-'));
    const testDbPath = path.join(testDir, 'conflict.sqlite');
    let testCtx: AppContext | null = null;
    const prevFetch = globalThis.fetch;
    const prevEnvOwnerPwd = process.env.BELIKA_OWNER_PASSWORD;
    const prevEnvOwnerEmail = process.env.BELIKA_OWNER_EMAIL;

    try {
      // Set BELIKA_OWNER_PASSWORD so line 405 bootstraps an owner with a dynamic timestamp ID
      process.env.BELIKA_OWNER_PASSWORD = 'bootstrap-owner-pass-123';
      process.env.BELIKA_OWNER_EMAIL = 'owner@belika.et';
      process.env.SUPABASE_URL = 'https://conflict-test.supabase.co';
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb-conflict-key';
      process.env.SUPABASE_BACKUP_BUCKET = 'belika-media';

      const cloudOwnerId = 'usr-cloud-owner-persisted-999';
      const cloudOrderId = 'ORD-CLOUD-RESTORED-999';

      globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
        const url = String(input);
        const method = String(init?.method || 'GET').toUpperCase();
        if (url.includes('conflict-test.supabase.co') && url.includes('store-state.json') && method === 'GET') {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              accounts: [
                {
                  id: cloudOwnerId,
                  name: 'Cloud Owner',
                  identifier: 'owner@belika.et',
                  role: 'owner',
                  assignedBranch: 'All',
                  active: true,
                  salt: 'salt-cloud',
                  passwordHash: 'hash-cloud',
                  createdAt: '2026-01-01T00:00:00.000Z',
                },
              ],
              orders: [
                {
                  id: cloudOrderId,
                  customerName: 'Abebe Bikila',
                  customerPhone: '0911002233',
                  status: 'confirmed',
                  total: 4500,
                  items: [],
                  createdAt: new Date().toISOString(),
                },
              ],
            }),
          } as unknown as Response;
        }
        return prevFetch(input as any, init);
      }) as unknown as typeof globalThis.fetch;

      // Start the app - this must not throw or fail on UNIQUE constraint failed: accounts.identifier
      testCtx = await createApp({ dbPath: testDbPath, attachVite: false });

      // Verify cloud owner was restored under cloudOwnerId
      const restoredOwner = testCtx.db.findAccountById(cloudOwnerId);
      expect(restoredOwner).toBeDefined();
      expect(restoredOwner?.identifier).toBe('owner@belika.et');
      expect(restoredOwner?.name).toBe('Cloud Owner');

      // Verify orders were restored
      const restoredOrder = testCtx.db.getOrderById(cloudOrderId);
      expect(restoredOrder).toBeDefined();
      expect(restoredOrder?.customerName).toBe('Abebe Bikila');
      expect(restoredOrder?.total).toBe(4500);
    } finally {
      if (prevEnvOwnerPwd !== undefined) process.env.BELIKA_OWNER_PASSWORD = prevEnvOwnerPwd;
      else delete process.env.BELIKA_OWNER_PASSWORD;
      if (prevEnvOwnerEmail !== undefined) process.env.BELIKA_OWNER_EMAIL = prevEnvOwnerEmail;
      else delete process.env.BELIKA_OWNER_EMAIL;
      globalThis.fetch = prevFetch;
      testCtx?.db.close();
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  it('10. aborts stalled gemini-4-hydrogen requests and immediately falls back to gemini-3.5-flash-lite without retrying the timed-out model', async () => {
    const prevFetch = globalThis.fetch;
    const requestedModels: string[] = [];
    let primarySignalAborted = false;

    globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      const modelMatch = url.match(/models\/([^/:?]+)/);
      const modelName = modelMatch ? modelMatch[1] : 'unknown';
      requestedModels.push(modelName);

      if (modelName === 'gemini-4-hydrogen') {
        return await new Promise<Response>((_resolve, reject) => {
          const rejectAbort = () => {
            primarySignalAborted = true;
            const err = new Error('The operation was aborted.');
            err.name = 'AbortError';
            reject(err);
          };
          if (init?.signal?.aborted) {
            rejectAbort();
            return;
          }
          init?.signal?.addEventListener('abort', rejectAbort, { once: true });
        });
      }

      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      name: 'Cotton Trench Coat',
                      nameAm: 'የጥጥ ትሬንች ኮት',
                      brand: '',
                      department: 'Women',
                      category: 'Outerwear',
                      subcategory: 'Coats',
                      colors: [{ name: 'Camel', nameAm: 'ካሜል', hex: '#C19A6B' }],
                      perImageColors: ['Camel'],
                      description: 'Lightweight belted cotton trench coat.',
                      descriptionAm: 'ቀላል የጥጥ ትሬንች ኮት።',
                      productGroups: [
                        {
                          photoNumbers: [1],
                          name: 'Cotton Trench Coat',
                          department: 'Women',
                          category: 'Outerwear',
                          colors: [{ name: 'Camel', nameAm: 'ካሜል', hex: '#C19A6B' }],
                          perImageColors: ['Camel'],
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      } as unknown as Response;
    }) as unknown as typeof globalThis.fetch;

    try {
      const result = await runGeminiVision({
        mode: 'garment',
        images: [{ data: TINY_PNG_DATA_URL.split(',')[1], mimeType: 'image/png' }],
        prompt: 'Analyze coat',
        timeoutMs: 60,
      });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.aiSource.id).toBe('gemini:gemini-3.5-flash-lite');
        expect(result.data.name).toBe('Cotton Trench Coat');
      }
      expect(primarySignalAborted).toBe(true);
      expect(requestedModels).toEqual(['gemini-4-hydrogen', 'gemini-3.5-flash-lite']);
      expect(getDefaultGeminiTimeoutMs('garment', 0)).toBeGreaterThanOrEqual(40_000);
      expect(getDefaultGeminiTimeoutMs('visual-search', 0)).toBeGreaterThanOrEqual(30_000);
      expect(getDefaultGeminiTimeoutMs('telegram', 0)).toBeGreaterThanOrEqual(30_000);
      expect(getDefaultGeminiTimeoutMs('garment', 1)).toBeLessThanOrEqual(25_000);
    } finally {
      clearGeminiModelCooldowns();
      globalThis.fetch = prevFetch;
    }
  });

  it('13. fails over immediately on 503 UNAVAILABLE high demand, cools down overloaded model, and formats friendly 503 message when all models fail', async () => {
    const prevFetch = globalThis.fetch;
    const requestedModels: string[] = [];
    let failAll = false;

    globalThis.fetch = (async (input: unknown) => {
      const url = String(input);
      const modelMatch = url.match(/models\/([^/:?]+)/);
      const modelName = modelMatch ? modelMatch[1] : 'unknown';
      requestedModels.push(modelName);

      if (modelName === 'gemini-4-hydrogen' || failAll) {
        return {
          ok: false,
          status: 503,
          headers: new Headers({ 'content-type': 'application/json' }),
          text: async () =>
            JSON.stringify({
              error: {
                code: 503,
                message:
                  'This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.',
                status: 'UNAVAILABLE',
              },
            }),
          json: async () => ({
            error: {
              code: 503,
              message:
                'This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.',
              status: 'UNAVAILABLE',
            },
          }),
        } as unknown as Response;
      }

      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      name: 'Pleated Midi Skirt',
                      department: 'Women',
                      category: 'Skirts',
                      colors: [{ name: 'Navy', hex: '#1E3A8A' }],
                      perImageColors: ['Navy'],
                      productGroups: [
                        {
                          photoNumbers: [1],
                          name: 'Pleated Midi Skirt',
                          department: 'Women',
                          category: 'Skirts',
                          colors: [{ name: 'Navy', hex: '#1E3A8A' }],
                          perImageColors: ['Navy'],
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      } as unknown as Response;
    }) as unknown as typeof globalThis.fetch;

    try {
      clearGeminiModelCooldowns();
      const firstResult = await runGeminiVision({
        mode: 'garment',
        images: [{ data: TINY_PNG_DATA_URL.split(',')[1], mimeType: 'image/png' }],
        prompt: 'Analyze skirt',
      });
      expect(firstResult.ok).toBe(true);
      if (firstResult.ok) {
        expect(firstResult.aiSource.id).toBe('gemini:gemini-3.5-flash-lite');
      }
      // Should NOT retry overloaded gemini-4-hydrogen when healthy fallback exists
      expect(requestedModels).toEqual(['gemini-4-hydrogen', 'gemini-3.5-flash-lite']);

      // Cooldown state should mark gemini-4-hydrogen as cooling down and route next request straight to gemini-3.5-flash-lite
      const sourcesDuringCooldown = getConfiguredAiSources();
      expect(sourcesDuringCooldown.find((s) => s.id === 'gemini:gemini-4-hydrogen')?.coolingDown).toBe(true);

      requestedModels.length = 0;
      const secondResult = await runGeminiVision({
        mode: 'garment',
        images: [{ data: TINY_PNG_DATA_URL.split(',')[1], mimeType: 'image/png' }],
        prompt: 'Analyze skirt again',
      });
      expect(secondResult.ok).toBe(true);
      expect(requestedModels).toEqual(['gemini-3.5-flash-lite']);

      // If ALL models return 503 UNAVAILABLE, return clean HTTP 503 with friendly message (no raw JSON)
      failAll = true;
      const allDown = await runGeminiVision({
        mode: 'garment',
        images: [{ data: TINY_PNG_DATA_URL.split(',')[1], mimeType: 'image/png' }],
        prompt: 'Analyze skirt when all down',
      });
      expect(allDown.ok).toBe(false);
      if (!allDown.ok) {
        expect(allDown.status).toBe(503);
        expect(allDown.error).toContain('high demand');
        expect(allDown.error.trim().startsWith('{')).toBe(false);
      }
    } finally {
      clearGeminiModelCooldowns();
      globalThis.fetch = prevFetch;
    }
  });
});


