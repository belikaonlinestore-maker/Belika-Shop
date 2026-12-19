import { formatPaymentMethodLabel, type Language, type Product, type ShopSale } from "../../../data/belikaCatalog";

export type InventorySubTab = "upload" | "stocks" | "pos";
export type StocksViewMode = "department" | "category";
export type StocksLayoutMode = "table" | "grid";
export type StocksSortBy =
  | "newest"
  | "name"
  | "price-asc"
  | "price-desc"
  | "stock-asc"
  | "stock-desc";

export const BADGE_OPTIONS: Array<NonNullable<Product["badge"]>> = [
  "New",
  "Trending",
  "Flash Drop",
  "Handmade",
  "Staple",
];

export const FREE_SIZE_LABEL = "Free size";
export const APPAREL_SIZE_CHIPS = ["XS", "S", "M", "L", "XL", "XXL"];
export const SHOE_SIZE_CHIPS = ["38", "39", "40", "41", "42", "43"];
export const KIDS_SIZE_CHIPS = ["4Y", "6Y", "8Y", "10Y", "12Y"];
export const KIDS_SHOE_SIZE_CHIPS = ["28", "30", "32", "34", "35"];

export function formatShopSaleReceiptText(sale: ShopSale, language: Language): string {
  return [
    "BELIKA SHOP · ADDIS ABABA",
    "--------------------------------",
    `Receipt: ${sale.id}`,
    `Date: ${new Date(sale.createdAt).toLocaleString()}`,
    `Department: ${sale.department}`,
    `Item: ${sale.productName}`,
    `Variant: ${sale.color} (${sale.size})`,
    `Qty: ${sale.quantity} × ETB ${sale.unitPrice.toLocaleString("en-US")}`,
    `TOTAL: ETB ${sale.totalAmount.toLocaleString("en-US")}`,
    `Payment: ${formatPaymentMethodLabel(sale.paymentMethod, language)}`,
    `Cashier: ${sale.staffName}`,
    sale.customerNote ? `Note: ${sale.customerNote}` : "",
    "--------------------------------",
    "Thank you for shopping at Belika!",
  ]
    .filter(Boolean)
    .join("\n");
}
