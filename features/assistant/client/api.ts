import { request, type RequestResult } from "@/lib/client/request";
import type { SearchResponse } from "../types";

export function searchProductsRequest(
  query: string,
  cursor?: string,
  sessionId?: string,
): Promise<RequestResult<SearchResponse>> {
  return request<SearchResponse>("/api/v1/assistant/search", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query, cursor, pageSize: 20, sessionId }),
  }, { retryOnUnauthorized: true });
}
