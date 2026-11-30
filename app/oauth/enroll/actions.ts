"use server";

import { readSession } from "@/lib/auth/auth-server";
import { isOAuthAdmin } from "@/lib/auth/oauth-admin";
import { oauthUseCases } from "@/lib/composition";
import { enrollClientSchema } from "@/lib/http/schemas/oauth";
import { AppError } from "@/lib/errors";

export type EnrollActionResult =
  | { ok: true; code?: string; clientId?: string; clientSecret?: string }
  | { ok: false; error: string };

function toMessage(error: unknown): string {
  return error instanceof AppError ? error.message : "操作失败，请稍后重试。";
}

export async function generateEnrollmentCodeAction(): Promise<EnrollActionResult> {
  const session = await readSession();
  if (!session) return { ok: false, error: "请先登录。" };
  if (!isOAuthAdmin(session.userid)) return { ok: false, error: "当前账号无实例登记权限。" };
  try {
    const { code } = await oauthUseCases.issueEnrollmentCode(session.userid);
    return { ok: true, code };
  } catch (error) {
    return { ok: false, error: toMessage(error) };
  }
}

export async function registerClientAction(input: {
  code: string;
  name: string;
  redirectUri: string;
}): Promise<EnrollActionResult> {
  const parsed = enrollClientSchema.safeParse({
    code: input.code,
    name: input.name,
    redirect_uri: input.redirectUri,
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "参数无效。" };
  }
  try {
    const result = await oauthUseCases.enrollClient({
      code: parsed.data.code,
      name: parsed.data.name,
      redirectUri: parsed.data.redirect_uri,
    });
    return { ok: true, clientId: result.client_id, clientSecret: result.client_secret };
  } catch (error) {
    return { ok: false, error: toMessage(error) };
  }
}
