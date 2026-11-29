import { z } from "zod";
export const actionSchema = z.enum([
  "advance",
  "cancel",
  "confirm",
  "retry-link",
  "recover",
  "resume-after-reviews",
]);
export const confirmationSchema = z
  .object({ cartVersion: z.number().int().positive(), quoteId: z.string().uuid() })
  .strict();
