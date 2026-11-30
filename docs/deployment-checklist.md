# 线上部署清单（商城 + MCP OAuth 接入）

本文记录把 `ai-shop`（商城）与 `ai-shop-mcp`（MCP）部署到 Railway 的配置清单与步骤，区分「本地」与「线上」两套环境。

## 0. 关键结论

- `SHOP_CLIENT_ID` / `SHOP_CLIENT_SECRET` / `SHOP_REDIRECT_URI` 三者**在登记时绑定**。本地和线上的 `redirect_uri` 不同，因此**线上必须重新登记一个 MCP 实例**，拿到一套新的 client_id/secret，不能复用本地那套。
- `OAUTH_ADMIN_USERIDS` **只在商城侧配置**，MCP 侧不需要。

## 1. 商城（ai-shop）环境变量

| 变量 | 本地 | 线上（Railway） | 说明 |
| --- | --- | --- | --- |
| `CART_SESSION_SECRET` | 随机长串 | 随机长串 | 会话签名 |
| `MYSQL_HOST` / `MYSQL_PORT` / `MYSQL_DATABASE` / `MYSQL_USER` / `MYSQL_PASSWORD` | 本地 MySQL | Railway 注入 `MYSQLHOST` 等，或 `MYSQL_URL` | 数据库 |
| `MODEL_BASE_URL` | `https://api.deepseek.com` | 同 | LLM 地址 |
| `MODEL` | `deepseek-chat` | 同 | 模型名 |
| `DEEPSEEK_API_KEY` | 占位 | 同 | LLM key |
| `OAUTH_ADMIN_USERIDS` | 管理员 userid（UUID） | 同 | 管理员白名单 |

## 2. MCP（ai-shop-mcp）环境变量

| 变量 | 本地 | 线上（Railway） |
| --- | --- | --- |
| `SHOP_BASE_URL` | `http://localhost:3000` | `https://ai-shop-assistant-production-c8ca90ba.up.railway.app` |
| `PORT` | `8079` | Railway 自动注入 |
| `SHOP_CLIENT_ID` | 本地实例 | **线上实例（重新登记）** |
| `SHOP_CLIENT_SECRET` | 本地实例 | **线上实例（重新登记）** |
| `SHOP_REDIRECT_URI` | `http://localhost:8079/oauth/callback` | `https://ai-shop-mcp-production.up.railway.app/oauth/callback` |

## 3. 部署步骤

### 3.1 部署商城

1. 在 Railway 配置商城环境变量（见第 1 节）。
2. 执行 `db/ddl.sql` + `db/dml.sql` 初始化数据库（含 OAuth 相关表）。
3. 部署后确认页面与 `/oauth/enroll` 可访问。

### 3.2 登记线上 MCP 实例

1. 用管理员账号（`OAUTH_ADMIN_USERIDS` 白名单里的 userid）登录线上商城。
2. 访问 `/oauth/enroll`：
   - 生成 enrollment code；
   - 填「名称」（实例显示名，用户授权页会显示「授权「名称」」）；
   - `redirect_uri` 填 `https://ai-shop-mcp-production.up.railway.app/oauth/callback`；
   - 登记，拿到 `client_id` / `client_secret`（secret 只显示一次）。

### 3.3 部署 MCP

1. 在 Railway 配置 MCP 环境变量（见第 2 节，填线上实例的 client_id/secret）。
2. 部署后确认 `GET /health` 可访问。

## 4. 部署后验证 checklist

- [ ] 商城页面可访问，登录/注册正常
- [ ] 管理员能访问 `/oauth/enroll` 并成功登记实例
- [ ] MCP `GET /health` 返回 `ok`
- [ ] `shop_login` 能返回授权链接
- [ ] 用户浏览器完成授权后，`shop_search → shop_add_to_cart → shop_quote → shop_submit_order` 能走通
- [ ] 下单前用户已在商城开启「AI 自助下单」授权（`is_authorized`），否则返回 `AUTHORIZATION_REQUIRED`

## 5. 注意事项

- `client_secret` 只签发一次，登记后立即保存，丢失需重新登记实例。
- 线上 `SHOP_REDIRECT_URI` 必须 HTTPS，且与登记值精确一致。
- 本地商城默认端口为 3000（`next dev`）；若本地改了端口，MCP 的 `SHOP_BASE_URL` 需同步。
- `MCP_AUTH_TOKEN` 已废弃，代码不再读取，无需配置。
