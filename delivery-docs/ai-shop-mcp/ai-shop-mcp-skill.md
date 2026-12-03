---
name: shop-shopping
description: 当用户表达购物/购买/下单意图（如「我要买一个蓝牙耳机」「帮我下单」「给我买X」）时，通过 ai-shop 提供的 shop_* 工具完成「OAuth 授权 → 搜索 → 加购 → 报价 → 下单」闭环。不用于修改业务代码或本地开发调试。
---

# AI 商城交互式购物（通过 MCP）

通过已连接的 ai-shop（SSE）调用 `shop_*` 工具，完成一次真实购物。

## 前置条件

- 已连接 ai-shop-mcp 的 SSE 端点：
  - 本地：`http://localhost:8079/sse`
  - 线上：`https://ai-shop-mcp-production.up.railway.app/sse`
- MCP 服务端已配置 OAuth client（`SHOP_CLIENT_ID` / `SHOP_CLIENT_SECRET` / `SHOP_REDIRECT_URI`）。
- 商城地址由 `SHOP_BASE_URL` 决定：
  - 本地：`http://localhost:3000`
  - 线上：`https://ai-shop-assistant-production-c8ca90ba.up.railway.app`

## OAuth 授权（未授权或权限不足时）

当任一 `shop_*` 工具返回 401（`UNAUTHENTICATED`）或 403（`FORBIDDEN` / 缺少所需权限）时，主动发起授权：

1. 调用 `shop_login`，返回一个授权链接（请求全量 scope）。
2. 把授权链接展示给用户，提示用户在浏览器打开，完成商城登录（或注册）并勾选所需权限后确认授权。
3. 用户浏览器确认后，MCP 自动完成 token 换取，无需用户再做其他操作。
4. 授权完成后继续购物流程。

> 401 表示未登录或令牌失效；403 表示已授权 scope 不足（例如之前只授权了读、现在要下单）。两种情况都通过重新调用 `shop_login` 走授权流程，重新授权会覆盖旧授权并写入新 scope。

## 购物流程（工具调用顺序）

1. `shop_login`：发起 OAuth 授权，把返回的授权链接交给用户在浏览器打开完成授权（见上）。
2. `shop_search`：用自然语言搜商品，从返回的 `products` 里挑一个 `stock > 0` 的商品，记下 `id`。
3. `shop_add_to_cart`：传 `items: [{ id, quantity }]`，`idempotencyKey` 用时间戳保证唯一。从返回取 `cartVersion`。
4. `shop_quote`：传上一步的 `cartVersion`，从返回的 `quote.quoteId` 取 `quoteId`。
5. `shop_submit_order`：传 `cartVersion` + `quoteId` + 新的 `idempotencyKey`。返回 `orderGroupId` 即下单成功。

## 关键注意

- `cartVersion`、`quoteId` 必须原样沿链路传递，缺一或过期会报 `CART_CHANGED` / `QUOTE_EXPIRED` 等。
- 每次 `idempotencyKey` 必须唯一，重复会被拒绝（409 `IDEMPOTENCY_KEY_REUSED`）。
- 中文搜索由 MCP 服务端按 UTF-8 处理，无需额外编码。
- 下单若返回 `AUTHORIZATION_REQUIRED`，说明用户未在商城页面开启「AI 自助下单」授权：引导用户去商城页面手动开启后再下单（MCP 无法代为授权）。

## 可选工具

- `shop_create_payment_link`：为单商品生成支付短链。
- `shop_read_reviews`：分页读取商品公开评论。
