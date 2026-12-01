import "server-only";
import { timingSafeEqual } from "node:crypto";

export function isFlashSaleWorker(request: Request): boolean {
  const secret = process.env.FLASH_SALE_WORKER_SECRET;
  if (!secret || secret.length < 32) return false;
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
