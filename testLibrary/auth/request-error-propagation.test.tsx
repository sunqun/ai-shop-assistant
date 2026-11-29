import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { AuthProvider } from "@/components/auth/auth-provider";
import { useAuth } from "@/components/auth/context";
import { addToCart } from "@/features/cart/client/actions";
import { createPaymentLinkRequest, listPaymentLinksRequest } from "@/features/payment-links/client/api";
import { showToast } from "@/lib/client/toast";

vi.mock("@/lib/client/toast", () => ({ showToast: vi.fn() }));

const errorBody = { code: "FORBIDDEN", message: "没有操作权限", requestId: "request-wrapper-123" };
const expectedFailure = {
  success: false, errorMsg: errorBody.message, code: errorBody.code,
  status: 403, requestId: errorBody.requestId,
};
const failureResponse = () => Response.json(errorBody, { status: 403 });

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("error metadata through client wrappers", () => {
  it("returns a cart read failure without attempting reconciliation", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(failureResponse());
    vi.stubGlobal("fetch", fetchMock);

    expect(await addToCart({ id: "sku-1", quantity: 1 }, 5)).toEqual(expectedFailure);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledExactlyOnceWith(errorBody.message);
  });

  it("preserves a reconciliation failure after reading the cart", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ items: [] }))
      .mockResolvedValueOnce(failureResponse());
    vi.stubGlobal("fetch", fetchMock);

    expect(await addToCart({ id: "sku-1", quantity: 1 }, 5)).toEqual(expectedFailure);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(showToast).toHaveBeenCalledExactlyOnceWith(errorBody.message);
  });

  it.each(["list", "create"] as const)("preserves a payment link %s failure", async (operation) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(failureResponse()));

    const result = operation === "list"
      ? await listPaymentLinksRequest()
      : await createPaymentLinkRequest("sku-1", 1);

    expect(result).toEqual(expectedFailure);
    expect(showToast).toHaveBeenCalledExactlyOnceWith(errorBody.message);
  });

  it.each(["login", "register", "authorize"] as const)("preserves an auth %s failure without changing the user", async (operation) => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(Response.json({ user: null }))
      .mockResolvedValueOnce(failureResponse()));
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    await waitFor(() => expect(result.current.loading).toBe(false));

    let failure: unknown;
    await act(async () => {
      if (operation === "login") failure = await result.current.login("user", "password", true);
      else if (operation === "register") failure = await result.current.register("user", "password", "password", true);
      else failure = await result.current.authorize();
    });

    expect(failure).toEqual(expectedFailure);
    expect(result.current.user).toBeNull();
    expect(showToast).toHaveBeenCalledExactlyOnceWith(errorBody.message);
  });
});
