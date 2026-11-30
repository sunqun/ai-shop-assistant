import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

export function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateCodeVerifier(): string {
  return randomBytes(32).toString("base64url");
}

export function codeChallengeFor(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function verifyCodeChallenge(verifier: string, challenge: string): boolean {
  const expected = Buffer.from(codeChallengeFor(verifier));
  const provided = Buffer.from(challenge);
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}

export function verifyClientSecret(clientSecretHash: string, providedSecret: string): boolean {
  const expected = Buffer.from(clientSecretHash);
  const provided = Buffer.from(tokenHash(providedSecret));
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}
