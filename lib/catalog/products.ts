import { getDbPool } from "@/lib/repository/db";
import type { RowDataPacket } from "mysql2/promise";
import type { CatalogProduct, ProductListFilter } from "./types";
import { internalRankExpr, likeTerm, mapProduct, PRODUCT_GROUP, PRODUCT_SELECT, type ProductRow } from "./shared";
import { searchCatalogProducts } from "./product-search";

export { searchCatalogProducts, searchShoppingProducts } from "./product-search";

export async function findExactCatalogSubject(subject: string): Promise<string | null> {
  const [rows] = await getDbPool().query<Array<RowDataPacket & { canonical_term?: string | null }>>(
    `SELECT canonical_term FROM product_search_aliases WHERE is_active = TRUE AND (alias = ? OR canonical_term = ?)
     UNION SELECT name AS canonical_term FROM products WHERE name = ? LIMIT 2`,
    [subject, subject, subject]
  );
  const terms = [...new Set(rows.map((row) => String(row.canonical_term ?? "").trim()).filter(Boolean))];
  return terms.length === 1 ? terms[0] : null;
}

// 返回前 100 件商品（空意图、不限条件），供目录页/默认列表使用。
export async function listCatalogProducts(): Promise<CatalogProduct[]> {
  return (await searchCatalogProducts({ keywords: [], inStockOnly: false }, 100)).products;
}

export class ProductPageError extends Error {}

// 桌面列表采用稳定 keyset 分页；游标绑定当前筛选和排序且不包含内部推荐分。
export async function listProductPage(filter: ProductListFilter = {}, pageSize = 20, cursor?: string): Promise<{ products: CatalogProduct[]; nextCursor: string | null }> {
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new ProductPageError("INVALID_PAGE_SIZE");
  const scope = { categoryId: filter.categoryId ?? "", keyword: filter.keyword?.trim() ?? "", sort: filter.sort ?? "recommended" };
  let afterId: string | undefined;
  if (cursor) {
    try {
      const decoded: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
      if (!decoded || typeof decoded !== "object" || !("kind" in decoded) || decoded.kind !== "storefront" || !("productId" in decoded) || typeof decoded.productId !== "string" || !/^[A-Za-z0-9._-]{1,100}$/u.test(decoded.productId) || !("scope" in decoded) || JSON.stringify(decoded.scope) !== JSON.stringify(scope)) throw new Error("scope");
      afterId = decoded.productId;
    } catch {
      throw new ProductPageError("INVALID_PRODUCT_CURSOR");
    }
  }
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
  const order = scope.sort === "price-low"
    ? { value: "p.price", anchor: "(SELECT p2.price FROM products p2 WHERE p2.product_id = ?)", direction: "ASC", compare: ">" }
    : scope.sort === "price-high"
      ? { value: "p.price", anchor: "(SELECT p2.price FROM products p2 WHERE p2.product_id = ?)", direction: "DESC", compare: "<" }
      : scope.sort === "rating"
        ? { value: "COALESCE(ROUND(AVG(r.rating), 1), 0)", anchor: "(SELECT COALESCE(ROUND(AVG(r2.rating), 1), 0) FROM product_reviews r2 WHERE r2.product_id = ?)", direction: "DESC", compare: "<" }
        : { value: "internal_rank", anchor: `(SELECT ${internalRankExpr("p2")} FROM products p2 WHERE p2.product_id = ?)`, direction: "DESC", compare: "<" };
  const having = afterId ? `HAVING (${order.value} ${order.compare} ${order.anchor} OR (${order.value} = ${order.anchor} AND p.product_id > ?))` : "";
  if (afterId) params.push(afterId, afterId, afterId);
  const [rows] = await getDbPool().query<ProductRow[]>(`${PRODUCT_SELECT} ${where} ${PRODUCT_GROUP} ${having} ORDER BY ${order.value} ${order.direction}, p.product_id ASC LIMIT ?`, [...params, pageSize + 1]);
  const visible = rows.slice(0, pageSize);
  return {
    products: visible.map(mapProduct),
    nextCursor: rows.length > pageSize && visible.length
      ? Buffer.from(JSON.stringify({ kind: "storefront", productId: visible[visible.length - 1].product_id, scope })).toString("base64url")
      : null,
  };
}

export async function listProducts(filter: ProductListFilter = {}): Promise<CatalogProduct[]> {
  return (await listProductPage(filter, 100)).products;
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
