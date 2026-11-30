import type { CommerceDependencies } from "@/lib/ports/commerce";
import type { TransactionContext } from "@/lib/ports/transaction";
import type { CartSource } from "@/lib/domain/commerce/models";
import {
  CartServiceError,
  OrderServiceError,
  QuoteServiceError,
} from "@/lib/domain/commerce/errors";

export function cartIdFor(
  deps: CommerceDependencies,
  userid: string,
  source: CartSource,
  kind: "cart" | "quote" | "order"
) {
  try {
    return deps.runtime.cartId(userid, source);
  } catch {
    if (kind === "cart") throw new CartServiceError("CART_SESSION_UNAVAILABLE");
    if (kind === "quote") throw new QuoteServiceError("CART_SESSION_UNAVAILABLE");
    throw new OrderServiceError("CART_SESSION_UNAVAILABLE");
  }
}

export async function promotionFacts(
  deps: CommerceDependencies,
  tx: TransactionContext,
  userid: string,
  taskId?: string | null,
  mcpAuthorized = false
) {
  return {
    consumedPromotions: await deps.facts.consumedPromotions(tx, userid),
    ownsTask: taskId ? await deps.facts.ownsTask(tx, userid, taskId) : false,
    mcpAuthorized,
  };
}
