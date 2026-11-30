import { z } from "zod";
export const productIdSchema = z.string().trim().min(1);
export const reviewIdSchema = z.string().regex(/^\d{1,20}$/u);
export const productIdsSchema = z
  .array(z.string().regex(/^[A-Za-z0-9._-]{1,100}$/u))
  .min(1)
  .max(100);
export const productQuerySchema = z.object({
  categoryId: z.string().max(100).optional(),
  keyword: z.string().max(200).optional(),
  sort: z.enum(["recommended", "price-low", "price-high", "rating"]).default("recommended"),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(2000).optional(),
});
export const searchRequestSchema = z.object({
  query: z.string().refine((value) => !!value.trim()),
  pageSize: z
    .unknown()
    .transform((value) => Math.min(100, Math.max(1, Number(value) || 20)))
    .refine(Number.isInteger)
    .default(20),
  cursor: z
    .unknown()
    .transform((value) => (typeof value === "string" && value.length < 500 ? value : undefined))
    .optional(),
  sessionId: z
    .unknown()
    .transform((value) => (typeof value === "string" && value.length < 200 ? value : undefined))
    .optional(),
});
