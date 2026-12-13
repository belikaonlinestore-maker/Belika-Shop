import { getConfiguredAiSources, polishProductPhotoWithGemini, runGeminiVision } from "../../serverAiRouter.ts";
import { colorSwatchHex, isProductPubliclyApproved, normalizeBranchDepartment } from "../../shared/belikaDomain.ts";
import type { ServerRouteContext } from "./routeContext.ts";

export function registerMapsAndAiRoutes(ctx: ServerRouteContext): void {
  const {
    app,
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

      res.json({
        formattedAddress: first.formatted_address ?? `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        neighborhood: findComponent(['neighborhood', 'sublocality_level_2', 'sublocality_level_1', 'route']),
        subcity: findComponent(['sublocality_level_1', 'administrative_area_level_2', 'locality']),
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
      res.status(429).json({ predictions: [], error: 'Too many address lookup requests.' });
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
    try {
      const url = new URL('https://maps.googleapis.com/maps/api/place/autocomplete/json');
      url.searchParams.set('input', input);
      url.searchParams.set('components', 'country:et');
      url.searchParams.set('location', '9.0205,38.8022');
      url.searchParams.set('radius', '30000');
      url.searchParams.set('key', mapsKey);

      const response = await fetch(url.toString(), { signal: AbortSignal.timeout(8_000) });
      const data = (await response.json()) as { predictions?: unknown[]; status?: string };
      if (!response.ok || data.status === 'REQUEST_DENIED' || data.status === 'OVER_QUERY_LIMIT') {
        res.json({ predictions: [], error: data.status || 'LOOKUP_UNAVAILABLE' });
        return;
      }
      res.json({ predictions: Array.isArray(data.predictions) ? data.predictions : [], status: data.status });
    } catch {
      res.json({ predictions: [] });
    }
  });

  app.get('/api/maps/place-details', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`maps:details:${ip}`, 45, 5 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many place detail requests. Please wait a moment.' });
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
    try {
      const url = new URL('https://maps.googleapis.com/maps/api/place/details/json');
      url.searchParams.set('place_id', placeId);
      url.searchParams.set('fields', 'formatted_address,geometry,name,address_components');
      url.searchParams.set('key', mapsKey);

      const response = await fetch(url.toString(), { signal: AbortSignal.timeout(8_000) });
      const data = (await response.json()) as { result?: unknown; status?: string };
      if (!response.ok) {
        res.status(502).json({ error: 'Failed to fetch place details.' });
        return;
      }
      res.json({ result: data.result, status: data.status });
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
      ? `Prefer matching one of these exact store categories per department -> ${deptCategoryLines.join(' | ')}.`
      : existingCategories.length
        ? `Prefer matching one of these store categories if appropriate: ${existingCategories.join(', ')}.`
        : 'Use standard fashion categories such as Dresses & Kemis, Tops & Polos, Jackets & Outerwear, Trousers & Denim, Footwear, or Accessories & Sets.';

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
  : `1. PRODUCT GROUPING MODE: Separate DIFFERENT products, different models/silhouettes, or distinct product listings into SEPARATE entries in "productGroups". Keep ONLY different angles of the exact same physical item together in one group, and assign each group its accurate department and store category.
2. Fill "productGroups":
   - Group matching photos together into one entry with their 1-based "photoNumbers" (e.g. [1, 3, 5]).
   - Put different products into SEPARATE entries in "productGroups".
   - Every photo number from 1 to ${parsedImages.length} must appear in EXACTLY ONE group.`}
3. Study the silhouette, fit, cut, seams, zippers, collars, and styling carefully so you NEVER confuse women's activewear/jumpsuits/dresses with men's suits or footwear.
4. Identify a brand only when its name is clearly readable in the photo; otherwise return an empty brand. Never assume the product is Belika-branded.
5. Suggest a product name, department and category only when reasonably identifiable. Never infer fabric composition, available sizes, one-size status, or ETB price from a photo. Leave uncertain optional fields empty so staff confirm them.
6. COLOR DETECTION RULE: Inspect ONLY the product itself (ignore wall, floor, hanger, or mannequin stand) in EVERY photo 1..${parsedImages.length}. Identify ONLY the single dominant garment/footwear colorway per photo (for example "White / Black" or "Emerald Green") — NEVER split secondary accents like a white sole, laces, zipper, or logo into separate color options. Only return multiple colors when distinct colorways appear across photos:
   - Top-level "perImageColors" MUST have length ${parsedImages.length} in exact order [Photo 1 color, Photo 2 color, ..., Photo ${parsedImages.length} color].
   - Each group's "perImageColors" MUST match its "photoNumbers" in order, and "colors" MUST include every distinct color across that product's photos with accurate CSS hex codes (#RRGGBB), English names, and Amharic names when known.`;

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

      const groupColors = normalizeColors(g.colors);
      const rawGroupPerImg = Array.isArray(g.perImageColors)
        ? g.perImageColors.map((c) => String(c ?? '').trim())
        : [];
      const groupPerImageColors = photoIndices.map((photoIdx, pos) => {
        return rawGroupPerImg[pos] || rawTopPerImage[photoIdx] || '';
      });

      const mergedGroupColors = [...groupColors];
      groupPerImageColors.forEach((colorName) => {
        if (
          colorName &&
          !mergedGroupColors.some((c) => c.name.toLowerCase() === colorName.toLowerCase())
        ) {
          const matchingTop = topColors.find(
            (c) => c.name.toLowerCase() === colorName.toLowerCase(),
          );
          mergedGroupColors.push(
            matchingTop ?? {
              name: colorName,
              nameAm: colorName,
              hex: colorSwatchHex(colorName),
            },
          );
        }
      });

      const dept = normalizeBranchDepartment(g.department ?? data.department);

      normalizedGroups.push({
        photoIndices,
        name: String(g.name ?? data.name ?? '').trim(),
        nameAm: String(g.nameAm ?? data.nameAm ?? '').trim(),
        brand: String(g.brand ?? data.brand ?? '').trim(),
        department: dept,
        category: String(g.category ?? data.category ?? '').trim(),
        subcategory: String(g.subcategory ?? data.subcategory ?? '').trim(),
        colors: mergedGroupColors,
        perImageColors: groupPerImageColors,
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
          subcategory: String(data.subcategory ?? '').trim(),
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
            subcategory: String(data.subcategory ?? '').trim(),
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

    const mergedTopColors = [...topColors];
    finalPerImageColors.forEach((colorName) => {
      if (
        colorName &&
        !mergedTopColors.some((c) => c.name.toLowerCase() === colorName.toLowerCase())
      ) {
        const fromGroup = normalizedGroups
          .flatMap((g) => g.colors as Array<{ name: string; nameAm: string; hex: string }>)
          .find((c) => c.name.toLowerCase() === colorName.toLowerCase());
        if (fromGroup) mergedTopColors.push(fromGroup);
      }
    });

    delete data.suggestedPriceEtb;
    data.colors = mergedTopColors;
    data.perImageColors = finalPerImageColors;
    data.productGroups = normalizedGroups;
    data.aiSource = result.aiSource;
    res.json(data);
  });


  app.post("/api/ai/studio-polish", async (req, res) => {
    const acc = getAuthAccount(req);
    if (!acc || (acc.role !== "merchant" && acc.role !== "owner")) { res.status(403).json({ error: "Merchant or Owner access required." }); return; }
    if (!requireAnyStaffPermission(acc, ["approve_products", "adjust_stock"])) { res.status(403).json({ error: "Product or stock permission required." }); return; }
    const parsedImage = parseImagePayload(req.body?.imageBase64, req.body?.mimeType);
    if (!parsedImage.ok) { res.status(400).json({ error: parsedImage.error }); return; }
    const garmentHint = typeof req.body?.garmentHint === "string" ? req.body.garmentHint.trim().slice(0, 140) : "";
    const polished = await polishProductPhotoWithGemini({ image: { data: parsedImage.data, mimeType: parsedImage.mimeType }, garmentHint });
    if (!polished.ok) { res.status(polished.status).json({ error: polished.error }); return; }
    res.json({ ok: true, dataUrl: polished.dataUrl, aiSource: polished.aiSource });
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

    const catalog = approvedCatalog
      .slice(0, 120)
      .map((item: Record<string, unknown>) => {
        const variants = Array.isArray(item.variants) ? (item.variants as Array<{ stock?: unknown }>) : [];
        const totalStock = variants.reduce((s, v) => s + Math.max(0, Number(v.stock ?? 0)), 0);
        return {
          id: String(item.id ?? ''),
          name: String(item.name ?? ''),
          nameAm: String(item.nameAm ?? ''),
          department: String(item.department ?? ''),
          category: String(item.category ?? ''),
          subcategory: String(item.subcategory ?? ''),
          colors: Array.isArray(item.colorSwatches)
            ? (item.colorSwatches as Array<{ name?: string }>).map((c) => c.name || '').filter(Boolean)
            : Array.isArray(item.colors)
              ? item.colors
              : [],
          styleTags: Array.isArray(item.styleTags) ? item.styleTags : [],
          price: Number(item.price ?? 0),
          inStock: totalStock > 0,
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
