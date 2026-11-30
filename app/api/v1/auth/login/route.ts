import { withRequestContext } from "@/lib/http/request";
import { loginRequestSchema } from "@/lib/http/schemas/auth";
import { loginFailure } from "@/lib/http/errors";
import { NextResponse } from "next/server";
import { authUseCases } from "@/lib/composition";

export const runtime = "nodejs";

export const POST = withRequestContext(async function(request: Request) {
  const body: unknown = await request.json().catch(() => undefined);
  if (body === undefined) return NextResponse.json({error:"请求参数格式错误"},{status:400});
  const parsed = loginRequestSchema.safeParse(body);
  if(!parsed.success) return NextResponse.json({error:"请输入用户名和密码"},{status:400});
  const {username,password,authorizationConsent} = parsed.data;
  try {
    const user = await authUseCases.login(
      username,
      password,
      authorizationConsent
    );
    if (!user) {
      return NextResponse.json(
        { code: "INVALID_CREDENTIALS", error: "用户名或密码错误" },
        { status: 400 }
      );
    }
    return NextResponse.json({
      user: {
        userid: user.userid,
        username: user.username,
        isAuthorized: user.isAuthorized,
      },
    });
  } catch (error) { return loginFailure(error); }
});
