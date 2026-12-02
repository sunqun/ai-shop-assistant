# 用户用 Agent 购物闭环时序图

> 覆盖 `ai-shop-mcp`（MCP，工具侧）+ `ai-shop`（商城，资源服务器）的完整购物闭环：
> **授权 → 搜索 → 加购 → 报价 → 下单 →（可选）支付链接**。
> OAuth 授权部分详见 [oauth-flowchart.md](./oauth-flowchart.md)。

## 主时序图

```mermaid
sequenceDiagram
    autonumber
    participant U as 用户
    participant A as AI Agent
    participant M as ai-shop-mcp（MCP）
    participant S as ai-shop 商城

    U->>A: 提出购物需求（如「帮我买一个蓝牙耳机」）
    Note over A,M: 首次需先完成 OAuth 授权（见 oauth-flowchart.md）
    A->>M: shop_login
    M->>S: OAuth 授权码 + PKCE 换 token
    S-->>M: access_token / refresh_token

    A->>M: shop_search(query, pageSize)
    M->>S: POST /api/v1/assistant/search（Bearer + catalog:read）
    S-->>M: 商品列表 / 澄清意图
    M-->>A: 候选商品
    A-->>U: 展示候选商品

    U->>A: 选定商品与数量
    A->>M: shop_add_to_cart(items, idempotencyKey)
    M->>S: POST /api/v1/assistant/cart/reconcile（cart:write）
    S->>S: 合并购物车 + 锁定库存（24h 预留）
    S-->>M: cartVersion

    A->>M: shop_quote(cartVersion)
    M->>S: POST /api/v1/assistant/cart/quote（cart:write）
    S->>S: 服务端计算最优报价（calculateBestQuote）
    S-->>M: quoteId + 报价
    M-->>A: 报价结果
    A-->>U: 展示服务端报价

    U->>A: 确认下单
    A->>M: shop_submit_order(cartVersion, quoteId, idempotencyKey)
    M->>S: POST /api/v1/assistant/order（order:create）
    S->>S: 校验 scope / isAuthorized / 报价版本 / 幂等 / 库存
    S-->>M: orderGroupId
    M-->>A: 下单成功
    A-->>U: 告知订单结果

    opt 需要支付链接
        A->>M: shop_create_payment_link(productId, quantity)
        M->>S: POST /api/v1/assistant/payment-links（payment_link:create）
        S-->>M: 支付短链
        M-->>A: 支付链接
        A-->>U: 展示支付链接
    end
```

## 各步骤：工具 → 接口 → scope → 关键返回

| 步骤 | MCP 工具 | 商城接口 | 所需 scope | 关键返回 |
| --- | --- | --- | --- | --- |
| 授权 | `shop_login` | OAuth 授权码 + PKCE | — | `access_token` / `refresh_token` |
| 搜索 | `shop_search` | `POST /api/v1/assistant/search` | `catalog:read` | 商品列表 + 澄清/意图 |
| 加购 | `shop_add_to_cart` | `POST /api/v1/assistant/cart/reconcile` | `cart:write` | `cartVersion`（锁库存） |
| 报价 | `shop_quote` | `POST /api/v1/assistant/cart/quote` | `cart:write` | `quoteId` + 服务端报价 |
| 下单 | `shop_submit_order` | `POST /api/v1/assistant/order` | `order:create` | `orderGroupId` |
| 支付链接 | `shop_create_payment_link` | `POST /api/v1/assistant/payment-links` | `payment_link:create` | 支付短链 |
| （读评论） | `shop_read_reviews` | `GET /api/v1/products/reviews` | `reviews:read`（可选） | 公开脱敏评论 |

## 关键约束

- **凭证链必须原样传递**：`shop_add_to_cart` 返回的 `cartVersion` 必须原样用于报价与下单；`shop_quote` 返回的 `quoteId` 必须用于下单。
- **幂等键**：`shop_add_to_cart` 与 `shop_submit_order` 的 `idempotencyKey` 每轮唯一，重复会被拒绝。
- **价格只在服务端算**：Agent 与前端只展示服务端返回的报价，不自行计算金额/优惠。
- **下单不绕过业务规则**：除 `order:create` scope 外，仍需校验用户已在商城页面显式开启的 AI 自助下单同意（`isAuthorized`）、报价版本一致、库存预留（24h）等。
- **断连 ≠ 订单失败**：下单结果以商城服务端为准，网络断开不直接等同于下单失败。

## 代码位置

- MCP 工具：[server.ts](file:///c:/document/ai-shop-mcp/src/server.ts) 注册 7 个 `shop_*` 工具；调用封装在 [shop-service.ts](file:///c:/document/ai-shop-mcp/src/shop-service.ts)。
- token 自动刷新（single-flight）：[context.ts](file:///c:/document/ai-shop-mcp/src/tools/context.ts)。
- 商城下单入口：[order/route.ts](file:///c:/document/ai-shop/app/api/v1/assistant/order/route.ts)，经 `resolveAssistantContext` 校验 `order:create` scope 后进入 `commerceUseCases.submitOrder`。
