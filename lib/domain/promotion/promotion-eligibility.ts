import type { PromotionFacts } from "@/lib/domain/commerce/models";

export function promotionAAvailable(facts: Pick<PromotionFacts, "consumedPromotions">) {
  return !facts.consumedPromotions.some(
    (promotion) => promotion === "A+B" || promotion === "A+B+C"
  );
}

export function promotionCEligible(facts: Pick<PromotionFacts, "ownsTask" | "mcpAuthorized">) {
  return facts.mcpAuthorized || facts.ownsTask;
}
