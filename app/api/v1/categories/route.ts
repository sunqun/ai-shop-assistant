import { withRequestContext } from "@/lib/http/request";
import { categoryFailure } from "@/lib/http/errors";
import { NextResponse } from "next/server";
import { catalogUseCases } from "@/lib/composition/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withRequestContext(async function() {
  try {
    const categories = await catalogUseCases.categories();
    return NextResponse.json({ categories });
  } catch (error) { return categoryFailure(error); }
});
