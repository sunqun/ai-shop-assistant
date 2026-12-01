import { NextResponse } from "next/server";
import { z } from "zod";
import { flashSaleUseCases } from "@/lib/composition";
import { flashSaleResponse, toFlashSaleDto } from "@/lib/http/flash-sale";
import { withRequestContext } from "@/lib/http/request";
import { errorResponse } from "@/lib/http/errors";

export const runtime = "nodejs";
const idSchema = z.string().uuid();

export const POST = withRequestContext(async (request: Request, context: { params: Promise<{ reservationId: string }> }) =>
  flashSaleResponse(request, async (userid) => {
    const parsed = idSchema.safeParse((await context.params).reservationId);
    if (!parsed.success) return errorResponse(400, "INVALID_RESERVATION_ID", "预约编号无效。");
    return NextResponse.json({ reservation: toFlashSaleDto(await flashSaleUseCases.cancel(userid, parsed.data)) });
  }));
