import { z } from "zod";

function isValidRedirectUri(uri: string): boolean {
  try {
    const url = new URL(uri);
    if (url.username || url.password || url.hash) return false;
    if (process.env.NODE_ENV === "production") return url.protocol === "https:";
    return (
      url.protocol === "https:" ||
      (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))
    );
  } catch {
    return false;
  }
}

export const redirectUriSchema = z
  .string()
  .min(1, "缺少 redirect_uri")
  .max(500, "redirect_uri 过长")
  .refine(isValidRedirectUri, "redirect_uri 不合法");

export const enrollClientSchema = z.object({
  code: z.string().min(1, "缺少 enrollment code"),
  name: z.string().min(1, "缺少名称").max(100, "名称过长"),
  redirect_uri: redirectUriSchema,
});

export const authorizeQuerySchema = z.object({
  client_id: z.string().min(1),
  redirect_uri: redirectUriSchema,
  response_type: z.literal("code"),
  scope: z.string().min(1),
  state: z.string().min(1),
  code_challenge: z.string().min(43).max(128),
  code_challenge_method: z.literal("S256"),
});

export const tokenRequestSchema = z.object({
  grant_type: z.enum(["authorization_code", "refresh_token"]),
  code: z.string().optional(),
  redirect_uri: z.string().optional(),
  code_verifier: z.string().optional(),
  refresh_token: z.string().optional(),
});

export const revokeUserSchema = z.object({
  client_id: z.string().min(1),
});

export const revokeInstanceSchema = z.object({
  token: z.string().min(1),
});

export const authorizeConfirmSchema = z.object({
  client_id: z.string().min(1),
  redirect_uri: redirectUriSchema,
  scope: z.string().min(1),
  state: z.string().min(1),
  code_challenge: z.string().min(43).max(128),
});
