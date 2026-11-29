import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { request } from "@/lib/client/request";
import { showToast } from "@/lib/client/toast";

vi.mock("@/lib/client/toast", () => ({ showToast: vi.fn() }));

const errorBody = { code: "QUOTE_EXPIRED", message: "报价已失效", requestId: "request-123" };

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllGlobals());

describe("request error handling", () => {
  it.each([undefined, "global"] as const)("defaults to one Toast with mode %s and preserves error fields", async (errorHandling) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(errorBody, { status: 409 })));

    const result = await request("/api/test", {}, { errorHandling });

    expect(result).toEqual({
      success: false, errorMsg: errorBody.message, code: errorBody.code,
      status: 409, requestId: errorBody.requestId,
    });
    expect(showToast).toHaveBeenCalledExactlyOnceWith(errorBody.message);
  });

  it("returns business errors without Toast when the caller takes over", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(errorBody, { status: 409 })));

    expect(await request("/api/test", {}, { errorHandling: "caller" })).toMatchObject({
      success: false, errorMsg: errorBody.message, code: errorBody.code,
      status: 409, requestId: errorBody.requestId,
    });
    expect(showToast).not.toHaveBeenCalled();
  });

  it.each(["global", "caller"] as const)("handles network failure with mode %s without inventing HTTP fields", async (errorHandling) => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    expect(await request("/api/test", {}, { errorHandling })).toEqual({
      success: false, errorMsg: "网络请求失败",
    });
    if (errorHandling === "global") expect(showToast).toHaveBeenCalledExactlyOnceWith("网络请求失败");
    else expect(showToast).not.toHaveBeenCalled();
  });

  it("uses a response header requestId when the body does not provide one", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(
      { message: "服务暂不可用" },
      { status: 503, headers: { "x-request-id": "header-123" } },
    )));

    expect(await request("/api/test")).toMatchObject({ status: 503, requestId: "header-123" });
  });

  it("keeps successful data unchanged and does not Toast", async () => {
    const data = { items: [{ id: "sku-1" }] };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(data)));

    expect(await request("/api/test")).toEqual({ success: true, data });
    expect(showToast).not.toHaveBeenCalled();
  });

  it("preserves the HTTP status and fallback message for a non-JSON failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("gateway unavailable", { status: 502 })));

    expect(await request("/api/test")).toMatchObject({ success: false, status: 502, errorMsg: "请求失败" });
    expect(showToast).toHaveBeenCalledExactlyOnceWith("请求失败");
  });

  it("keeps login requests opted out of 401 retry even with caller handling", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ code: "UNAUTHENTICATED", message: "登录失败" }, { status: 401 }));
    const authRequired = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    window.addEventListener("auth-required", authRequired);
    try {
      expect(await request("/api/login", { method: "POST" }, {
        retryOnUnauthorized: false, errorHandling: "caller",
      })).toMatchObject({ success: false, status: 401, code: "UNAUTHENTICATED" });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(authRequired).not.toHaveBeenCalled();
      expect(showToast).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("auth-required", authRequired);
    }
  });

  it("does not Toast an intermediate 401 when login retry succeeds", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ code: "UNAUTHENTICATED" }, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ user: "u1" }));
    vi.stubGlobal("fetch", fetchMock);
    const resume = (event: Event) => (event as CustomEvent<{ resume: () => void }>).detail.resume();
    window.addEventListener("auth-required", resume);
    try {
      expect(await request("/api/test")).toEqual({ success: true, data: { user: "u1" } });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(showToast).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("auth-required", resume);
    }
  });
});
