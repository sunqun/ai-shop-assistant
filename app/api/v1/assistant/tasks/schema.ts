import { z } from "zod";
export const schema = z
  .object({
    query: z.string().trim().min(1).max(1000),
    idempotencyKey: z.string().uuid(),
  })
  .strict();
