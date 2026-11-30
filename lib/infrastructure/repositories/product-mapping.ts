import type { CatalogProduct } from "@/lib/domain/catalog/types";

export type ProductMappingInput = {
  product_id: string;
  name: string;
  brand: string;
  category: string;
  category_id: string;
  tone: string;
  description: string;
  price: string | number;
  currency: string;
  stock: number;
  specs: string | Record<string, string> | null;
  rating: string | number | null;
  review_count: string | number;
};

function parseSpecs(value: string | Record<string, string> | null): Record<string, string> {
  if (value == null) return {};
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
    } catch {
      return {};
    }
  }
  return value;
}

export function mapProduct(row: ProductMappingInput): CatalogProduct {
  const rating = row.rating == null ? 0 : Number(row.rating);
  return {
    id: row.product_id,
    name: row.name,
    brand: row.brand,
    category: row.category,
    categoryId: row.category_id,
    tone: row.tone,
    description: row.description,
    price: Number(row.price),
    currency: row.currency,
    stock: Number(row.stock),
    rating: Math.round(rating * 10) / 10,
    reviewCount: Number(row.review_count ?? 0),
    specs: parseSpecs(row.specs),
  };
}

