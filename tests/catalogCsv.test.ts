import { describe, expect, it } from "vitest";
import {
  buildCatalogBatchFromCsvRows,
  generateInventoryCsvTemplate,
  parseCsvText,
  stripCsvFormulaGuard,
} from "../src/components/admin/inventory/inventoryCsvUtils";
import { DEFAULT_CATEGORIES, DEFAULT_PRODUCTS } from "../src/data/belikaCatalog";

describe("Catalog Studio CSV helpers", () => {
  it("unescapes formula-guard prefixes and parses RFC-4180 quotes", () => {
    expect(stripCsvFormulaGuard("'=SUM(1,2)")).toBe("=SUM(1,2)");
    expect(stripCsvFormulaGuard("'+4200")).toBe("+4200");
    expect(stripCsvFormulaGuard("Normal Text")).toBe("Normal Text");

    const rows = parseCsvText(
      '\uFEFFProductName,PriceETB,Note\r\n"Kemis ""Gold""",4500,"\'-dash"\r\n',
    );
    expect(rows).toEqual([
      ["ProductName", "PriceETB", "Note"],
      ['Kemis "Gold"', "4500", "-dash"],
    ]);
  });

  it("generates a valid template and parses multi-variant new products", () => {
    const csv = generateInventoryCsvTemplate("Women");
    const rows = parseCsvText(csv);
    const parsed = buildCatalogBatchFromCsvRows({
      rows,
      existingProducts: DEFAULT_PRODUCTS,
      categories: DEFAULT_CATEGORIES,
      activeScope: null,
      isOwner: true,
      submittedBy: "Owner",
    });

    expect(parsed.errors).toEqual([]);
    expect(parsed.createCount).toBe(2);
    expect(parsed.updateCount).toBe(0);

    const kemis = parsed.validProducts.find((p) => p.name === "Handwoven Cotton Kemis");
    expect(kemis).toBeDefined();
    expect(kemis?.variants?.length).toBe(2);
    expect(kemis?.variants?.reduce((sum, v) => sum + v.stock, 0)).toBe(13);
    expect(kemis?.approvalStatus).toBe("approved");
  });

  it("round-trips existing SKUs while preserving images and enforcing branch scope", () => {
    const target = DEFAULT_PRODUCTS[0];
    const targetVariant = target.variants?.[0];
    expect(targetVariant).toBeDefined();
    const csv = [
      "ProductID,Department,Category,ProductName,Brand,ApprovalStatus,PriceETB,VariantID,Size,Color,Stock,SoldCount",
      `${target.id},${target.department},"${target.category}","${target.name}",${target.brand || ""},approved,5100,${targetVariant!.id},${targetVariant!.size},${targetVariant!.color},25,3`,
      `,Men,Tops,Wrong Branch Tee,Belika,approved,1200,,M,Black,4,0`,
    ].join("\n");

    const rows = parseCsvText(csv);
    const parsed = buildCatalogBatchFromCsvRows({
      rows,
      existingProducts: DEFAULT_PRODUCTS,
      categories: DEFAULT_CATEGORIES,
      activeScope: target.department,
      isOwner: false,
      submittedBy: "Branch Staff",
    });

    expect(parsed.updateCount).toBe(1);
    expect(parsed.errors).toHaveLength(1);
    expect(parsed.errors[0].message).toContain("Branch lock active");

    const updated = parsed.validProducts[0];
    expect(updated.id).toBe(target.id);
    expect(updated.price).toBe(5100);
    expect(updated.images).toEqual(target.images);
    expect(updated.variants?.find((v) => v.id === targetVariant!.id)?.stock).toBe(25);
  });
});
