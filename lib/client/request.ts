import { showToast } from "./toast";
import { requestAuthRecovery, type AuthRetryRequest } from "./auth-recovery";

/**
 * 接口请求错误，携带 HTTP 状态码与后端错误码。
 * 便于调用方通过 `instanceof ApiRequestError` 区分业务/网络错误，并按 status/code 做处理。
 */
export class ApiRequestError extends Error {
  /** 后端返回的错误码（如 UNAUTHENTICATED），可能为空 */
  readonly code?: string;
  /** HTTP 状态码 */
  readonly status: number;
  readonly requestId?: string;

  constructor(message: string, status: number, code?: string, requestId?: string) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}


/**
 * 执行请求，并在遇到 401 时触发登录流程，登录成功后自动重试一次。
 * 通过已注册的鉴权恢复处理器通知 AuthProvider 打开登录弹窗，
 * 弹窗登录成功后调用 resume 重试原请求，取消则直接 reject 原错误。
 */
export function runWithLoginRetry<T>(action: () => Promise<T>): Promise<T> {
  return action().catch((error: unknown) => {
    // 仅处理「服务端鉴权失败」的 401；非 401 或非浏览器环境直接向上抛
    if (!(error instanceof ApiRequestError) || error.status !== 401 || typeof window === "undefined") throw error;
    return new Promise<T>((resolve, reject) => {
      const request: AuthRetryRequest = {
        // 登录成功后重新执行原请求
        resume: () => action().then(resolve, reject),
        // 用户关闭弹窗/取消登录，则按原错误拒绝
        cancel: () => reject(error),
      };
      if (!requestAuthRecovery(request)) reject(error);
    });
  });
}

/**
 * 读取并解析接口响应：
 * - 失败（!ok）时抛出 ApiRequestError，兼容后端返回的 message/error/code；
 * - 成功时把 JSON body 作为泛型 T 返回。
 */
export async function readApiResponse<T>(response: Response, fallback: string): Promise<T> {
  let payload: { message?: unknown; error?: unknown; code?: unknown } & Record<string, unknown> = {};
  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    // 服务端未返回 JSON（如网关报错页）时，保留 HTTP 状态码继续走错误分支
  }
  if (!response.ok) {
    const message = typeof payload.message === "string"
      ? payload.message
      : typeof payload.error === "string" ? payload.error : fallback;
    throw new ApiRequestError(
      message,
      response.status,
      typeof payload.code === "string" ? payload.code : undefined,
      typeof payload.requestId === "string" ? payload.requestId : response.headers?.get("x-request-id") ?? undefined
    );
  }
  return payload as T;
}

/** 保留 errorMsg 兼容既有调用方，失败时透传已有的错误码、状态和追踪标识。 */
export type RequestResult<T> =
  | { success: true; data: T }
  | { success: false; errorMsg: string; code?: string; status?: number; requestId?: string };

type RequestOptions = {
  retryOnUnauthorized?: boolean;
  /** 默认统一 Toast；caller 接管全部最终失败，包括网络失败。 */
  errorHandling?: "global" | "caller";
};

/**
 * 客户端 fetch 请求封装，统一返回 { success, data | errorMsg }：
 * - 成功：{ success: true, data: T }
 * - 失败：保留 errorMsg，并透传已有的 code/status/requestId。
 * 业务请求的 401 会触发登录弹窗并自动重试；登录/注册请求关闭该行为，避免等待自身登录成功。
 * 最终失败默认统一 Toast；显式 errorHandling: "caller" 时不提示。
 */
export async function request<T = unknown>(
  url: string,
  init: RequestInit = {},
  options: RequestOptions = {}
): Promise<RequestResult<T>> {
  try {
    const performRequest = async () => {
      const response = await fetch(url, { cache: "no-store", ...init });
      return readApiResponse<T>(response, "请求失败");
    };
    const retry = options.retryOnUnauthorized ?? ["GET", "HEAD"].includes((init.method ?? "GET").toUpperCase());
    const data = !retry
      ? await performRequest()
      : await runWithLoginRetry(performRequest);
    return { success: true, data };
  } catch (error) {
    const errorMsg = error instanceof ApiRequestError ? error.message : "网络请求失败";
    if (options.errorHandling !== "caller") showToast(errorMsg);
    if (error instanceof ApiRequestError) {
      return { success: false, errorMsg, code: error.code, status: error.status, requestId: error.requestId };
    }
    return { success: false, errorMsg };
  }
}
