import { setTimeout } from "node:timers/promises";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
const secret = process.env.FLASH_SALE_WORKER_SECRET;
const origin = process.env.FLASH_SALE_WORKER_ORIGIN;
if (!secret || secret.length < 32 || !origin) {
  throw new Error("Configure FLASH_SALE_WORKER_ORIGIN and FLASH_SALE_WORKER_SECRET (at least 32 characters) on the web server and worker.");
}
const endpoint = new URL("/api/internal/flash-sale/run", origin);
if (!['http:', 'https:'].includes(endpoint.protocol) || endpoint.username || endpoint.password) {
  throw new Error("Invalid FLASH_SALE_WORKER_ORIGIN");
}
if (endpoint.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname)) {
  throw new Error("Use HTTPS except for a local worker connection.");
}
const controller = new AbortController();
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => controller.abort());
console.log(`Flash sale worker started. Connecting to ${endpoint.origin}`);
while (!controller.signal.aborted) {
  let delay = 250;
  try {
    const response = await fetch(endpoint, {
      method: "POST", headers: { authorization: `Bearer ${secret}` }, redirect: "error",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(120_000)]),
    });
    if (!response.ok) throw new Error(`Worker request failed (${response.status})`);
    const result = await response.json();
    if (result.pendingRecovery) console.warn("Some reservations await recovery.");
    if (result.claimed === 8) delay = 0;
  } catch (error) {
    if (controller.signal.aborted) break;
    const cause = error instanceof Error ? error.cause : undefined;
    const codes = cause && typeof cause === "object"
      ? [cause.code, ...(Array.isArray(cause.errors) ? cause.errors.map((item) => item.code) : [])]
        .filter((code) => typeof code === "string" && /^[A-Z0-9_]+$/.test(code))
      : [];
    console.error(`${error instanceof Error ? error.message : "Worker request failed"}${codes.length ? ` (${[...new Set(codes)].join(", ")})` : ""}`);
    if (codes.includes("ECONNREFUSED")) console.error(`Cannot connect to ${endpoint.origin}. Check the web server port and FLASH_SALE_WORKER_ORIGIN.`);
    delay = 1000;
  }
  await setTimeout(delay, undefined, { signal: controller.signal }).catch(() => {});
}
console.log("Flash sale worker stopped.");
