import type { CatalogProduct, ProductSearchIntent } from "@/lib/domain/catalog/types";
import { checkLiteralCondition } from "./spec-matching";
import { normalizeMeasurement, readMeasurements } from "./measurement";
import type { NumericDialogueSlot } from "./types";
// 单条条件的评估结论。
type Verdict = "matched" | "contradicted" | "unknown";

// 评估后的商品：附带其身上无法核实（unresolved）的条件文本。
export type AssessedProduct = {
  product: CatalogProduct;
  unresolved: string[];
  unresolvedRequired?: string[];
  unresolvedPreferences?: string[];
  pendingSlot?: NumericDialogueSlot;
  differences?: import("@/lib/domain/catalog/types").ProductDifference[];
};

export type ConditionAssessment = { productId: string; conditionId: string; verdict: Verdict; evidence: string; slot?: { attribute: string; operator: "gte" | "lte" | "eq"; unit: string } };
export function prepareCatalogAssessment(products: CatalogProduct[], intent: ProductSearchIntent) {
  // 合并必选条件与偏好为统一的条件列表；required 标记用于后续是否排除商品。
  const conditions = [
    ...(intent.requiredConditions ?? []).map((text, index) => ({
      id: `required:${index}`,
      text,
      required: true,
    })),
    ...(intent.preferences ?? []).map((text, index) => ({
      id: `preference:${index}`,
      text,
      required: false,
    })),
  ];
  const verdicts = new Map<string, Verdict>();
  const slots = new Map<string, NumericDialogueSlot>();
  // 同名布尔规格可以直接判定；自由文本和无法判定的条件进入 pending，由模型结合原文评估。
  const pending = products.flatMap((product) =>
    conditions.flatMap((condition) => {
      const literal = checkLiteralCondition(product, condition.text);
      verdicts.set(`${product.id}/${condition.id}`, literal);
      return literal === "unknown"
        ? [{ productId: product.id, conditionId: condition.id }]
        : [];
    }),
  );
  return { products, intent, conditions, pending, verdicts, slots };
}
export function completeCatalogAssessment(prepared: ReturnType<typeof prepareCatalogAssessment>, assessments: ConditionAssessment[], retainMismatches = false): AssessedProduct[] {
  const { products, intent, conditions, pending, verdicts, slots } = prepared;
  // 无任何条件时，仅携带意图中已有的 unresolvedConditions 原样返回。
  if (!conditions.length)
    return products.map((product) => ({
      product,
      unresolved: intent.unresolvedConditions ?? [],
      unresolvedRequired: intent.unresolvedConditions ?? [],
      unresolvedPreferences: [],
    }));
      const allowed = new Set(
        pending.map((item) => `${item.productId}/${item.conditionId}`),
      );
      const seen = new Set<string>();
      for (const item of assessments) {
        const key = `${item.productId}/${item.conditionId}`;
        // 忽略模型返回的越界/无关评估项。
        if (!allowed.has(key)) continue;
        // 同一项重复评估视为不可信，降级为 unknown。
        if (seen.has(key)) {
          verdicts.set(key, "unknown");
          slots.delete(key);
          continue;
        }
        seen.add(key);
        const product = products.find(
          (candidate) => candidate.id === item.productId,
        )!;
        if (
          item.verdict === "unknown" &&
          item.slot &&
          Object.prototype.hasOwnProperty.call(
            product.specs,
            item.slot.attribute,
          )
        ) {
          const dimension = normalizeMeasurement(1, item.slot.unit).dimension;
          if (
            readMeasurements(product.specs[item.slot.attribute]).some(
              (measurement) => measurement.dimension === dimension,
            )
          ) {
            const condition = conditions.find(
              (candidate) => candidate.id === item.conditionId,
            )!;
            const bound =
              item.slot.operator === "gte"
                ? "最低要求"
                : item.slot.operator === "lte"
                  ? "最高限制"
                  : "具体数值";
            slots.set(key, {
              kind: "number",
              condition: condition.text,
              ...item.slot,
              question: `请问“${item.slot.attribute}”的${bound}是多少（${item.slot.unit}）？`,
            });
          }
        }
        // 允许引用证据的来源：商品描述 + 各规格键值（多种拼写形式）。
        const evidence = [
          product.description,
          ...Object.entries(product.specs).flatMap(([name, value]) => [
            String(value),
            `${name}：${value}`,
            `${name}: ${value}`,
          ]),
        ];
        // 仅接受 non-unknown 且证据确实存在于商品信息原文中的结论，防止模型编造证据。
        if (
          item.verdict !== "unknown" &&
          item.evidence.trim() &&
          evidence.some((source) => source.includes(item.evidence))
        )
          verdicts.set(key, item.verdict);
      }
  return products.flatMap((product) => {
    // 必选条件被判定 contradicted 的商品直接排除。
    if (
      !retainMismatches &&
      conditions.some(
        (condition) =>
          condition.required &&
          verdicts.get(`${product.id}/${condition.id}`) === "contradicted",
      )
    )
      return [];
    // 汇总该商品上所有未匹配（unknown / contradicted 的偏好）的条件文本。
    const unresolved = conditions
      .filter((condition) => {
        const verdict = verdicts.get(`${product.id}/${condition.id}`);
        return verdict !== "matched";
      })
      .map((condition) => condition.text);
    const unresolvedRequired = [
      ...conditions
        .filter(
          (condition) =>
            condition.required &&
            verdicts.get(`${product.id}/${condition.id}`) !== "matched",
        )
        .map((condition) => condition.text),
      ...(intent.unresolvedConditions ?? []),
    ];
    const unresolvedPreferences = conditions
      .filter(
        (condition) =>
          !condition.required &&
          verdicts.get(`${product.id}/${condition.id}`) !== "matched",
      )
      .map((condition) => condition.text);
    const pendingSlot = conditions
      .filter(
        (condition) =>
          verdicts.get(`${product.id}/${condition.id}`) === "unknown",
      )
      .map((condition) => slots.get(`${product.id}/${condition.id}`))
      .find(Boolean);
    return [
      {
        product,
        unresolved: [
          ...new Set([...unresolved, ...(intent.unresolvedConditions ?? [])]),
        ],
        unresolvedRequired,
        unresolvedPreferences,
        differences: conditions
          .filter(
            (condition) =>
              verdicts.get(`${product.id}/${condition.id}`) !== "matched",
          )
          .map((condition) => ({
            requirement: condition.text,
            actual:
              verdicts.get(`${product.id}/${condition.id}`) === "contradicted"
                ? Object.entries(product.specs)
                    .map(([name, value]) => `${name}：${value}`)
                    .join("，") || product.description
                : "现有商品信息无法核实该要求",
            status:
              verdicts.get(`${product.id}/${condition.id}`) === "contradicted"
                ? ("not_met" as const)
                : ("unverified" as const),
          })),
        ...(pendingSlot ? { pendingSlot } : {}),
      },
    ];
  });
}
