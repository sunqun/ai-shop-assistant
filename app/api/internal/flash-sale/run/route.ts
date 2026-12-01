import { NextResponse } from "next/server";
import { flashSaleUseCases } from "@/lib/composition";
import { isFlashSaleWorker } from "@/lib/auth/flash-sale-worker";
import { withRequestContext } from "@/lib/http/request";
import { errorResponse, flashSaleFailure } from "@/lib/http/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export const POST = withRequestContext(async (request: Request) => {
  if (!process.env.FLASH_SALE_WORKER_SECRET || process.env.FLASH_SALE_WORKER_SECRET.length < 32)
    return errorResponse(503, "FLASH_SALE_WORKER_UNCONFIGURED", "后台执行器尚未配置。");
  if (!isFlashSaleWorker(request)) return errorResponse(401, "UNAUTHENTICATED", "执行器认证失败。");
  try {
    return NextResponse.json(await flashSaleUseCases.runDue());
  } catch (error) {
    return flashSaleFailure(error);
  }
});
