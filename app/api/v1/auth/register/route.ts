import { withRequestContext } from "@/lib/http/request";
import { registerRequestSchema } from "@/lib/http/schemas/auth";
import { registrationFailure } from "@/lib/http/errors";
import { NextResponse } from "next/server";
import { authUseCases } from "@/lib/composition";

export const runtime = "nodejs";


export const POST = withRequestContext(async function(request: Request) {
  const body: unknown = await request.json().catch(() => undefined);
  if (body === undefined) return NextResponse.json({error:"请求参数格式错误"},{status:400});
  const parsed = registerRequestSchema.safeParse(body);
  if(!parsed.success) return NextResponse.json({error:parsed.error.issues[0]?.message ?? "请求参数无效"},{status:400});
  const {username,password,authorizationConsent} = parsed.data;
  try {
    const user = await authUseCases.register(
      username,
      password,
      authorizationConsent
    );
    return NextResponse.json(
      {
        user: { userid: user.userid, username: user.username, isAuthorized: user.isAuthorized },
      },
      { status: 201 }
    );
  } catch (error: unknown) { return registrationFailure(error); }
});
