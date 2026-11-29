import "server-only";
import { getDbPool } from "@/lib/infrastructure/db/pool";
import type { RowDataPacket } from "mysql2/promise";
import type { CatalogProduct, ProductListFilter, ProductSearchIntent } from "@/lib/domain/catalog/types";
import { mapProduct } from "./product-mapping";
import { internalRankExpr, likeTerm, PRODUCT_GROUP, PRODUCT_SELECT, type ProductRow } from "./catalog-sql";
function buildExcludeClause(intent: ProductSearchIntent, params: Array<string | number>): string {
  const exclude = [
    ...(intent.excludeTerms ?? []),
    ...(intent.excludeBrands ?? []),
    ...(intent.excludeCategories ?? []),
  ];
  const clauses: string[] = [];
  for (const term of exclude) {
    const value = likeTerm(term);
    clauses.push(
      "(p.name LIKE ? OR p.brand LIKE ? OR c.name LIKE ? OR p.description LIKE ? OR CAST(p.specs AS CHAR) LIKE ?)"
    );
    params.push(value, value, value, value, value);
  }
  return clauses.length ? `NOT (${clauses.join(" OR ")})` : "";
}

function buildIntentWhere(
  intent: ProductSearchIntent,
  termGroups: string[][]
): { sql: string; params: Array<string | number> } {
  const clauses: string[] = [];
  const params: Array<string | number> = [];
  if (intent.productIds?.length) {
    clauses.push(`p.product_id IN (${intent.productIds.map(() => "?").join(", ")})`);
    params.push(...intent.productIds);
  }
  for (const variants of termGroups) {
    const variantClauses: string[] = [];
    for (const term of variants) {
      variantClauses.push(
        "(p.name LIKE ? OR p.brand LIKE ? OR c.name LIKE ? OR p.description LIKE ? OR CAST(p.specs AS CHAR) LIKE ?)"
      );
      const value = likeTerm(term);
      params.push(value, value, value, value, value);
    }
    clauses.push(`(${variantClauses.join(" OR ")})`);
  }
  if (intent.brand) {
    clauses.push("p.brand LIKE ?");
    params.push(likeTerm(intent.brand));
  }
  if (intent.minPrice !== undefined) {
    clauses.push("p.price >= ?");
    params.push(intent.minPrice);
  }
  if (intent.maxPrice !== undefined) {
    clauses.push("p.price <= ?");
    params.push(intent.maxPrice);
  }
  if (intent.minRating !== undefined) {
    clauses.push(
      "COALESCE((SELECT AVG(rating) FROM product_reviews rr WHERE rr.product_id = p.product_id), 0) >= ?"
    );
    params.push(intent.minRating);
  }
  if (intent.inStockOnly) clauses.push("COALESCE(inv.on_hand - inv.reserved, 0) > 0");
  const excludeClause = buildExcludeClause(intent, params);
  if (excludeClause) clauses.push(excludeClause);
  return { sql: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "", params };
}

export async function findExactCatalogTerms(subject: string): Promise<string[]> {
  const [rows] = await getDbPool().query<Array<RowDataPacket & { canonical_term?: string | null }>>(
    `SELECT canonical_term FROM product_search_aliases WHERE is_active = TRUE AND (alias = ? OR canonical_term = ?)
     UNION SELECT name AS canonical_term FROM products WHERE name = ? LIMIT 2`,
    [subject, subject, subject]
  );
  const terms = [...new Set(rows.map((row) => String(row.canonical_term ?? "").trim()).filter(Boolean))];
  return terms;
}

export async function readProductPage(filter: ProductListFilter, pageSize: number, afterId?: string): Promise<CatalogProduct[]> {
  const clauses: string[] = [];
  const params: Array<string | number> = [];
  if (filter.categoryId) {
    clauses.push("p.category_id = ?");
    params.push(filter.categoryId);
  }
  if (filter.keyword && filter.keyword.trim()) {
    clauses.push("p.name LIKE ?");
    params.push(likeTerm(filter.keyword.trim()));
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const order = filter.sort === "price-low"
    ? { value: "p.price", anchor: "(SELECT p2.price FROM products p2 WHERE p2.product_id = ?)", direction: "ASC", compare: ">" }
    : filter.sort === "price-high"
      ? { value: "p.price", anchor: "(SELECT p2.price FROM products p2 WHERE p2.product_id = ?)", direction: "DESC", compare: "<" }
      : filter.sort === "rating"
        ? { value: "COALESCE(ROUND(AVG(r.rating), 1), 0)", anchor: "(SELECT COALESCE(ROUND(AVG(r2.rating), 1), 0) FROM product_reviews r2 WHERE r2.product_id = ?)", direction: "DESC", compare: "<" }
        : { value: "internal_rank", anchor: `(SELECT ${internalRankExpr("p2")} FROM products p2 WHERE p2.product_id = ?)`, direction: "DESC", compare: "<" };
  const having = afterId ? `HAVING (${order.value} ${order.compare} ${order.anchor} OR (${order.value} = ${order.anchor} AND p.product_id > ?))` : "";
  if (afterId) params.push(afterId, afterId, afterId);
  const [rows] = await getDbPool().query<ProductRow[]>(`${PRODUCT_SELECT} ${where} ${PRODUCT_GROUP} ${having} ORDER BY ${order.value} ${order.direction}, p.product_id ASC LIMIT ?`, [...params, pageSize + 1]);
  return rows.map(mapProduct);
}
export async function getCatalogProduct(productId: string): Promise<CatalogProduct | null> {
  const [rows] = await getDbPool().query<ProductRow[]>(`${PRODUCT_SELECT} WHERE p.product_id = ? ${PRODUCT_GROUP} LIMIT 1`, [productId]);
  return rows.length ? mapProduct(rows[0]) : null;
}

export async function getCatalogProducts(productIds: string[]): Promise<Map<string, CatalogProduct>> {
  const ids = [...new Set(productIds)];
  if (!ids.length) return new Map();
  const [rows] = await getDbPool().query<ProductRow[]>(`${PRODUCT_SELECT} WHERE p.product_id IN (?) ${PRODUCT_GROUP}`, [ids]);
  return new Map(rows.map((row) => [row.product_id, mapProduct(row)]));
}

type ProductSearchAliasRow = RowDataPacket & { alias: string; canonical_term: string };
export async function readSearchAliases(uniqueTerms: string[]) {
  if (!uniqueTerms.length) return [];
  const placeholders = uniqueTerms.map(() => "?").join(", ");
  const [rows] = await getDbPool().query<ProductSearchAliasRow[]>(
    `SELECT alias, canonical_term
       FROM product_search_aliases
      WHERE is_active = TRUE
        AND (alias IN (${placeholders}) OR canonical_term IN (${placeholders}))`,
    [...uniqueTerms, ...uniqueTerms]
  );
  return rows.map(row => ({ alias: row.alias, canonicalTerm: row.canonical_term }));
}
export async function readCandidateBatch(intent: ProductSearchIntent, termGroups: string[][], limit: number, afterId?: string): Promise<CatalogProduct[]> {
  const { sql, params } = buildIntentWhere(intent, termGroups);
  const rank = internalRankExpr("p2");
  const having = afterId
    ? `HAVING (internal_rank < (SELECT ${rank} FROM products p2 WHERE p2.product_id = ?) OR (internal_rank = (SELECT ${rank} FROM products p2 WHERE p2.product_id = ?) AND p.product_id > ?))`
    : "";
  const [rows] = await getDbPool().query<ProductRow[]>(
    `${PRODUCT_SELECT} ${sql} ${PRODUCT_GROUP} ${having} ORDER BY internal_rank DESC, p.product_id ASC LIMIT ?`,
    [...params, ...(afterId ? [afterId, afterId, afterId] : []), limit]);
  return rows.map(mapProduct);
}

export const productRepository = { get: getCatalogProduct, getMany: getCatalogProducts, page: readProductPage, aliases: readSearchAliases, exactTerms: findExactCatalogTerms, batch: readCandidateBatch };
