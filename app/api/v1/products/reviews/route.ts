import { withRequestContext } from "@/lib/http/request";
import { resolveOptionalScope } from "@/lib/auth/oauth-server";
import { productIdSchema, reviewIdSchema } from "@/lib/http/schemas/catalog";
import { productReviewsFailure } from "@/lib/http/errors";
import { NextResponse } from "next/server";
import { catalogUseCases } from "@/lib/composition/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withRequestContext(async function(request: Request) {
  const scope = await resolveOptionalScope(request, "reviews:read");
  if (scope === "unauthorized") return NextResponse.json({ code: "UNAUTHENTICATED", message: "认证失败。" }, { status: 401 });
  if (scope === "forbidden") return NextResponse.json({ code: "FORBIDDEN", message: "缺少所需权限。" }, { status: 403 });
  const url = new URL(request.url);
  const productId = url.searchParams.get("productId")?.trim() ?? "";
  if (!productIdSchema.safeParse(productId).success) {
    return NextResponse.json(
      { code: "PRODUCT_ID_REQUIRED", message: "缺少商品 ID。" },
      { status: 400 }
    );
  }
  // 评论分页由服务端限制上限，防止一次请求拉取无界数据。
  const pageSize = Math.min(
    100,
    Math.max(1, Math.floor(Number(url.searchParams.get("pageSize")) || 20))
  );
  const cursor = url.searchParams.get("cursor") || undefined;
  try {
    if (!(await catalogUseCases.get(productId))) {
      return NextResponse.json(
        { code: "PRODUCT_NOT_FOUND", message: "商品不存在。" },
        { status: 404 }
      );
    }
    const reviewId = url.searchParams.get("reviewId");
    if (reviewId) {
      if (!reviewIdSchema.safeParse(reviewId).success)
        return NextResponse.json(
          { code: "INVALID_REVIEW_ID", message: "评论编号无效。" },
          { status: 400 }
        );
      const review = await catalogUseCases.review(productId, reviewId);
      return review
        ? NextResponse.json({ review })
        : NextResponse.json(
            { code: "REVIEW_NOT_FOUND", message: "评论已不存在或不可读取。" },
            { status: 404 }
          );
    }
    const page = await catalogUseCases.reviews(productId, pageSize, cursor);
    return NextResponse.json(page);
  } catch (error) { return productReviewsFailure(error); }
});
