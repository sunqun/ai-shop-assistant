# AI Agent 结构化接口（附带文档的 HTTP API）

本文件描述供外部 AI agent（Claude、ChatGPT、Gemini 等）调用本商城的结构化接口。接口形式为**附带文档的 HTTP API**，复用现有 `/api/v1/` 路由，不新增独立服务或传输协议。

## 1. 接口形式与鉴权

- 形式：HTTP JSON API，交易类接口以 `POST` 提交 JSON（评论读取为 `GET`）。
- 鉴权：外部 agent / MCP 统一使用 OAuth 2.0 Bearer access_token；商城网页 / 内置助手使用服务端会话 Cookie `ai_shop_session`。
- 用户身份：一律取自服务端（OAuth 令牌或会话），**不信任请求体中的 `userid`、来源或授权状态**。
- 下单前置：下单前须完成「AI 自助下单授权」（`is_authorized`），否则返回 `AUTHORIZATION_REQUIRED`。该授权由用户在商城界面显式开启，OAuth 客户端不能代为设置。

### OAuth 鉴权（外部 agent / MCP）

外部 agent / MCP 客户端需先在商城完成实例登记（enrollment），随后经用户授权取得 access_token：

1. 实例登记：管理员通过 `POST /api/oauth/enroll` 申请一次性 enrollment code，再 `POST /api/oauth/enroll/client` 创建实例，得到 `client_id` / `client_secret`。
2. 用户授权：浏览器打开 `/oauth/authorize`（授权码 + PKCE），用户登录并确认 scope 后回调。
3. 换取令牌：`POST /api/oauth/token`（`client_secret_basic`）换取 access_token / refresh_token。
4. 调用接口：后续请求携带 `Authorization: Bearer <access_token>`。

scope 为五项白名单，大小写敏感：`catalog:read`、`reviews:read`、`cart:write`、`order:create`、`payment_link:create`。

> 边界说明：商城现已通过 OAuth 为已登记实例提供外部访问；`ai-shop-mcp` 项目把上述流程封装为 `shop_*` 工具。本文件描述底层 HTTP 契约，供直接以 OAuth Bearer 调用时参考。

## 2. 完整购物流程（外部 agent 视角）

```mermaid
sequenceDiagram
  participant A as 外部 AI agent
  participant M as 商城 OAuth
  participant S as 商城 HTTP API

  A->>M: 1. 实例登记（enrollment）→ client_id/secret
  A->>M: 2. /oauth/authorize（授权码 + PKCE）
  M-->>A: 3. 授权码回调
  A->>M: 4. POST /api/oauth/token（换码）
  M-->>A: access_token / refresh_token
  A->>S: 5. POST /assistant/search（Bearer）
  S-->>A: 商品列表
  A->>S: 6. POST /assistant/cart/reconcile（Bearer）
  S-->>A: cartVersion
  A->>S: 7. POST /assistant/cart/quote（Bearer）
  S-->>A: quoteId
  A->>S: 8. POST /assistant/order（Bearer）
  S-->>A: 订单号（source=AI）
```

关键点：`reconcile` 返回的 `cartVersion` 必须原样用于后续 `quote` 与 `order`；`quote` 返回的 `quoteId` 必须用于 `order`。这些标识环环相扣，缺一或过期都会返回对应错误。

## 3. 端点清单

### 3.1 OAuth 端点

| 方法 | 路径 | 鉴权 | 用途 |
| --- | --- | --- | --- |
| POST | `/api/oauth/enroll` | 管理员会话 | 申请一次性 enrollment code |
| POST | `/api/oauth/enroll/client` | 无（消费 code） | 登记实例，返回 client_id/secret |
| GET | `/oauth/authorize` | 浏览器 | 用户授权页面（授权码 + PKCE） |
| POST | `/api/oauth/authorize` | 浏览器会话 | 提交授权同意 |
| POST | `/api/oauth/token` | client_secret_basic | 换码 / 刷新令牌 |
| POST | `/api/oauth/revoke` | 会话 或 客户端 | 撤销授权 / token family |
| POST | `/api/oauth/admin/disable-client` | 管理员会话 | 禁用实例 |

### 3.2 业务端点

| 方法 | 路径 | 鉴权 | 必需 scope | 用途 |
| --- | --- | --- | --- | --- |
| POST | `/api/v1/assistant/search` | 会话 或 Bearer | `catalog:read` | 自然语言检索商品 |
| GET | `/api/v1/products/reviews` | 无 或 Bearer | `reviews:read` | 分页读取公开评论 |
| POST | `/api/v1/assistant/cart/reconcile` | 会话 或 Bearer | `cart:write` | 合并 AI 购物车并锁库存（24h） |
| POST | `/api/v1/assistant/cart/quote` | 会话 或 Bearer | `cart:write` | 生成报价 |
| POST | `/api/v1/assistant/order` | 会话 或 Bearer | `order:create` | 消费库存并创建订单 |
| POST | `/api/v1/assistant/payment-links` | 会话 或 Bearer | `payment_link:create` | 生成单商品支付短链 |

> 携带 Bearer 时只使用 Bearer，校验失败返回 401/403，不回退 Cookie；无 Bearer 时，共享交易入口接受会话 Cookie，搜索和评论入口保持公开。

## 4. 请求与响应

### 4.1 OAuth 换码

```http
POST /api/oauth/token
Authorization: Basic <base64(client_id:client_secret)>
Content-Type: application/json

{ "grant_type": "authorization_code", "code": "<code>", "code_verifier": "<verifier>", "redirect_uri": "<redirect_uri>" }
```

成功 `200`：

```json
{
  "access_token": "…",
  "token_type": "Bearer",
  "expires_in": 3600,
  "scope": "catalog:read reviews:read cart:write order:create payment_link:create",
  "refresh_token": "…"
}
```

刷新：`{ "grant_type": "refresh_token", "refresh_token": "<refresh_token>" }`，同样使用 `client_secret_basic`。

### 4.2 搜索商品

```http
POST /api/v1/assistant/search
Authorization: Bearer <access_token>
Content-Type: application/json

{ "query": "找一个价格合适的蓝牙耳机", "pageSize": 20 }
```

`pageSize` 上限 100，可选 `cursor`、`sessionId`。成功 `200`：

```json
{
  "products": [ /* 商品公开字段 */ ],
  "nextCursor": "…",
  "intentSummary": "…",
  "routing": "…",
  "reply": "…",
  "sessionId": "…",
  "clarification": "…",
  "clarificationContext": "…"
}
```

### 4.3 合并购物车（加购并锁库存）

```http
POST /api/v1/assistant/cart/reconcile
Authorization: Bearer <access_token>
Content-Type: application/json

{ "items": [ { "id": "<productId>", "quantity": 1 } ], "idempotencyKey": "agent-run-001" }
```

成功 `200`：

```json
{
  "cartId": "…",
  "source": "AI",
  "cartVersion": 3,
  "expiresAt": "…",
  "split": false,
  "fullyOutOfStock": false,
  "allocations": [ { "skuId": "…", "quantity": 1, "allocatedQuantity": 1, "unavailableQuantity": 0 } ],
  "quote": { "status": "needs_requote", "code": "QUOTE_REQUIRED" }
}
```

### 4.4 报价

```http
POST /api/v1/assistant/cart/quote
Authorization: Bearer <access_token>
Content-Type: application/json

{ "cartVersion": 3 }
```

成功 `200`：

```json
{
  "quote": {
    "quoteId": "…",
    "cartId": "…",
    "cartVersion": 3,
    "currency": "TWD",
    "subtotalMinor": 123400,
    "discountMinor": 0,
    "shippingMinor": 0,
    "totalDueMinor": 123400,
    "promotion": "…",
    "label": "…",
    "ruleVersion": "…",
    "expiresAt": "…"
  },
  "appliedRules": ["A"]
}
```

金额单位为最小货币单位（分），展示端负责换算为元。

### 4.5 下单

```http
POST /api/v1/assistant/order
Authorization: Bearer <access_token>
Content-Type: application/json

{ "cartVersion": 3, "quoteId": "<quoteId>", "idempotencyKey": "agent-order-001" }
```

成功 `200`：

```json
{
  "orderGroupId": "…",
  "source": "AI",
  "orders": [ { "orderId": "…" } ],
  "audit": { "provenance": "assistant", "userId": "…" }
}
```

### 4.6 生成支付短链

```http
POST /api/v1/assistant/payment-links
Authorization: Bearer <access_token>
Content-Type: application/json

{ "productId": "<productId>", "quantity": 1 }
```

成功 `201`：

```json
{
  "link": {
    "linkId": "…",
    "token": "…",
    "urlToken": "…",
    "username": "…",
    "product": { "id": "…", "name": "…", "price": 1234, "currency": "TWD", "stock": 10 },
    "quantity": 1,
    "createdAt": "…"
  }
}
```

### 4.7 读取评论

```http
GET /api/v1/products/reviews?productId=<productId>&pageSize=20
```

公开读取，返回分页评论快照；携带 Bearer 时按 `reviews:read` scope 校验。

## 5. 错误约定

错误响应统一为 `{ code, message, requestId }`。常见错误码：

| HTTP 状态 | 错误码 | 含义 |
| --- | --- | --- |
| 401 | `UNAUTHENTICATED` | 未登录或令牌失效 |
| 401 | `INVALID_CLIENT` / `INVALID_GRANT` | OAuth 客户端认证失败 / 换码或刷新失败 |
| 403 | `FORBIDDEN` / `INSUFFICIENT_SCOPE` | 无权限 / scope 不足 |
| 403 | `AUTHORIZATION_REQUIRED` | 未完成 AI 自助下单授权 |
| 400 | `INVALID_JSON` / `INVALID_CART_REQUEST` / `INVALID_QUOTE_REQUEST` / `INVALID_ORDER_REQUEST` | 请求体格式或参数非法 |
| 409 | `CART_CHANGED` / `CART_RESERVATION_EXPIRED` / `QUOTE_EXPIRED` / `QUOTE_ALREADY_USED` / `OUT_OF_STOCK` / `IDEMPOTENCY_KEY_REUSED` | 状态冲突，需重新核对/报价 |
| 503 | `*_UNAVAILABLE` | 服务暂不可用，可重试 |

## 6. curl 端到端示例（OAuth）

外部 agent 推荐经 `ai-shop-mcp` 的 `shop_*` 工具完成（OAuth 授权由 MCP 自动处理）。若直接以 HTTP 走 OAuth：

```bash
BASE=https://<shop-domain>

# 1) 用户浏览器完成 /oauth/authorize 授权（authorization code + PKCE）后，换码
curl -s -X POST "$BASE/api/oauth/token" \
  -u "<client_id>:<client_secret>" \
  -H 'Content-Type: application/json' \
  -d '{"grant_type":"authorization_code","code":"<code>","code_verifier":"<verifier>","redirect_uri":"<redirect_uri>"}'
# → 记下 access_token

TOKEN="<access_token>"

# 2) 搜索商品
curl -s -X POST "$BASE/api/v1/assistant/search" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"query":"蓝牙耳机","pageSize":5}'

# 3) 加购（productId 取上一步结果）
curl -s -X POST "$BASE/api/v1/assistant/cart/reconcile" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"items":[{"id":"<productId>","quantity":1}],"idempotencyKey":"run-001"}'

# 4) 报价（cartVersion 取上一步结果）
curl -s -X POST "$BASE/api/v1/assistant/cart/quote" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"cartVersion":3}'

# 5) 下单（quoteId 取上一步结果）
curl -s -X POST "$BASE/api/v1/assistant/order" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"cartVersion":3,"quoteId":"<quoteId>","idempotencyKey":"order-001"}'
```

> 示例中的 `<client_id>`、`<client_secret>`、`<code>`、`<verifier>`、`<redirect_uri>`、`<productId>`、`<cartVersion>`、`<quoteId>` 需替换为上一步返回的真实值；`idempotencyKey` 每次运行需唯一。
