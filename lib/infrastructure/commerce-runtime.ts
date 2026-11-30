import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { deriveUserCartId } from "@/lib/infrastructure/cart-session";
import type { CommerceRuntime } from "@/lib/ports/commerce";

export const commerceRuntime: CommerceRuntime = {
  cartId: deriveUserCartId,
  hash: (value) => createHash("sha256").update(value).digest("hex"),
  id: randomUUID,
  token: () => randomBytes(32).toString("base64url"),
  now: Date.now,
};
