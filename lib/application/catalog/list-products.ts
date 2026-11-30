import type { CatalogPort } from "@/lib/ports/catalog";
import type { ProductListFilter } from "@/lib/domain/catalog/types";
export class ProductPageError extends Error {}
export async function listProductPage(repository: CatalogPort, filter: ProductListFilter = {}, pageSize = 20, cursor?: string) {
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
  const rows = await repository.page(filter, pageSize, afterId);
  const visible = rows.slice(0, pageSize);
  return { products: visible, nextCursor: rows.length > pageSize && visible.length
    ? Buffer.from(JSON.stringify({ kind: "storefront", productId: visible[visible.length - 1].id, scope })).toString("base64url") : null };
}
