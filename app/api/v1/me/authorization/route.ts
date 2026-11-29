import { withRequestContext } from "@/lib/http/request";
import { authorizationFailure } from "@/lib/http/errors";
import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth/auth-server";
import { authUseCases } from "@/lib/composition";

export const runtime = "nodejs";

export const POST = withRequestContext(async function(request: Request) {
  const session = await readSession();
  if (!session) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  let body: { consent?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求参数格式错误" }, { status: 400 });
  }
  if (body.consent !== true)
    return NextResponse.json({ error: "请勾选授权后再保存" }, { status: 400 });

  try {
    const user = await authUseCases.authorizeUser(session.userid);
    if (!user) return NextResponse.json({ error: "用户不存在" }, { status: 401 });
    return NextResponse.json({
      user: {
        userid: user.userid,
        username: user.username,
        isAuthorized: user.isAuthorized,
      },
    });
  } catch (error) { return authorizationFailure(error); }
});
