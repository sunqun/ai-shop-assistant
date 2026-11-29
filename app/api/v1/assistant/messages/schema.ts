import { z } from "zod";
export const schema = z
  .object({
    query: z.string().trim().min(1).max(1000),
    idempotencyKey: z.string().uuid(),
    taskId: z.string().uuid().optional(),
    quote: z
      .object({ quoteId: z.string().min(1).max(100), cartVersion: z.number().int().nonnegative() })
      .strict()
      .optional(),
  })
  .strict();
