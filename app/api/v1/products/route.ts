import { withRequestContext } from "@/lib/http/request";
import { productQuerySchema, productIdsSchema } from "@/lib/http/schemas/catalog";
import { productListFailure } from "@/lib/http/errors";
import { NextResponse } from "next/server";
import { catalogUseCases } from "@/lib/composition/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withRequestContext(async function(request: Request) {
  const { searchParams } = new URL(request.url);
  const parsed = productQuerySchema.safeParse({categoryId:searchParams.get("categoryId")??undefined, keyword:searchParams.get("keyword")??undefined, sort:searchParams.get("sort")??undefined, pageSize:searchParams.get("pageSize")??undefined, cursor:searchParams.get("cursor")??undefined});
  if(!parsed.success) return NextResponse.json({code:"INVALID_PRODUCT_QUERY",message:"商品分页参数无效。"},{status:400});
  const {categoryId,keyword,sort,pageSize,cursor}=parsed.data;
  try {
    const ids = searchParams.get("ids");
    if (ids !== null) {
      const productIds = [...new Set(ids.split(","))];
      if(!productIdsSchema.safeParse(productIds).success) return NextResponse.json({code:"INVALID_PRODUCT_IDS",message:"商品编号无效。"},{status:400});
      return NextResponse.json({ products: [...(await catalogUseCases.getMany(productIds)).values()], nextCursor: null });
    }
    return NextResponse.json(await catalogUseCases.listPage({ categoryId, keyword, sort }, pageSize, cursor));
  } catch (error) { return productListFailure(error); }
});
