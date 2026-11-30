import { withRequestContext } from "@/lib/http/request";
import { NextResponse } from "next/server";
import { enrollClientSchema } from "@/lib/http/schemas/oauth";
import { oauthUseCases } from "@/lib/composition";
import { oauthError, oauthFailure } from "@/lib/http/errors";

export const runtime = "nodejs";

export const POST = withRequestContext(async function (request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = enrollClientSchema.safeParse(body ?? {});
  if (!parsed.success) return oauthError(400, "invalid_request", "请求参数无效。");
  try {
    const result = await oauthUseCases.enrollClient({
      code: parsed.data.code,
      name: parsed.data.name,
      redirectUri: parsed.data.redirect_uri,
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return oauthFailure(error);
  }
});
