import { NextResponse } from "next/server";
import { flashSaleUseCases } from "@/lib/composition";
import { flashSaleResponse, toFlashSaleDto } from "@/lib/http/flash-sale";
import { withRequestContext } from "@/lib/http/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withRequestContext(async (request: Request) =>
  flashSaleResponse(request, async (userid) => NextResponse.json({
    reservations: (await flashSaleUseCases.list(userid)).map(toFlashSaleDto),
  }, { headers: { "Cache-Control": "no-store" } })));
