import type { RowDataPacket } from "mysql2/promise";
import { getDbPool } from "@/lib/repository/db";
import type { ProductSearchIntent, ProductSearchPage } from "./types";
import {
  internalRankExpr,
  likeTerm,
  mapProduct,
  PRODUCT_GROUP,
  PRODUCT_SELECT,
  type ProductRow,
} from "./shared";
import { normalizeSearchConstraints } from "@/lib/intent/search-constraints";
import { describeSearchClarification, matchesNumericConstraint } from "./spec-matching";
import { assessCatalogConditions, type AssessedProduct } from "./condition-assessment";
import { productDifferences } from "./product-differences";

type ProductSearchAliasRow = RowDataPacket & { alias: string; canonical_term: string };

async function expandSearchTermGroups(terms: string[]): Promise<string[][]> {
  const uniqueTerms = [...new Set(terms.map((term) => term.trim()).filter(Boolean))].slice(0, 12);
  if (!uniqueTerms.length) return [];
  const placeholders = uniqueTerms.map(() => "?").join(", ");
  const [rows] = await getDbPool().query<ProductSearchAliasRow[]>(
    `SELECT alias, canonical_term
       FROM product_search_aliases
      WHERE is_active = TRUE
        AND (alias IN (${placeholders}) OR canonical_term IN (${placeholders}))`,
    [...uniqueTerms, ...uniqueTerms]
  );
  const variants = new Map(uniqueTerms.map((term) => [term, new Set([term])]));
  for (const row of rows) {
    for (const term of uniqueTerms) {
      if (row.alias === term || row.canonical_term === term) {
        variants.get(term)?.add(row.alias);
        variants.get(term)?.add(row.canonical_term);
      }
    }
  }
  return uniqueTerms.map((term) => [...(variants.get(term) ?? new Set([term]))]);
}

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

function encodeCursor(productId: string): string {
  return Buffer.from(JSON.stringify({ productId }), "utf8").toString("base64url");
}

function decodeCursor(cursor: string | undefined): { productId: string } | null {
  if (!cursor) return null;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (
      parsed &&
      typeof parsed === "object" &&
      "productId" in parsed &&
      typeof parsed.productId === "string"
    )
      return parsed as { productId: string };
  } catch {
    return null;
  }
  return null;
}

function tokenizeTerms(terms: string[]): string[] {
  const out: string[] = [];
  for (const term of terms)
    for (const token of term.trim().split(/\s+/u)) if (token) out.push(token);
  return [...new Set(out)];
}

export async function searchCatalogProducts(
  intent: ProductSearchIntent,
  pageSize: number,
  cursor?: string
): Promise<ProductSearchPage> {
  intent = normalizeSearchConstraints(intent);
  const searchTerms = tokenizeTerms([
    ...intent.keywords,
    ...(intent.category ? [intent.category] : []),
  ]);
  const termGroups = await expandSearchTermGroups(searchTerms);
  const { sql, params } = buildIntentWhere(intent, termGroups);
  let decoded = decodeCursor(cursor);
  const structured = !!(intent.numericConstraints?.length || intent.requiredConditions?.length);
  const batchSize = structured ? Math.max(100, pageSize + 1) : pageSize + 1;
  const matches: AssessedProduct[] = [];
  while (matches.length <= pageSize) {
    const cursorRank = internalRankExpr("p2");
    const havingSql = decoded
      ? `HAVING (internal_rank < (SELECT ${cursorRank} FROM products p2 WHERE p2.product_id = ?) OR (internal_rank = (SELECT ${cursorRank} FROM products p2 WHERE p2.product_id = ?) AND p.product_id > ?))`
      : "";
    const cursorParams = decoded ? [decoded.productId, decoded.productId, decoded.productId] : [];
    const [rows] = await getDbPool().query<ProductRow[]>(
      `${PRODUCT_SELECT} ${sql} ${PRODUCT_GROUP} ${havingSql} ORDER BY internal_rank DESC, p.product_id ASC LIMIT ?`,
      [...params, ...cursorParams, batchSize]
    );
    const numericMatches = rows
      .map(mapProduct)
      .filter((product) =>
        (intent.numericConstraints ?? []).every((constraint) =>
          matchesNumericConstraint(product, constraint)
        )
      );
    const assessed = await assessCatalogConditions(numericMatches, intent);
    for (const match of assessed) {
      matches.push(match);
      if (matches.length > pageSize) break;
    }
    if (matches.length > pageSize || rows.length < batchSize) break;
    decoded = { productId: rows[rows.length - 1].product_id };
  }
  const hasMore = matches.length > pageSize;
  const pageMatches = matches.slice(0, pageSize);
  const products = pageMatches.map((match) => match.product);
  const last = products.at(-1);
  const candidate = pageMatches.find((match) => match.product.stock > 0);
  let clarification = describeSearchClarification(
    candidate?.product,
    intent,
    candidate?.unresolved ?? []
  );
  if (clarification && candidate?.pendingSlot)
    clarification = `${clarification} ${candidate.pendingSlot.question}`;
  if (
    clarification &&
    !candidate?.unresolvedRequired?.length &&
    !intent.unresolvedConditions?.length
  )
    clarification += " 如果接受这款商品的现有规格，可回复“就它吧”。";
  return {
    products,
    nextCursor: hasMore && last ? encodeCursor(last.id) : null,
    ...(clarification ? { clarification } : {}),
    ...(candidate
      ? {
          clarificationContext: {
            unresolvedRequired: candidate.unresolvedRequired ?? candidate.unresolved,
            unresolvedPreferences: candidate.unresolvedPreferences ?? [],
            ...(candidate.pendingSlot ? { pendingSlot: candidate.pendingSlot } : {}),
          },
        }
      : {}),
  };
}

export async function searchShoppingProducts(
  intent: ProductSearchIntent
): Promise<ProductSearchPage> {
  intent = normalizeSearchConstraints(intent);
  if (intent.unresolvedConditions?.length)
    return {
      products: [],
      nextCursor: null,
      clarification: intent.unresolvedConditions.join("；"),
    };
  if (!intent.keywords.length && !intent.category && !intent.productIds?.length)
    return {
      products: [],
      nextCursor: null,
      clarification: "请说明要购买的商品类型，不能仅凭品牌或预算选择其他品类。",
    };
  const terms = tokenizeTerms([...intent.keywords, ...(intent.category ? [intent.category] : [])]);
  const groups = await expandSearchTermGroups(terms);
  const subject: ProductSearchIntent = {
    keywords: intent.keywords,
    category: intent.category,
    productIds: intent.productIds,
    inStockOnly: true,
  };
  const { sql, params } = buildIntentWhere(subject, groups);
  let after: string | undefined;
  let alternative: ProductSearchPage | undefined;
  for (;;) {
    const rank = internalRankExpr("p2");
    const having = after
      ? `HAVING (internal_rank < (SELECT ${rank} FROM products p2 WHERE p2.product_id = ?) OR (internal_rank = (SELECT ${rank} FROM products p2 WHERE p2.product_id = ?) AND p.product_id > ?))`
      : "";
    const [rows] = await getDbPool().query<ProductRow[]>(
      `${PRODUCT_SELECT} ${sql} ${PRODUCT_GROUP} ${having} ORDER BY internal_rank DESC, p.product_id ASC LIMIT ?`,
      [...params, ...(after ? [after, after, after] : []), 100]
    );
    const assessed = await assessCatalogConditions(
      rows.map(mapProduct).filter((product) => product.stock >= (intent.quantity ?? 1)),
      intent,
      true
    );
    for (const match of assessed) {
      const differences = [
        ...productDifferences(match.product, intent),
        ...(match.differences ?? []),
      ];
      const result: ProductSearchPage = {
        products: [match.product],
        nextCursor: null,
        differences,
        clarificationContext: {
          unresolvedRequired: match.unresolvedRequired ?? [],
          unresolvedPreferences: match.unresolvedPreferences ?? [],
        },
      };
      if (!differences.length) return result;
      alternative ??= result;
    }
    if (rows.length < 100) break;
    after = rows[rows.length - 1].product_id;
  }
  return alternative ?? { products: [], nextCursor: null };
}
