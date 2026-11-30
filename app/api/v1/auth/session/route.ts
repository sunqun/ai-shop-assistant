import { withRequestContext } from "@/lib/http/request";
import { sessionFailure } from "@/lib/http/errors";
import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth/auth-server";
import { authUseCases } from "@/lib/composition";

export const runtime = "nodejs";

export const GET = withRequestContext(async function() {
  const session = await readSession();
  if (!session) return NextResponse.json({ user: null });
  try {
    const user = await authUseCases.getCurrentUser(session.userid);
    if (!user) return NextResponse.json({ user: null });
    return NextResponse.json({
      user: { userid: user.userid, username: user.username, isAuthorized: user.isAuthorized },
    });
  } catch (error) { return sessionFailure(error); }
});
