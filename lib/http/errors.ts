import "server-only";
import { AppError } from "@/lib/errors";
import { currentRequestId } from "./request-context";
import { NextResponse } from "next/server";
import { CartServiceError, QuoteServiceError, OrderServiceError } from "@/lib/domain/commerce/errors";
import { ShoppingTaskError } from "@/lib/domain/shopping-tasks/errors";
import { ProductPageError } from "@/lib/application/catalog/list-products";
import { FlashSaleError } from "@/lib/domain/flash-sale/rules";
export function errorResponse(status: number, code: string, message: string) {
  const requestId = currentRequestId();
  return NextResponse.json({code, message, requestId}, {status, headers:{"x-request-id":requestId}});
}
export function flashSaleFailure(error: unknown): Response {
  if (error instanceof AppError) {
    const status = error.code === "UNAUTHENTICATED" ? 401 :
      ["FLASH_SALE_UNAVAILABLE", "PRICING_CATALOG_UNAVAILABLE", "CART_SESSION_UNAVAILABLE"].includes(error.code) ? 503 :
      ["AUTHORIZATION_REQUIRED", "FORBIDDEN"].includes(error.code) ? 403 :
      ["FLASH_SALE_NOT_FOUND", "PRODUCT_NOT_FOUND"].includes(error.code) ? 404 : 409;
    return errorResponse(status, error.code, error.message);
  }
  console.error("flash sale request failed", { type: error instanceof Error ? error.name : "unknown" });
  return errorResponse(503, "FLASH_SALE_UNAVAILABLE", "抢购预约服务暂时无法使用，请查询原预约，勿重复购买。");
}
const taskStatuses: Record<string, number> = {"TASK_NOT_FOUND":404,"REVIEW_PRODUCT_REQUIRED":400,"PRODUCT_NOT_FOUND":404,"AUTHORIZATION_REQUIRED":403};
export function shoppingTaskFailure(error: unknown): Response {
  if (error instanceof FlashSaleError) return flashSaleFailure(error);
  if (error instanceof ShoppingTaskError) return errorResponse(taskStatuses[error.code] ?? 409, error.code, error.message);
  console.error("shopping task request failed", { type: error instanceof Error ? error.name : "unknown" });
  return errorResponse(503, "SHOPPING_TASK_UNAVAILABLE", "购物任务暂时无法处理，请稍后重试查询当前任务。");
}
export function taskResultStatus(code: string) {
  return code === "AUTHORIZATION_REQUIRED" ? 403 : ["QUOTE_EXPIRED", "QUOTE_ALREADY_USED", "QUOTE_REQUIRED", "OUT_OF_STOCK", "CART_CHANGED", "CART_VERSION_CONFLICT", "CART_RESERVATION_EXPIRED"].includes(code) ? 409 : 503;
}

export function inventoryExpiryFailure(error: unknown) {
    console.error("inventory expiry job failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ code: "INVENTORY_EXPIRY_UNAVAILABLE" }, { status: 503 });
  }

export function paymentLinkDeletionFailure(error: unknown) {
    const code = error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : "PAYMENT_LINK_UNAVAILABLE";
    return NextResponse.json(
      {
        code,
        message:
          code === "PAYMENT_LINK_NOT_FOUND"
            ? "支付短链不存在或已删除。"
            : "支付短链服务暂时无法使用，请稍后重试。",
        requestId: currentRequestId(),
      },
      { status: code === "PAYMENT_LINK_NOT_FOUND" ? 404 : 400 }
    );
  }

export function paymentLinkFailure(error: unknown) {
  const code = error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : "PAYMENT_LINK_UNAVAILABLE";
  const status = code === "UNAUTHENTICATED" ? 401 : code === "PAYMENT_LINK_NOT_FOUND" ? 404 : 400;
  const messages: Record<string, string> = {
    UNAUTHENTICATED: "请先登录后生成支付短链。",
    INVALID_PAYMENT_LINK_REQUEST: "支付短链参数无效。",
    PRODUCT_NOT_FOUND: "商品不存在。",
    PAYMENT_LINK_NOT_FOUND: "支付短链不存在或已删除。",
  };
  return errorResponse(status, code, messages[code] ?? "支付短链服务暂时无法使用，请稍后重试。");
}

export function assistantSearchFailure(error: unknown) {
    console.error(
      "assistant product search failed",
      error instanceof Error ? error.message : "unknown error"
    );
    return NextResponse.json(
      { code: "ASSISTANT_SEARCH_UNAVAILABLE", message: "助手暂时无法完成商品检索，请稍后重试。" },
      { status: 503 }
    );
  }

export function loginFailure(error: unknown) {
    console.error("login failed", error);
    return NextResponse.json({ error: "登录服务暂不可用" }, { status: 503 });
  }

export function registrationFailure(error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ER_DUP_ENTRY"
    ) {
      return NextResponse.json(
        { error: "用户名已存在", code: "USERNAME_ALREADY_EXISTS" },
        { status: 409 }
      );
    }
    console.error("registration failed", error);
    return NextResponse.json({ error: "注册服务暂不可用" }, { status: 503 });
  }

export function sessionFailure(error: unknown) {
    console.error("session lookup failed", error);
    return NextResponse.json({ error: "会话服务暂不可用" }, { status: 503 });
  }

export function orderSubmissionFailure(error: unknown) {
    if (error instanceof AppError && error.code.startsWith("FLASH_SALE_")) return flashSaleFailure(error);
    if (error instanceof OrderServiceError) {
      const conflicts = [
        "CART_CHANGED",
        "CART_RESERVATION_EXPIRED",
        "QUOTE_EXPIRED",
        "QUOTE_ALREADY_USED",
        "OUT_OF_STOCK",
        "IDEMPOTENCY_KEY_REUSED",
      ];
      const status =
        error.code === "UNAUTHENTICATED"
          ? 401
          : error.code === "AUTHORIZATION_REQUIRED"
            ? 403
            : conflicts.includes(error.code)
              ? 409
              : ["CART_SESSION_UNAVAILABLE", "PRICING_CATALOG_UNAVAILABLE"].includes(error.code)
                ? 503
                : 400;
      const messages: Record<string, string> = {
        UNAUTHENTICATED: "请先登录后再创建订单。",
        AUTHORIZATION_REQUIRED: "请先完成 AI 自助下单授权。",
        CART_SOURCE_MISMATCH: "购物车来源无效。",
        CART_CHANGED: "购物车已变化，请返回重新确认。",
        CART_RESERVATION_EXPIRED: "库存确认已过期，请返回购物车重新确认。",
        QUOTE_EXPIRED: "报价已过期，请返回购物车重新报价。",
        QUOTE_ALREADY_USED: "此报价已创建过订单，请重新报价。",
        OUT_OF_STOCK: "当前没有可创建订单的商品，库存可能已被其他订单占用。",
        IDEMPOTENCY_KEY_REUSED: "订单请求已变化，请重新提交。",
        INVALID_CART_TOKEN: "购物车会话已失效，请刷新后重试。",
        CART_SESSION_UNAVAILABLE: "订单服务暂时不可用。",
        PRICING_CATALOG_UNAVAILABLE: "商品信息暂时不可用。",
      };
      return errorResponse(
        status,
        error.code,
        messages[error.code] ?? "订单创建失败，请稍后重试。"
      );
    }
    console.error(
      "web order creation failed",
      error instanceof Error ? error.message : "unknown error"
    );
    return errorResponse(503, "ORDER_SERVICE_UNAVAILABLE", "订单服务暂时不可用，请稍后重试。");
  }

export function quoteFailure(error: unknown) {
    if (error instanceof AppError && error.code.startsWith("FLASH_SALE_")) return flashSaleFailure(error);
    if (error instanceof QuoteServiceError) {
      const status = error.code === "CART_NOT_FOUND" ? 404 : ["CART_CHANGED", "CART_RESERVATION_EXPIRED", "OUT_OF_STOCK"].includes(error.code) ? 409 : error.code === "PRICING_CATALOG_UNAVAILABLE" ? 503 : 400;
      return errorResponse(status, error.code, ({ CART_NOT_FOUND: "购物车不存在或已失效。", CART_CHANGED: "购物车内容已变化，请重新校验库存并报价。", CART_RESERVATION_EXPIRED: "库存锁定已过期，请重新校验库存。", OUT_OF_STOCK: "购物车中没有可报价的有货商品。", INVALID_CART_TOKEN: "购物车会话已失效，请刷新后重试。" } as Record<string, string>)[error.code] ?? "报价请求无效。");
    }
    console.error("cart quote failed", error instanceof Error ? error.message : "unknown error");
    return errorResponse(503, "QUOTE_SERVICE_UNAVAILABLE", "报价服务暂时无法使用，请稍后重试。");
  }

export function cartMutationFailure(error: unknown) {
    if (error instanceof AppError && error.code.startsWith("FLASH_SALE_")) return flashSaleFailure(error);
    if (error instanceof CartServiceError) {
      const messages: Record<string, string> = {
        INVALID_CART_TOKEN: "购物车会话已失效，请刷新后重试。",
        CART_SESSION_UNAVAILABLE: "购物车服务配置暂不可用，请稍后重试。",
        INVALID_CART_ITEMS: "购物车商品或数量无效。",
        IDEMPOTENCY_KEY_REUSED: "相同幂等键不能提交不同购物车内容。",
        CART_OWNER_MISMATCH: "购物车不属于当前登录用户。",
        CART_SOURCE_MISMATCH: "购物车来源无效。",
      };
      const status = error.code === "CART_SESSION_UNAVAILABLE" ? 503 : error.code === "IDEMPOTENCY_KEY_REUSED" || error.code === "CART_OWNER_MISMATCH" || error.code === "CART_SOURCE_MISMATCH" ? 409 : 400;
      return errorResponse(status, error.code, messages[error.code] ?? "购物车请求无效。");
    }
    console.error("cart reconcile failed", error instanceof Error ? error.message : "unknown error");
    return errorResponse(503, "CART_SERVICE_UNAVAILABLE", "库存服务暂时无法使用，请稍后重试。");
  }

export function cartReadFailure(error: unknown) {
    console.error("cart read failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json(
      { code: "CART_SERVICE_UNAVAILABLE", message: "购物车服务暂时无法使用，请稍后重试。", requestId: currentRequestId() },
      { status: 503 }
    );
  }

export function categoryFailure(error: unknown) {
    console.error("list categories failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json(
      { code: "CATEGORIES_UNAVAILABLE", message: "分类暂时无法加载，请稍后重试。" },
      { status: 503 }
    );
  }

export function handoffFailure(error: unknown) {
  const code = error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : "PAYMENT_LINK_UNAVAILABLE";
  const requestId = currentRequestId();
  const statuses: Record<string, number> = {
    PAYMENT_LINK_NOT_FOUND: 404,
    OUT_OF_STOCK: 409,
    INVALID_PAYMENT_LINK_ORDER: 400,
    PAYMENT_LINK_UNAVAILABLE: 503,
  };
  const messages: Record<string, string> = {
    PAYMENT_LINK_NOT_FOUND: "支付短链不存在或已删除。",
    OUT_OF_STOCK: "当前商品暂时无库存，请稍后重试。",
    INVALID_PAYMENT_LINK_ORDER: "请输入支付密码后再下单。",
  };
  if (code === "PAYMENT_LINK_UNAVAILABLE")
    console.error("payment handoff request failed", { requestId, error });
  return NextResponse.json(
    { code, message: messages[code] ?? "支付短链服务暂时无法使用，请稍后重试。", requestId },
    { status: statuses[code] ?? 400 }
  );
}

export function authorizationFailure(error: unknown) {
    console.error("authorization update failed", error);
    return NextResponse.json({ error: "授权服务暂不可用" }, { status: 503 });
  }

export function orderQueryFailure(error: unknown) {
    console.error("user order query failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ code: "ORDERS_UNAVAILABLE", message: "订单暂时无法读取，请稍后重试。", requestId: currentRequestId() }, { status: 503 });
  }

export function orderListFailure(error: unknown) {
    console.error(
      "user orders query failed",
      error instanceof Error ? error.message : "unknown error"
    );
    return NextResponse.json(
      {
        code: "ORDERS_UNAVAILABLE",
        message: "订单列表暂时无法读取，请稍后重试。",
        requestId: currentRequestId(),
      },
      { status: 503 }
    );
  }

export function productDetailFailure(error: unknown) {
    console.error(
      "get product detail failed",
      error instanceof Error ? error.message : "unknown error"
    );
    return NextResponse.json(
      { code: "PRODUCT_UNAVAILABLE", message: "商品暂时无法加载，请稍后重试。" },
      { status: 503 }
    );
  }

export function productReviewsFailure(error: unknown) {
    console.error(
      "list product reviews failed",
      error instanceof Error ? error.message : "unknown error"
    );
    return NextResponse.json(
      { code: "REVIEWS_UNAVAILABLE", message: "评论暂时无法加载，请稍后重试。" },
      { status: 503 }
    );
  }

export function productListFailure(error: unknown) {
    if (error instanceof ProductPageError)
      return NextResponse.json({ code: error.message, message: "商品分页已失效，请重新加载。" }, { status: 400 });
    console.error("list products failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json(
      { code: "PRODUCTS_UNAVAILABLE", message: "商品暂时无法加载，请稍后重试。" },
      { status: 503 }
    );
  }

export function aiCommerceFailure(error: unknown, kind: "cart" | "quote" | "order" | "link") {
  const code = error instanceof AppError ? error.code : "COMMERCE_SERVICE_UNAVAILABLE";
  const messages: Record<string, string> = {
    TASK_CONFIRM_REQUIRED: "请通过当前购物任务确认订单。",
    FLASH_SALE_RESERVATION_REQUIRED: "福袋调试期间仅支持在 AI 助手中预约抢购。",
    UNAUTHENTICATED: "请先登录后再提交订单。",
    AUTHORIZATION_REQUIRED: "请先完成 AI 自助下单授权。",
    CART_SOURCE_MISMATCH: "购物车来源无效。",
    CART_CHANGED: "购物车内容已变化，请重新校验库存并报价。",
    CART_RESERVATION_EXPIRED: "库存锁定已过期，请重新校验库存。",
    QUOTE_EXPIRED: "报价已过期，请重新报价。",
    QUOTE_ALREADY_USED: "报价已用于下单，请重新报价。",
    PRICING_CATALOG_UNAVAILABLE: "商品价格暂时无法确认，请稍后重试。",
    OUT_OF_STOCK: "购物车中没有可下单的有货商品，库存可能已被其他订单占用。",
    INVALID_CART_TOKEN: "购物车会话已失效，请刷新后重试。",
    CART_SESSION_UNAVAILABLE: "购物车服务配置暂不可用，请稍后重试。",
    IDEMPOTENCY_KEY_REUSED: "相同幂等键不能提交不同内容。",
    CART_OWNER_MISMATCH: "购物车不属于当前登录用户。",
  };
  const retryable = ["COMMERCE_SERVICE_UNAVAILABLE", "CART_SESSION_UNAVAILABLE", "PRICING_CATALOG_UNAVAILABLE"].includes(code);
  const conflicts = kind === "cart" ? ["IDEMPOTENCY_KEY_REUSED"] : ["CART_CHANGED", "CART_RESERVATION_EXPIRED", "OUT_OF_STOCK", "QUOTE_EXPIRED", "QUOTE_ALREADY_USED", ...(kind === "order" ? ["IDEMPOTENCY_KEY_REUSED"] : [])];
  const status = kind === "order" && code === "AUTHORIZATION_REQUIRED" ? 403 : code === "UNAUTHENTICATED" ? 401 : conflicts.includes(code) ? 409 : retryable ? 503 : 400;
  return errorResponse(status, code, messages[code] ?? "交易服务暂时无法使用，请稍后重试。");
}
export function searchFailureResult(result: {code:string;message:string;retryable?:boolean}) { return errorResponse(result.retryable ? 503 : 400, result.code, result.message); }

export function searchFailureStatus(retryable?:boolean) { return retryable ? 503 : 400; }

export function paymentLinkCreationFailure(error:unknown) {
  const code=error instanceof AppError ? error.code : "PAYMENT_LINK_UNAVAILABLE";
  return errorResponse(code==="UNAUTHENTICATED"?401:code==="PAYMENT_LINK_UNAVAILABLE"?503:400,code,code==="PRODUCT_NOT_FOUND"?"商品不存在。":"支付短链服务暂时无法使用，请稍后重试。");
}

export function oauthError(status: number, error: string, description: string): Response {
  return NextResponse.json(
    { error, error_description: description },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

function oauthErrorStatus(code: string): number {
  switch (code) {
    case "invalid_request":
    case "invalid_grant":
    case "unauthorized_client":
    case "unsupported_grant_type":
    case "invalid_scope":
      return 400;
    case "invalid_client":
      return 401;
    case "FORBIDDEN":
      return 403;
    case "RATE_LIMITED":
      return 429;
    default:
      return 500;
  }
}

export function oauthFailure(error: unknown): Response {
  if (error instanceof AppError) {
    return oauthError(oauthErrorStatus(error.code), error.code, error.message);
  }
  console.error("oauth request failed", error instanceof Error ? error.message : "unknown error");
  return oauthError(500, "server_error", "服务暂不可用。");
}
