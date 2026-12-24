import {
  getConfiguredAiSources,
  runGeminiMarketplaceComparison,
  runGeminiVision,
} from "../../serverAiRouter.ts";
import {
  colorSwatchHex,
  isCompositeImageLabel,
  isGooglePlusCodeAddress,
  isProductPubliclyApproved,
  normalizeBranchDepartment,
  type AiCreatedCategory,
  type StoreCategory,
} from "../../shared/belikaDomain.ts";
import type { ServerRouteContext } from "./routeContext.ts";

export function registerMapsAndAiRoutes(ctx: ServerRouteContext): void {
  const {
    app,
    db,
    checkRateLimit,
    getClientIp,
    requireAnyStaffPermission,
    getAuthAccount,
    normalizeApprovalStatus,
    getCatalogForServer,
    getUsableMapsApiKey,
    parseImagePayload,
    normalizeColors,
  } = ctx;

  app.get('/api/maps/reverse-geocode', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`maps:reverse:${ip}`, 45, 5 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many location requests. Please wait a moment.' });
      return;
    }

    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const lang = req.query.language === 'am' ? 'am' : 'en';

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Invalid latitude or longitude coordinates.' });
      return;
    }

    const mapsKey = getUsableMapsApiKey();
    if (!mapsKey) {
      res.status(503).json({ error: 'Google Maps API key is not configured on the server.' });
      return;
    }

    try {
      const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
      url.searchParams.set('latlng', `${lat},${lng}`);
      url.searchParams.set('language', lang);
      url.searchParams.set('key', mapsKey);

      const response = await fetch(url.toString(), { signal: AbortSignal.timeout(8_000) });
      const data = (await response.json()) as {
        status?: string;
        error_message?: string;
        results?: Array<{
          formatted_address?: string;
          place_id?: string;
          address_components?: Array<{
            long_name: string;
            types: string[];
          }>;
        }>;
      };

      if (response.status === 429 || data.status === 'OVER_QUERY_LIMIT' || data.status === 'OVER_DAILY_LIMIT') {
        res.status(429).json({
          error: 'Google Maps Geocoding quota exceeded. Please try again shortly.',
          quotaExceeded: true,
        });
        return;
      }

      if (!response.ok || (data.status && data.status !== 'OK' && data.status !== 'ZERO_RESULTS')) {
        if (data.status === 'REQUEST_DENIED' || response.status === 403) {
          try {
            const nearbyRes = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Goog-Api-Key': mapsKey,
                'X-Goog-FieldMask':
                  'places.id,places.displayName,places.formattedAddress,places.shortFormattedAddress,places.addressComponents',
                'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
              },
              body: JSON.stringify({
                languageCode: lang,
                regionCode: 'et',
                maxResultCount: 1,
                locationRestriction: {
                  circle: {
                    center: { latitude: lat, longitude: lng },
                    radius: 350.0,
                  },
                },
              }),
              signal: AbortSignal.timeout(8_000),
            });
            const nearbyData = (await nearbyRes.json().catch(() => ({}))) as {
              places?: Array<{
                id?: string;
                displayName?: { text?: string };
                formattedAddress?: string;
                shortFormattedAddress?: string;
                addressComponents?: Array<{ longText?: string; shortText?: string; types?: string[] }>;
              }>;
              error?: { status?: string };
            };
            if (nearbyRes.status === 429 || nearbyData.error?.status === 'RESOURCE_EXHAUSTED') {
              res.status(429).json({
                error: 'Google Maps Places quota exceeded. Please try again shortly.',
                quotaExceeded: true,
              });
              return;
            }
            const place = nearbyData.places?.[0];
            if (nearbyRes.ok && place) {
              const comps = place.addressComponents ?? [];
              const findComp = (types: string[]) => {
                const hit = comps.find((comp) => types.some((t) => comp.types?.includes(t)));
                return hit?.longText ?? hit?.shortText ?? '';
              };
              res.json({
                formattedAddress:
                  place.formattedAddress ||
                  place.shortFormattedAddress ||
                  place.displayName?.text ||
                  `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
                neighborhood:
                  findComp(['neighborhood', 'sublocality_level_2', 'route']) ||
                  place.displayName?.text ||
                  '',
                subcity: findComp(['sublocality_level_1', 'administrative_area_level_2', 'locality']),
                placeId: place.id ?? '',
              });
              return;
            }
          } catch {
            // Fall through to 502 error if Places Nearby fallback also fails
          }
        }
        res.status(502).json({
          error: `Geocoding failed with status: ${data.status ?? response.status}`,
        });
        return;
      }

      const first = data.results?.[0];
      if (!first) {
        res.json({
          formattedAddress: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          neighborhood: '',
          subcity: '',
          placeId: '',
        });
        return;
      }

      const components = first.address_components ?? [];
      const findComponent = (types: string[]) =>
        components.find((comp) => types.some((t) => comp.types.includes(t)))?.long_name ?? '';
      const neighborhood = findComponent(['neighborhood', 'sublocality_level_2', 'sublocality_level_1', 'route']);
      const subcity = findComponent(['sublocality_level_1', 'administrative_area_level_2', 'locality']);
      const readableAlt = data.results?.find(
        (r) => r.formatted_address && !isGooglePlusCodeAddress(r.formatted_address),
      )?.formatted_address;
      const areaFallback = [neighborhood, subcity, 'Addis Ababa'].filter(Boolean).join(', ');
      const rawFormatted = first.formatted_address ?? '';
      const resolvedFormatted =
        readableAlt ||
        (!isGooglePlusCodeAddress(rawFormatted) ? rawFormatted : areaFallback || rawFormatted) ||
        `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

      res.json({
        formattedAddress: resolvedFormatted,
        neighborhood,
        subcity,
        placeId: first.place_id ?? '',
      });
    } catch {
      res.status(502).json({
        error: 'Failed to reverse-geocode location. Please try again.',
      });
    }
  });

  app.get('/api/maps/places-autocomplete', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`maps:auto:${ip}`, 60, 5 * 60 * 1000)) {
      res.status(429).json({ predictions: [], quotaExceeded: true, error: 'Too many address lookup requests.' });
      return;
    }

    const input = String(req.query.input ?? '').trim().slice(0, 160);
    if (!input || input.length < 2) {
      res.json({ predictions: [] });
      return;
    }
    const mapsKey = getUsableMapsApiKey();
    if (!mapsKey) {
      res.json({ predictions: [] });
      return;
    }

    const lang = req.query.language === 'am' ? 'am' : 'en';
    const rawSessionToken = String(req.query.sessionToken ?? '').trim();
    const sessionToken =
      /^[A-Za-z0-9_-]{8,128}$/.test(rawSessionToken) ? rawSessionToken : undefined;

    try {
      // Places API (New) Autocomplete: https://places.googleapis.com/v1/places:autocomplete
      const response = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': mapsKey,
          'X-Goog-FieldMask':
            'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat',
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
        body: JSON.stringify({
          input,
          languageCode: lang,
          regionCode: 'et',
          includedRegionCodes: ['et'],
          locationBias: {
            circle: {
              center: { latitude: 9.0205, longitude: 38.8022 },
              radius: 30000.0,
            },
          },
          ...(sessionToken ? { sessionToken } : {}),
        }),
        signal: AbortSignal.timeout(8_000),
      });

      const data = (await response.json().catch(() => ({}))) as {
        suggestions?: Array<{
          placePrediction?: {
            placeId?: string;
            text?: { text?: string };
            structuredFormat?: {
              mainText?: { text?: string };
              secondaryText?: { text?: string };
            };
          };
        }>;
        error?: { code?: number; status?: string; message?: string };
      };

      if (response.status === 429 || data.error?.status === 'RESOURCE_EXHAUSTED') {
        res.status(429).json({
          predictions: [],
          quotaExceeded: true,
          error: 'Google Maps Places quota exceeded. Please wait or enter your street address manually.',
        });
        return;
      }

      if (!response.ok) {
        const upstreamStatus =
          response.status === 400 || response.status === 403 ? response.status : 502;
        res.status(upstreamStatus).json({
          predictions: [],
          error: data.error?.status || 'LOOKUP_UNAVAILABLE',
        });
        return;
      }

      const predictions = Array.isArray(data.suggestions)
        ? data.suggestions
            .filter((s) => Boolean(s?.placePrediction?.text?.text || s?.placePrediction?.placeId))
            .map((s) => {
              const pred = s.placePrediction!;
              const fullText = pred.text?.text ?? '';
              const mainText = pred.structuredFormat?.mainText?.text ?? fullText;
              const secondaryText = pred.structuredFormat?.secondaryText?.text ?? '';
              return {
                description: fullText,
                place_id: pred.placeId ?? '',
                structured_formatting: {
                  main_text: mainText,
                  secondary_text: secondaryText,
                },
              };
            })
        : [];

      res.json({ predictions, status: 'OK' });
    } catch {
      res.status(502).json({ predictions: [], error: 'LOOKUP_UNAVAILABLE' });
    }
  });

  app.get('/api/maps/place-details', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`maps:details:${ip}`, 45, 5 * 60 * 1000)) {
      res.status(429).json({ quotaExceeded: true, error: 'Too many place detail requests. Please wait a moment.' });
      return;
    }

    const placeId = String(req.query.place_id ?? '').trim();
    if (!placeId || placeId.length > 256 || !/^[A-Za-z0-9_-]+$/.test(placeId)) {
      res.status(400).json({ error: 'Valid place_id is required.' });
      return;
    }
    const mapsKey = getUsableMapsApiKey();
    if (!mapsKey) {
      res.status(503).json({ error: 'Maps API key not configured.' });
      return;
    }

    const lang = req.query.language === 'am' ? 'am' : 'en';
    const rawSessionToken = String(req.query.sessionToken ?? '').trim();
    const sessionToken =
      /^[A-Za-z0-9_-]{8,128}$/.test(rawSessionToken) ? rawSessionToken : undefined;

    try {
      // Places API (New) Place Details: https://places.googleapis.com/v1/places/{placeId}
      const url = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`);
      url.searchParams.set('languageCode', lang);
      url.searchParams.set('regionCode', 'et');
      if (sessionToken) {
        url.searchParams.set('sessionToken', sessionToken);
      }

      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': mapsKey,
          'X-Goog-FieldMask': 'id,displayName,formattedAddress,location,addressComponents',
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
        signal: AbortSignal.timeout(8_000),
      });

      const data = (await response.json().catch(() => ({}))) as {
        id?: string;
        displayName?: { text?: string };
        formattedAddress?: string;
        location?: { latitude?: number; longitude?: number };
        addressComponents?: Array<{ longText?: string; shortText?: string; types?: string[] }>;
        error?: { code?: number; status?: string; message?: string };
      };

      if (response.status === 429 || data.error?.status === 'RESOURCE_EXHAUSTED') {
        res.status(429).json({
          error: 'Google Maps Places quota exceeded. Please wait a moment.',
          quotaExceeded: true,
        });
        return;
      }

      if (!response.ok) {
        const upstreamStatus =
          response.status === 400 || response.status === 403 ? response.status : 502;
        res.status(upstreamStatus).json({ error: 'Failed to fetch place details.' });
        return;
      }

      res.json({
        result: {
          formatted_address: data.formattedAddress ?? '',
          geometry: data.location
            ? {
                location: {
                  lat: Number(data.location.latitude),
                  lng: Number(data.location.longitude),
                },
              }
            : undefined,
          name: data.displayName?.text ?? '',
          address_components: Array.isArray(data.addressComponents)
            ? data.addressComponents.map((comp) => ({
                long_name: comp.longText ?? comp.shortText ?? '',
                short_name: comp.shortText ?? comp.longText ?? '',
                types: Array.isArray(comp.types) ? comp.types : [],
              }))
            : [],
        },
        status: 'OK',
      });
    } catch {
      res.status(502).json({ error: 'Failed to fetch place details.' });
    }
  });

  app.post('/api/ai/analyze-garment', async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== 'merchant' && acc.role !== 'owner')) {
      res.status(403).json({ error: 'Merchant or Owner access required for catalog AI analysis.' });
      return;
    }
    if (!requireAnyStaffPermission(acc, ['approve_products', 'adjust_stock'])) {
      res.status(403).json({ error: 'Product or stock permission required for catalog AI analysis.' });
      return;
    }
    const ip = getClientIp(req);
    if (
      !checkRateLimit(`ai-garment-ip:${ip}`, 600, 15 * 60 * 1000) ||
      !checkRateLimit(`ai-garment:${ip}:${acc.id}`, 400, 15 * 60 * 1000)
    ) {
      res.setHeader('Retry-After', '900');
      res.status(429).json({ error: 'Too many AI catalog analysis requests. Please wait a minute and retry.' });
      return;
    }
    const rawImages: unknown[] = Array.isArray(req.body?.images) && req.body.images.length > 0
      ? req.body.images.slice(0, 8)
      : req.body?.imageBase64
        ? [req.body.imageBase64]
        : [];

    const parsedImages: Array<{ data: string; mimeType: string }> = [];
    for (const raw of rawImages) {
      const parsed = parseImagePayload(raw, req.body?.mimeType);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error });
        return;
      }
      parsedImages.push({ data: parsed.data, mimeType: parsed.mimeType });
    }

    if (parsedImages.length === 0) {
      res.status(400).json({ error: 'At least one garment image is required.' });
      return;
    }

    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
    const splitOutfitItems = req.body?.splitOutfitItems === true;
    const singleProductMode = req.body?.singleProductMode === true;
    const existingCategories = Array.isArray(req.body?.existingCategories)
      ? req.body.existingCategories.filter((c: unknown): c is string => typeof c === 'string').slice(0, 30)
      : [];
    const byDeptRaw = req.body?.existingCategoriesByDept && typeof req.body.existingCategoriesByDept === 'object'
      ? (req.body.existingCategoriesByDept as Record<string, unknown>)
      : null;
    const deptCategoryLines: string[] = [];
    if (byDeptRaw) {
      for (const deptName of ['Women', 'Men', 'Kids']) {
        const list = Array.isArray(byDeptRaw[deptName])
          ? (byDeptRaw[deptName] as unknown[]).filter((c): c is string => typeof c === 'string').slice(0, 15)
          : [];
        if (list.length > 0) deptCategoryLines.push(`${deptName}: ${list.join(', ')}`);
      }
    }
    const categoryHint = deptCategoryLines.length > 0
      ? `Store categories by department -> ${deptCategoryLines.join(' | ')}. Match an exact existing category when it truly fits; otherwise propose a clean, reusable boutique category name ("category" + Amharic "categoryAm") and specific subcategory ("subcategory" + Amharic "subcategoryAm") so the store can save it automatically. Never use vague labels like "Other", "Misc", or "General".`
      : existingCategories.length
        ? `Existing store categories: ${existingCategories.join(', ')}. Match an existing one when it truly fits; otherwise propose a clean, reusable boutique category ("category" + "categoryAm") and specific subcategory ("subcategory" + "subcategoryAm").`
        : 'Use clean, reusable boutique categories (with Amharic "categoryAm") and specific subcategories (with "subcategoryAm") such as Dresses & Kemis, Tops & Polos, Jackets & Outerwear, Trousers & Denim, Activewear, Footwear, or Bags & Accessories.';

    const prompt = `You are a senior fashion merchandiser and textile analyst for Belika Shop, a modern Ethiopian boutique in Addis Ababa.
You are inspecting ${parsedImages.length} labeled photos ("Photo 1" through "Photo ${parsedImages.length}"). You MUST inspect EVERY single photo from 1 to ${parsedImages.length} — do not skip any photo.
${categoryHint}
${note ? `Merchant note: ${note}` : ''}
${singleProductMode
  ? `1. SINGLE-PRODUCT MULTI-ANGLE MODE: All ${parsedImages.length} photos belong to ONE single product listing.
2. Fill "productGroups" with ONE single entry containing all photoNumbers [1..${parsedImages.length}]:
   - Write ONE unified product title and ONE combined description covering all visible details across the photos (do NOT split secondary stripes, soles, laces, or group cover shots into separate listings or duplicate color swatches).
   - If a single photo shows multiple colorways of the same sneaker/garment together on display pedestals/racks, list each distinct colorway separately in "colors".`
  : splitOutfitItems
  ? `1. OUTFIT ITEM SPLITTING MODE: A single photo may show a full outfit or mannequin wearing multiple distinct items (jacket + top + trousers + shoes + bag). Detect EACH distinct wearable item separately.
2. Fill "productGroups":
   - Create a SEPARATE entry in "productGroups" for each distinct wearable item (even from the same photo number, e.g. photoNumbers: [1]).
   - Set "box2d" to its tight normalized bounding box [ymin, xmin, ymax, xmax] on a 0..1000 scale within that photo.
   - Every photo number from 1 to ${parsedImages.length} must be referenced by at least one entry.`
  : `1. PRODUCT GROUPING MODE: Group photos of the EXACT SAME product model/silhouette in DIFFERENT colors together into ONE single entry in "productGroups"!
   - Especially when one photo is an all-in-one group/banner photo showing multiple colorways of the same shoe or garment side by side, ALL those individual color photos + the group banner photo belong to ONE SINGLE PRODUCT — do NOT split colorways into separate products!
   - Separate into multiple entries in "productGroups" ONLY when the physical item type, model, or silhouette is genuinely different (e.g., a sneaker vs a boot, a jacket vs trousers, a dress vs a bag).
   - Every photo number from 1 to ${parsedImages.length} must appear in EXACTLY ONE group.`}
3. Study the silhouette, fit, cut, neckline, sleeves, closure, pockets, seams, zippers, collars, hardware, texture, and styling carefully so you NEVER confuse women's activewear/jumpsuits/dresses with men's suits or footwear.
4. SMART BRAND & PRODUCT DETAILS:
   - Read printed labels, tags, sole/heel marks, and embroidered logos LITERALLY letter-by-letter. NEVER auto-correct a misspelled, altered, or replica tag (e.g., "adibas", "abibas", "nkie", "puna", or garbled AI-style tongue text) into an authentic brand like "Adidas" or "Nike". If the spelling looks off, garbled, or unauthentic, return an empty string "" for "brand". Never assume the product is Belika-branded.
   - Fill rich, accurate "name", "nameAm", "pattern", "styleTags" (up to 6 concise tags), and clearly visible texture/fabric look hints when obvious (e.g. "Ribbed Knit", "Denim", "Mesh", "Faux Leather"). Never invent exact fiber percentages, available sizes, one-size status, or ETB price from a photo.
5. SMART CATEGORIES & SUBCATEGORIES:
   - Pick the most accurate "department" ("Women", "Men", or "Kids"), "category", "categoryAm", "subcategory", and "subcategoryAm".
   - If the product belongs in a category or subcategory not yet in the store list, propose a clean, specific, reusable one (2–3 words max, Title Case in English, natural Amharic in "categoryAm"/"subcategoryAm").
6. MANDATORY BILINGUAL DESCRIPTIONS: You MUST provide BOTH "description" (clear, detailed boutique English describing cut, silhouette, neckline/sleeves, visible fabric appearance, closure, and styling) AND "descriptionAm" (fluent, natural Amharic matching the English details). Never leave "descriptionAm" empty.
7. COLOR DETECTION RULE: Inspect ONLY the product itself (ignore wall, floor, hanger, or mannequin stand) in EVERY photo 1..${parsedImages.length}. Identify ONLY the single dominant colorway per individual photo (for example "Blue", "Brown", or "Green / Navy") — NEVER split secondary accents like a white sole, white upper panel, laces, zipper, stripe, or logo into separate entries in "colors"! If there are 3 individual color photos (plus 1 banner), "colors" MUST contain EXACTLY 3 entries (1 per distinct colorway photo):
   - Top-level "perImageColors" MUST have length ${parsedImages.length} in exact order [Photo 1 color, Photo 2 color, ..., Photo ${parsedImages.length} color].
   - Each group's "perImageColors" MUST match its "photoNumbers" in order, and "colors" MUST match ONLY those distinct colorways with accurate CSS hex codes (#RRGGBB), English names, and Amharic names when known.
8. ALL-IN-ONE BANNER & BEST PRODUCT CARD SELECTION:
   - If any photo shows ALL / multiple colorways of the same product together (e.g. multiple colors hanging on a rack, lined up side-by-side, flat-lay assortment, or collage cover), set "allInOnePhotoNumber" to that photo's 1-based number (otherwise 0).
   - That all-in-one photo is a BANNER / COVER thumbnail ONLY — DO NOT count it as a color swatch, and keep it attached to the main product group! Leave its "perImageColors" entry as "" (empty string), and NEVER put a combined label like "Off-White / Grey / Navy" inside "colors" (still list each individual colorway once inside "colors").
   - Set "bestCardPhotoNumber" to the 1-based photo number of the SINGLE clearest, best-lit, uncropped individual-color photo (avoiding the wide all-in-one group photo when single-color photos exist) to display on storefront product cards.`;

    const result = await runGeminiVision({
      mode: 'garment',
      images: parsedImages,
      prompt,
    });

    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
      });
      return;
    }

    const data = { ...result.data } as Record<string, unknown>;
    const topColors = normalizeColors(data.colors);
    const rawTopPerImage = Array.isArray(data.perImageColors)
      ? data.perImageColors.map((c) => String(c ?? '').trim())
      : [];

    const totalPhotos = parsedImages.length;
    const rawGroups = Array.isArray(data.productGroups) ? data.productGroups : [];
    const seenPhotoIdx = new Set<number>();

    const normalizeBox2d = (raw: unknown): [number, number, number, number] | undefined => {
      if (!Array.isArray(raw) || raw.length !== 4) return undefined;
      const nums = raw.map((v) => Math.round(Number(v)));
      if (nums.some((n) => !Number.isFinite(n))) return undefined;
      const ymin = Math.max(0, Math.min(1000, nums[0]));
      const xmin = Math.max(0, Math.min(1000, nums[1]));
      const ymax = Math.max(0, Math.min(1000, nums[2]));
      const xmax = Math.max(0, Math.min(1000, nums[3]));
      if (ymax <= ymin + 20 || xmax <= xmin + 20) return undefined;
      return [ymin, xmin, ymax, xmax];
    };

    const normalizedGroups: Array<Record<string, unknown>> = [];
    for (const rawGroup of rawGroups) {
      if (!rawGroup || typeof rawGroup !== 'object') continue;
      const g = rawGroup as Record<string, unknown>;
      const rawNums = Array.isArray(g.photoNumbers) ? g.photoNumbers : [];
      const photoIndices: number[] = [];
      for (const n of rawNums) {
        const idx = Number(n) - 1;
        if (Number.isInteger(idx) && idx >= 0 && idx < totalPhotos && (splitOutfitItems || !seenPhotoIdx.has(idx))) {
          seenPhotoIdx.add(idx);
          photoIndices.push(idx);
        }
      }
      if (photoIndices.length === 0) continue;

      const groupColors = normalizeColors(g.colors).filter((c) => !isCompositeImageLabel(c.name));
      const rawGroupPerImg = Array.isArray(g.perImageColors)
        ? g.perImageColors.map((c) => String(c ?? '').trim())
        : [];
      const rawGroupAllInOneNum = Number(g.allInOnePhotoNumber ?? data.allInOnePhotoNumber ?? 0);
      const groupAllInOnePos =
        Number.isInteger(rawGroupAllInOneNum) && rawGroupAllInOneNum >= 1
          ? photoIndices.indexOf(rawGroupAllInOneNum - 1)
          : -1;
      const groupPerImageColors = photoIndices.map((photoIdx, pos) => {
        if (pos === groupAllInOnePos) return '';
        const candidate = rawGroupPerImg[pos] || rawTopPerImage[photoIdx] || '';
        return isCompositeImageLabel(candidate) ? '' : candidate;
      });
      const fallbackDetectedAllInOnePos =
        groupAllInOnePos >= 0
          ? groupAllInOnePos
          : photoIndices.findIndex(
              (photoIdx, pos) =>
                isCompositeImageLabel(rawGroupPerImg[pos] || rawTopPerImage[photoIdx] || ''),
            );
      const allInOnePhotoIndex =
        fallbackDetectedAllInOnePos >= 0 ? fallbackDetectedAllInOnePos : undefined;

      const rawGroupBestCardNum = Number(g.bestCardPhotoNumber ?? data.bestCardPhotoNumber ?? 0);
      const groupBestCardPos =
        Number.isInteger(rawGroupBestCardNum) && rawGroupBestCardNum >= 1
          ? photoIndices.indexOf(rawGroupBestCardNum - 1)
          : -1;
      let bestCardPhotoIndex: number | undefined;
      if (groupBestCardPos >= 0 && groupBestCardPos !== allInOnePhotoIndex) {
        bestCardPhotoIndex = groupBestCardPos;
      } else if (allInOnePhotoIndex !== undefined && photoIndices.length > 1) {
        const firstSingle = photoIndices.findIndex((_, pos) => pos !== allInOnePhotoIndex);
        bestCardPhotoIndex = firstSingle >= 0 ? firstSingle : undefined;
      }

      const distinctGroupLabels = Array.from(
        new Set(
          groupPerImageColors
            .map((c) => c.trim())
            .filter((c) => Boolean(c) && !isCompositeImageLabel(c))
            .map((c) => c.toLowerCase()),
        ),
      );
      const buildSwatchForLabel = (labelLower: string) => {
        const display =
          groupPerImageColors.find((c) => c.trim().toLowerCase() === labelLower)?.trim() || labelLower;
        const fromGroup = groupColors.find((c) => c.name.trim().toLowerCase() === labelLower);
        if (fromGroup) return fromGroup;
        const fromTop = topColors.find((c) => c.name.trim().toLowerCase() === labelLower);
        if (fromTop) return fromTop;
        return {
          name: display,
          nameAm: display,
          hex: colorSwatchHex(display),
        };
      };
      // When 2+ distinct individual-color photos exist in a group, strictly derive swatches
      // from those photo labels so secondary accents (e.g. White sole, Navy stripe) cannot leak in.
      const mergedGroupColors =
        distinctGroupLabels.length >= 2
          ? distinctGroupLabels.map(buildSwatchForLabel)
          : (() => {
              const list = [...groupColors];
              groupPerImageColors.forEach((colorName) => {
                if (
                  colorName &&
                  !isCompositeImageLabel(colorName) &&
                  !list.some((c) => c.name.toLowerCase() === colorName.toLowerCase())
                ) {
                  list.push(buildSwatchForLabel(colorName.toLowerCase()));
                }
              });
              return list;
            })();

      const dept = normalizeBranchDepartment(g.department ?? data.department);
      const box2d = splitOutfitItems ? normalizeBox2d(g.box2d) : undefined;

      normalizedGroups.push({
        photoIndices,
        ...(box2d ? { box2d } : {}),
        name: String(g.name ?? data.name ?? '').trim(),
        nameAm: String(g.nameAm ?? data.nameAm ?? '').trim(),
        brand: String(g.brand ?? data.brand ?? '').trim(),
        department: dept,
        category: String(g.category ?? data.category ?? '').trim(),
        categoryAm: String(g.categoryAm ?? data.categoryAm ?? '').trim(),
        subcategory: String(g.subcategory ?? data.subcategory ?? '').trim(),
        subcategoryAm: String(g.subcategoryAm ?? data.subcategoryAm ?? '').trim(),
        colors: mergedGroupColors,
        perImageColors: groupPerImageColors,
        ...(allInOnePhotoIndex !== undefined ? { allInOnePhotoIndex } : {}),
        ...(bestCardPhotoIndex !== undefined ? { bestCardPhotoIndex } : {}),
        pattern: String(g.pattern ?? data.pattern ?? '').trim(),
        fabric: String(g.fabric ?? data.fabric ?? '').trim(),
        recommendedSizes: Array.isArray(g.recommendedSizes)
          ? g.recommendedSizes.map((s) => String(s ?? '').trim()).filter(Boolean)
          : Array.isArray(data.recommendedSizes)
            ? data.recommendedSizes.map((s) => String(s ?? '').trim()).filter(Boolean)
            : [],
        sizeGuidance: String(g.sizeGuidance ?? data.sizeGuidance ?? '').trim(),
        sizeGuidanceAm: String(g.sizeGuidanceAm ?? data.sizeGuidanceAm ?? '').trim(),
        styleTags: Array.isArray(g.styleTags)
          ? g.styleTags.map((s) => String(s ?? '').trim()).filter(Boolean)
          : [],
        customizable: Boolean(g.customizable ?? data.customizable),
        description: String(g.description ?? data.description ?? '').trim(),
        descriptionAm: String(g.descriptionAm ?? data.descriptionAm ?? '').trim(),
      });
    }

    // Guarantee every uploaded photo 0..totalPhotos-1 is included in normalizedGroups
    const missingIndices: number[] = [];
    for (let idx = 0; idx < totalPhotos; idx += 1) {
      if (!seenPhotoIdx.has(idx)) {
        missingIndices.push(idx);
      }
    }
    if (missingIndices.length > 0) {
      if (normalizedGroups.length === 0) {
        normalizedGroups.push({
          photoIndices: missingIndices,
          name: String(data.name ?? '').trim(),
          nameAm: String(data.nameAm ?? '').trim(),
          brand: String(data.brand ?? '').trim(),
          department: normalizeBranchDepartment(data.department),
          category: String(data.category ?? '').trim(),
          categoryAm: String(data.categoryAm ?? '').trim(),
          subcategory: String(data.subcategory ?? '').trim(),
          subcategoryAm: String(data.subcategoryAm ?? '').trim(),
          colors: topColors,
          perImageColors: missingIndices.map(
            (idx) => rawTopPerImage[idx] || '',
          ),
          pattern: String(data.pattern ?? '').trim(),
          fabric: String(data.fabric ?? '').trim(),
          recommendedSizes: Array.isArray(data.recommendedSizes)
            ? data.recommendedSizes.map((s) => String(s ?? '').trim()).filter(Boolean)
            : [],
          sizeGuidance: String(data.sizeGuidance ?? '').trim(),
          sizeGuidanceAm: String(data.sizeGuidanceAm ?? '').trim(),
          styleTags: Array.isArray(data.styleTags)
            ? data.styleTags.map((s) => String(s ?? '').trim()).filter(Boolean)
            : [],
          customizable: Boolean(data.customizable),
          description: String(data.description ?? '').trim(),
          descriptionAm: String(data.descriptionAm ?? '').trim(),
        });
      } else {
        missingIndices.forEach((idx) => {
          const colorName = rawTopPerImage[idx] || '';
          const matchedTop = topColors.find(
            (c) => c.name.toLowerCase() === colorName.toLowerCase(),
          );
          normalizedGroups.push({
            photoIndices: [idx],
            name: String(data.name ?? `AI draft photo ${idx + 1} — needs review`).trim(),
            nameAm: String(data.nameAm ?? '').trim(),
            brand: String(data.brand ?? '').trim(),
            department: normalizeBranchDepartment(data.department),
            category: String(data.category ?? '').trim(),
            categoryAm: String(data.categoryAm ?? '').trim(),
            subcategory: String(data.subcategory ?? '').trim(),
            subcategoryAm: String(data.subcategoryAm ?? '').trim(),
            colors: matchedTop
              ? [matchedTop]
              : colorName
                ? [{ name: colorName, nameAm: colorName, hex: colorSwatchHex(colorName) }]
                : [],
            perImageColors: [colorName],
            pattern: String(data.pattern ?? '').trim(),
            fabric: String(data.fabric ?? '').trim(),
            recommendedSizes: Array.isArray(data.recommendedSizes)
              ? data.recommendedSizes.map((s) => String(s ?? '').trim()).filter(Boolean)
              : [],
            sizeGuidance: String(data.sizeGuidance ?? '').trim(),
            sizeGuidanceAm: String(data.sizeGuidanceAm ?? '').trim(),
            styleTags: Array.isArray(data.styleTags)
              ? data.styleTags.map((s) => String(s ?? '').trim()).filter(Boolean)
              : [],
            customizable: Boolean(data.customizable),
            description: String(data.description ?? '').trim(),
            descriptionAm: String(data.descriptionAm ?? '').trim(),
          });
        });
      }
    }

    // Build exact perImageColors of length totalPhotos using group + top-level detections
    const finalPerImageColors = new Array<string>(totalPhotos).fill('');
    normalizedGroups.forEach((grp) => {
      const indices = grp.photoIndices as number[];
      const grpPer = grp.perImageColors as string[];
      indices.forEach((photoIdx, pos) => {
        finalPerImageColors[photoIdx] = grpPer[pos] || rawTopPerImage[photoIdx] || '';
      });
    });

    const rawTopAllInOneNum = Number(data.allInOnePhotoNumber ?? 0);
    const topAllInOneIndex =
      Number.isInteger(rawTopAllInOneNum) && rawTopAllInOneNum >= 1 && rawTopAllInOneNum <= totalPhotos
        ? rawTopAllInOneNum - 1
        : (() => {
            const grpAllInOne = normalizedGroups.find((g) => typeof g.allInOnePhotoIndex === 'number');
            if (grpAllInOne) {
              const grpIndices = grpAllInOne.photoIndices as number[] | undefined;
              const pos = grpAllInOne.allInOnePhotoIndex as number;
              if (grpIndices && grpIndices[pos] !== undefined) return grpIndices[pos];
            }
            const labelIdx = rawTopPerImage.findIndex((lbl) => isCompositeImageLabel(lbl));
            return labelIdx >= 0 ? labelIdx : undefined;
          })();

    if (topAllInOneIndex !== undefined) {
      finalPerImageColors[topAllInOneIndex] = '';
    }

    // Same-model multi-colorway safeguard: in normal grouping mode, if an AI fallback split
    // color variants of the exact same product model (e.g., 3 identical sneakers + 1 banner)
    // into multiple groups, merge them back into ONE product with distinct colorways.
    const extractBaseGarmentNoun = (raw: string): string => {
      const lower = raw.toLowerCase();
      const nouns = [
        'sneaker',
        'trainer',
        'shoe',
        'boot',
        'loafer',
        'sandal',
        'slide',
        'heel',
        'hoodie',
        'sweatshirt',
        'jacket',
        'coat',
        'blazer',
        'cardigan',
        'sweater',
        'shirt',
        'polo',
        't-shirt',
        'tee',
        'blouse',
        'dress',
        'kemis',
        'gown',
        'trouser',
        'pant',
        'jean',
        'jogger',
        'short',
        'skirt',
        'jumpsuit',
        'bag',
        'backpack',
        'wallet',
        'belt',
        'cap',
        'hat',
      ];
      return nouns.find((n) => new RegExp(`\\b${n}s?\\b`).test(lower)) || '';
    };

    const stripLeadingColorPrefix = (title: string): string => {
      const cleaned = title
        .replace(
          /^(?:(?:dark|light|deep|bright|soft|dusty|pastel|off|denim|navy|blue|red|green|brown|black|white|grey|gray|cream|beige|tan|orange|yellow|pink|purple|olive|burgundy|khaki|charcoal|gold|silver|accent|and|&|\/|-|\s)+)\s+/i,
          '',
        )
        .trim();
      return cleaned.length >= 6 ? cleaned : title;
    };

    if (!splitOutfitItems && !singleProductMode && normalizedGroups.length > 1) {
      const groupDepts = new Set(
        normalizedGroups.map((g) => String(g.department || '').trim().toLowerCase()).filter(Boolean),
      );
      const groupCats = new Set(
        normalizedGroups.map((g) => String(g.category || '').trim().toLowerCase()).filter(Boolean),
      );
      const groupSubs = new Set(
        normalizedGroups.map((g) => String(g.subcategory || '').trim().toLowerCase()).filter(Boolean),
      );
      const groupNouns = new Set(
        normalizedGroups.map((g) => extractBaseGarmentNoun(String(g.name || ''))).filter(Boolean),
      );
      const allSameModelColorways =
        groupDepts.size <= 1 &&
        groupCats.size === 1 &&
        (groupNouns.size === 1 ||
          (topAllInOneIndex !== undefined && groupSubs.size <= 1 && groupNouns.size <= 1));

      if (allSameModelColorways) {
        const allIndices = Array.from({ length: totalPhotos }, (_, idx) => idx);
        const mergedPerImage = allIndices.map((idx) =>
          idx === topAllInOneIndex ? '' : isCompositeImageLabel(finalPerImageColors[idx]) ? '' : finalPerImageColors[idx],
        );
        const rawFirstGroupName = String(normalizedGroups[0].name || data.name || '').trim();
        const unifiedNameCandidate =
          (data.name && !/^(blue|brown|green|black|white|red|pink|denim)\b/i.test(String(data.name)))
            ? String(data.name).trim()
            : stripLeadingColorPrefix(rawFirstGroupName);
        const mergedSwatchLookup = normalizedGroups.flatMap(
          (g) => g.colors as Array<{ name: string; nameAm: string; hex: string }>,
        );
        const uniqueLabels = Array.from(
          new Set(
            mergedPerImage
              .map((c) => c.trim())
              .filter(Boolean)
              .map((c) => c.toLowerCase()),
          ),
        );
        const mergedColors = uniqueLabels.map((lblLower) => {
          const disp = mergedPerImage.find((c) => c.trim().toLowerCase() === lblLower)?.trim() || lblLower;
          const hit =
            mergedSwatchLookup.find((c) => c.name.trim().toLowerCase() === lblLower) ||
            topColors.find((c) => c.name.trim().toLowerCase() === lblLower);
          return hit ?? { name: disp, nameAm: disp, hex: colorSwatchHex(disp) };
        });
        const bestSingleIdx = allIndices.find((idx) => idx !== topAllInOneIndex) ?? 0;
        const mergedGroup: Record<string, unknown> = {
          ...normalizedGroups[0],
          photoIndices: allIndices,
          name: unifiedNameCandidate || rawFirstGroupName,
          colors: mergedColors,
          perImageColors: mergedPerImage,
          ...(topAllInOneIndex !== undefined ? { allInOnePhotoIndex: topAllInOneIndex } : {}),
          bestCardPhotoIndex: bestSingleIdx,
        };
        normalizedGroups.length = 0;
        normalizedGroups.push(mergedGroup);
        data.name = mergedGroup.name;
      }
    }

    const distinctTopLabels = Array.from(
      new Set(
        finalPerImageColors
          .map((c) => c.trim())
          .filter((c) => Boolean(c) && !isCompositeImageLabel(c))
          .map((c) => c.toLowerCase()),
      ),
    );
    const mergedTopColors =
      distinctTopLabels.length >= 2
        ? distinctTopLabels.map((labelLower) => {
            const display =
              finalPerImageColors.find((c) => c.trim().toLowerCase() === labelLower)?.trim() || labelLower;
            const fromTop = topColors.find((c) => c.name.trim().toLowerCase() === labelLower);
            if (fromTop) return fromTop;
            const fromGroup = normalizedGroups
              .flatMap((g) => g.colors as Array<{ name: string; nameAm: string; hex: string }>)
              .find((c) => c.name.trim().toLowerCase() === labelLower);
            if (fromGroup) return fromGroup;
            return { name: display, nameAm: display, hex: colorSwatchHex(display) };
          })
        : (() => {
            const list = topColors.filter((c) => !isCompositeImageLabel(c.name));
            finalPerImageColors.forEach((colorName) => {
              if (
                colorName &&
                !isCompositeImageLabel(colorName) &&
                !list.some((c) => c.name.toLowerCase() === colorName.toLowerCase())
              ) {
                const fromGroup = normalizedGroups
                  .flatMap((g) => g.colors as Array<{ name: string; nameAm: string; hex: string }>)
                  .find((c) => c.name.toLowerCase() === colorName.toLowerCase());
                if (fromGroup) list.push(fromGroup);
              }
            });
            return list;
          })();

    const rawTopBestCardNum = Number(data.bestCardPhotoNumber ?? 0);
    const topBestCardIndex =
      Number.isInteger(rawTopBestCardNum) &&
      rawTopBestCardNum >= 1 &&
      rawTopBestCardNum <= totalPhotos &&
      rawTopBestCardNum - 1 !== topAllInOneIndex
        ? rawTopBestCardNum - 1
        : (() => {
            const grpBest = normalizedGroups[0]?.bestCardPhotoIndex;
            const grpIndices = normalizedGroups[0]?.photoIndices as number[] | undefined;
            if (typeof grpBest === 'number' && grpIndices && grpIndices[grpBest] !== undefined) {
              return grpIndices[grpBest];
            }
            if (topAllInOneIndex !== undefined && totalPhotos > 1) {
              return topAllInOneIndex === 0 ? 1 : 0;
            }
            return undefined;
          })();

    delete data.suggestedPriceEtb;
    data.descriptionAm = String(data.descriptionAm ?? normalizedGroups[0]?.descriptionAm ?? '').trim();
    data.colors = mergedTopColors;
    data.perImageColors = finalPerImageColors;
    if (topAllInOneIndex !== undefined) data.allInOnePhotoIndex = topAllInOneIndex;
    if (topBestCardIndex !== undefined) data.bestCardPhotoIndex = topBestCardIndex;
    data.productGroups = normalizedGroups;
    data.aiSource = result.aiSource;

    // 1. Fail-soft SHEIN / Shopify grounded web comparison to enrich brand & product details.
    const primaryName = String(data.name ?? normalizedGroups[0]?.name ?? '').trim();
    if (primaryName) {
      const comparison = await runGeminiMarketplaceComparison({
        name: primaryName,
        brand: String(data.brand ?? normalizedGroups[0]?.brand ?? '').trim(),
        department: String(data.department ?? normalizedGroups[0]?.department ?? '').trim(),
        category: String(data.category ?? normalizedGroups[0]?.category ?? '').trim(),
        subcategory: String(data.subcategory ?? normalizedGroups[0]?.subcategory ?? '').trim(),
        colors: mergedTopColors.map((c) => c.name).slice(0, 3),
        pattern: String(data.pattern ?? normalizedGroups[0]?.pattern ?? '').trim(),
        fabric: String(data.fabric ?? normalizedGroups[0]?.fabric ?? '').trim(),
        description: String(data.description ?? normalizedGroups[0]?.description ?? '').trim(),
        note,
      });

      if (comparison) {
        data.onlineMatches = comparison.onlineMatches;
        if (comparison.comparisonSummary) {
          data.webComparisonSummary = comparison.comparisonSummary;
        }
        if (comparison.comparisonSummaryAm) {
          data.webComparisonSummaryAm = comparison.comparisonSummaryAm;
        }
        if (comparison.detectedBrand) {
          data.webDetectedBrand = comparison.detectedBrand;
          if (!String(data.brand ?? '').trim()) {
            data.brand = comparison.detectedBrand;
            if (normalizedGroups[0] && !String(normalizedGroups[0].brand ?? '').trim()) {
              normalizedGroups[0].brand = comparison.detectedBrand;
            }
          }
        }
        if (comparison.materialHint && !String(data.fabric ?? '').trim()) {
          data.fabric = comparison.materialHint;
          if (normalizedGroups[0] && !String(normalizedGroups[0].fabric ?? '').trim()) {
            normalizedGroups[0].fabric = comparison.materialHint;
          }
        }
        if (comparison.sizeGuidanceHint && !String(data.sizeGuidance ?? '').trim()) {
          data.sizeGuidance = comparison.sizeGuidanceHint;
          if (comparison.sizeGuidanceHintAm && !String(data.sizeGuidanceAm ?? '').trim()) {
            data.sizeGuidanceAm = comparison.sizeGuidanceHintAm;
          }
          if (normalizedGroups[0] && !String(normalizedGroups[0].sizeGuidance ?? '').trim()) {
            normalizedGroups[0].sizeGuidance = comparison.sizeGuidanceHint;
            if (comparison.sizeGuidanceHintAm && !String(normalizedGroups[0].sizeGuidanceAm ?? '').trim()) {
              normalizedGroups[0].sizeGuidanceAm = comparison.sizeGuidanceHintAm;
            }
          }
        }
        if (comparison.styleTags.length > 0) {
          const existingTags = Array.isArray(data.styleTags)
            ? data.styleTags.map((s) => String(s ?? '').trim()).filter(Boolean)
            : [];
          const mergedTags = [...existingTags];
          for (const tag of comparison.styleTags) {
            if (!mergedTags.some((t) => t.toLowerCase() === tag.toLowerCase())) {
              mergedTags.push(tag);
            }
          }
          data.styleTags = mergedTags.slice(0, 8);
        }
      }
    }

    // 2. Automatically create & persist missing smart categories/subcategories in SQLite.
    const GENERIC_CATEGORY_LABELS = new Set([
      'other',
      'misc',
      'miscellaneous',
      'unknown',
      'n/a',
      'na',
      'none',
      'item',
      'product',
      'general',
      'all',
      'clothing',
      'fashion',
      'apparel',
      'uncategorized',
    ]);
    const isCleanCategoryLabel = (raw: unknown): string => {
      const cleaned = String(raw ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
      if (cleaned.length < 2) return '';
      if (GENERIC_CATEGORY_LABELS.has(cleaned.toLowerCase())) return '';
      return cleaned;
    };

    const scopedBranchRaw =
      acc.role === 'merchant' && acc.assignedBranch && acc.assignedBranch !== 'All'
        ? normalizeBranchDepartment(acc.assignedBranch)
        : '';
    const scopedBranch: 'Women' | 'Men' | 'Kids' | null =
      scopedBranchRaw === 'Women' || scopedBranchRaw === 'Men' || scopedBranchRaw === 'Kids'
        ? scopedBranchRaw
        : null;

    const toValidDept = (raw: unknown): 'Women' | 'Men' | 'Kids' | null => {
      if (scopedBranch) return scopedBranch;
      const d = normalizeBranchDepartment(raw);
      return d === 'Women' || d === 'Men' || d === 'Kids' ? d : null;
    };

    const categoryCandidates: Array<{
      department: 'Women' | 'Men' | 'Kids';
      category: string;
      categoryAm: string;
      subcategory: string;
    }> = [];

    for (const grp of normalizedGroups) {
      const dept = toValidDept(grp.department ?? data.department);
      const catName = isCleanCategoryLabel(grp.category);
      const catAm = isCleanCategoryLabel(grp.categoryAm) || catName;
      const subName = isCleanCategoryLabel(grp.subcategory);
      if (dept && catName) {
        categoryCandidates.push({
          department: dept,
          category: catName,
          categoryAm: catAm,
          subcategory: subName,
        });
      }
    }
    const topCatName = isCleanCategoryLabel(data.category);
    const topDept = toValidDept(data.department);
    if (topDept && topCatName) {
      categoryCandidates.push({
        department: topDept,
        category: topCatName,
        categoryAm: isCleanCategoryLabel(data.categoryAm) || topCatName,
        subcategory: isCleanCategoryLabel(data.subcategory),
      });
    }

    if (categoryCandidates.length > 0 && req.body?.autoCreateCategories !== false) {
      const currentCats = [...db.getCategories()];
      const createdCategories: AiCreatedCategory[] = [];
      let categoriesChanged = false;

      for (const cand of categoryCandidates) {
        const matchIdx = currentCats.findIndex(
          (c) =>
            c.department === cand.department &&
            c.name.trim().toLowerCase() === cand.category.toLowerCase(),
        );
        if (matchIdx === -1) {
          const newCat: StoreCategory = {
            id: `cat-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: cand.category,
            nameAm: cand.categoryAm || cand.category,
            department: cand.department,
            subcategories: cand.subcategory ? [cand.subcategory] : [],
            accentColor: '#24242C',
            isCustom: true,
          };
          currentCats.push(newCat);
          categoriesChanged = true;
          createdCategories.push({
            name: newCat.name,
            nameAm: newCat.nameAm,
            department: cand.department,
            ...(cand.subcategory ? { subcategory: cand.subcategory } : {}),
            isNewCategory: true,
          });
        } else if (cand.subcategory) {
          const targetCat = currentCats[matchIdx];
          const existingSubs = Array.isArray(targetCat.subcategories) ? targetCat.subcategories : [];
          const hasSub = existingSubs.some(
            (s) => s.trim().toLowerCase() === cand.subcategory.toLowerCase(),
          );
          if (!hasSub) {
            currentCats[matchIdx] = {
              ...targetCat,
              subcategories: [...existingSubs, cand.subcategory],
            };
            categoriesChanged = true;
            createdCategories.push({
              name: targetCat.name,
              nameAm: targetCat.nameAm,
              department: cand.department,
              subcategory: cand.subcategory,
              isNewCategory: false,
            });
          }
        }
      }

      if (categoriesChanged) {
        db.saveCategories(currentCats);
        data.categories = db.getCategories();
        data.createdCategories = createdCategories;
      }
    }

    res.json(data);
  });

  app.post('/api/ai/visual-search', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`ai-search:${ip}`, 20, 15 * 60 * 1000)) {
      res.setHeader('Retry-After', '900');
      res.status(429).json({ error: 'Too many visual search requests. Please wait a few minutes.' });
      return;
    }
    const parsedImage = parseImagePayload(req.body?.imageBase64, req.body?.mimeType);
    if (!parsedImage.ok) {
      res.status(400).json({ error: parsedImage.error });
      return;
    }

    const deptFilter = typeof req.body?.department === 'string' ? req.body.department.trim() : 'All';
    const maxPrice = Number(req.body?.maxPrice);
    const hasMaxPrice = Number.isFinite(maxPrice) && maxPrice > 0;

    const approvedCatalog = getCatalogForServer().filter((item) => {
      if (
        !isProductPubliclyApproved({
          status: item.status === 'draft' ? 'draft' : 'published',
          approvalStatus: normalizeApprovalStatus(item.approvalStatus),
        })
      ) {
        return false;
      }
      if ((deptFilter === 'Women' || deptFilter === 'Men' || deptFilter === 'Kids') && item.department !== deptFilter) {
        return false;
      }
      if (hasMaxPrice && Number(item.price ?? 0) > maxPrice) {
        return false;
      }
      return true;
    });

    const catalogWithStock = approvedCatalog.map((item: Record<string, unknown>) => {
      const variants = Array.isArray(item.variants) ? (item.variants as Array<{ stock?: unknown }>) : [];
      const totalStock = variants.reduce((s, v) => s + Math.max(0, Number(v.stock ?? 0)), 0);
      return { item, inStock: totalStock > 0 };
    });
    catalogWithStock.sort((a, b) => Number(b.inStock) - Number(a.inStock));

    const catalog = catalogWithStock.slice(0, 80).map(({ item, inStock }) => {
      const colors = Array.isArray(item.colorSwatches)
        ? (item.colorSwatches as Array<{ name?: string }>).map((c) => c.name || '').filter(Boolean)
        : Array.isArray(item.colors)
          ? (item.colors as unknown[]).map((c) => String(c || '').trim()).filter(Boolean)
          : [];
      const styleTags = Array.isArray(item.styleTags)
        ? (item.styleTags as unknown[]).map((t) => String(t || '').trim()).filter(Boolean).slice(0, 6)
        : [];
      const subcat = String(item.subcategory ?? '').trim();
      return {
        id: String(item.id ?? ''),
        name: String(item.name ?? '').trim().slice(0, 90),
        dept: String(item.department ?? ''),
        cat: String(item.category ?? ''),
        ...(subcat ? { sub: subcat } : {}),
        ...(colors.length > 0 ? { colors } : {}),
        ...(styleTags.length > 0 ? { tags: styleTags } : {}),
        price: Number(item.price ?? 0),
        inStock,
      };
    });

    const validIds = new Set(catalog.map((c) => c.id));

    const prompt = `You are Belika Shop's visual search engine.
1. Inspect the uploaded fashion photo: identify the garment/shoe/accessory, its likely department (Men, Women, Kids, or All), category, visible colors (with CSS #RRGGBB hex codes + English & Amharic names), and style keywords.
2. Rank the best matching IN-STOCK products first from this Belika catalog JSON based on garment type, silhouette, color palette, department, fabric/occasion, and style similarity. Return only real IDs from the catalog.

Catalog:
${JSON.stringify(catalog)}`;

    const result = await runGeminiVision({
      mode: 'visual-search',
      images: [{ data: parsedImage.data, mimeType: parsedImage.mimeType }],
      prompt,
    });

    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
      });
      return;
    }

    const data = { ...result.data } as Record<string, unknown>;
    data.colors = normalizeColors(data.colors);
    data.aiSource = result.aiSource;
    if (Array.isArray(data.matches)) {
      data.matches = (data.matches as Array<Record<string, unknown>>).filter(
        (m) => m && typeof m.id === 'string' && validIds.has(m.id),
      );
    }
    data.filtersApplied = {
      department: deptFilter,
      maxPrice: hasMaxPrice ? Math.round(maxPrice) : null,
      candidatesSearched: catalog.length,
    };
    res.json(data);
  });

}
