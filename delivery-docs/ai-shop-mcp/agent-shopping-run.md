# AI Agent 购物运行流程（OAuth）

本文描述外部 AI agent 走通一次购物的运行顺序。外部访问统一使用 OAuth Bearer，不再使用「注册/登录 + 会话 Cookie」的旧流程。

推荐直接经 `ai-shop-mcp` 的 `shop_*` 工具完成（OAuth 授权由 MCP 自动处理，见 [ai-shop-mcp-guide.md](ai-shop-mcp-guide.md)）。本文给出底层 HTTP 顺序，供直接调用 HTTP 接口时参考。

## 前置

- 已完成实例登记（`client_id` / `client_secret`）。
- 用户已在商城开启「AI 自助下单」授权（`is_authorized`），否则下单会返回 `AUTHORIZATION_REQUIRED`。

## 运行顺序

| 步骤 | 接口 | 说明 |
| --- | --- | --- |
| 1 | `POST /api/oauth/token`（授权码换码） | 用户浏览器完成 `/oauth/authorize` 后，用 `code` + `code_verifier` 换取 access_token |
| 2 | `POST /api/v1/assistant/search` | 自然语言搜商品，选 `stock > 0` 的商品 |
| 3 | `POST /api/v1/assistant/cart/reconcile` | 加购锁库存，取 `cartVersion` |
| 4 | `POST /api/v1/assistant/cart/quote` | 报价，取 `quoteId` |
| 5 | `POST /api/v1/assistant/order` | 下单，取 `orderGroupId` |

所有业务请求携带 `Authorization: Bearer <access_token>`。

## 换码（步骤 1）

```powershell
$Base = "https://<shop-domain>"
$clientId = "<client_id>"
$clientSecret = "<client_secret>"
$basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("${clientId}:${clientSecret}"))

$token = Invoke-RestMethod -Method Post -Uri "$Base/api/oauth/token" `
  -Headers @{ Authorization = "Basic $basic" } `
  -ContentType "application/json" `
  -Body (@{ grant_type="authorization_code"; code=$code; code_verifier=$codeVerifier; redirect_uri=$redirectUri } | ConvertTo-Json)
$accessToken = $token.access_token
```

## 搜索 → 加购 → 报价 → 下单（步骤 2-5）

```powershell
$headers = @{ Authorization = "Bearer $accessToken" }

# 搜索
$search = Invoke-RestMethod -Method Post -Uri "$Base/api/v1/assistant/search" `
  -Headers $headers -ContentType "application/json; charset=utf-8" `
  -Body ([System.Text.Encoding]::UTF8.GetBytes((@{ query="蓝牙耳机"; pageSize=5 } | ConvertTo-Json -Compress)))
$productId = $search.products[0].id

# 加购
$suffix = Get-Date -Format "HHmmss"
$reconcile = Invoke-RestMethod -Method Post -Uri "$Base/api/v1/assistant/cart/reconcile" `
  -Headers $headers -ContentType "application/json" `
  -Body (@{ items=@(@{ id=$productId; quantity=1 }); idempotencyKey="run-$suffix" } | ConvertTo-Json)
$cartVersion = $reconcile.cartVersion

# 报价
$quote = Invoke-RestMethod -Method Post -Uri "$Base/api/v1/assistant/cart/quote" `
  -Headers $headers -ContentType "application/json" `
  -Body (@{ cartVersion=$cartVersion } | ConvertTo-Json)
$quoteId = $quote.quote.quoteId

# 下单
$order = Invoke-RestMethod -Method Post -Uri "$Base/api/v1/assistant/order" `
  -Headers $headers -ContentType "application/json" `
  -Body (@{ cartVersion=$cartVersion; quoteId=$quoteId; idempotencyKey="order-$suffix" } | ConvertTo-Json)

"下单成功 orderGroupId=$($order.orderGroupId) source=$($order.source)"
```

## 说明

- 授权码换码需要用户先在浏览器完成 `/oauth/authorize` 授权（含 PKCE），因此完整脚本无法纯自动化；日常走通推荐经 `ai-shop-mcp` 的 `shop_*` 工具。
- `cartVersion`、`quoteId` 必须原样沿链路传递；`idempotencyKey` 每次运行需唯一。
