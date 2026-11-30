import { withRequestContext } from "@/lib/http/request";
import { NextResponse } from "next/server";
import { clearSession } from "@/lib/auth/auth-server";

export const runtime = "nodejs";

export const POST = withRequestContext(async function() {
  await clearSession();
  return NextResponse.json({ ok: true });
});
