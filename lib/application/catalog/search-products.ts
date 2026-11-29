import type { ProductSearchIntent, ProductSearchPage } from "@/lib/domain/catalog/types";
import type { CatalogPort } from "@/lib/ports/catalog";
import type { AssessedProduct } from "@/lib/domain/catalog/condition-assessment";
import { normalizeSearchConstraints } from "@/lib/intent/search-constraints";
import { describeSearchClarification, matchesNumericConstraint } from "@/lib/domain/catalog/spec-matching";
import { productDifferences } from "@/lib/domain/catalog/product-differences";
export function createCatalogSearch(repository: CatalogPort, assess: (products: import("@/lib/domain/catalog/types").CatalogProduct[], intent: ProductSearchIntent, retain?: boolean) => Promise<AssessedProduct[]>) {
type ClarificationData = {
  unresolvedRequired: string[];
  unresolvedPreferences: string[];
  pendingSlot?: AssessedProduct["pendingSlot"];
};
async function expandSearchTermGroups(terms: string[]): Promise<string[][]> {
  const uniqueTerms = [...new Set(terms.map((term) => term.trim()).filter(Boolean))].slice(0, 12);
  if (!uniqueTerms.length) return [];
  const rows = await repository.aliases(uniqueTerms);
  const variants = new Map(uniqueTerms.map((term) => [term, new Set([term])]));
  for (const row of rows) {
    for (const term of uniqueTerms) {
      if (row.alias === term || row.canonicalTerm === term) {
        variants.get(term)?.add(row.alias);
        variants.get(term)?.add(row.canonicalTerm);
      }
    }
  }
  return uniqueTerms.map((term) => [...(variants.get(term) ?? new Set([term]))]);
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

async function searchCatalogProducts(
  intent: ProductSearchIntent,
  pageSize: number,
  cursor?: string
): Promise<ProductSearchPage & { clarificationData?: ClarificationData }> {
  intent = normalizeSearchConstraints(intent);
  const searchTerms = tokenizeTerms([
    ...intent.keywords,
    ...(intent.category ? [intent.category] : []),
  ]);
  const termGroups = await expandSearchTermGroups(searchTerms);
  let decoded = decodeCursor(cursor);
  const structured = !!(intent.numericConstraints?.length || intent.requiredConditions?.length);
  const batchSize = structured ? Math.max(100, pageSize + 1) : pageSize + 1;
  const matches: AssessedProduct[] = [];
  while (matches.length <= pageSize) {
    const rows = await repository.batch(intent, termGroups, batchSize, decoded?.productId);
    const numericMatches = rows
      .filter((product) =>
        (intent.numericConstraints ?? []).every((constraint) =>
          matchesNumericConstraint(product, constraint)
        )
      );
    const assessed = await assess(numericMatches, intent);
    for (const match of assessed) {
      matches.push(match);
      if (matches.length > pageSize) break;
    }
    if (matches.length > pageSize || rows.length < batchSize) break;
    decoded = { productId: rows[rows.length - 1].id };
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
          clarificationData: {
            unresolvedRequired: candidate.unresolvedRequired ?? candidate.unresolved,
            unresolvedPreferences: candidate.unresolvedPreferences ?? [],
            ...(candidate.pendingSlot ? { pendingSlot: candidate.pendingSlot } : {}),
          },
        }
      : {}),
  };
}

async function searchShoppingProducts(
  intent: ProductSearchIntent
): Promise<ProductSearchPage & { clarificationData?: ClarificationData }> {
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
  let after: string | undefined;
  let alternative: (ProductSearchPage & { clarificationData?: ClarificationData }) | undefined;
  for (;;) {
    const rows = await repository.batch(subject, groups, 100, after);
    const assessed = await assess(
      rows.filter((product) => product.stock >= (intent.quantity ?? 1)),
      intent,
      true
    );
    for (const match of assessed) {
      const differences = [
        ...productDifferences(match.product, intent),
        ...(match.differences ?? []),
      ];
      const result: ProductSearchPage & { clarificationData?: ClarificationData } = {
        products: [match.product],
        nextCursor: null,
        differences,
        clarificationData: {
          unresolvedRequired: match.unresolvedRequired ?? [],
          unresolvedPreferences: match.unresolvedPreferences ?? [],
        },
      };
      if (!differences.length) return result;
      alternative ??= result;
    }
    if (rows.length < 100) break;
    after = rows[rows.length - 1].id;
  }
  return alternative ?? { products: [], nextCursor: null };
}

const stripClarificationData = (result: ProductSearchPage & { clarificationData?: ClarificationData }): ProductSearchPage => {
  const page = { ...result };
  delete page.clarificationData;
  return page;
};
return {
  search: async (...args: Parameters<typeof searchCatalogProducts>) => stripClarificationData(await searchCatalogProducts(...args)),
  searchForShopping: async (...args: Parameters<typeof searchShoppingProducts>) => stripClarificationData(await searchShoppingProducts(...args)),
  searchForAssistant: searchCatalogProducts,
  searchForShoppingAssistant: searchShoppingProducts,
};
}
