import {
  colorSwatchHex,
  matchesCategoryFilter,
  normalizeBranchDepartment,
  type BranchDepartment,
  type ColorSwatch,
  type Product,
  type ProductVariant,
  type StoreCategory,
} from "../../../data/belikaCatalog";
import { FREE_SIZE_LABEL } from "./inventoryConstants";

export function stripCsvFormulaGuard(value: string): string {
  const trimmed = value.trim();
  if (/^'[=+\-@\t\r]/.test(trimmed)) {
    return trimmed.slice(1).trim();
  }
  return trimmed;
}

export function parseCsvText(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(stripCsvFormulaGuard(field));
      field = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i += 1;
      row.push(stripCsvFormulaGuard(field));
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(stripCsvFormulaGuard(field));
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(stripCsvFormulaGuard(field));
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  return rows;
}

export const INVENTORY_CSV_HEADERS = [
  "ProductID",
  "Department",
  "Category",
  "ProductName",
  "Brand",
  "ApprovalStatus",
  "PriceETB",
  "VariantID",
  "Size",
  "Color",
  "Stock",
  "SoldCount",
] as const;

export function generateInventoryCsvTemplate(defaultDepartment: BranchDepartment = "Women"): string {
  const cat =
    defaultDepartment === "Men"
      ? "Tops, Polos & Shirts"
      : defaultDepartment === "Kids"
        ? "Boys Tops & Bottoms"
        : "Dresses & Kemis";
  const lines = [
    INVENTORY_CSV_HEADERS.join(","),
    ["", defaultDepartment, cat, "Handwoven Cotton Kemis", "Belika Select", "approved", "4200", "", "M", "Ivory", "8", "0"].join(","),
    ["", defaultDepartment, cat, "Handwoven Cotton Kemis", "Belika Select", "approved", "4200", "", "L", "Ivory", "5", "0"].join(","),
    ["", defaultDepartment, cat, "Minimalist Everyday Scarf", "Belika Select", "approved", "1150", "", "Free size", "Sand", "14", "0"].join(","),
  ];
  return `${lines.join("\n")}\n`;
}

export function triggerCsvFileDownload(filename: string, csvText: string): void {
  const blob = new Blob(["\uFEFF", csvText], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface CsvRowError {
  rowNumber: number;
  productName: string;
  message: string;
}

export interface CsvImportPreviewItem {
  product: Product;
  mode: "create" | "update";
  variantCount: number;
  totalStock: number;
}

export interface CsvImportParseResult {
  items: CsvImportPreviewItem[];
  errors: CsvRowError[];
  createCount: number;
  updateCount: number;
  validProducts: Product[];
}

function normalizeHeaderKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function parseNonNegativeNumber(raw: string): number | null {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed);
}

export function buildCatalogBatchFromCsvRows(params: {
  rows: string[][];
  existingProducts: Product[];
  categories: StoreCategory[];
  activeScope: BranchDepartment | null;
  isOwner: boolean;
  submittedBy: string;
}): CsvImportParseResult {
  const { rows, existingProducts, categories, activeScope, isOwner, submittedBy } = params;
  if (rows.length < 2) {
    return {
      items: [],
      errors: [
        {
          rowNumber: 1,
          productName: "CSV File",
          message: "CSV must include a header row and at least one product row.",
        },
      ],
      createCount: 0,
      updateCount: 0,
      validProducts: [],
    };
  }

  const headerRow = rows[0].map(normalizeHeaderKey);
  const colIndex = (aliases: string[]): number => {
    for (const alias of aliases) {
      const idx = headerRow.indexOf(alias);
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const idxProductId = colIndex(["productid", "id", "sku"]);
  const idxDept = colIndex(["department", "dept", "branch"]);
  const idxCategory = colIndex(["category", "cat"]);
  const idxSubcategory = colIndex(["subcategory", "subcat"]);
  const idxName = colIndex(["productname", "name", "title"]);
  const idxNameAm = colIndex(["nameam", "productnameam", "amharicname"]);
  const idxBrand = colIndex(["brand"]);
  const idxApproval = colIndex(["approvalstatus", "approval"]);
  const idxPrice = colIndex(["priceetb", "price"]);
  const idxCompareAt = colIndex(["compareatpriceetb", "compareatprice", "compareprice"]);
  const idxVariantId = colIndex(["variantid"]);
  const idxSize = colIndex(["size"]);
  const idxColor = colIndex(["color", "colour"]);
  const idxStock = colIndex(["stock", "qty", "quantity"]);
  const idxSold = colIndex(["soldcount", "sold"]);
  const idxBadge = colIndex(["badge"]);
  const idxDesc = colIndex(["description", "desc"]);

  if (idxName < 0 || idxPrice < 0) {
    return {
      items: [],
      errors: [
        {
          rowNumber: 1,
          productName: "CSV Header",
          message: "Missing required columns: ProductName and PriceETB.",
        },
      ],
      createCount: 0,
      updateCount: 0,
      validProducts: [],
    };
  }

  const existingById = new Map(existingProducts.map((p) => [p.id, p]));
  const errors: CsvRowError[] = [];

  interface GroupedSeed {
    groupKey: string;
    productId: string;
    existing?: Product;
    department: BranchDepartment;
    category: string;
    subcategory?: string;
    name: string;
    nameAm?: string;
    brand?: string;
    price: number;
    compareAtPrice?: number;
    badge?: Product["badge"];
    description?: string;
    soldCount?: number;
    approvalRequested?: string;
    variants: Array<{ variantId?: string; size: string; color: string; stock: number }>;
  }

  const groups = new Map<string, GroupedSeed>();
  const nowTs = Date.now();
  let newSeq = 0;

  for (let rIdx = 1; rIdx < rows.length; rIdx += 1) {
    const row = rows[rIdx];
    const rowNum = rIdx + 1;
    const read = (idx: number) => (idx >= 0 && idx < row.length ? row[idx].trim() : "");

    const rawId = read(idxProductId);
    const existing = rawId ? existingById.get(rawId) : undefined;
    const rawName = read(idxName) || existing?.name || "";
    if (!rawName) {
      errors.push({ rowNumber: rowNum, productName: rawId || "Row", message: "ProductName is required." });
      continue;
    }

    const rawDeptStr = read(idxDept);
    const normalizedDept = rawDeptStr ? normalizeBranchDepartment(rawDeptStr) : "";
    if (rawDeptStr && !normalizedDept) {
      errors.push({
        rowNumber: rowNum,
        productName: rawName,
        message: `Invalid Department "${rawDeptStr}". Use Women, Men, or Kids.`,
      });
      continue;
    }
    const parsedDept: BranchDepartment =
      normalizedDept || existing?.department || activeScope || "Women";
    if (activeScope && parsedDept !== activeScope) {
      errors.push({
        rowNumber: rowNum,
        productName: rawName,
        message: `Branch lock active (${activeScope}): cannot import into ${parsedDept}.`,
      });
      continue;
    }

    const rawPriceStr = read(idxPrice);
    const parsedPrice = rawPriceStr ? parseNonNegativeNumber(rawPriceStr) : existing?.price ?? null;
    if (parsedPrice === null) {
      errors.push({
        rowNumber: rowNum,
        productName: rawName,
        message: `Invalid PriceETB "${rawPriceStr}".`,
      });
      continue;
    }

    const rawStockStr = read(idxStock);
    const parsedStock = rawStockStr ? parseNonNegativeNumber(rawStockStr) : 0;
    if (rawStockStr && parsedStock === null) {
      errors.push({
        rowNumber: rowNum,
        productName: rawName,
        message: `Invalid Stock "${rawStockStr}".`,
      });
      continue;
    }

    const rawCategory = read(idxCategory) || existing?.category || "";
    const deptCats = categories.filter((c) => c.department === parsedDept);
    const matchedCat = rawCategory
      ? deptCats.find((c) => matchesCategoryFilter(c.name, rawCategory))?.name || rawCategory
      : deptCats[0]?.name || "Apparel";

    const rawSize = read(idxSize) || FREE_SIZE_LABEL;
    const cleanSize = rawSize.toLowerCase() === "free size" ? FREE_SIZE_LABEL : rawSize;
    const cleanColor = read(idxColor) || "Black";
    const groupKey = existing
      ? `id:${existing.id}`
      : rawId
        ? `id:${rawId}`
        : `new:${parsedDept.toLowerCase()}::${matchedCat.toLowerCase()}::${rawName.toLowerCase()}`;

    let seed = groups.get(groupKey);
    if (!seed) {
      newSeq += 1;
      const compareAtParsed = parseNonNegativeNumber(read(idxCompareAt));
      const soldParsed = parseNonNegativeNumber(read(idxSold));
      const badgeRaw = read(idxBadge);
      const validBadges = new Set(["New", "Trending", "Flash Drop", "Handmade", "Staple"]);
      const createdSeed: GroupedSeed = {
        groupKey,
        productId: existing?.id || rawId || `prod-csv-${nowTs}-${newSeq}`,
        existing,
        department: parsedDept,
        category: matchedCat,
        subcategory: read(idxSubcategory) || existing?.subcategory,
        name: rawName,
        nameAm: read(idxNameAm) || existing?.nameAm || "",
        brand: read(idxBrand) || existing?.brand || "",
        price: parsedPrice,
        compareAtPrice:
          compareAtParsed && compareAtParsed > parsedPrice
            ? compareAtParsed
            : existing?.compareAtPrice,
        badge: validBadges.has(badgeRaw) ? (badgeRaw as Product["badge"]) : existing?.badge || "New",
        description: read(idxDesc) || existing?.description,
        soldCount: soldParsed !== null ? soldParsed : existing?.soldCount,
        approvalRequested: read(idxApproval) || existing?.approvalStatus,
        variants: [],
      };
      groups.set(groupKey, createdSeed);
      seed = createdSeed;
    }

    seed.variants.push({
      variantId: read(idxVariantId) || undefined,
      size: cleanSize,
      color: cleanColor,
      stock: parsedStock ?? 0,
    });
  }

  const items: CsvImportPreviewItem[] = [];
  const validProducts: Product[] = [];
  let createCount = 0;
  let updateCount = 0;

  for (const seed of groups.values()) {
    const baseVariants: ProductVariant[] = seed.existing?.variants
      ? seed.existing.variants.map((v) => ({ ...v }))
      : [];

    seed.variants.forEach((incomingVar, idx) => {
      const existingMatch = baseVariants.find(
        (v) =>
          (incomingVar.variantId && v.id === incomingVar.variantId) ||
          (v.size.toLowerCase() === incomingVar.size.toLowerCase() &&
            v.color.toLowerCase() === incomingVar.color.toLowerCase()),
      );
      if (existingMatch) {
        existingMatch.stock = incomingVar.stock;
      } else {
        baseVariants.push({
          id: incomingVar.variantId || `${seed.productId}-v-${baseVariants.length + idx}`,
          size: incomingVar.size,
          color: incomingVar.color,
          stock: incomingVar.stock,
        });
      }
    });

    const uniqueColors = Array.from(new Set(baseVariants.map((v) => v.color).filter(Boolean)));
    const uniqueSizes = Array.from(new Set(baseVariants.map((v) => v.size).filter(Boolean)));
    const existingSwatches = new Map(
      (seed.existing?.colorSwatches || []).map((sw) => [sw.name.toLowerCase(), sw]),
    );
    const colorSwatches: ColorSwatch[] = uniqueColors.map((col) => {
      const prev = existingSwatches.get(col.toLowerCase());
      return prev || { name: col, hex: colorSwatchHex(col) };
    });

    const totalStock = baseVariants.reduce((sum, v) => sum + Math.max(0, v.stock), 0);
    const status: Product["status"] =
      seed.price <= 0 ? "draft" : seed.existing?.status || "published";
    const approvalStatus: Product["approvalStatus"] = isOwner
      ? seed.approvalRequested === "pending_approval" || seed.approvalRequested === "rejected"
        ? seed.approvalRequested
        : "approved"
      : seed.existing?.approvalStatus === "approved"
        ? "approved"
        : "pending_approval";

    const product: Product = {
      ...(seed.existing || {}),
      id: seed.productId,
      department: seed.department,
      targetDepartments: seed.existing?.targetDepartments || [seed.department],
      classification: seed.existing?.classification || seed.department,
      category: seed.category,
      subcategory: seed.subcategory,
      name: seed.name,
      nameAm: seed.nameAm ?? "",
      brand: seed.brand ?? "",
      price: seed.price,
      compareAtPrice: seed.compareAtPrice,
      badge: seed.badge,
      sizes: uniqueSizes.join(", "),
      sizeGuidance: seed.existing?.sizeGuidance || "Standard boutique fit.",
      sizeGuidanceAm: seed.existing?.sizeGuidanceAm || "መደበኛ የሱቁ ልክ።",
      description: seed.description,
      colorSwatches,
      tint: colorSwatches[0]?.hex || seed.existing?.tint || "#F5A25A",
      variants: baseVariants,
      soldCount: seed.soldCount,
      status,
      approvalStatus,
      submittedBy: seed.existing?.submittedBy || submittedBy,
      createdAt: seed.existing?.createdAt || new Date().toISOString(),
    };

    const mode = seed.existing ? "update" : "create";
    if (mode === "create") createCount += 1;
    else updateCount += 1;

    items.push({
      product,
      mode,
      variantCount: baseVariants.length,
      totalStock,
    });
    validProducts.push(product);
  }

  return { items, errors, createCount, updateCount, validProducts };
}
