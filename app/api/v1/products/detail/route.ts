import { withRequestContext } from "@/lib/http/request";
import { productIdSchema } from "@/lib/http/schemas/catalog";
import { productDetailFailure } from "@/lib/http/errors";
import { NextResponse } from "next/server";
import { catalogUseCases } from "@/lib/composition/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withRequestContext(async function(request: Request) {
  const url = new URL(request.url);
  const productId = url.searchParams.get("productId")?.trim() ?? "";
  if (!productIdSchema.safeParse(productId).success) {
    return NextResponse.json(
      { code: "PRODUCT_ID_REQUIRED", message: "缺少商品 ID。" },
      { status: 400 }
    );
  }

  // 评论列表由服务端限制上限，防止一次请求拉取无界数据。
  const pageSize = Math.min(50, Math.max(1, Number(url.searchParams.get("pageSize")) || 20));

  try {
    const product = await catalogUseCases.get(productId);
    if (!product) {
      return NextResponse.json(
        { code: "PRODUCT_NOT_FOUND", message: "商品不存在。" },
        { status: 404 }
      );
    }
    const page = await catalogUseCases.reviews(productId, pageSize);
    return NextResponse.json({ product, reviews: page.reviews, nextCursor: page.nextCursor });
  } catch (error) { return productDetailFailure(error); }
});
